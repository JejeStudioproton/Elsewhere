import { useCallback, useEffect, useMemo, useState } from "react";
import { Star, Send, Pencil, Trash2, MessageSquareText, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";

const formatDate = (value, locale) => {
  if (!value) return "";
  try { return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(value)); }
  catch { return value; }
};

function RatingStars({ value, onChange, label }) {
  return (
    <div className="flex items-center gap-1" role={onChange ? "radiogroup" : "img"} aria-label={label || `${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button key={star} type="button" disabled={!onChange} onClick={() => onChange?.(star)}
          aria-label={`${star} de 5 estrellas`} aria-checked={value === star} role={onChange ? "radio" : undefined}
          className={`rounded-md p-0.5 transition ${onChange ? "cursor-pointer hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" : "cursor-default"}`}
        ><Star className={`h-5 w-5 ${star <= value ? "fill-amber-400 text-amber-500" : "text-muted-foreground/30"}`} /></button>
      ))}
    </div>
  );
}

export default function PlaceReviews({ place }) {
  const { user } = useAuth();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [editing, setEditing] = useState(false);
  const [sort, setSort] = useState("recent");

  const ownReview = reviews.find((review) => review.user_id === user?.id);
  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0;
  const distribution = useMemo(() => [5, 4, 3, 2, 1].map((score) => ({ score, count: reviews.filter((review) => review.rating === score).length })), [reviews]);
  const locale = typeof navigator !== "undefined" && navigator.language ? navigator.language : "es-ES";
  const sortedReviews = useMemo(() => [...reviews].sort((a, b) => sort === "helpful" ? b.rating - a.rating || new Date(b.created_at) - new Date(a.created_at) : new Date(b.created_at) - new Date(a.created_at)), [reviews, sort]);

  const loadReviews = useCallback(async () => {
    if (!supabase || !place?.id) {
      setError("El servicio de reseñas no está disponible.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data, error: loadError } = await supabase.from("place_reviews")
        .select("id,place_id,place_name,user_id,reviewer_name,reviewer_avatar_url,rating,title,body,visit_date,created_at,updated_at")
        .eq("place_id", String(place.id))
        .order("created_at", { ascending: false })
        .limit(200);
      if (loadError) setError("No se pudieron cargar las reseñas. Comprueba la conexión e inténtalo de nuevo.");
      else setReviews(data || []);
    } catch {
      setError("Se perdió la conexión al cargar las reseñas. Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }, [place?.id]);

  useEffect(() => { loadReviews(); }, [loadReviews]);

  useEffect(() => {
    if (!ownReview || editing) return;
    setRating(ownReview.rating);
    setTitle(ownReview.title || "");
    setBody(ownReview.body || "");
    setVisitDate(ownReview.visit_date || "");
  }, [ownReview?.id, editing]);

  const beginEdit = () => {
    if (ownReview) {
      setRating(ownReview.rating);
      setTitle(ownReview.title || "");
      setBody(ownReview.body || "");
      setVisitDate(ownReview.visit_date || "");
    } else {
      setRating(0); setTitle(""); setBody(""); setVisitDate("");
    }
    setEditing(true); setNotice(""); setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    setNotice(""); setError("");
    if (!user?.id) { setError("Inicia sesión para publicar una reseña."); return; }
    if (!rating) { setError("Selecciona una puntuación de 1 a 5 estrellas."); return; }
    if (body.trim().length < 10) { setError("La reseña debe tener al menos 10 caracteres."); return; }
    if (!supabase) { setError("El servicio de reseñas no está disponible."); return; }
    setSaving(true);
    try {
      const reviewerName = user.user_metadata?.full_name || user.user_metadata?.name || "Viajero de Elsewhere";
      const { data: ownProfile } = await supabase.from("profiles").select("avatar_url").eq("id", user.id).maybeSingle();
      const reviewerAvatar = user.user_metadata?.avatar_url || user.user_metadata?.picture || ownProfile?.avatar_url || "";
      const payload = {
        place_id: String(place.id),
        place_name: String(place.name || "Lugar").slice(0, 250),
        user_id: user.id,
        reviewer_name: String(reviewerName).slice(0, 80),
        reviewer_avatar_url: String(reviewerAvatar).slice(0, 2048) || null,
        rating,
        title: title.trim().slice(0, 100),
        body: body.trim(),
        visit_date: visitDate || null,
        updated_at: new Date().toISOString(),
      };
      const { error: saveError } = await supabase.from("place_reviews").upsert(payload, { onConflict: "place_id,user_id" });
      if (saveError) {
        setError(/row-level security|permission|policy/i.test(saveError.message || "") ? "No tienes permiso para guardar esta reseña. Actualiza la sesión e inténtalo de nuevo." : "No se pudo guardar la reseña. Comprueba la conexión e inténtalo de nuevo.");
      } else {
        setNotice(ownReview ? "Reseña actualizada." : "Reseña publicada.");
        setEditing(false);
        await loadReviews();
      }
    } catch {
      setError("Se perdió la conexión al guardar la reseña. Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const deleteReview = async () => {
    if (!ownReview || !supabase || !window.confirm("¿Eliminar tu reseña? Esta acción no se puede deshacer.")) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const { error: deleteError } = await supabase.from("place_reviews").delete().eq("id", ownReview.id).eq("user_id", user.id);
      if (deleteError) setError("No se pudo eliminar la reseña. Inténtalo de nuevo.");
      else { setNotice("Reseña eliminada."); setEditing(false); setRating(0); setTitle(""); setBody(""); setVisitDate(""); await loadReviews(); }
    } catch {
      setError("Se perdió la conexión al eliminar la reseña. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-5 border-t border-border pt-7" aria-labelledby="place-reviews-heading">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Experiencias de viajeros</p>
          <h2 id="place-reviews-heading" className="mt-1 font-display text-2xl font-medium">Reseñas y valoraciones</h2>
          <p className="mt-1 text-sm text-muted-foreground">Opiniones de la comunidad sobre {place.name}.</p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3">
          <span className="font-display text-3xl font-medium tabular-nums">{reviews.length ? average.toFixed(1) : "—"}</span>
          <div><RatingStars value={Math.round(average)} label={`Media ${average.toFixed(1)} de 5`} /><p className="mt-1 text-xs text-muted-foreground">{reviews.length} {reviews.length === 1 ? "reseña" : "reseñas"}</p></div>
        </div>
      </div>

      {!loading && reviews.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="mx-auto w-full max-w-3xl space-y-2.5">{distribution.map(({ score, count }) => (
            <div key={score} className="grid grid-cols-[5.5rem_minmax(0,1fr)_1.5rem] items-center gap-3 text-xs sm:grid-cols-[6.5rem_minmax(0,1fr)_1.5rem] sm:gap-4"><span className="whitespace-nowrap font-medium text-muted-foreground">{score} estrellas</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-amber-400 transition-[width] duration-300" style={{ width: `${reviews.length ? count / reviews.length * 100 : 0}%` }} /></div><span className="text-right tabular-nums text-muted-foreground">{count}</span></div>
          ))}</div>
        </div>
      )}

      {user && !editing && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><MessageSquareText className="h-5 w-5" /></div><div><p className="text-sm font-medium">{ownReview ? "Ya has valorado este lugar" : "¿Has visitado este lugar?"}</p><p className="text-xs text-muted-foreground">{ownReview ? "Puedes actualizar tu opinión." : "Comparte tu experiencia con otros viajeros."}</p></div></div>
          <button type="button" onClick={beginEdit} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"><Pencil className="h-4 w-4" />{ownReview ? "Editar reseña" : "Escribir reseña"}</button>
        </div>
      )}

      {editing && (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div><label className="mb-2 block text-sm font-medium">Tu puntuación *</label><RatingStars value={rating} onChange={setRating} label="Elige una puntuación" /></div>
          <div><label htmlFor="review-title" className="mb-1.5 block text-sm font-medium">Título <span className="font-normal text-muted-foreground">(opcional)</span></label><input id="review-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Resume tu experiencia" className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" /></div>
          <div><label htmlFor="review-body" className="mb-1.5 block text-sm font-medium">Tu experiencia *</label><textarea id="review-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1500} rows={4} placeholder="¿Qué te gustó? ¿Qué conviene saber antes de ir?" className="w-full resize-y rounded-xl border border-input bg-background p-3 text-sm leading-6 outline-none focus:ring-2 focus:ring-primary/30" /><p className="mt-1 flex justify-between gap-3 text-xs text-muted-foreground"><span>{body.trim().length < 10 ? `Escribe al menos 10 caracteres (${Math.max(0, 10 - body.trim().length)} más).` : "Puedes publicar tu experiencia."}</span><span>{body.length}/1500</span></p></div>
          <div><label htmlFor="review-visit-date" className="mb-1.5 block text-sm font-medium">Fecha de visita <span className="font-normal text-muted-foreground">(opcional)</span></label><input id="review-visit-date" type="date" value={visitDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setVisitDate(e.target.value)} className="h-11 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" /></div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3"><button type="button" onClick={() => setEditing(false)} disabled={saving} className="rounded-full border border-border px-4 py-2.5 text-sm">Cancelar</button><button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:cursor-wait disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{saving ? "Guardando…" : ownReview ? "Guardar cambios" : "Publicar reseña"}</button></div>
        </form>
      )}

      {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}<button type="button" onClick={loadReviews} className="ml-2 underline">Reintentar</button></div>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {ownReview && !editing && <div className="flex justify-end"><button type="button" disabled={saving} onClick={deleteReview} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs text-muted-foreground hover:text-destructive disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />Eliminar mi reseña</button></div>}

      <div className="flex items-center justify-between gap-3"><h3 className="font-display text-lg font-medium">Opiniones de la comunidad</h3><select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 rounded-lg border border-border bg-card px-2 text-xs"><option value="recent">Más recientes</option><option value="helpful">Mayor puntuación</option></select></div>
      {loading ? <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Cargando reseñas…</div> : error ? null : sortedReviews.length === 0 ? <div className="rounded-2xl border border-dashed border-border px-5 py-8 text-center"><MessageSquareText className="mx-auto h-7 w-7 text-muted-foreground/60" /><p className="mt-2 font-medium">Aún no hay reseñas</p><p className="mt-1 text-sm text-muted-foreground">Sé la primera persona en compartir su experiencia con este lugar.</p></div> : (
        <div className="grid gap-4">{sortedReviews.map((review) => {
          const displayName = review.reviewer_name || "Viajero de Elsewhere";
          const avatar = review.reviewer_avatar_url || (review.user_id === user?.id ? user.user_metadata?.avatar_url || user.user_metadata?.picture : null);
          const initials = displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "V";
          return <article key={review.id} className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm transition hover:border-primary/25 hover:shadow-md">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-primary/10 text-sm font-semibold text-primary">
                {avatar ? <img src={avatar} alt={"Foto de perfil de " + displayName} loading="lazy" className="h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-semibold">{displayName}</p>{review.user_id === user?.id && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">Tu reseña</span>}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2"><RatingStars value={review.rating} label={review.rating + " de 5 estrellas"} /><span className="text-xs text-muted-foreground">{formatDate(review.created_at, locale)}</span></div>
              </div>
            </div>
            {review.title && <h4 className="mt-4 font-semibold tracking-tight">{review.title}</h4>}
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-foreground/80">{review.body}</p>
            {review.visit_date && <p className="mt-3 text-xs text-muted-foreground">Fecha indicada: {formatDate(review.visit_date, locale)}</p>}
          </article>;
        })}</div>
      )}
    </section>
  );
}
