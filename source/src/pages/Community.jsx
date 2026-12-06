import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { ImagePlus, Send, Users, Trash2, MapPin, Loader2, CalendarDays, Compass, Sparkles } from "lucide-react";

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

  return (
    <main className="mx-auto max-w-3xl space-y-6 pb-8 pt-2">
      <header className="relative overflow-hidden rounded-[2rem] border border-border bg-card p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-primary/10 blur-2xl" />
        <div className="relative flex items-start justify-between gap-4">
          <div className="max-w-xl"><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-1.5 text-xs text-muted-foreground"><Sparkles className="h-3.5 w-3.5" />Tu círculo de viaje</div><h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">Comunidad<span className="text-primary">.</span></h1><p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">Momentos, lugares y recuerdos compartidos con las personas con las que viajas.</p></div>
          <Link to="/friends" className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-2 text-sm transition hover:bg-secondary/40 sm:px-4"><Users className="h-4 w-4" /><span className="hidden sm:inline">Amigos</span><span className="sm:hidden">Ver</span></Link>
        </div>
        <div className="relative mt-6 flex flex-wrap gap-2 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/40 px-3 py-2"><Compass className="h-3.5 w-3.5" />Historias de viaje</span><span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/40 px-3 py-2"><Users className="h-3.5 w-3.5" />Solo amistades aceptadas</span></div>
      </header>

      <form onSubmit={publish} className="space-y-4 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10"><ImagePlus className="h-5 w-5 text-primary" /></div><div><h2 className="font-display text-xl font-medium">Comparte un momento</h2><p className="text-xs text-muted-foreground">Visible para ti y tus amigos aceptados</p></div></div>
        <textarea value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} rows={3} placeholder="¿Qué momento de tu viaje quieres compartir?" className="w-full resize-y rounded-2xl border border-input bg-background p-4 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-ring" />
        {preview && <div className="relative overflow-hidden rounded-2xl bg-secondary/20"><img src={preview} alt="Vista previa de la publicación" className="max-h-[420px] w-full object-contain" /><button type="button" onClick={() => setFile(null)} className="absolute right-3 top-3 rounded-full bg-background/90 px-3 py-1.5 text-xs">Quitar foto</button></div>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm hover:bg-secondary/30"><ImagePlus className="h-4 w-4" />Añadir foto</button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            <span className="text-xs text-muted-foreground">{caption.length}/2200</span>
          </div>
          <button type="submit" disabled={posting || (!caption.trim() && !file)} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">{posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Publicar</button>
        </div>
      </form>

      {sharedTrips.length > 0 && <section className="space-y-3"><h2 className="font-display text-xl">Viajes compartidos</h2>{sharedTrips.map((entry) => {
        const trip = entry.trip_snapshot || {};
        return <article key={entry.id} className="overflow-hidden rounded-2xl border border-border bg-card">
          {trip.cover_image && <img src={trip.cover_image} alt="" className="max-h-56 w-full object-cover" />}
          <div className="space-y-2 p-4"><p className="text-xs text-muted-foreground">{entry.owner_name} ha compartido un viaje</p><h3 className="font-medium">{trip.name || "Viaje"}</h3><p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{trip.destination || "Destino"}</p>
          {(trip.start_date || trip.end_date) && <p className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{trip.start_date || "Fecha sin indicar"} – {trip.end_date || "Fecha sin indicar"}</p>}
          {trip.overview && <p className="text-sm">{trip.overview}</p>}</div>
        </article>;
      })}</section>}

      <section className="space-y-4">
        <div className="flex items-center justify-between"><h2 className="font-display text-2xl">Últimos momentos</h2><span className="text-xs text-muted-foreground">{posts.length} recientes</span></div>
        {loading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : posts.length === 0 ? <div className="rounded-3xl border border-dashed border-border p-8 text-center"><Users className="mx-auto h-8 w-8 text-muted-foreground" /><h3 className="mt-3 font-medium">Tu comunidad empieza aquí</h3><p className="mt-1 text-sm text-muted-foreground">Publica una foto o añade amigos desde Perfil para ver sus momentos de viaje.</p><Link to="/profile" className="mt-4 inline-flex rounded-full border border-border px-4 py-2 text-sm hover:bg-secondary/30">Buscar amigos</Link></div> : posts.map((post) => <article key={post.id} className="overflow-hidden rounded-3xl border border-border bg-card">
          <div className="flex items-center gap-3 p-4">
            {post.avatar_url ? <img src={post.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-sm font-medium">{(post.author_name || "?").slice(0,1).toUpperCase()}</div>}
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{post.author_name}</p><p className="text-xs text-muted-foreground">{new Date(post.created_at).toLocaleString()}</p></div>
            {post.author_id === user.id && <button onClick={() => deletePost(post)} aria-label="Eliminar publicación" className="rounded-full p-2 text-muted-foreground hover:bg-secondary hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}
          </div>
          {post.imageUrl && <img src={post.imageUrl} alt="Foto compartida" className="max-h-[620px] w-full bg-secondary/10 object-contain" />}
          {post.caption && <p className="whitespace-pre-wrap px-5 py-4 text-sm leading-7">{post.caption}</p>}
        </article>)}
      </section>
      <p className="text-xs text-muted-foreground">Las publicaciones y las fotos están limitadas a tu cuenta y a las amistades aceptadas. Los viajes compartidos muestran solo un resumen, no las reservas ni los datos privados.</p>
    </main>
  );
}
