import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, Trash2, Send, Sparkles, Menu, Plus, MessageSquare, X, MapPin, CalendarDays, Compass, Hotel, Plane, Camera, ExternalLink, Bookmark, Check, Scale, Clock, ArrowRight } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";

const starters = [
  { icon: Hotel, label: "Recomiéndame hoteles que encajen con mi presupuesto" },
  { icon: Plane, label: "Ayúdame a encontrar vuelos económicos" },
  { icon: Camera, label: "¿Qué actividades me recomendarías en mi destino?" },
  { icon: Compass, label: "Mejora mi itinerario según mis intereses" },
];

const makeId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const titleFrom = (messages) => {
  const first = messages.find((m) => m.role === "user")?.content?.trim();
  return first ? (first.length > 38 ? `${first.slice(0, 38).trim()}…` : first) : "Nueva conversación";
};

function formatAssistantMarkdown(content) {
  const lines = String(content || "").split("\n");
  const output = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\s*\|.*\|\s*$/.test(lines[i])) { output.push(lines[i]); continue; }
    const rows = [];
    while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
      rows.push(lines[i].trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim()));
      i += 1;
    }
    i -= 1;
    const cleanRows = rows.filter((row) => !row.every((cell) => /^:?-{3,}:?$/.test(cell)));
    if (cleanRows.length < 2) { output.push(...rows.map((row) => row.join(" · "))); continue; }
    const headers = cleanRows[0];
    const nameIndex = headers.findIndex((header) => /^(nombre|viaje|destino)$/i.test(header));
    const hiddenHeaders = /^(#|id)$/i;
    cleanRows.slice(1).forEach((row, index) => {
      const heading = (nameIndex >= 0 ? row[nameIndex] : "") || "Viaje " + (index + 1);
      output.push("", "### " + heading, "");
      headers.forEach((header, cellIndex) => {
        const value = row[cellIndex];
        if (!value || hiddenHeaders.test(header) || cellIndex === nameIndex || /^(requisitos especiales)$/i.test(header) && /^(\(ninguno\)|ninguno|—|-)$/i.test(value)) return;
        output.push("- **" + header + ":** " + value);
      });
      output.push("");
    });
  }
  return output.join("\n");
}
function extractItinerary(content) {
  const lines = String(content || "").split("\n");
  const pattern = /^\s{0,3}(?:#{1,4}\s*)?(?:\*\*)?(?:D[ií]a|Day)\s+(\d{1,2})(?:\s*[:—–.-]\s*([^*\n]+))?(?:\*\*)?\s*$/i;
  const starts = [];
  lines.forEach((line, index) => { const match = line.match(pattern); if (match) starts.push({ index, day: Number(match[1]), title: (match[2] || "").trim() }); });
  if (starts.length < 2) return null;
  const days = starts.map((start, index) => {
    const body = lines.slice(start.index + 1, starts[index + 1]?.index ?? lines.length);
    const activities = body.map(line => line.trim()).filter(line => /^(?:[-*•]|\d+[.)])\s+/.test(line)).map(line => line.replace(/^(?:[-*•]|\d+[.)])\s+/, "").replace(/\*\*/g, "").trim()).filter(Boolean).slice(0, 8);
    const prose = body.map(line => line.trim()).filter(line => line && !/^(?:[-*•]|\d+[.)])\s+/.test(line)).map(line => line.replace(/\*\*/g, "")).slice(0, 2).join(" ");
    return { day: start.day, title: start.title, activities, prose };
  }).filter(day => day.activities.length || day.prose);
  if (days.length < 2) return null;
  return { days, before: lines.slice(0, starts[0].index).join("\n").trim(), after: lines.slice(starts[starts.length - 1].index + 1).join("\n").trim() };
}

function ItineraryBoard({ days }) {
  return <section aria-label="Itinerario visual por días" className="my-5 overflow-hidden rounded-[24px] border border-border/80 bg-card">
    <div className="flex items-center justify-between gap-3 border-b border-border/70 bg-secondary/25 px-4 py-3 sm:px-5"><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><CalendarDays className="h-4 w-4" /></span><div><h4 className="text-sm font-semibold">Tu itinerario</h4><p className="text-[11px] text-muted-foreground">{days.length} días · Plan visual</p></div></div><span className="rounded-full border border-border bg-background px-2.5 py-1 text-[10px] text-muted-foreground">Propuesta IA</span></div>
    <div className="grid gap-0 divide-y divide-border/70 md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-3">{days.map((day, index) => <article key={day.day + "-" + index} className="min-w-0 p-4 sm:p-5"><div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#183b35] font-display text-lg text-[#f7f4ee]">{String(day.day).padStart(2, "0")}</span><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-primary/70">Día {day.day}</p><h5 className="truncate text-sm font-semibold">{day.title || "Explorar el destino"}</h5></div></div>
    {day.prose && <p className="mt-3 text-xs leading-5 text-muted-foreground">{day.prose}</p>}
    {day.activities.length > 0 && <ol className="mt-4 space-y-3">{day.activities.map((activity, i) => <li key={i} className="flex gap-2.5"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><Clock className="h-3 w-3" /></span><div className="min-w-0 flex-1"><p className="text-xs leading-5">{activity}</p><a href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(activity)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:underline">Ver lugar en el mapa <ArrowRight className="h-3 w-3" /></a></div></li>)}</ol>}</article>)}</div>
    <p className="border-t border-border/70 px-4 py-2.5 text-[10px] leading-4 text-muted-foreground sm:px-5">Itinerario orientativo. Comprueba horarios, distancias y disponibilidad antes de organizar la visita.</p>
  </section>;
}

function AssistantContent({ content }) {
  const formattedContent = useMemo(() => formatAssistantMarkdown(content), [content]);
  const itinerary = useMemo(() => extractItinerary(content), [content]);
  const prose = itinerary ? [itinerary.before, itinerary.after].filter(Boolean).join("\n\n") : formattedContent;
  return (
    <div className="groq-markdown min-w-0 text-sm leading-6">
      {itinerary && itinerary.before && <ReactMarkdown>{formatAssistantMarkdown(itinerary.before)}</ReactMarkdown>}
      {itinerary && <ItineraryBoard days={itinerary.days} />}
      <ReactMarkdown components={{
        h1: ({ children }) => <h3 className="mb-2 mt-4 text-lg font-semibold">{children}</h3>,
        h2: ({ children }) => <h3 className="mb-2 mt-4 text-base font-semibold">{children}</h3>,
        h3: ({ children }) => <h4 className="mb-2 mt-3 font-semibold">{children}</h4>,
        p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
        ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
        li: ({ children }) => <li className="pl-1">{children}</li>,
        blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-primary/30 pl-3 text-muted-foreground">{children}</blockquote>,
        a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">{children}</a>,
        table: ({ children }) => <div className="my-3 max-w-full overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[440px] border-collapse text-left text-xs">{children}</table></div>,
        thead: ({ children }) => <thead className="bg-muted text-foreground">{children}</thead>,
        th: ({ children }) => <th className="border-b border-border px-3 py-2 font-semibold">{children}</th>,
        td: ({ children }) => <td className="border-b border-border px-3 py-2 align-top">{children}</td>,
        tr: ({ children }) => <tr className="last:[&>td]:border-b-0">{children}</tr>,
        code: ({ children, className }) => className
          ? <code className="block overflow-x-auto rounded-lg bg-background p-3 font-mono text-xs">{children}</code>
          : <code className="rounded bg-background/80 px-1 py-0.5 font-mono text-[0.85em]">{children}</code>,
        hr: () => <hr className="my-4 border-border" />,
      }}>{itinerary ? prose : formattedContent}</ReactMarkdown>
    </div>
  );
}


function isHttpUrl(value) { try { const parsed = new URL(String(value || "")); return parsed.protocol === "http:" || parsed.protocol === "https:"; } catch { return false; } }

function RecommendationCards({ items = [] }) {
  const { user } = useAuth();
  const [savedIds, setSavedIds] = useState([]);
  const [savingId, setSavingId] = useState("");
  const [saveError, setSaveError] = useState("");
  const [compared, setCompared] = useState([]);
  if (!Array.isArray(items) || !items.length) return null;
  const money = (value, currency) => {
    if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) return null;
    try { return new Intl.NumberFormat("es-ES", { style: "currency", currency: /^[A-Z]{3}$/.test(currency || "") ? currency : "EUR", maximumFractionDigits: 0 }).format(Number(value)); }
    catch { return Number(value).toFixed(0) + " " + (currency || "EUR"); }
  };
  const saveOption = async (item, key) => {
    if (!user?.id || savingId) return;
    const name = String(item.title || "Opción recomendada").trim().slice(0, 180);
    const destination = String(item.destination || item.subtitle || "Destino por confirmar").trim().slice(0, 180);
    setSavingId(key);
    setSaveError("");
    try {
      const { data: existing, error: lookupError } = await supabase.from("saved_places")
        .select("id").eq("created_by_id", user.id).eq("place_name", name).eq("place_destination", destination).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) { setSavedIds((current) => [...new Set([...current, key])]); return; }
      const { error } = await supabase.from("saved_places").insert({
        created_by_id: user.id,
        place_id: String(item.id || name).slice(0, 180),
        place_name: name,
        place_destination: destination,
        place_category: String(item.type || "activity").slice(0, 80),
        place_image: isHttpUrl(item.image) ? String(item.image).slice(0, 1500) : null,
      });
      if (error) throw error;
      setSavedIds((current) => [...new Set([...current, key])]);
    } catch (error) {
      setSaveError(error?.message || "No se pudo guardar esta opción. Inténtalo de nuevo.");
    } finally { setSavingId(""); }
  };
  const toggleCompare = (item, key) => {
    setCompared((current) => current.some((entry) => entry.key === key)
      ? current.filter((entry) => entry.key !== key)
      : current.length >= 3 ? current : [...current, { key, item }]);
  };
  return (
    <div className="mt-5 w-full min-w-0">
      <div className="grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item, index) => {
          const key = String(item.type || "option") + "-" + String(item.title || index) + "-" + index;
          const Icon = item.type === "hotel" ? Hotel : item.type === "flight" ? Plane : Camera;
          const price = money(item.price, item.currency);
          const url = isHttpUrl(item.url) ? item.url : null;
          const isCompared = compared.some((entry) => entry.key === key);
          return (
            <article key={key} className="group min-w-0 overflow-hidden rounded-[22px] border border-border/80 bg-card transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_18px_40px_rgba(24,59,53,0.10)]">
              <div className={`relative overflow-hidden border-b border-border/70 ${isHttpUrl(item.image) ? "h-44" : "h-24"} bg-secondary/30`}>
                <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#183b35]/10 via-secondary/50 to-[#d8c7a6]/30 text-primary">
                  <div className="flex flex-col items-center gap-2"><span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border/70 bg-background/85 shadow-sm"><Icon className="h-5 w-5" /></span><span className="text-[10px] font-semibold uppercase tracking-[0.16em]">{item.type === "hotel" ? "Alojamiento" : item.type === "flight" ? "Vuelo" : "Actividad"} · Elsewhere</span></div>
                </div>
                {isHttpUrl(item.image) && <img src={item.image} alt={`Imagen de referencia: ${item.title || "opción de viaje"}`} loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.opacity = "0"; }} className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.025]" />}
                {item.type === "flight" && <span className="absolute right-3 top-3 rounded-full border border-white/40 bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur">{item.subtitle || "Opción de vuelo"}</span>}
                {item.type === "hotel" && item.subtitle && <span className="absolute right-3 top-3 max-w-[70%] truncate rounded-full border border-white/40 bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur">{item.subtitle}</span>}
              </div>
              <div className="p-3.5">
                {item.subtitle && <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{item.subtitle}</p>}
                <h3 className="line-clamp-2 text-sm font-semibold leading-5">{item.title || "Opción recomendada"}</h3>
                {price && <p className="mt-2 text-base font-semibold tabular-nums text-primary">{price}<span className="ml-1 text-[11px] font-normal text-muted-foreground">{item.type === "hotel" ? "total indicado" : "precio indicado"}</span></p>}
                {item.description && <p className="mt-2 line-clamp-3 text-xs leading-5 text-muted-foreground">{item.description}</p>}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-secondary/70 px-2.5 py-1 text-[10px] font-medium text-secondary-foreground">{item.type === "hotel" ? "Alojamiento" : item.type === "flight" ? "Transporte aéreo" : "Lugar / actividad"}</span>
                  {item.destination && <span className="max-w-full truncate rounded-full border border-border px-2.5 py-1 text-[10px] text-muted-foreground">{item.destination}</span>}
                  {item.type === "flight" && item.subtitle && <span className="rounded-full border border-border px-2.5 py-1 text-[10px] text-muted-foreground">{item.subtitle}</span>}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-2.5">
                  <span className="mr-auto min-w-0 truncate text-[10px] text-muted-foreground">{item.source || "Elsewhere"}</span>
                  <button type="button" onClick={() => toggleCompare(item, key)} aria-pressed={isCompared} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${isCompared ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}><Scale className="h-3.5 w-3.5" />{isCompared ? "Comparando" : "Comparar"}</button>
                  <button type="button" onClick={() => saveOption(item, key)} disabled={!user?.id || !!savingId || savedIds.includes(key)} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium transition hover:bg-muted disabled:opacity-60" title={!user?.id ? "Inicia sesión para guardar" : "Guardar en mis lugares"}>{savedIds.includes(key) ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}{savedIds.includes(key) ? "Guardado" : savingId === key ? "Guardando…" : "Guardar"}</button>
                  {url && <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><ExternalLink className="h-3 w-3" /> Abrir</a>}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {saveError && <p role="alert" className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">{saveError}</p>}
      {compared.length > 0 && <section aria-label="Comparación de opciones" className="mt-3 rounded-2xl border border-primary/20 bg-primary/[0.035] p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-2"><h4 className="text-sm font-semibold">Comparar opciones ({compared.length}/3)</h4><button type="button" onClick={() => setCompared([])} className="text-xs text-muted-foreground underline underline-offset-2">Limpiar</button></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{compared.map(({ key, item }) => <div key={key} className="min-w-0 rounded-xl border border-border bg-card p-3"><p className="text-sm font-semibold">{item.title || "Opción recomendada"}</p><p className="mt-1 text-sm font-medium text-primary">{money(item.price, item.currency) || "Precio no disponible"}</p><p className="mt-2 text-xs leading-5 text-muted-foreground">{item.description || "No hay más detalles del proveedor."}</p><p className="mt-2 text-[10px] text-muted-foreground">{item.source || "Fuente no especificada"}</p></div>)}</div>
        {compared.length === 3 && <p className="mt-2 text-[11px] text-muted-foreground">Has alcanzado el máximo de tres opciones para comparar.</p>}
      </section>}
    </div>
  );
}
export default function GroqChat() {
  const { user } = useAuth();
  const storageKey = user?.id ? `elsewhere-groq-conversations-v2-${user.id}` : null;
  const legacyKey = user?.id ? `elsewhere-groq-chat-v1-${user.id}` : null;
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const bottomRef = useRef(null);
  const loadedRef = useRef(false);

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === activeId) || null,
    [conversations, activeId],
  );
  const messages = activeConversation?.messages || [];

  useEffect(() => {
    if (!storageKey || !legacyKey || !user?.id) return;
    let cancelled = false;
    loadedRef.current = false;
    const loadConversations = async () => {
      let local = [];
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
        if (Array.isArray(saved)) local = saved.filter((item) => item && typeof item.id === "string" && Array.isArray(item.messages));
        else {
          const legacy = JSON.parse(localStorage.getItem(legacyKey) || "[]");
          if (Array.isArray(legacy) && legacy.length) local = [{ id: makeId(), title: titleFrom(legacy), messages: legacy.slice(-80), updatedAt: Date.now() }];
        }
      } catch { local = []; }

      let remote = [];
      if (supabase) {
        const { data, error: loadError } = await supabase.from("ai_conversations")
          .select("id,title,messages,updated_at,created_at")
          .eq("user_id", user.id)
          .order("updated_at", { ascending: false })
          .limit(60);
        if (!loadError && Array.isArray(data)) remote = data.map((row) => ({
          id: String(row.id),
          title: String(row.title || "Nueva conversación"),
          messages: Array.isArray(row.messages) ? row.messages.filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string").slice(-80) : [],
          updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
        }));
        else if (loadError) console.warn("No se pudo sincronizar el historial de Elsewhere AI; se conserva la copia local.");
      }
      if (cancelled) return;

      const remoteIds = new Set(remote.map((item) => item.id));
      const merged = [...remote, ...local.filter((item) => !remoteIds.has(item.id))]
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 60);
      setConversations(merged);
      setActiveId(merged[0]?.id || null);
      if (merged.length) {
        try { localStorage.setItem(storageKey, JSON.stringify(merged)); } catch {}
      }
      if (supabase && local.some((item) => !remoteIds.has(item.id))) {
        const legacyRows = local.filter((item) => !remoteIds.has(item.id)).map((item) => ({
          id: item.id, user_id: user.id, title: item.title || "Nueva conversación",
          messages: (item.messages || []).slice(-80), updated_at: new Date(item.updatedAt || Date.now()).toISOString(),
        }));
        if (legacyRows.length) await supabase.from("ai_conversations").upsert(legacyRows, { onConflict: "id" });
      }
      loadedRef.current = true;
    };
    loadConversations().catch(() => { if (!cancelled) loadedRef.current = true; });
    return () => { cancelled = true; loadedRef.current = false; };
  }, [storageKey, legacyKey, user?.id]);

  useEffect(() => {
    if (!storageKey || !loadedRef.current) return;
    const current = conversations.slice(0, 60);
    try { localStorage.setItem(storageKey, JSON.stringify(current)); } catch {}
    if (supabase && user?.id && current.length) {
      const latest = current[0];
      const timer = setTimeout(() => {
        supabase.from("ai_conversations").upsert({
          id: latest.id, user_id: user.id, title: latest.title || "Nueva conversación",
          messages: (latest.messages || []).slice(-80), updated_at: new Date(latest.updatedAt || Date.now()).toISOString(),
        }, { onConflict: "id" }).then(({ error: saveError }) => {
          if (saveError) console.warn("No se pudo sincronizar la conversación; la copia local sigue disponible.");
        });
      }, 350);
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      return () => clearTimeout(timer);
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [conversations, storageKey, user?.id]);

  const updateActiveMessages = (id, nextMessages) => {
    setConversations((current) => {
      const existing = current.find((conversation) => conversation.id === id);
      const updated = {
        id,
        title: titleFrom(nextMessages),
        messages: nextMessages.slice(-80),
        updatedAt: Date.now(),
      };
      return existing
        ? [updated, ...current.filter((conversation) => conversation.id !== id)]
        : [updated, ...current];
    });
  };

  const newConversation = () => {
    if (sending) return;
    const id = makeId();
    setConversations((current) => [{ id, title: "Nueva conversación", messages: [], updatedAt: Date.now() }, ...current]);
    setActiveId(id);
    setInput("");
    setError("");
    setHistoryOpen(false);
  };

  const openConversation = (conversation) => {
    if (sending) return;
    setActiveId(conversation.id);
    setInput("");
    setError("");
    setHistoryOpen(false);
  };

  const send = async (value = input) => {
    const text = value.trim();
    if (!text || sending) return;
    const conversationId = activeId || makeId();
    const next = [...(activeConversation?.messages || []), { role: "user", content: text, id: makeId() }];
    setActiveId(conversationId);
    updateActiveMessages(conversationId, next);
    setInput("");
    setSending(true);
    setError("");
    try {
      const history = next.slice(-20).map(({ role, content }) => ({ role, content }));
      if (!supabase) throw new Error("La conexión con el servidor no está configurada.");
      const { data, error: invokeError } = await supabase.functions.invoke("groqChat", { body: { messages: history } });
      if (invokeError) {
        const details = invokeError.context && typeof invokeError.context.json === "function"
          ? await invokeError.context.json().catch(() => null) : null;
        throw new Error(details?.error || invokeError.message || "No se pudo conectar con la IA de Elsewhere.");
      }
      if (data?.error) throw new Error(data.error);
      if (typeof data?.reply !== "string" || !data.reply.trim()) throw new Error("La IA de Elsewhere no devolvió una respuesta válida. Inténtalo otra vez.");
      updateActiveMessages(conversationId, [...next, { role: "assistant", content: data.reply, recommendations: Array.isArray(data.recommendations) ? data.recommendations : [], id: makeId() }]);
    } catch (e) {
      setError(e?.message || "No se pudo conectar con la IA de Elsewhere. Inténtalo de nuevo.");
    } finally { setSending(false); }
  };

  const deleteActive = () => {
    if (sending || !activeId) return;
    const idToDelete = activeId;
    setConversations((current) => current.filter((conversation) => conversation.id !== idToDelete));
    setActiveId(null);
    setError("");
    if (supabase && user?.id) {
      supabase.from("ai_conversations").delete().eq("id", idToDelete).eq("user_id", user.id)
        .then(({ error: deleteError }) => { if (deleteError) console.warn("No se pudo eliminar la copia sincronizada de la conversación."); });
    }
  };

  const sortedConversations = useMemo(
    () => [...conversations].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [conversations],
  );

  return (
    <main className="groq-chat-page mx-auto flex min-h-[100dvh] w-full flex-col px-2 pb-2 sm:px-4 md:ml-[280px] md:w-[calc(100%-280px)] md:px-8 xl:px-10">
      {historyOpen && <button aria-label="Cerrar historial" className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-[1px] md:hidden" onClick={() => setHistoryOpen(false)} />}
      <aside aria-label="Historial de conversaciones" className={`fixed inset-y-0 left-0 z-[70] flex w-[min(88vw,280px)] flex-col border-r border-border bg-background shadow-2xl transition-transform duration-200 md:z-40 md:w-[280px] md:shadow-none ${historyOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`} aria-hidden={!historyOpen}>
        <div className="flex items-center justify-between border-b border-border px-4 py-4">
          <div className="flex items-center gap-2 font-semibold"><MessageSquare className="h-5 w-5 text-primary" /> Conversaciones</div>
          <button type="button" aria-label="Cerrar historial" onClick={() => setHistoryOpen(false)} className="rounded-full p-2 text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
        <button type="button" onClick={newConversation} disabled={sending} className="mx-3 mt-3 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"><Plus className="h-4 w-4" /> Nueva conversación</button>
        <div className="flex-1 space-y-1 overflow-y-auto p-3">
          {!sortedConversations.length && <p className="px-3 py-8 text-center text-sm leading-6 text-muted-foreground">Tus conversaciones aparecerán aquí. Si has iniciado sesión, el historial se sincroniza con tu cuenta.</p>}
          {sortedConversations.map((conversation) => (
            <button key={conversation.id} type="button" onClick={() => openConversation(conversation)} disabled={sending} className={`flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-muted disabled:opacity-50 ${conversation.id === activeId ? "bg-secondary/45 ring-1 ring-primary/15" : ""}`}>
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{conversation.title || "Nueva conversación"}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{conversation.messages?.filter((m) => m.role === "user").at(-1)?.content || "Sin mensajes todavía"}</span></span>
            </button>
          ))}
        </div>
        <div className="border-t border-border p-4"><Link to="/account-settings" onClick={() => setHistoryOpen(false)} className="text-sm text-muted-foreground hover:text-foreground">Ajustes de cuenta</Link></div>
      </aside>

      <div className="sticky top-0 z-30 mb-2 flex items-center justify-between gap-2 border-b border-border/50 bg-background/90 px-2 py-3 backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={() => setHistoryOpen(true)} aria-label="Abrir historial de conversaciones" title="Historial de conversaciones" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card shadow-sm transition hover:bg-muted"><Menu className="h-5 w-5" /></button>
          <div className="min-w-0"><p className="truncate text-sm font-semibold">{activeConversation?.title || "Nueva conversación"}</p><p className="text-xs text-muted-foreground">Tu asistente de viaje</p></div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={newConversation} disabled={sending} aria-label="Nueva conversación" title="Nueva conversación" className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-muted-foreground transition hover:bg-muted disabled:opacity-40"><Plus className="h-4 w-4" /></button>
          <Link to="/account-settings" aria-label="Volver a ajustes" title="Ajustes" className="flex h-9 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground hover:bg-muted"><ArrowLeft className="h-4 w-4" /><span className="hidden sm:inline">Ajustes</span></Link>
          <button type="button" onClick={deleteActive} disabled={!activeConversation || !messages.length || sending} title="Eliminar conversación actual" aria-label="Eliminar conversación actual" className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>

      <section className="flex min-h-[calc(100dvh-5rem)] flex-1 flex-col overflow-hidden bg-background">
        <div className="flex-1 space-y-8 overflow-y-auto px-1 py-4 sm:px-5 sm:py-7 lg:px-8">
          {!messages.length && <div className="mx-auto w-full max-w-5xl px-1 pb-8 pt-5 sm:pt-10">
            <div className="relative overflow-hidden rounded-[30px] border border-[#d8c7a6]/45 bg-[#183b35] text-[#f7f4ee] shadow-[0_24px_70px_rgba(24,59,53,0.15)]">
              <div className="absolute inset-0 opacity-25" style={{ backgroundImage: "radial-gradient(circle at 78% 12%, #d8c7a6 0, transparent 26%), radial-gradient(circle at 12% 100%, #47786c 0, transparent 34%)" }} />
              <div className="relative grid gap-7 p-6 sm:p-9 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:p-11">
                <div className="max-w-xl">
                  <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.07] px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.17em] text-[#e5d6b8]"><Compass className="h-3.5 w-3.5" /> Tu estudio de viajes</div>
                  <h2 className="max-w-lg font-display text-4xl font-medium leading-[1.06] tracking-[-0.045em] sm:text-5xl lg:text-[3.55rem]">Menos buscar.<br/><span className="text-[#d8c7a6]">Más descubrir.</span></h2>
                  <p className="mt-5 max-w-md text-sm leading-6 text-white/75 sm:text-base">Diseñemos un viaje a tu medida. Compara opciones, descubre lugares y convierte ideas sueltas en un plan que puedas seguir.</p>
                  <div className="mt-7 flex flex-wrap gap-2">
                    <button type="button" onClick={() => send("Ayúdame a planificar un viaje personalizado: pregúntame solo lo imprescindible y prepara un itinerario visual por días.")} disabled={sending} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#f7f4ee] px-5 text-sm font-semibold text-[#183b35] transition hover:-translate-y-0.5 hover:bg-white disabled:opacity-50">Crear mi viaje <Compass className="h-4 w-4" /></button>
                    <span className="inline-flex min-h-11 items-center rounded-full border border-white/20 px-4 text-xs text-white/70">Personalizado para ti</span>
                  </div>
                </div>
                <div className="grid min-h-[260px] grid-cols-5 grid-rows-2 gap-3 lg:min-h-[320px]">
                  <button type="button" onClick={() => send("Diseña una escapada mediterránea de 4 días con hoteles, lugares imprescindibles y actividades, indicando qué datos son estimaciones.")} className="group relative col-span-3 row-span-2 min-h-[240px] overflow-hidden rounded-[22px] text-left">
                    <img src="https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=900&q=85" alt="Pueblo costero mediterráneo" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"/>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent"/>
                    <span className="absolute inset-x-4 bottom-4"><span className="block text-[10px] uppercase tracking-[0.16em] text-white/75">La dolce vita</span><span className="mt-1 block font-display text-xl leading-tight text-white sm:text-2xl">Escapadas con encanto</span><span className="mt-2 inline-flex items-center gap-1 text-xs text-white/80">Explorar idea <ExternalLink className="h-3 w-3"/></span></span>
                  </button>
                  <button type="button" onClick={() => send("Encuentra ideas de viaje de naturaleza y paisajes, con actividades tranquilas y presupuesto moderado.")} className="group relative col-span-2 overflow-hidden rounded-[22px] text-left">
                    <img src="https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=600&q=80" alt="Paisaje natural de montaña" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"/>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent"/>
                    <span className="absolute bottom-3 left-3 right-3 text-sm font-semibold leading-tight text-white">Naturaleza y calma</span>
                  </button>
                  <button type="button" onClick={() => send("Ayúdame a encontrar vuelos económicos y alojamientos bien ubicados para una escapada urbana; dime qué información necesitas.")} className="group relative col-span-2 overflow-hidden rounded-[22px] text-left">
                    <img src="https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=600&q=80" alt="Ciudad al atardecer" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"/>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent"/>
                    <span className="absolute bottom-3 left-3 right-3 text-sm font-semibold leading-tight text-white">Una ciudad por descubrir</span>
                  </button>
                </div>
              </div>
            </div>
            <div className="mt-8 flex flex-wrap items-end justify-between gap-3 px-1">
              <div><p className="text-[10px] font-semibold uppercase tracking-[0.19em] text-primary/70">Empieza por una idea</p><h3 className="mt-1 font-display text-2xl font-medium tracking-tight sm:text-3xl">¿Qué te apetece explorar?</h3></div>
              <p className="max-w-xs text-xs leading-5 text-muted-foreground">Elige un punto de partida; podrás cambiarlo todo después.</p>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {starters.map(({ icon: Icon, label }, index) => {
                const descriptions = ["Alojamientos según tu estilo, ubicación y presupuesto.", "Compara alternativas y prioriza precio y duración.", "Planes locales conectados con tus intereses.", "Ordena los días sin perder tiempo en traslados."];
                return <button key={label} type="button" onClick={() => send(label)} disabled={sending} className="group flex min-h-[150px] flex-col rounded-[20px] border border-border/80 bg-card p-4 text-left transition duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_12px_30px_rgba(24,59,53,0.08)] disabled:opacity-50">
                  <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#183b35]/[0.07] text-primary transition group-hover:bg-primary group-hover:text-primary-foreground"><Icon className="h-[18px] w-[18px]"/></span>
                  <span className="mt-4 text-sm font-semibold leading-5">{label}</span>
                  <span className="mt-1.5 text-xs leading-5 text-muted-foreground">{descriptions[index]}</span>
                </button>;
              })}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/70 px-1 pt-4 text-[11px] text-muted-foreground"><span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-primary"/> Adaptado a tus preferencias</span><span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-primary"/> Destinos y experiencias</span><span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-primary"/> Plan por días</span></div>
          </div>}
          {messages.map((message) => <div key={message.id} className={`flex w-full ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            {message.role !== "user" && <div aria-label="Elsewhere AI" className="relative mr-3 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#183B35] text-[#F7F4EE] shadow-[0_2px_8px_rgba(24,59,53,0.18)]"><span className="absolute inset-[3px] rounded-full border border-[#D8C7A6]/45" /><Compass className="relative h-[15px] w-[15px]" strokeWidth={1.7} /></div>}
            <div className={`min-w-0 break-words ${message.role === "user" ? "max-w-[92%] rounded-3xl bg-secondary px-4 py-3 text-foreground sm:max-w-[82%]" : "w-[calc(100%-2.25rem)] max-w-[calc(100%-2.25rem)] px-0 py-1 text-foreground sm:w-[calc(100%-2.5rem)] sm:max-w-[calc(100%-2.5rem)]"}`}>
              {message.role === "user" ? <p className="whitespace-pre-wrap text-sm leading-6">{message.content}</p> : <><AssistantContent content={message.content} /><RecommendationCards items={message.recommendations} /></>}
            </div>
          </div>)}
          {sending && <div role="status" aria-live="polite" className="flex w-full items-start animate-in fade-in duration-300"><div aria-hidden="true" className="relative mr-3 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#183B35] text-[#F7F4EE] shadow-[0_2px_8px_rgba(24,59,53,0.18)]"><span className="absolute inset-[3px] rounded-full border border-[#D8C7A6]/45" /><Compass className="relative h-[15px] w-[15px] animate-pulse" strokeWidth={1.7} /></div><div className="min-w-0 flex-1 pt-0.5"><p className="text-sm font-medium tracking-[-0.01em] text-foreground">Preparando una respuesta</p><p className="mt-1 text-xs text-muted-foreground">Un momento, estoy organizando la información.</p><div className="mt-3 h-[2px] w-36 max-w-full overflow-hidden rounded-full bg-border/70"><div className="h-full w-2/5 rounded-full bg-[#183B35] animate-pulse" /></div></div></div>}
          {error && <div role="alert" className="ml-9 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="sticky bottom-0 z-20 border-t border-border/40 bg-background/95 px-1 pb-3 pt-4 backdrop-blur-xl sm:px-10 sm:pb-4 lg:px-16">
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-[28px] border border-border bg-card px-3 py-2 shadow-[0_4px_24px_rgba(0,0,0,0.06)] transition focus-within:border-primary/40 focus-within:shadow-md">
            <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} rows={1} maxLength={4000} placeholder="Busca hoteles, vuelos, actividades o mejora tu itinerario…" aria-label="Mensaje para la IA de Elsewhere" className="max-h-48 min-h-10 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm outline-none placeholder:text-muted-foreground" />
            <button type="submit" disabled={!input.trim() || sending} aria-label="Enviar mensaje" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </div>
          <p className="mx-auto mt-2 max-w-3xl px-2 text-center text-[11px] text-muted-foreground">Elsewhere puede cometer errores. Comprueba los precios y las condiciones antes de reservar.</p>
        </form>
      </section>
    </main>
  );
}
