import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, Bot, Trash2, Send, Sparkles, LoaderCircle, Menu, Plus, MessageSquare, X, MapPin, CalendarDays, Compass, Hotel, Plane, Camera, ExternalLink, Bookmark, Check, Scale } from "lucide-react";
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
function AssistantContent({ content }) {
  const formattedContent = useMemo(() => formatAssistantMarkdown(content), [content]);
  return (
    <div className="groq-markdown min-w-0 text-sm leading-6">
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
      }}>{formattedContent}</ReactMarkdown>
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
    <div className="mt-4 w-full min-w-0">
      <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        {items.map((item, index) => {
          const key = String(item.type || "option") + "-" + String(item.title || index) + "-" + index;
          const Icon = item.type === "hotel" ? Hotel : item.type === "flight" ? Plane : Camera;
          const price = money(item.price, item.currency);
          const url = isHttpUrl(item.url) ? item.url : null;
          const isCompared = compared.some((entry) => entry.key === key);
          return (
            <article key={key} className="min-w-0 overflow-hidden rounded-2xl border border-border/80 bg-card transition duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
              {isHttpUrl(item.image) ? (
                <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = "none"; }} className="h-32 w-full object-cover" />
              ) : (
                <div className="flex h-16 items-center gap-3 border-b border-border/70 bg-secondary/20 px-4 text-primary"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-background/80"><Icon className="h-4 w-4" /></span><span className="text-xs font-medium uppercase tracking-[0.12em]">{item.type === "hotel" ? "Alojamiento" : item.type === "flight" ? "Vuelo" : "Actividad"}</span></div>
              )}
              <div className="p-3.5">
                {item.subtitle && <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{item.subtitle}</p>}
                <h3 className="line-clamp-2 text-sm font-semibold leading-5">{item.title || "Opción recomendada"}</h3>
                {price && <p className="mt-2 text-base font-semibold tabular-nums text-primary">{price}<span className="ml-1 text-[11px] font-normal text-muted-foreground">{item.type === "hotel" ? "total indicado" : "precio indicado"}</span></p>}
                {item.description && <p className="mt-2 line-clamp-3 text-xs leading-5 text-muted-foreground">{item.description}</p>}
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
    <main className="groq-chat-page mx-auto flex min-h-[calc(100dvh-9.5rem)] max-w-4xl flex-col pb-3">
      {historyOpen && <button aria-label="Cerrar historial" className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-[1px]" onClick={() => setHistoryOpen(false)} />}
      <aside aria-label="Historial de conversaciones" className={`fixed inset-y-0 left-0 z-[70] flex w-[min(88vw,340px)] flex-col border-r border-border bg-background shadow-2xl transition-transform duration-200 ${historyOpen ? "translate-x-0" : "-translate-x-full"}`} aria-hidden={!historyOpen}>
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

      <div className="mb-4 flex items-center justify-between gap-2">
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

      <header className="mb-4 flex items-center gap-3 rounded-3xl border border-primary/15 bg-gradient-to-br from-card via-card to-primary/[0.06] p-4 shadow-sm sm:p-5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm"><Sparkles className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-xl font-medium">Tu copiloto de viaje</h1><span className="rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-primary">Elsewhere AI</span></div><p className="mt-1 max-w-2xl text-sm leading-5 text-muted-foreground">Recomendaciones personalizadas de vuelos, alojamientos y actividades, conectadas con tus viajes y preferencias guardadas.</p></div>
      </header>

      <section className="flex min-h-[58vh] flex-1 flex-col overflow-hidden rounded-3xl border border-border/80 bg-card shadow-sm sm:min-h-[62vh]">
        <div className="flex-1 space-y-5 overflow-y-auto p-3 sm:p-5">
          {!messages.length && <div className="mx-auto flex max-w-2xl flex-col items-center px-1 py-8 text-center sm:py-10">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary/60"><Sparkles className="h-6 w-6 text-primary" /></div>
            <h2 className="font-display text-2xl font-medium">¿Qué viaje tienes en mente?</h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Puedo buscar opciones reales, compararlas con tus preferencias y ayudarte a organizar el viaje. Los precios solo aparecerán cuando los devuelva un proveedor conectado.</p>
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">{starters.map(({ icon: Icon, label }) => <button key={label} type="button" onClick={() => send(label)} disabled={sending} className="flex min-h-[76px] items-center gap-3 rounded-2xl border border-border/80 bg-background/70 px-4 py-3 text-left text-sm leading-5 transition hover:border-primary/40 hover:bg-secondary/20 hover:shadow-sm disabled:opacity-50"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/40 text-primary"><Icon className="h-4 w-4" /></span>{label}</button>)}</div>
          </div>}
          {messages.map((message) => <div key={message.id} className={`flex w-full ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            {message.role !== "user" && <div className="mr-2 mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Bot className="h-4 w-4" /></div>}
            <div className={`min-w-0 break-words rounded-2xl px-3.5 py-3 sm:px-4 ${message.role === "user" ? "max-w-[92%] rounded-br-md bg-primary text-primary-foreground sm:max-w-[82%]" : "w-[calc(100%-2.25rem)] max-w-[calc(100%-2.25rem)] rounded-bl-md border border-border/70 bg-background/80 text-foreground sm:w-[calc(100%-2.5rem)] sm:max-w-[calc(100%-2.5rem)]"}`}>
              {message.role === "user" ? <p className="whitespace-pre-wrap text-sm leading-6">{message.content}</p> : <><AssistantContent content={message.content} /><RecommendationCards items={message.recommendations} /></>}
            </div>
          </div>)}
          {sending && <div className="flex items-center gap-2 pl-9 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" /> Consultando y preparando la respuesta…</div>}
          {error && <div role="alert" className="ml-9 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t border-border/80 bg-card/95 p-3 sm:p-4">
          <div className="flex items-end gap-2 rounded-2xl border border-input bg-background p-2 shadow-sm transition focus-within:ring-2 focus-within:ring-ring/40">
            <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} rows={1} maxLength={4000} placeholder="Busca hoteles, vuelos, actividades o mejora tu itinerario…" aria-label="Mensaje para la IA de Elsewhere" className="max-h-36 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground" />
            <button type="submit" disabled={!input.trim() || sending} aria-label="Enviar mensaje" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </div>
          <p className="mt-2 px-1 text-[11px] text-muted-foreground">Historial local y sincronizado con tu cuenta cuando has iniciado sesión. Intro para enviar · Mayús+Intro para nueva línea.</p>
        </form>
      </section>
    </main>
  );
}
