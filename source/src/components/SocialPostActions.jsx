import { useCallback, useEffect, useState } from "react";
import { Heart, MessageCircle, Send, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useToast } from "@/components/ui/use-toast";
import { useI18n } from "@/lib/I18nContext";

export default function SocialPostActions({ post, user, variant = "default" }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [likes, setLikes] = useState([]);
  const [comments, setComments] = useState([]);
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const liked = likes.some((like) => like.user_id === user?.id);

  const loadInteractions = useCallback(async () => {
    const { data, error } = await supabase.from("social_post_likes").select("user_id").eq("post_id", post.id);
    if (error) {
      toast({ title: t("social.likesLoadFailed"), description: error.message, variant: "destructive" });
      return;
    }
    setLikes(data || []);
  }, [post.id, toast]);

  const loadComments = useCallback(async () => {
    setLoadingComments(true);
    try {
      const { data, error } = await supabase.rpc("elsewhere_social_comments");
      if (error) throw error;
      const postComments = (data || []).filter((comment) => comment.post_id === post.id);
      const authorIds = [...new Set(postComments.map((comment) => comment.author_id).filter(Boolean))];
      let profilesById = {};
      if (authorIds.length) {
        const { data: profiles } = await supabase.from("profiles").select("id,avatar_url,full_name").in("id", authorIds);
        profilesById = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile]));
      }
      setComments(postComments.map((comment) => {
        const profile = profilesById[comment.author_id];
        return { ...comment, author_avatar_url: comment.author_avatar_url || comment.avatar_url || profile?.avatar_url || null, author_name: comment.author_name || profile?.full_name || "Viajero" };
      }));
    } catch (error) {
      toast({ title: t("social.commentsLoadFailed"), description: error.message, variant: "destructive" });
    } finally { setLoadingComments(false); }
  }, [post.id, toast]);

  useEffect(() => { loadInteractions(); }, [loadInteractions]);
  useEffect(() => { if (expanded) loadComments(); }, [expanded, loadComments]);

  const toggleLike = async () => {
    if (busy) return;
    setBusy(true);
    const previous = likes;
    setLikes(liked ? likes.filter((like) => like.user_id !== user.id) : [...likes, { user_id: user.id }]);
    try {
      const result = liked
        ? await supabase.from("social_post_likes").delete().eq("post_id", post.id).eq("user_id", user.id)
        : await supabase.from("social_post_likes").insert({ post_id: post.id, user_id: user.id });
      if (result.error) throw result.error;
    } catch (error) {
      setLikes(previous);
      toast({ title: t("social.likeUpdateFailed"), description: error.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const submitComment = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("social_post_comments").insert({ post_id: post.id, author_id: user.id, body });
      if (error) throw error;
      setDraft("");
      await loadComments();
    } catch (error) {
      toast({ title: t("social.commentPublishFailed"), description: error.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  return <div id={`post-${post.id}-actions`} className={"social-post-actions px-3 pt-2 sm:px-4 " + (variant === "immersive" ? "social-post-actions-immersive" : "")}>
    <div className="flex items-center gap-3 border-t border-border/50 pt-2">
      <button type="button" onClick={toggleLike} disabled={busy} aria-label={liked ? t("social.unlike") : t("social.like")} aria-pressed={liked} className={"group relative rounded-full p-2 transition duration-200 hover:scale-110 active:scale-90 disabled:opacity-50 " + (liked ? "text-rose-600 drop-shadow-[0_0_8px_rgba(244,63,94,0.28)]" : "text-foreground hover:text-rose-500")}><Heart className={"h-6 w-6 transition-transform duration-300 " + (liked ? "fill-current animate-[heart-pop_420ms_ease-out]" : "group-active:scale-125")} />{liked && <span className="pointer-events-none absolute inset-0 rounded-full bg-rose-500/10 animate-ping [animation-duration:700ms]" />}</button>
      <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={t("social.viewOrAddComments")} aria-expanded={expanded} className={"rounded-full p-2 transition duration-200 hover:scale-110 active:scale-90 " + (expanded ? "bg-primary/10 text-primary" : "text-foreground hover:bg-secondary hover:text-primary")}><MessageCircle className={"h-6 w-6 transition-transform duration-200 " + (expanded ? "scale-110" : "")} /></button>
      <span className="ml-auto text-xs text-muted-foreground">{new Date(post.created_at).toLocaleDateString()}</span>
    </div>
    <p className="mt-1 text-sm font-semibold">{likes.length} {likes.length === 1 ? t("social.likeSingular") : t("social.likePlural")}</p>
    {post.image_path && post.caption && <p className="mt-2 whitespace-pre-wrap text-sm leading-6"><span className="mr-2 font-semibold">{post.author_name || t("community.travelerFallback")}</span>{post.caption}</p>}
    {!post.image_path && post.caption && <p className="mt-2 whitespace-pre-wrap text-sm leading-6"><span className="mr-2 font-semibold">{post.author_name || t("community.travelerFallback")}</span>{post.caption}</p>}
    <button type="button" onClick={() => setExpanded((value) => !value)} className="mt-1 text-left text-sm text-muted-foreground">{expanded ? t("social.hideComments") : t("social.viewAndReply")}</button>
    {expanded && <div className="mt-3 border-t border-border/70 pt-3">
      <div className="social-comments-list mb-4 max-h-72 space-y-3 overflow-y-auto pr-1" aria-live="polite" aria-busy={loadingComments}>
        {loadingComments && <div className="flex justify-center py-2"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>}
        {!loadingComments && comments.map((comment) => <article key={comment.id} className="social-comment-item flex items-start gap-2.5 animate-in fade-in slide-in-from-bottom-1 duration-200">{comment.author_avatar_url ? <img src={comment.author_avatar_url} alt="" loading="lazy" className="social-comment-avatar h-9 w-9 shrink-0 rounded-full object-cover" /> : <span className="social-comment-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold">{(comment.author_name || "?").slice(0, 1).toUpperCase()}</span>}<div className="social-comment-bubble min-w-0 flex-1 rounded-2xl rounded-tl-md px-3.5 py-2.5"><p className="whitespace-pre-wrap break-words text-sm leading-6"><span className="mr-2 font-semibold">{comment.author_name || "Viajero"}</span>{comment.body}</p><time className="mt-1 block text-[10px] text-muted-foreground">{new Date(comment.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time></div></article>)}
        {!loadingComments && comments.length === 0 && <p className="text-xs text-muted-foreground">{t("social.noComments")}</p>}
      </div>
      <form onSubmit={submitComment} className="social-comment-composer flex items-center gap-2 rounded-full border border-border/70 bg-background p-1.5 pl-4 transition focus-within:border-primary/50"><input aria-label={t("social.commentPlaceholder")} value={draft} onChange={(event) => setDraft(event.target.value.slice(0, 1000))} maxLength={1000} placeholder={t("social.commentPlaceholder")} className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground" /><button type="submit" disabled={!draft.trim() || busy} aria-label={t("social.publishComment")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition hover:brightness-110 disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button></form>
    </div>}
  </div>;
}
