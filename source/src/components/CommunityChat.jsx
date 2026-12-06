import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { MessageCircle, Send, ArrowLeft, Loader2, Search, UserRound } from "lucide-react";

const initials = (name = "?") => name.trim().slice(0, 1).toUpperCase();

export default function CommunityChat({ friends = [], statuses = [] }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeFriend, setActiveFriend] = useState(null);
  const [chatId, setChatId] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);

  const visibleFriends = useMemo(() => friends.filter((f) => (f.full_name || "").toLowerCase().includes(search.toLowerCase())), [friends, search]);
  const loadMessages = useCallback(async (id) => {
    if (!id || !supabase) return;
    const { data, error } = await supabase.from("friend_chat_messages").select("id,chat_id,sender_id,body,created_at").eq("chat_id", id).order("created_at", { ascending: true }).limit(300);
    if (error) { toast({ title: "No se pudieron cargar los mensajes", description: error.message, variant: "destructive" }); return; }
    setMessages(data || []);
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
    openChat().catch((error) => toast({ title: "No se pudo abrir el chat", description: error.message || "Comprueba la conexión.", variant: "destructive" })).finally(() => { if (!cancelled) setLoadingMessages(false); });
    return () => { cancelled = true; };
  }, [activeFriend?.id, user?.id, loadMessages, toast]);

  useEffect(() => {
    if (!chatId || !supabase) return;
    const channel = supabase.channel(`friend-chat-${chatId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "friend_chat_messages", filter: `chat_id=eq.${chatId}` }, (payload) => {
        setMessages((old) => old.some((m) => m.id === payload.new.id) ? old : [...old, payload.new].sort((a,b) => new Date(a.created_at)-new Date(b.created_at)));
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [chatId]);

  const sendMessage = async (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !chatId || sending || body.length > 2000) return;
    setSending(true);
    try {
      const { data, error } = await supabase.from("friend_chat_messages").insert({ chat_id: chatId, sender_id: user.id, body }).select("id,chat_id,sender_id,body,created_at").single();
      if (error) throw error;
      setMessages((old) => old.some((m) => m.id === data.id) ? old : [...old, data]);
      setDraft("");
    } catch (error) {
      toast({ title: "No se pudo enviar el mensaje", description: error.message || "Comprueba la conexión y la migración de chat.", variant: "destructive" });
    } finally { setSending(false); }
  };

  return <section className="overflow-hidden rounded-[28px] border border-border/80 bg-card shadow-sm">
    <div className="grid min-h-[480px] md:grid-cols-[minmax(190px,0.72fr)_minmax(0,1.5fr)]">
      <aside className={`border-b border-border/70 md:border-b-0 md:border-r ${activeFriend ? "hidden md:block" : ""}`}>
        <div className="border-b border-border/70 p-4"><div className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-primary"/><h3 className="font-semibold">Mensajes</h3></div><p className="mt-1 text-xs text-muted-foreground">Chats privados con tus amigos</p><div className="relative mt-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Buscar amigo" className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring"/></div></div>
        <div className="max-h-[390px] overflow-y-auto p-2">
          {visibleFriends.length ? visibleFriends.map((friend) => {
            const status = statuses.find((s) => s.user_id === friend.id);
            return <button key={friend.id} onClick={() => setActiveFriend(friend)} className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${activeFriend?.id === friend.id ? "bg-primary/10" : "hover:bg-secondary/40"}`}>
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-sm font-semibold">{friend.avatar_url ? <img src={friend.avatar_url} alt="" className="h-full w-full object-cover"/> : initials(friend.full_name)}<span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-card bg-emerald-500"/></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{friend.full_name}</span><span className="block truncate text-xs text-muted-foreground">{status?.status_text || "Conectad con tu viaje"}</span></span>
            </button>;
          }) : <p className="px-3 py-8 text-center text-sm text-muted-foreground">Añade amigos para empezar a chatear.</p>}
        </div>
      </aside>
      <div className={`flex min-h-[480px] flex-col ${activeFriend ? "" : "hidden md:flex"}`}>
        {activeFriend ? <>
          <header className="flex items-center gap-3 border-b border-border/70 p-4"><button className="rounded-full p-2 hover:bg-secondary md:hidden" onClick={()=>setActiveFriend(null)} aria-label="Volver a la lista"><ArrowLeft className="h-4 w-4"/></button><span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-secondary">{activeFriend.avatar_url ? <img src={activeFriend.avatar_url} alt="" className="h-full w-full object-cover"/> : initials(activeFriend.full_name)}</span><div className="min-w-0 flex-1"><h3 className="truncate font-semibold">{activeFriend.full_name}</h3><p className="text-xs text-muted-foreground">{statuses.find((s)=>s.user_id===activeFriend.id)?.status_text || "Amigos en Elsewhere"}</p></div></header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-background/50 p-4">
            {loadingMessages ? <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin"/></div> : messages.length ? messages.map((message)=><div key={message.id} className={`flex ${message.sender_id===user.id ? "justify-end" : "justify-start"}`}><div className={`max-w-[84%] rounded-2xl px-4 py-2.5 text-sm leading-6 ${message.sender_id===user.id ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-border bg-card"}`}><p className="whitespace-pre-wrap break-words">{message.body}</p><p className={`mt-1 text-right text-[10px] ${message.sender_id===user.id ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{new Date(message.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</p></div></div>) : <div className="flex h-full flex-col items-center justify-center py-16 text-center"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MessageCircle className="h-6 w-6"/></span><h4 className="mt-4 font-semibold">Empieza la conversación</h4><p className="mt-1 max-w-xs text-sm text-muted-foreground">Un mensaje puede ser el comienzo del próximo viaje.</p></div>}
          </div>
          <form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-border/70 bg-card p-3"><textarea value={draft} onChange={(e)=>setDraft(e.target.value)} maxLength={2000} rows={1} placeholder="Escribe un mensaje…" className="max-h-28 min-h-11 flex-1 resize-y rounded-2xl border border-input bg-background px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ring"/><button disabled={!draft.trim()||sending} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40" aria-label="Enviar mensaje">{sending?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}</button></form>
        </> : <div className="hidden flex-1 flex-col items-center justify-center p-8 text-center md:flex"><span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10 text-primary"><MessageCircle className="h-7 w-7"/></span><h3 className="mt-4 font-display text-2xl">Tu próximo viaje empieza hablando</h3><p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Selecciona a un amigo para enviar mensajes privados en tiempo real.</p></div>}
      </div>
    </div>
  </section>;
}
