import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { ImagePlus, Send, Users, Trash2, MapPin, Loader2, CalendarDays, Plus, Camera, Grid2X2, MapPinned, X } from "lucide-react";
import SocialPostActions from "@/components/SocialPostActions";

async function normalizeImage(file) {
  if (!file) return null;
  if (!file.type?.startsWith("image/")) throw new Error("Selecciona un archivo de imagen.");
  const url = URL.createObjectURL(file);
  let bitmap;
  try {
    try {
      if (typeof createImageBitmap === "function") bitmap = await createImageBitmap(file);
    } catch {}
    if (!bitmap) bitmap = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("No se puede abrir esta imagen en el navegador. Prueba a exportarla como JPG o PNG."));
      img.src = url;
    });
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("El navegador no pudo procesar la imagen.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.84));
    if (!blob) throw new Error("No se pudo convertir la imagen.");
    if (blob.size > 8 * 1024 * 1024) throw new Error("La foto optimizada supera el límite de 8 MB.");
    return blob;
  } finally {
    if (bitmap && typeof bitmap.close === "function") bitmap.close();
    URL.revokeObjectURL(url);
  }
}

export default function Community() {
  const { user } = useAuth();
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
  const [composerOpen, setComposerOpen] = useState(false);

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
      toast({ title: "No se pudo cargar Comunidad", description: error.message || "Puede que falte aplicar la migración social de Supabase.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { loadFeed(); }, [loadFeed]);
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
      toast({ title: "La publicación está vacía", description: "Añade texto, una foto o ambas cosas.", variant: "destructive" });
      return;
    }
    setPosting(true);
    let uploadedPath = null;
    try {
      if (caption.trim().length > 2200) throw new Error("El texto no puede superar los 2200 caracteres.");
      if (file) {
        const blob = await normalizeImage(file);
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
      toast({ title: "Publicación compartida", description: "Solo tú y tus amigos aceptados podéis verla." });
      await loadFeed();
    } catch (error) {
      if (uploadedPath) await supabase.storage.from("social-posts").remove([uploadedPath]);
      toast({ title: "No se pudo publicar", description: error.message || "Comprueba la conexión y la configuración de Supabase.", variant: "destructive" });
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
      toast({ title: "Publicación eliminada" });
    } catch (error) {
      toast({ title: "No se pudo eliminar", description: error.message, variant: "destructive" });
    }
  };

  if (!supabase) return <div className="mx-auto max-w-3xl py-10"><h1 className="font-display text-3xl">Comunidad</h1><p className="mt-3 text-muted-foreground">Necesitas una sesión de Supabase para publicar y ver el contenido de tus amigos.</p></div>;
  
  const storyAuthors = [...new Map(posts.map((post) => [post.author_id, post])).values()];
  const scrollToComposer = () => setComposerOpen(true);

  return (
    <main className="mx-auto max-w-xl pb-28 pt-0 sm:pt-3">
      <header className="sticky top-0 z-20 -mx-4 mb-4 flex items-center justify-between border-b border-border/70 bg-background/95 px-4 py-3 backdrop-blur-md sm:static sm:mx-0 sm:rounded-2xl sm:border sm:bg-card sm:px-5">
        <Link to="/home" className="font-display text-2xl font-semibold tracking-tight">elsewhere<span className="text-primary">.</span></Link>
        <div className="flex items-center gap-2">
          <button type="button" onClick={scrollToComposer} aria-label="Crear publicación" className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-secondary"><Plus className="h-6 w-6" /></button>
          <Link to="/friends" aria-label="Amigos" className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-secondary"><Users className="h-5 w-5" /></Link>
        </div>
      </header>

      <section aria-label="Historias de la comunidad" className="mb-4 border-b border-border/70 bg-card px-3 py-4 sm:rounded-2xl sm:border">
        <div className="flex gap-4 overflow-x-auto pb-1">
          <button type="button" onClick={scrollToComposer} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
            <span className="relative flex h-[62px] w-[62px] items-center justify-center rounded-full border-2 border-dashed border-border bg-secondary/40"><Camera className="h-6 w-6 text-muted-foreground" /><span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground"><Plus className="h-3 w-3" /></span></span>
            <span className="max-w-full truncate text-[11px]">Tu momento</span>
          </button>
          {storyAuthors.map((post) => (
            <button key={post.author_id} type="button" onClick={() => document.getElementById(`post-${post.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
              <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-gradient-to-br from-amber-400 via-pink-500 to-fuchsia-600 p-[2.5px]"><span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-card bg-secondary">{post.avatar_url ? <img src={post.avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-semibold">{(post.author_name || "?").slice(0,1).toUpperCase()}</span>}</span></span>
              <span className="max-w-full truncate text-[11px]">{post.author_name || "Amigo"}</span>
            </button>
          ))}
          {!loading && storyAuthors.length === 0 && <p className="self-center px-2 text-xs text-muted-foreground">Cuando tus amigos publiquen, aparecerán aquí.</p>}
        </div>
      </section>

      {composerOpen && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !posting) setComposerOpen(false); }}>
        <form id="community-composer" onSubmit={publish} className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-border bg-background p-4 shadow-2xl sm:rounded-3xl sm:p-6">
          <div className="mb-5 flex items-center justify-between border-b border-border pb-4"><div><p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">Comunidad</p><h2 className="mt-1 font-display text-2xl">Nueva publicación</h2></div><button type="button" disabled={posting} onClick={() => setComposerOpen(false)} aria-label="Cerrar editor" className="rounded-full p-2 transition hover:bg-secondary disabled:opacity-50"><X className="h-5 w-5" /></button></div>
          <div className="mb-4 flex items-center gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary"><Camera className="h-5 w-5 text-muted-foreground" /></div><div><p className="text-sm font-semibold">Comparte tu viaje</p><p className="text-xs text-muted-foreground">Solo lo verán tú y tus amigos aceptados</p></div></div>
          <textarea id="community-caption" autoFocus value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} rows={4} placeholder="¿Qué recuerdo quieres compartir?" className="mb-3 w-full resize-y rounded-2xl border border-input bg-card px-4 py-3 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-ring" />
          {preview && <div className="relative mb-4 overflow-hidden rounded-2xl border border-border bg-secondary/20"><img src={preview} alt="Vista previa de la publicación" className="max-h-[45dvh] w-full object-contain" /><button type="button" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }} className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-background/95 px-3 py-2 text-xs shadow"><X className="h-3.5 w-3.5" />Quitar foto</button></div>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><div className="flex items-center gap-2"><button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm transition hover:bg-secondary"><ImagePlus className="h-4 w-4" />{file ? "Cambiar foto" : "Añadir foto"}</button><input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} /><span className="text-xs text-muted-foreground">{caption.length}/2200</span></div><button type="submit" disabled={posting || (!caption.trim() && !file)} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">{posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{posting ? "Publicando…" : "Compartir publicación"}</button></div>
        </form>
      </div>}

      <div className="mb-3 grid grid-cols-2 border-y border-border/70 bg-background">
        <button type="button" onClick={() => setFeedTab("posts")} className={`flex items-center justify-center gap-2 border-b-2 py-3 text-sm font-medium transition ${feedTab === "posts" ? "border-foreground text-foreground" : "border-transparent text-muted-foreground"}`}><Grid2X2 className="h-4 w-4" />Publicaciones</button>
        <button type="button" onClick={() => setFeedTab("trips")} className={`flex items-center justify-center gap-2 border-b-2 py-3 text-sm font-medium transition ${feedTab === "trips" ? "border-foreground text-foreground" : "border-transparent text-muted-foreground"}`}><MapPinned className="h-4 w-4" />Viajes</button>
      </div>

      {feedTab === "trips" ? (
        <section className="space-y-4">
          {sharedTrips.length === 0 ? <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center"><MapPinned className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-3 font-medium">Todavía no hay viajes compartidos</h2><p className="mt-1 text-sm text-muted-foreground">Cuando un amigo comparta un viaje contigo, lo encontrarás aquí.</p><Link to="/friends" className="mt-4 inline-flex rounded-full border border-border px-4 py-2 text-sm">Ver amigos</Link></div> : sharedTrips.map((entry) => {
            const trip = entry.trip_snapshot || {};
            return <article key={entry.id} className="overflow-hidden rounded-2xl border border-border bg-card">
              {trip.cover_image && <img src={trip.cover_image} alt="" className="aspect-[4/3] w-full object-cover" />}
              <div className="space-y-2 p-4"><p className="text-xs text-muted-foreground">{entry.owner_name} ha compartido un viaje</p><h3 className="font-display text-xl">{trip.name || "Viaje"}</h3><p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{trip.destination || "Destino"}</p>{(trip.start_date || trip.end_date) && <p className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{trip.start_date || "Fecha sin indicar"} – {trip.end_date || "Fecha sin indicar"}</p>}{trip.overview && <p className="text-sm leading-6">{trip.overview}</p>}</div>
            </article>;
          })}
        </section>
      ) : (
        <section className="space-y-5">
          {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : posts.length === 0 ? <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center"><Users className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-3 font-medium">Tu comunidad empieza aquí</h2><p className="mt-1 text-sm text-muted-foreground">Publica una foto o añade amigos para ver sus momentos de viaje.</p><Link to="/friends" className="mt-4 inline-flex rounded-full border border-border px-4 py-2 text-sm">Buscar amigos</Link></div> : posts.map((post) => <article id={`post-${post.id}`} key={post.id} className="overflow-hidden border-b border-border/70 bg-card pb-3 sm:rounded-2xl sm:border sm:pb-0">
            <div className="flex items-center gap-3 px-3 py-3 sm:px-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary ring-2 ring-pink-500 ring-offset-2 ring-offset-card">{post.avatar_url ? <img src={post.avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-semibold">{(post.author_name || "?").slice(0,1).toUpperCase()}</span>}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{post.author_name || "Viajero"}</p><p className="truncate text-[11px] text-muted-foreground">{new Date(post.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</p></div>
              {post.author_id === user.id && <button onClick={() => deletePost(post)} aria-label="Eliminar publicación" className="rounded-full p-2 text-muted-foreground transition hover:bg-secondary hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}
            </div>
            {post.imageUrl ? <img src={post.imageUrl} alt="Foto compartida" loading="lazy" className="max-h-[680px] w-full bg-secondary/20 object-cover" /> : <div className="bg-secondary/20 px-5 py-8 sm:px-7"><p className="whitespace-pre-wrap font-display text-xl leading-relaxed sm:text-2xl">{post.caption}</p></div>}
            {post.imageUrl && post.caption && <div className="px-4 pb-2 pt-3 sm:px-5"><p className="whitespace-pre-wrap text-sm leading-6"><span className="mr-2 font-semibold">{post.author_name || "Viajero"}</span>{post.caption}</p></div>}
            <SocialPostActions key={post.id} post={post} user={user} />
          </article>)}
        </section>
      )}
      <p className="px-2 pt-5 text-center text-[11px] leading-5 text-muted-foreground">Tu comunidad es privada: las publicaciones solo las ven tú y tus amigos aceptados.</p>
    </main>
  );
}
