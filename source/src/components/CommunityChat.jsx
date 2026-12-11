import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { MessageCircle, Send, ArrowLeft, Loader2, Search } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

const initials = (name = "?") => name.trim().slice(0, 1).toUpperCase();

export default function CommunityChat({ friends = [], statuses = [], initialFriendId = "" }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeFriend, setActiveFriend] = useState(null);
  const [chatId, setChatId] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [previews, setPreviews] = useState({});
  const messagesEndRef = useRef(null);

  const visibleFriends = useMemo(() => friends.filter((f) => (f.full_name || "").toLowerCase().includes(search.toLowerCase())), [friends, search]);

  useEffect(() => {
    if (!initialFriendId) return;
    const friend = friends.find((item) => item.id === initialFriendId);
    if (friend) setActiveFriend(friend);
  }, [initialFriendId, friends]);

  useEffect(() => {
    if (!user?.id || !supabase || !friends.length) return;
    let cancelled = false;
    const loadPreviews = async () => {
      const { data: chats, error } = await supabase.from("friend_chats").select("id,user_one,user_two").or(`user_one.eq.${user.id},user_two.eq.${user.id}`);
      if (error) { console.warn("Could not load chat previews:", error.message); return; }
      const rows = await Promise.all((chats || []).map(async (chat) => {
        const friendId = chat.user_one === user.id ? chat.user_two : chat.user_one;
        const { data } = await supabase.from("friend_chat_messages").select("body,sender_id,created_at").eq("chat_id", chat.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
        return data ? [friendId, { ...data, body: data.body }] : null;
      }));
      if (!cancelled) setPreviews(Object.fromEntries(rows.filter(Boolean)));
    };
    loadPreviews();
    return () => { cancelled = true; };
  }, [user?.id, friends]);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);
  const loadMessages = useCallback(async (id) => {
    if (!id || !supabase) return;
    const { data, error } = await supabase.from("friend_chat_messages").select("id,chat_id,sender_id,body,created_at").eq("chat_id", id).order("created_at", { ascending: false }).limit(300);
    if (error) { toast({ title: t("chat.loadMessagesFailed"), description: error.message, variant: "destructive" }); return; }
    setMessages((data || []).reverse());
  }, [toast]);

  useEffect(() => {
    if (!activeFriend || !user?.id || !supabase) { setChatId(""); setMessages([]); return; }
    let cancelled = false;
    setLoadingMessages(true);
    const openChat = async () => {
      const [userOne, userTwo] = [user.id, activeFriend.id].sort();
      const { data: existing, error: findError } = await supabase.from("friend_chats").select("id").eq("user_one", userOne).eq("user_two", userTwo).maybeSingle();
      if (findError) throw findError;
      let id = existing?.id;
      if (!id) {
        const { data, error } = await supabase.from("friend_chats").insert({ user_one: userOne, user_two: userTwo }).select("id").single();
        if (error && error.code !== "23505") throw error;
        if (data?.id) id = data.id;
        if (!id) {
          const { data: retry, error: retryError } = await supabase.from("friend_chats").select("id").eq("user_one", userOne).eq("user_two", userTwo).single();
          if (retryError) throw retryError;
          id = retry.id;
        }
      }
      if (cancelled) return;
      setChatId(id);
      await loadMessages(id);
    };
    openChat().catch((error) => toast({ title: t("chat.openFailed"), description: error.message || t("common.connectionTryAgain"), variant: "destructive" })).finally(() => { if (!cancelled) setLoadingMessages(false); });
    return () => { cancelled = true; };
  }, [activeFriend?.id, user?.id, loadMessages, toast]);

  useEffect(() => {
    if (!chatId || !supabase) return;
    const channel = supabase.channel(`friend-chat-${chatId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "friend_chat_messages", filter: `chat_id=eq.${chatId}` }, (payload) => {
        setMessages((old) => old.some((m) => m.id === payload.new.id) ? old : [...old, payload.new].sort((a,b) => new Date(a.created_at)-new Date(b.created_at)));
        setPreviews((old) => ({ ...old, [activeFriend?.id]: { ...payload.new, body: payload.new.body } }));
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [chatId, activeFriend?.id, user?.id]);

  const sendMessage = async (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !chatId || sending || body.length > 50000) return;
    setSending(true);
    try {
      const { data, error } = await supabase.from("friend_chat_messages").insert({ chat_id: chatId, sender_id: user.id, body }).select("id,chat_id,sender_id,body,created_at").single();
      if (error) throw error;
      setMessages((old) => old.some((m) => m.id === data.id) ? old : [...old, data]);
      setPreviews((old) => ({ ...old, [activeFriend.id]: { ...data, body: data.body } }));
      setDraft("");
    } catch (error) {
      toast({ title: t("chat.sendFailed"), description: error.message || t("chat.connectionMigrationCheck"), variant: "destructive" });
    } finally { setSending(false); }
  };

  return <section className="overflow-hidden rounded-[28px] border border-border/80 bg-card shadow-sm">
    <div className="community-chat-shell grid md:grid-cols-[minmax(220px,0.78fr)_minmax(0,1.65fr)]">
      <aside className={`border-b border-border/70 md:border-b-0 md:border-r ${activeFriend ? "hidden md:block" : ""}`}>
        <div className="border-b border-border/70 p-4"><div className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-primary"/><h3 className="font-semibold">{t("community.messages")}</h3></div><p className="mt-1 text-xs text-muted-foreground">{t("chat.privateChats")}</p><div className="relative mt-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder={t("chat.searchFriend")} className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring"/></div></div>
        <div className="community-chat-threads max-h-[270px] overflow-y-auto p-2">
          {visibleFriends.length ? visibleFriends.map((friend) => {
            const status = statuses.find((s) => s.user_id === friend.id);
            return <button key={friend.id} onClick={() => setActiveFriend(friend)} className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${activeFriend?.id === friend.id ? "bg-primary/10 ring-1 ring-primary/15" : "hover:bg-secondary/40"}`}>
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-sm font-semibold">{friend.avatar_url ? <img src={friend.avatar_url} alt="" className="h-full w-full object-cover"/> : initials(friend.full_name)}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{friend.full_name}</span><span className="block truncate text-xs text-muted-foreground">{previews[friend.id]?.body || status?.status_text || t("chat.availableToChat")}</span></span>
            </button>;
          }) : <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t("chat.addFriendsToStart")}</p>}
        </div>
      </aside>
      <div className={`community-chat-thread flex min-h-0 flex-col ${activeFriend ? "" : "hidden md:flex"}`}>
        {activeFriend ? <>
          <header className="flex items-center gap-3 border-b border-border/70 p-4"><button className="rounded-full p-2 hover:bg-secondary md:hidden" onClick={()=>setActiveFriend(null)} aria-label={t("chat.backToList")}><ArrowLeft className="h-4 w-4"/></button><span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-secondary">{activeFriend.avatar_url ? <img src={activeFriend.avatar_url} alt="" className="h-full w-full object-cover"/> : initials(activeFriend.full_name)}</span><div className="min-w-0 flex-1"><h3 className="truncate font-semibold">{activeFriend.full_name}</h3><p className="text-xs text-muted-foreground">{statuses.find((s)=>s.user_id===activeFriend.id)?.status_text || t("chat.friendsOnElsewhere")}</p></div></header>
          <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.55)_0,transparent_24%),radial-gradient(circle_at_80%_70%,rgba(255,255,255,0.38)_0,transparent_20%)] p-3 sm:p-4 dark:bg-slate-950">
            {loadingMessages ? <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin"/></div> : messages.length ? messages.map((message)=><div key={message.id} className={`flex ${message.sender_id===user.id ? "justify-end" : "justify-start"}`}><div className={`community-chat-bubble max-w-[96%] rounded-[15px] px-3.5 py-1 text-sm leading-5 shadow-sm ring-1 ring-black/[0.03] transition-all duration-200 animate-in fade-in slide-in-from-bottom-1 ${message.sender_id===user.id ? "rounded-br-[5px] bg-[#d9fdd3] text-[#173b26] dark:bg-emerald-900 dark:text-emerald-50" : "rounded-bl-[5px] bg-white text-slate-800 dark:bg-slate-800 dark:text-slate-100"}`}><p className="whitespace-pre-wrap break-words">{message.body}</p><p className={`community-chat-time mt-0.5 text-right text-[10px] ${message.sender_id===user.id ? "text-emerald-900/60 dark:text-emerald-100/60" : "text-slate-500 dark:text-slate-400"}`}>{new Date(message.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</p></div></div>) : <div className="flex h-full flex-col items-center justify-center py-16 text-center"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MessageCircle className="h-6 w-6"/></span><h4 className="mt-4 font-semibold">{t("chat.startConversation")}</h4><p className="mt-1 max-w-xs text-sm text-muted-foreground">{t("chat.conversationHint")}</p></div>}
            <div ref={messagesEndRef} />
          </div>
          <form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-border/70 bg-[#f7f5f0] p-3 dark:bg-slate-900"><textarea value={draft} onChange={(e)=>setDraft(e.target.value)} maxLength={50000} rows={1} placeholder={t("chat.messagePlaceholder")} className="max-h-28 min-h-11 flex-1 resize-none rounded-[22px] border border-input bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ring dark:bg-slate-800"/><button disabled={!draft.trim()||sending} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40" aria-label={t("chat.sendMessage")}>{sending?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}</button></form>
        </> : <div className="hidden flex-1 flex-col items-center justify-center p-8 text-center md:flex"><span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10 text-primary"><MessageCircle className="h-7 w-7"/></span><h3 className="mt-4 font-display text-2xl">{t("chat.nextTripStartsTalking")}</h3><p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{t("chat.selectFriendHint")}</p></div>}
      </div>
    </div>
  </section>;
}
