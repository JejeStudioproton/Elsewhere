import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { ImagePlus, Send, Users, Trash2, MapPin, Loader2, CalendarDays, Plus, Camera, Grid2X2, MapPinned, X, MessageCircle, LayoutGrid, Clapperboard, Bookmark, MoreHorizontal } from "lucide-react";
import CommunityChat from "@/components/CommunityChat";
import SocialPostActions from "@/components/SocialPostActions";
import { useI18n } from "@/lib/I18nContext";

async function normalizeImage(file, t) {
  if (!file) return null;
  if (!file.type?.startsWith("image/")) throw new Error(t("community.imageOnly"));
  const url = URL.createObjectURL(file);
  let bitmap;
  try {
    try {
      if (typeof createImageBitmap === "function") bitmap = await createImageBitmap(file);
    } catch {}
    if (!bitmap) bitmap = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(t("community.imageOpenFailed")));
      img.src = url;
    });
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(t("community.imageProcessFailed"));
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.84));
    if (!blob) throw new Error(t("community.imageConvertFailed"));
    if (blob.size > 8 * 1024 * 1024) throw new Error(t("community.imageTooLarge"));
    return blob;
  } finally {
    if (bitmap && typeof bitmap.close === "function") bitmap.close();
    URL.revokeObjectURL(url);
  }
}

export default function Community() {
  const { t } = useI18n();
  const outletContext = useOutletContext();
  const profilePhoto = outletContext?.preference?.photo || null;
  const { user } = useAuth();
  const profileName = outletContext?.preference?.name || user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split("@")[0] || t("community.travelerFallback");
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [posting, setPosting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState([]);
  const [sharedTrips, setSharedTrips] = useState([]);
  const [feedTab, setFeedTab] = useState("posts");
  const [postViewMode, setPostViewMode] = useState("instagram");
  const [composerOpen, setComposerOpen] = useState(false);
  const [friends, setFriends] = useState([]);
  const [friendStatuses, setFriendStatuses] = useState([]);
  const [myStatus, setMyStatus] = useState(null);
  const [statusDraft, setStatusDraft] = useState("");
  const [editingStatus, setEditingStatus] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [storyFile, setStoryFile] = useState(null);
  const [storyPreview, setStoryPreview] = useState("");
  const storyFileRef = useRef(null);
  const [selectedStory, setSelectedStory] = useState(null);
  const [selectedChatFriendId, setSelectedChatFriendId] = useState("");

  const loadFeed = useCallback(async () => {
    if (!supabase || !user?.id) { setLoading(false); return; }
    setLoading(true);
    try {
      const [feedResult, tripResult] = await Promise.all([
        supabase.rpc("elsewhere_social_feed"),
        supabase.rpc("elsewhere_shared_trip_feed"),
      ]);
      if (feedResult.error) throw feedResult.error;
      if (tripResult.error) throw tripResult.error;
      const hydratedPosts = await Promise.all((feedResult.data || []).map(async (post) => {
        let imageUrl = null;
        if (post.image_path) {
          const { data } = await supabase.storage.from("social-posts").createSignedUrl(post.image_path, 3600);
          imageUrl = data?.signedUrl || null;
        }
        return { ...post, imageUrl };
      }));
      setPosts(hydratedPosts);
      setSharedTrips(tripResult.data || []);
    } catch (error) {
      toast({ title: t("community.loadFailed"), description: error.message || t("community.migrationMissing"), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { loadFeed(); }, [loadFeed]);

  const loadSocial = useCallback(async () => {
    if (!supabase || !user?.id) return;
    try {
      const [friendsResult, statusesResult, ownResult] = await Promise.all([
        supabase.rpc("elsewhere_list_friends"),
        supabase.rpc("elsewhere_friend_statuses"),
        supabase.from("friend_statuses").select("user_id,status_text,updated_at,expires_at,media_path,media_type,overlay_text").eq("user_id", user.id).maybeSingle(),
      ]);
      if (friendsResult.error) throw friendsResult.error;
      if (statusesResult.error) throw statusesResult.error;
      const signedStatuses = await Promise.all((statusesResult.data || []).map(async (status) => {
        if (!status.media_path) return status;
        const { data } = await supabase.storage.from("friend-status-media").createSignedUrl(status.media_path, 3600);
        return { ...status, media_url: data?.signedUrl || null };
      }));
      setFriends(friendsResult.data || []);
      setFriendStatuses(signedStatuses);
      let own = ownResult.data && new Date(ownResult.data.expires_at) > new Date() ? ownResult.data : null;
      if (own?.media_path) { const { data } = await supabase.storage.from("friend-status-media").createSignedUrl(own.media_path, 3600); own = { ...own, media_url: data?.signedUrl || null }; }
      setMyStatus(own);
      setStatusDraft(own?.status_text || "");
    } catch (error) {
      toast({ title: t("community.socialLoadFailed"), description: error.message || t("community.socialConfigCheck"), variant: "destructive" });
    }
  }, [user?.id, toast]);

  useEffect(() => { loadSocial(); }, [loadSocial]);

  // Keep the social profile in sync with the photo/name saved in Elsewhere preferences.
  // This repairs old accounts whose friends still only see initials.
  useEffect(() => {
    if (!supabase || !user?.id) return;
    supabase.from("profiles").update({ full_name: profileName, avatar_url: profilePhoto || user.user_metadata?.avatar_url || user.user_metadata?.picture || null }).eq("id", user.id).then(({ error }) => {
      if (error) console.warn("Could not sync Elsewhere social profile:", error.message);
    });
  }, [user?.id, profileName, profilePhoto]);

  useEffect(() => {
    if (!storyFile) { setStoryPreview(""); return; }
    const url = URL.createObjectURL(storyFile);
    setStoryPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [storyFile]);

  const saveStatus = async (e) => {
    e.preventDefault();
    const text = statusDraft.trim();
    if ((!text && !storyFile) || text.length > 100 || !supabase || !user?.id) return;
    setSavingStatus(true);
    try {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
      let mediaPath = myStatus?.media_path || null;
      let mediaType = myStatus?.media_type || null;
      if (storyFile) {
        if (!storyFile.type?.startsWith("image/") && !storyFile.type?.startsWith("video/")) throw new Error("Selecciona una foto o un vídeo.");
        if (storyFile.size > 30 * 1024 * 1024) throw new Error("El archivo debe ocupar menos de 30 MB.");
        mediaPath = `${user.id}/${crypto.randomUUID()}-${storyFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        mediaType = storyFile.type.startsWith("video/") ? "video" : "image";
        const { error: uploadError } = await supabase.storage.from("friend-status-media").upload(mediaPath, storyFile, { contentType: storyFile.type, cacheControl: "3600", upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error } = await supabase.from("friend_statuses").upsert({
        user_id: user.id, status_text: text || " ", overlay_text: text, media_path: mediaPath, media_type: mediaType, updated_at: now.toISOString(), expires_at: expiresAt,
      }, { onConflict: "user_id" });
      if (error) throw error;
      setStoryFile(null); if (storyFileRef.current) storyFileRef.current.value = "";
      setMyStatus({ user_id: user.id, status_text: text || " ", overlay_text: text, media_path: mediaPath, media_type: mediaType, updated_at: now.toISOString(), expires_at: expiresAt, media_url: storyPreview || myStatus?.media_url || null });
      setEditingStatus(false);
      toast({ title: t("community.statusUpdated"), description: t("community.statusVisible24h") });
      await loadSocial();
    } catch (error) {
      toast({ title: t("community.statusUpdateFailed"), description: error.message || t("community.migrationCheck"), variant: "destructive" });
    } finally { setSavingStatus(false); }
  };

  const clearStatus = async () => {
    try {
      if (myStatus?.media_path) await supabase.storage.from("friend-status-media").remove([myStatus.media_path]);
      const { error } = await supabase.from("friend_statuses").delete().eq("user_id", user.id);
      if (error) throw error;
      setMyStatus(null);
      setStatusDraft("");
      setEditingStatus(false);
      toast({ title: t("community.statusDeleted") });
    } catch (error) {
      toast({ title: t("community.statusDeleteFailed"), description: error.message, variant: "destructive" });
    }
  };

  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const publish = async (e) => {
    e.preventDefault();
    if (!supabase || !user?.id) return;
    if (!caption.trim() && !file) {
      toast({ title: t("community.emptyPost"), description: t("community.addPostContent"), variant: "destructive" });
      return;
    }
    setPosting(true);
    let uploadedPath = null;
    try {
      if (caption.trim().length > 2200) throw new Error(t("community.captionTooLong"));
      if (file) {
        const blob = await normalizeImage(file, t);
        uploadedPath = `${user.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from("social-posts").upload(uploadedPath, blob, {
          contentType: "image/jpeg", cacheControl: "3600", upsert: false,
        });
        if (error) throw error;
      }
      const { error } = await supabase.from("social_posts").insert({
        author_id: user.id,
        caption: caption.trim(),
        image_path: uploadedPath,
      });
      if (error) throw error;
      setCaption("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      toast({ title: t("community.postShared"), description: t("community.postPrivacy") });
      await loadFeed();
    } catch (error) {
      if (uploadedPath) await supabase.storage.from("social-posts").remove([uploadedPath]);
      toast({ title: t("community.publishFailed"), description: error.message || t("community.supabaseCheck"), variant: "destructive" });
    } finally {
      setPosting(false);
    }
  };

  const deletePost = async (post) => {
    try {
      const { error } = await supabase.from("social_posts").delete().eq("id", post.id).eq("author_id", user.id);
      if (error) throw error;
      if (post.image_path) await supabase.storage.from("social-posts").remove([post.image_path]);
      setPosts((old) => old.filter((item) => item.id !== post.id));
      toast({ title: t("community.postDeleted") });
    } catch (error) {
      toast({ title: t("community.deleteFailed"), description: error.message, variant: "destructive" });
    }
  };

  if (!supabase) return <div className="mx-auto max-w-3xl py-10"><h1 className="font-display text-3xl">{t("community.title")}</h1><p className="mt-3 text-muted-foreground">{t("community.sessionRequired")}</p></div>;
  
  const scrollToComposer = () => setComposerOpen(true);

  return (
    <main className="mx-auto max-w-5xl space-y-5 pb-28 pt-0 sm:pt-4">
      <header className="sticky top-0 z-20 -mx-4 flex items-center justify-between border-b border-border/70 bg-background/95 px-4 py-3 backdrop-blur-xl sm:static sm:mx-0 sm:rounded-[28px] sm:border sm:bg-card sm:px-6 sm:py-5 sm:shadow-sm">
        <div><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">{t("community.tagline")}</p><Link to="/home" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{t("community.title")}<span className="text-primary">.</span></Link></div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={scrollToComposer} aria-label={t("community.createPost")} className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-secondary"><Plus className="h-6 w-6" /></button>
          <Link to="/friends" aria-label={t("community.friends")} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-3 text-sm transition hover:bg-secondary"><Users className="h-4 w-4" /><span className="hidden sm:inline">{t("community.friends")}</span></Link>
        </div>
      </header>


      <section aria-label={t("community.friends")} className="mb-4 bg-transparent px-0 py-2">
        <div className="flex gap-4 overflow-x-auto pb-1">
          <button type="button" onClick={() => { setSelectedStory({ id: user.id, full_name: user.user_metadata?.full_name || user.user_metadata?.name || t("community.yourStatus"), avatar_url: profilePhoto || user.user_metadata?.avatar_url || user.user_metadata?.picture || null, own: true }); setEditingStatus(false); }} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
            <span className="relative flex h-[62px] w-[62px] items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-600 p-[2.5px]">
              <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-background bg-secondary">
                {profilePhoto || user.user_metadata?.avatar_url || user.user_metadata?.picture ? <img src={profilePhoto || user.user_metadata?.avatar_url || user.user_metadata?.picture} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-semibold">{(user.user_metadata?.full_name || user.user_metadata?.name || user.email || "?").slice(0,1).toUpperCase()}</span>}
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground"><Plus className="h-3 w-3" /></span>
            </span>
            <span className="max-w-full truncate text-[11px]">{t("community.yourMoment")}</span>
          </button>
          {friends.map((friend) => {
            const status = friendStatuses.find((item) => item.user_id === friend.id);
            return <button key={friend.id} type="button" onClick={() => { setSelectedStory({ ...friend, status_text: status?.status_text || "", overlay_text: status?.overlay_text || status?.status_text || "", media_type: status?.media_type || null, media_url: status?.media_url || null, updated_at: status?.updated_at || null, hasStatus: Boolean(status), own: false }); setEditingStatus(false); }} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
              <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-600 p-[2.5px]">
                <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-card bg-secondary">
                  {friend.avatar_url ? <img src={friend.avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-semibold">{(friend.full_name || "?").slice(0,1).toUpperCase()}</span>}
                </span>
              </span>
              <span className="max-w-full truncate text-[11px]">{friend.full_name || t("community.travelerFallback")}</span>
            </button>;
          })}
          {!friends.length && <p className="self-center px-2 py-4 text-xs text-muted-foreground">{t("community.noStories")}</p>}
        </div>
      </section>

      {selectedStory && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) { setSelectedStory(null); setEditingStatus(false); } }}>
        <section role="dialog" aria-modal="true" aria-label={selectedStory.own ? t("community.yourStatus") : selectedStory.full_name} className="relative h-[min(82dvh,760px)] w-full max-w-[420px] overflow-hidden rounded-[28px] bg-black p-5 text-white shadow-2xl">
          <button type="button" onClick={() => { setSelectedStory(null); setEditingStatus(false); }} aria-label={t("common.close")} className="absolute right-3 top-3 z-30 rounded-full bg-black/45 p-2 text-white backdrop-blur"><X className="h-5 w-5" /></button>
          {(selectedStory.own ? myStatus?.media_url : selectedStory.media_url) && <div className="absolute inset-0 z-0">{(selectedStory.own ? myStatus?.media_type : selectedStory.media_type) === "video" ? <video src={selectedStory.own ? myStatus?.media_url : selectedStory.media_url} autoPlay controls playsInline className="h-full w-full object-cover" /> : <img src={selectedStory.own ? myStatus?.media_url : selectedStory.media_url} alt="" className="h-full w-full object-cover" />}<div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/65" /></div>}
          <div className="relative z-10 flex h-full flex-col">
          <div className="mb-4 flex items-center gap-2"><span className="h-1 flex-1 rounded-full bg-white/80" /><span className="text-xs text-white/85">{selectedStory.own ? t("community.yourStatus") : selectedStory.full_name}</span></div>
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            {!((selectedStory.own ? myStatus?.media_url : selectedStory.media_url)) && !editingStatus && (selectedStory.own || selectedStory.hasStatus) && <p className="max-w-full whitespace-pre-wrap break-words rounded-2xl bg-gradient-to-br from-fuchsia-700 to-indigo-800 px-5 py-8 text-2xl font-semibold leading-relaxed shadow-xl">{(selectedStory.own ? myStatus?.overlay_text || myStatus?.status_text : selectedStory.overlay_text || selectedStory.status_text) || t("community.statusPrompt")}</p>}
          {!selectedStory.own && !selectedStory.hasStatus && <div className="flex flex-1 flex-col items-center justify-center text-center"><span className="mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-white/80 bg-white/10 text-3xl font-semibold">{selectedStory.avatar_url ? <img src={selectedStory.avatar_url} alt="" className="h-full w-full object-cover" /> : (selectedStory.full_name || "?").slice(0,1).toUpperCase()}</span><h2 className="text-xl font-semibold">{selectedStory.full_name}</h2><p className="mt-2 text-sm text-white/75">{t("community.noFriendStatuses")}</p></div>}
            {!editingStatus && (selectedStory.own ? myStatus?.media_url : selectedStory.media_url) && (selectedStory.own ? myStatus?.overlay_text || myStatus?.status_text : selectedStory.overlay_text || selectedStory.status_text) && <p className="max-w-full whitespace-pre-wrap break-words text-center text-2xl font-semibold leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">{selectedStory.own ? myStatus?.overlay_text || myStatus?.status_text : selectedStory.overlay_text || selectedStory.status_text}</p>}
          </div>
          {selectedStory.own && (editingStatus ? <form onSubmit={saveStatus} className="mt-4 space-y-3">
            <div className="space-y-3 rounded-2xl bg-white p-4 text-slate-900 shadow-xl"><label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-4 text-sm font-medium"><ImagePlus className="h-4 w-4" /> Añadir foto o vídeo<input ref={storyFileRef} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => setStoryFile(e.target.files?.[0] || null)} /></label>{storyPreview && <div className="overflow-hidden rounded-xl bg-black">{storyFile?.type.startsWith("video/") ? <video src={storyPreview} controls playsInline className="max-h-48 w-full object-contain" /> : <img src={storyPreview} alt="" className="max-h-48 w-full object-contain" />}</div>}<textarea autoFocus value={statusDraft} onChange={(e) => setStatusDraft(e.target.value)} maxLength={100} placeholder="Texto sobre la foto o el vídeo…" rows={2} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-pink-400" /><p className="text-xs text-slate-500">La historia desaparecerá en 24 horas. Máximo 30 MB.</p></div>
            <p className="text-right text-xs text-muted-foreground">{t("community.statusLength", { count: statusDraft.length })}</p>
            <div className="flex gap-2"><button type="button" onClick={() => setEditingStatus(false)} className="flex-1 rounded-full border border-border px-4 py-2.5 text-sm">{t("common.cancel")}</button><button type="submit" disabled={(!statusDraft.trim() && !storyFile) || savingStatus} className="flex-1 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">{savingStatus ? t("common.saving") : t("common.save")}</button></div>
          </form> : <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => { setStatusDraft(myStatus?.overlay_text || myStatus?.status_text || ""); setStoryFile(null); setEditingStatus(true); }} className="rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground">{myStatus ? t("community.changeStatus") : t("community.createStatus")}</button>
            {myStatus && <button type="button" onClick={clearStatus} className="rounded-full border border-border px-4 py-2.5 text-sm">{t("common.delete")}</button>}
          </div>)}
          <p className="relative z-10 mt-4 text-center text-xs text-white/75">{t("community.statusVisibleHint")}</p>
          </div>
        </section>
      </div>}

      {composerOpen && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !posting) setComposerOpen(false); }}>
        <form id="community-composer" onSubmit={publish} className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-border bg-background p-4 shadow-2xl sm:rounded-3xl sm:p-6">
          <div className="mb-5 flex items-center justify-between border-b border-border pb-4"><div><p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">{t("community.title")}</p><h2 className="mt-1 font-display text-2xl">{t("community.newPost")}</h2></div><button type="button" disabled={posting} onClick={() => setComposerOpen(false)} aria-label={t("common.close")} className="rounded-full p-2 transition hover:bg-secondary disabled:opacity-50"><X className="h-5 w-5" /></button></div>
          <div className="mb-4 flex items-center gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary"><Camera className="h-5 w-5 text-muted-foreground" /></div><div><p className="text-sm font-semibold">{t("community.shareYourTrip")}</p><p className="text-xs text-muted-foreground">{t("community.postPrivacy")}</p></div></div>
          <textarea id="community-caption" autoFocus value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} rows={4} placeholder={t("community.captionPlaceholder")} className="mb-3 w-full resize-y rounded-2xl border border-input bg-card px-4 py-3 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-ring" />
          {preview && <div className="relative mb-4 overflow-hidden rounded-2xl border border-border bg-secondary/20"><img src={preview} alt={t("community.postPreview")} className="max-h-[45dvh] w-full object-contain" /><button type="button" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }} className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-background/95 px-3 py-2 text-xs shadow"><X className="h-3.5 w-3.5" />{t("community.removePhoto")}</button></div>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><div className="flex items-center gap-2"><button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm transition hover:bg-secondary"><ImagePlus className="h-4 w-4" />{file ? t("community.changePhoto") : t("community.addPhoto")}</button><input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} /><span className="text-xs text-muted-foreground">{caption.length}/2200</span></div><button type="submit" disabled={posting || (!caption.trim() && !file)} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">{posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{posting ? t("community.publishing") : t("community.sharePost")}</button></div>
        </form>
      </div>}

      <div className="grid grid-cols-3 rounded-2xl border border-border/70 bg-card p-1.5 shadow-sm">
        <button type="button" onClick={() => setFeedTab("posts")} className={feedTab === "posts" ? "flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-medium text-primary-foreground shadow-sm" : "flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-medium text-muted-foreground hover:bg-secondary/40"}><Grid2X2 className="h-4 w-4" />{t("community.posts")}</button>
        <button type="button" onClick={() => setFeedTab("trips")} className={feedTab === "trips" ? "flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-medium text-primary-foreground shadow-sm" : "flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-medium text-muted-foreground hover:bg-secondary/40"}><MapPinned className="h-4 w-4" />{t("community.trips")}</button>
        <button type="button" onClick={() => setFeedTab("chat")} className={feedTab === "chat" ? "flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-medium text-primary-foreground shadow-sm" : "flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-medium text-muted-foreground hover:bg-secondary/40"}><MessageCircle className="h-4 w-4" />{t("community.messages")}</button>
      </div>

      {feedTab === "chat" ? <CommunityChat friends={friends} statuses={friendStatuses} initialFriendId={selectedChatFriendId} /> : feedTab === "trips" ? (

        <section className="space-y-4">
          {sharedTrips.length === 0 ? <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center"><MapPinned className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-3 font-medium">{t("community.noSharedTrips")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("community.sharedTripsHint")}</p><Link to="/friends" className="mt-4 inline-flex rounded-full border border-border px-4 py-2 text-sm">{t("community.viewFriends")}</Link></div> : sharedTrips.map((entry) => {
            const trip = entry.trip_snapshot || {};
            return <article key={entry.id} className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm transition hover:shadow-md">
              <div className="relative">
                {trip.cover_image ? <img src={trip.cover_image} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" /> : <div className="flex aspect-[16/9] items-center justify-center bg-gradient-to-br from-primary/20 via-secondary to-card"><MapPinned className="h-10 w-10 text-primary/70" /></div>}
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/10" />
                <span className="absolute bottom-4 left-4 right-4 text-white"><span className="mb-1 flex items-center gap-2 text-xs font-medium text-white/85"><MapPin className="h-3.5 w-3.5" />{trip.destination || t("community.destinationFallback")}</span><span className="block font-display text-2xl font-semibold leading-tight">{trip.name || t("community.tripFallback")}</span></span>
              </div>
              <div className="space-y-3 p-4 sm:p-5">
                <div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary ring-1 ring-border">{entry.owner_id === user.id ? (profilePhoto ? <img src={profilePhoto} alt="" className="h-full w-full object-cover" /> : <span className="font-semibold">{profileName.slice(0,1).toUpperCase()}</span>) : (friends.find((f) => f.id === entry.owner_id)?.avatar_url ? <img src={friends.find((f) => f.id === entry.owner_id).avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="font-semibold">{(entry.owner_name || "?").slice(0,1).toUpperCase()}</span>)}</span><span className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">{t("community.tripSharedBy", { name: entry.owner_name })}</span><span className="block text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span></span></div>
                {(trip.start_date || trip.end_date) && <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4 shrink-0" />{trip.start_date || t("community.dateUnspecified")} – {trip.end_date || t("community.dateUnspecified")}</p>}
                {trip.overview && <p className="line-clamp-3 text-sm leading-6">{trip.overview}</p>}
                {entry.owner_id !== user.id && <button type="button" onClick={() => { setSelectedChatFriendId(entry.owner_id); setFeedTab("chat"); }} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"><MessageCircle className="h-4 w-4" />{t("community.messages")}</button>}
              </div>
            </article>
          })}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="sticky top-0 z-20 flex items-center justify-between rounded-2xl border border-border/70 bg-background/90 p-1.5 shadow-sm backdrop-blur-xl">
            <div className="pl-2"><p className="text-sm font-semibold">{t("community.posts")}</p><p className="text-[11px] text-muted-foreground">{postViewMode === "instagram" ? t("community.instagramStyle") : t("community.tiktokStyle")}</p></div>
            <div className="flex rounded-xl bg-secondary/70 p-1" role="group" aria-label={t("community.postViewMode")}>
              <button type="button" onClick={() => setPostViewMode("instagram")} aria-pressed={postViewMode === "instagram"} className={"flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition " + (postViewMode === "instagram" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}><LayoutGrid className="h-4 w-4" />Instagram</button>
              <button type="button" onClick={() => setPostViewMode("tiktok")} aria-pressed={postViewMode === "tiktok"} className={"flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition " + (postViewMode === "tiktok" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}><Clapperboard className="h-4 w-4" />TikTok</button>
            </div>
          </div>
          {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : posts.length === 0 ? <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center"><Users className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-3 font-medium">{t("community.emptyCommunity")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("community.emptyCommunityDesc")}</p><Link to="/friends" className="mt-4 inline-flex rounded-full border border-border px-4 py-2 text-sm">{t("community.findFriends")}</Link></div> : posts.map((post) => postViewMode === "tiktok" ? (
            <article id={`post-${post.id}`} key={post.id} className="community-reel relative mx-auto min-h-[min(74dvh,760px)] w-full max-w-[540px] overflow-hidden rounded-[28px] bg-slate-950 text-white shadow-xl ring-1 ring-black/10">
              {post.imageUrl ? <img src={post.imageUrl} alt={t("community.sharedPhoto")} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 hover:scale-[1.025]" /> : <div className="absolute inset-0 bg-gradient-to-br from-emerald-950 via-slate-900 to-fuchsia-950"><p className="absolute inset-x-7 top-1/2 -translate-y-1/2 whitespace-pre-wrap text-2xl font-semibold leading-relaxed sm:text-3xl">{post.caption}</p></div>}
              <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/85" />
              <div className="absolute left-4 right-16 top-4 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/80 bg-white/15">{post.avatar_url ? <img src={post.avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-semibold">{(post.author_name || "?").slice(0,1).toUpperCase()}</span>}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold drop-shadow">{post.author_name || t("community.travelerFallback")}</span><span className="block text-[11px] text-white/75">{new Date(post.created_at).toLocaleDateString()}</span></span>
                {post.author_id === user.id && <button onClick={() => deletePost(post)} aria-label={t("community.deletePost")} className="rounded-full bg-black/30 p-2 backdrop-blur"><Trash2 className="h-4 w-4" /></button>}
              </div>
              <div className="absolute bottom-5 left-4 right-[72px]">
                {post.imageUrl && post.caption && <p className="line-clamp-5 whitespace-pre-wrap text-sm leading-6 drop-shadow-md"><span className="mr-1.5 font-bold">{post.author_name || t("community.travelerFallback")}</span>{post.caption}</p>}
                <p className="mt-2 text-[10px] font-medium uppercase tracking-[0.18em] text-white/70">{t("community.discoverFeed")}</p>
              </div>
              <div className="absolute bottom-4 right-3 top-1/2 flex -translate-y-1/2 flex-col items-center justify-end gap-5 pb-2">
                <span className="text-[10px] text-white/75"><Bookmark className="mx-auto mb-1 h-5 w-5" />{t("community.saveForLater")}</span>
                <span className="text-[10px] text-white/75"><MoreHorizontal className="mx-auto mb-1 h-5 w-5" />{t("community.post")}</span>
              </div>
              <div className="absolute inset-x-0 bottom-0 translate-y-full bg-card text-foreground"><SocialPostActions key={post.id} post={post} user={user} variant="immersive" /></div>
              <div className="absolute bottom-4 right-3"><button type="button" onClick={() => document.getElementById(`post-${post.id}-actions`)?.scrollIntoView({ behavior: "smooth", block: "center" })} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25" aria-label={t("social.viewOrAddComments")}><MessageCircle className="h-5 w-5" /></button></div>
              <div id={`post-${post.id}-actions`} className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/50 to-transparent p-2"><SocialPostActions key={`${post.id}-reel`} post={post} user={user} variant="immersive" /></div>
            </article>
          ) : <article id={`post-${post.id}`} key={post.id} className="community-instagram-card mx-auto w-full max-w-[620px] overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-shadow duration-300 hover:shadow-md">
            <div className="flex items-center gap-3 px-3 py-3 sm:px-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary ring-2 ring-pink-500 ring-offset-2 ring-offset-card">{post.avatar_url ? <img src={post.avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-semibold">{(post.author_name || "?").slice(0,1).toUpperCase()}</span>}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{post.author_name || t("community.travelerFallback")}</p><p className="truncate text-[11px] text-muted-foreground">{new Date(post.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</p></div>
              {post.author_id === user.id && <button onClick={() => deletePost(post)} aria-label={t("community.deletePost")} className="rounded-full p-2 text-muted-foreground transition hover:bg-secondary hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}
            </div>
            {post.imageUrl ? <img src={post.imageUrl} alt={t("community.sharedPhoto")} loading="lazy" className="max-h-[760px] w-full bg-secondary/20 object-cover" /> : <div className="bg-gradient-to-br from-primary/10 via-secondary/30 to-card px-5 py-10 sm:px-7"><p className="whitespace-pre-wrap font-display text-xl leading-relaxed sm:text-2xl">{post.caption}</p></div>}
            {post.imageUrl && post.caption && <div className="px-4 pb-2 pt-3 sm:px-5"><p className="whitespace-pre-wrap text-sm leading-6"><span className="mr-2 font-semibold">{post.author_name || t("community.travelerFallback")}</span>{post.caption}</p></div>}
            <SocialPostActions key={post.id} post={post} user={user} />
          </article>)}
        </section>
      )}
      <p className="px-2 pt-5 text-center text-[11px] leading-5 text-muted-foreground">{t("community.privacyFooter")}</p>
    </main>
  );
}
