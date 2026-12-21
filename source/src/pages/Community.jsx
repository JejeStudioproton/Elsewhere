import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useOutletContext } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { ImagePlus, Send, Users, Trash2, MapPin, Loader2, CalendarDays, Plus, Camera, Grid2X2, MapPinned, X, MessageCircle, RefreshCw, Search, ChevronLeft, ChevronRight } from "lucide-react";
import CommunityChat from "@/components/CommunityChat";
import SocialPostActions from "@/components/SocialPostActions";
import { useI18n } from "@/lib/I18nContext";

const friendPhoto = (friend) => friend?.avatar_url || friend?.photo_url || friend?.photo || friend?.avatar || friend?.profile_image || friend?.image || null;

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

function FeedMedia({ path, alt }) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [mediaUrl, setMediaUrl] = useState("");
  const isVideo = /\.(mp4|mov|webm)$/i.test(path || "");

  useEffect(() => {
    const target = containerRef.current;
    if (!target || !path || typeof IntersectionObserver === "undefined") {
      if (path) setShouldLoad(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting && entry.intersectionRatio >= 0.6);
      if (entry.isIntersecting) setShouldLoad(true);
    }, { threshold: [0, 0.6, 1] });
    observer.observe(target);
    return () => observer.disconnect();
  }, [path]);

  useEffect(() => {
    if (!shouldLoad || !path || mediaUrl) return undefined;
    let cancelled = false;
    supabase.storage.from("social-posts").createSignedUrl(path, 3600).then(({ data, error }) => {
      if (!cancelled) setMediaUrl(error ? "" : data?.signedUrl || "");
    }).catch(() => {
      if (!cancelled) setMediaUrl("");
    });
    return () => { cancelled = true; };
  }, [shouldLoad, path, mediaUrl]);

  useEffect(() => {
    if (!isVideo || !videoRef.current) return;
    const video = videoRef.current;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    if (visible && mediaUrl && !reducedMotion) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [isVideo, visible, mediaUrl]);

  return (
    <div ref={containerRef} className="absolute inset-0">
      {!mediaUrl ? (
        <div className="h-full w-full bg-gradient-to-br from-emerald-950 via-slate-900 to-fuchsia-950" aria-label={alt} />
      ) : isVideo ? (
        <video ref={videoRef} src={mediaUrl} aria-label={alt} muted loop playsInline controls preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <img src={mediaUrl} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      )}
    </div>
  );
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
  const [feedQuery, setFeedQuery] = useState("");
  const [mediaFilter, setMediaFilter] = useState("all");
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
  const [selectedProfile, setSelectedProfile] = useState(null);

  useEffect(() => {
    if (!selectedProfile) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setSelectedProfile(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedProfile]);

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
      // Sign private media only when each post approaches the viewport.
      // This avoids creating up to 100 signed URLs during the initial feed load.
      setPosts((feedResult.data || []).map((post) => ({ ...post, imageUrl: null })));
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
      if (caption.trim().length > 50000) throw new Error(t("community.captionTooLong"));
      if (file) {
        if (file.type?.startsWith("image/") && file.size > 25 * 1024 * 1024) {
          throw new Error(t("community.imageSourceTooLarge"));
        }
        if (file.type?.startsWith("video/")) {
          const videoExtensions = { "video/mp4": ".mp4", "video/quicktime": ".mov", "video/webm": ".webm" };
          const extension = videoExtensions[file.type];
          if (!extension) throw new Error(t("community.videoUnsupported"));
          if (file.size > 50 * 1024 * 1024) throw new Error(t("community.videoTooLarge"));
          uploadedPath = `${user.id}/${crypto.randomUUID()}${extension}`;
          const { error } = await supabase.storage.from("social-posts").upload(uploadedPath, file, {
            contentType: file.type, cacheControl: "3600", upsert: false,
          });
          if (error) throw error;
        } else {
          if (!file.type?.startsWith("image/")) throw new Error(t("community.imageOnly"));
          const blob = await normalizeImage(file, t);
          uploadedPath = `${user.id}/${crypto.randomUUID()}.jpg`;
          const { error } = await supabase.storage.from("social-posts").upload(uploadedPath, blob, {
            contentType: "image/jpeg", cacheControl: "3600", upsert: false,
          });
          if (error) throw error;
        }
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

  // Stories can be browsed in sequence without closing the viewer.
  const moveStory = (direction) => {
    if (!selectedStory) return;
    const storyItems = [
      { id: user.id, full_name: profileName, avatar_url: profilePhoto || user.user_metadata?.avatar_url || user.user_metadata?.picture || null, own: true, hasStatus: Boolean(myStatus), status_text: myStatus?.status_text || "", overlay_text: myStatus?.overlay_text || myStatus?.status_text || "", media_type: myStatus?.media_type || null, media_url: myStatus?.media_url || null },
      ...friends.map((friend) => {
        const status = friendStatuses.find((item) => item.user_id === friend.id);
        const active = Boolean(status && (!status.expires_at || new Date(status.expires_at) > new Date()));
        return { ...friend, status_text: status?.status_text || "", overlay_text: status?.overlay_text || status?.status_text || "", media_type: status?.media_type || null, media_url: status?.media_url || null, updated_at: status?.updated_at || null, hasStatus: active, own: false };
      }),
    ];
    const current = Math.max(0, storyItems.findIndex((item) => item.own === selectedStory.own && (item.own || item.id === selectedStory.id)));
    const next = Math.min(storyItems.length - 1, Math.max(0, current + direction));
    if (next !== current) {
      setSelectedStory(storyItems[next]);
      setEditingStatus(false);
      setStoryFile(null);
    }
  };
  const normalizedFeedQuery = feedQuery.trim().toLocaleLowerCase();
  const visiblePosts = posts.filter((post) => {
    const matchesQuery = !normalizedFeedQuery || [post.author_name, post.caption, post.destination, post.location_name]
      .some((value) => String(value || "").toLocaleLowerCase().includes(normalizedFeedQuery));
    const path = String(post.image_path || "");
    const isVideo = /\.(mp4|mov|webm)$/i.test(path);
    const matchesMedia = mediaFilter === "all"
      || (mediaFilter === "media" && Boolean(path))
      || (mediaFilter === "text" && !path);
    return matchesQuery && matchesMedia;
  });

  return (
    <main className={`community-page ${feedTab === "posts" ? "community-page-feed-active" : ""} mx-auto w-full max-w-none space-y-3 pb-24 pt-0 sm:pt-2`}>
      <header className="relative -mx-4 flex items-center justify-between border-b border-border/70 bg-background/95 px-4 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-[28px] sm:border sm:bg-card sm:px-6 sm:py-5 sm:shadow-sm">
        <div><p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">{t("community.tagline")}</p><Link to="/home" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{t("community.title")}<span className="text-primary">.</span></Link></div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => { loadFeed(); loadSocial(); }} disabled={loading} aria-label={t("community.refreshCommunity")} title={t("community.refreshCommunity")} className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-secondary disabled:opacity-50"><RefreshCw className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} /></button>
          <button type="button" onClick={scrollToComposer} aria-label={t("community.createPost")} className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-secondary"><Plus className="h-6 w-6" /></button>
          <Link to="/friends" aria-label={t("community.friends")} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-3 text-sm transition hover:bg-secondary"><Users className="h-4 w-4" /><span className="hidden sm:inline">{t("community.friends")}</span></Link>
        </div>
      </header>

      {createPortal(<div className="community-section-tabs grid grid-cols-3">
        <button type="button" onClick={() => setFeedTab("posts")} className={`community-section-tab ${feedTab === "posts" ? "is-active" : ""}`}><Grid2X2 className="h-4 w-4" />{t("community.posts")}</button>
        <button type="button" onClick={() => setFeedTab("trips")} className={`community-section-tab ${feedTab === "trips" ? "is-active" : ""}`}><MapPinned className="h-4 w-4" />{t("community.trips")}</button>
        <button type="button" onClick={() => setFeedTab("chat")} className={`community-section-tab ${feedTab === "chat" ? "is-active" : ""}`}><span className="flex -space-x-2">{friends.slice(0,3).map((friend) => <span key={friend.id} className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border-2 border-background bg-secondary text-[9px]">{friendPhoto(friend) ? <img src={friendPhoto(friend)} alt="" className="h-full w-full object-cover" /> : <span>{(friend.full_name || "?").slice(0,1).toUpperCase()}</span>}</span>)}{friends.length === 0 && <MessageCircle className="h-4 w-4" />}</span>{t("community.messages")}</button>
</div>, document.body)}
      <div className="community-tabs-flow-spacer" aria-hidden="true" />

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
            const hasActiveStory = Boolean(status && (!status.expires_at || new Date(status.expires_at) > new Date()));
            return <button key={friend.id} type="button" aria-label={friend.full_name || t("community.travelerFallback")} onClick={() => { setSelectedStory({ ...friend, status_text: status?.status_text || "", overlay_text: status?.overlay_text || status?.status_text || "", media_type: status?.media_type || null, media_url: status?.media_url || null, updated_at: status?.updated_at || null, hasStatus: hasActiveStory, own: false }); setEditingStatus(false); }} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
              <span className={`flex h-[62px] w-[62px] items-center justify-center rounded-full p-[2.5px] ${hasActiveStory ? "bg-gradient-to-br from-pink-500 via-rose-500 to-fuchsia-600" : "border border-border bg-secondary"}`}>
                <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-card bg-secondary">
                  {friendPhoto(friend) ? <img src={friendPhoto(friend)} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-semibold">{(friend.full_name || "?").slice(0,1).toUpperCase()}</span>}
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
          <button type="button" onClick={() => moveStory(-1)} disabled={selectedStory.own} aria-label="Historia anterior" className="absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white backdrop-blur transition hover:bg-black/65 disabled:opacity-20"><ChevronLeft className="h-5 w-5" /></button>
          <button type="button" onClick={() => moveStory(1)} disabled={!selectedStory.own && friends.findIndex((friend) => friend.id === selectedStory.id) >= friends.length - 1} aria-label="Historia siguiente" className="absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white backdrop-blur transition hover:bg-black/65 disabled:opacity-20"><ChevronRight className="h-5 w-5" /></button>
          <div className="relative z-10 flex h-full flex-col">
          <div className="mb-4 flex items-center gap-2"><span className="h-1 flex-1 rounded-full bg-white/80" /><span className="text-xs text-white/85">{selectedStory.own ? t("community.yourStatus") : selectedStory.full_name}</span></div>
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            {!((selectedStory.own ? myStatus?.media_url : selectedStory.media_url)) && !editingStatus && (selectedStory.own || selectedStory.hasStatus) && <p className="max-w-full whitespace-pre-wrap break-words rounded-2xl bg-gradient-to-br from-fuchsia-700 to-indigo-800 px-5 py-8 text-2xl font-semibold leading-relaxed shadow-xl">{(selectedStory.own ? myStatus?.overlay_text || myStatus?.status_text : selectedStory.overlay_text || selectedStory.status_text) || t("community.statusPrompt")}</p>}
          {!selectedStory.own && !selectedStory.hasStatus && <div className="flex flex-1 flex-col items-center justify-center text-center"><span className="mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-white/80 bg-white/10 text-3xl font-semibold">{selectedStory.avatar_url ? <img src={selectedStory.avatar_url} alt="" className="h-full w-full object-cover" /> : (selectedStory.full_name || "?").slice(0,1).toUpperCase()}</span><h2 className="text-xl font-semibold">{selectedStory.full_name}</h2><p className="mt-2 text-sm text-white/75">{t("community.noFriendStatuses")}</p></div>}
            {!editingStatus && (selectedStory.own ? myStatus?.media_url : selectedStory.media_url) && (selectedStory.own ? myStatus?.overlay_text || myStatus?.status_text : selectedStory.overlay_text || selectedStory.status_text) && <p className="max-w-full whitespace-pre-wrap break-words text-center text-2xl font-semibold leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">{selectedStory.own ? myStatus?.overlay_text || myStatus?.status_text : selectedStory.overlay_text || selectedStory.status_text}</p>}
          </div>
          {selectedStory.own && (editingStatus ? <form onSubmit={saveStatus} className="mt-4 space-y-3">
            <div className="space-y-3 rounded-2xl bg-white p-4 text-slate-900 shadow-xl"><label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-4 text-sm font-medium"><ImagePlus className="h-4 w-4" /> {t("community.addPhotoOrVideo")}<input ref={storyFileRef} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => setStoryFile(e.target.files?.[0] || null)} /></label>{storyPreview && <div className="overflow-hidden rounded-xl bg-black">{storyFile?.type.startsWith("video/") ? <video src={storyPreview} controls playsInline className="max-h-48 w-full object-contain" /> : <img src={storyPreview} alt="" className="max-h-48 w-full object-contain" />}</div>}<textarea autoFocus value={statusDraft} onChange={(e) => setStatusDraft(e.target.value)} maxLength={100} placeholder={t("community.storyMediaPlaceholder")} rows={2} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-pink-400" /><p className="text-xs text-slate-500">{t("community.storyExpiryNote")}</p></div>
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
          <textarea id="community-caption" autoFocus value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={50000} rows={4} placeholder={t("community.captionPlaceholder")} className="mb-3 w-full resize-y rounded-2xl border border-input bg-card px-4 py-3 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-ring" />
          {preview && <div className="relative mb-4 overflow-hidden rounded-2xl border border-border bg-secondary/20">{file?.type?.startsWith("video/") ? <video src={preview} controls muted playsInline className="max-h-[45dvh] w-full object-contain" /> : <img src={preview} alt={t("community.postPreview")} className="max-h-[45dvh] w-full object-contain" />}<button type="button" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }} className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-background/95 px-3 py-2 text-xs shadow"><X className="h-3.5 w-3.5" />{t("community.removeMedia")}</button></div>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><div className="flex items-center gap-2"><button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm transition hover:bg-secondary"><ImagePlus className="h-4 w-4" />{file ? t("community.changeMedia") : t("community.addMedia")}</button><input ref={fileRef} type="file" accept="image/*,video/mp4,video/quicktime,video/webm" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} /><span className="text-xs text-muted-foreground">{caption.length}/50000</span></div><button type="submit" disabled={posting || (!caption.trim() && !file)} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">{posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{posting ? t("community.publishing") : t("community.sharePost")}</button></div>
        </form>
      </div>}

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
                <div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary ring-1 ring-border">{entry.owner_id === user.id ? (profilePhoto ? <img src={profilePhoto} alt="" className="h-full w-full object-cover" /> : <span className="font-semibold">{profileName.slice(0,1).toUpperCase()}</span>) : (friendPhoto(friends.find((f) => f.id === entry.owner_id)) ? <img src={friendPhoto(friends.find((f) => f.id === entry.owner_id))} alt="" className="h-full w-full object-cover" /> : <span className="font-semibold">{(entry.owner_name || "?").slice(0,1).toUpperCase()}</span>)}</span><span className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">{t("community.tripSharedBy", { name: entry.owner_name })}</span><span className="block text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span></span></div>
                {(trip.start_date || trip.end_date) && <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4 shrink-0" />{trip.start_date || t("community.dateUnspecified")} – {trip.end_date || t("community.dateUnspecified")}</p>}
                {trip.overview && <p className="line-clamp-3 text-sm leading-6">{trip.overview}</p>}
                {entry.owner_id !== user.id && <button type="button" onClick={() => { setSelectedChatFriendId(entry.owner_id); setFeedTab("chat"); }} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"><MessageCircle className="h-4 w-4" />{t("community.messages")}</button>}
              </div>
            </article>
          })}
        </section>
      ) : (
        <section aria-label={t("community.posts")} className="space-y-4">
          {!loading && posts.length > 0 && <div className="community-feed-tools mx-auto flex w-full max-w-[720px] flex-col gap-3 rounded-2xl border border-border/70 bg-card/80 p-3 shadow-sm backdrop-blur sm:flex-row sm:items-center">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input type="search" value={feedQuery} onChange={(e) => setFeedQuery(e.target.value)} aria-label={t("community.feedSearchLabel")} placeholder={t("community.feedSearchPlaceholder")} className="min-w-0 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              {feedQuery && <button type="button" onClick={() => setFeedQuery("")} aria-label={t("community.clearSearch")} className="rounded-full p-1 text-muted-foreground hover:bg-secondary"><X className="h-4 w-4" /></button>}
            </label>
            <div className="flex gap-1 overflow-x-auto" role="group" aria-label={t("community.filterPosts")}>
              {[["all", t("community.filterAll")], ["media", t("community.filterMedia")], ["text", t("community.filterText")]].map(([value, label]) => <button key={value} type="button" aria-pressed={mediaFilter === value} onClick={() => setMediaFilter(value)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-medium transition ${mediaFilter === value ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>{label}</button>)}
            </div>
          </div>}
          <div className="community-instagram-feed community-fullscreen-feed">
          {loading ? <div className="flex min-h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : posts.length === 0 ? <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-12 text-center"><Users className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-3 font-medium">{t("community.emptyCommunity")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("community.emptyCommunityDesc")}</p><Link to="/friends" className="mt-4 inline-flex rounded-full border border-border px-4 py-2 text-sm">{t("community.findFriends")}</Link></div> : visiblePosts.length === 0 ? <div className="flex min-h-48 w-full max-w-[600px] flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-10 text-center"><Search className="h-7 w-7 text-muted-foreground" /><h2 className="mt-3 font-medium">{t("community.noSearchResults")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("community.noSearchResultsHint")}</p><button type="button" onClick={() => { setFeedQuery(""); setMediaFilter("all"); }} className="mt-4 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-secondary">{t("community.clearFilters")}</button></div> : visiblePosts.map((post) => (
            <article id={`post-${post.id}`} key={post.id} className="community-instagram-post community-fullscreen-post">
              <header className="community-fullscreen-post-header flex items-center gap-3 px-3 py-3 sm:px-4">
                <button type="button" onClick={() => setSelectedProfile(post)} aria-label={`Ver perfil de ${post.author_name || t("community.travelerFallback")}`} className="community-post-avatar flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary ring-offset-2 transition hover:ring-2 hover:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  {post.avatar_url ? <img src={post.avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-semibold">{(post.author_name || "?").slice(0,1).toUpperCase()}</span>}
                </button>
                <button type="button" onClick={() => setSelectedProfile(post)} className="min-w-0 flex-1 text-left" aria-label={`Ver publicaciones de ${post.author_name || t("community.travelerFallback")}`}>
                  <span className="block truncate text-sm font-semibold hover:underline">{post.author_name || t("community.travelerFallback")}</span>
                  <span className="block text-xs text-muted-foreground">{new Date(post.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span>
                </button>
                {post.author_id === user.id && <button type="button" onClick={() => deletePost(post)} aria-label={t("community.deletePost")} className="rounded-full p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"><Trash2 className="h-4 w-4" /></button>}
              </header>
              {post.image_path && <div className="community-instagram-media community-fullscreen-media relative w-full overflow-hidden bg-muted">
                <FeedMedia path={post.image_path} alt={t("community.sharedMedia")} />
              </div>}
              <SocialPostActions key={post.id} post={post} user={user} variant="immersive" />
            </article>
          ))}
          </div>
        </section>
      )}
      {selectedProfile && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedProfile(null); }}>
        <section role="dialog" aria-modal="true" aria-label={`Perfil de ${selectedProfile.author_name || t("community.travelerFallback")}`} className="w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
          <div className="flex items-start gap-4 p-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary ring-2 ring-primary/20">
              {selectedProfile.avatar_url ? <img src={selectedProfile.avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="font-display text-xl">{(selectedProfile.author_name || "?").slice(0,1).toUpperCase()}</span>}
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <h2 className="truncate font-display text-xl font-medium">{selectedProfile.author_name || t("community.travelerFallback")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{posts.filter((item) => item.author_id === selectedProfile.author_id).length} publicaciones visibles</p>
            </div>
            <button type="button" onClick={() => setSelectedProfile(null)} aria-label={t("common.close")} className="rounded-full p-2 text-muted-foreground transition hover:bg-secondary"><X className="h-4 w-4" /></button>
          </div>
          <div className="border-t border-border p-4">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Publicaciones recientes</p>
            <div className="grid grid-cols-3 gap-2">
              {posts.filter((item) => item.author_id === selectedProfile.author_id).slice(0,6).map((item) => <button key={item.id} type="button" onClick={() => { setSelectedProfile(null); document.getElementById(`post-${item.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="relative aspect-square overflow-hidden rounded-xl bg-secondary text-left transition hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Ir a publicación">
                {item.image_path ? <FeedMedia path={item.image_path} alt="" /> : <span className="flex h-full w-full items-center justify-center p-2 text-[10px] text-muted-foreground">{item.caption || "Publicación"}</span>}
              </button>)}
            </div>
            {posts.filter((item) => item.author_id === selectedProfile.author_id).length === 0 && <p className="text-sm text-muted-foreground">No hay publicaciones visibles en este feed.</p>}
          </div>
        </section>
      </div>}
      <p className="px-2 pt-5 text-center text-[11px] leading-5 text-muted-foreground">{t("community.privacyFooter")}</p>
    </main>
  );
}
