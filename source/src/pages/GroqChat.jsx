import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, Bot, Trash2, Send, Sparkles, LoaderCircle, Menu, Plus, MessageSquare, X, MapPin, CalendarDays, Compass } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";

const starters = [
  { icon: MapPin, label: "¿Qué viajes tengo guardados?" },
  { icon: CalendarDays, label: "Ayúdame a organizar un viaje" },
  { icon: Compass, label: "Mejora mi itinerario" },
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
    if (!storageKey || !legacyKey) return;
    loadedRef.current = false;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (Array.isArray(saved)) {
        const cleaned = saved.filter((item) => item && typeof item.id === "string" && Array.isArray(item.messages));
        setConversations(cleaned);
        setActiveId(cleaned[0]?.id || null);
      } else {
        const legacy = JSON.parse(localStorage.getItem(legacyKey) || "[]");
        if (Array.isArray(legacy) && legacy.length) {
          const migrated = { id: makeId(), title: titleFrom(legacy), messages: legacy.slice(-80), updatedAt: Date.now() };
          setConversations([migrated]);
          setActiveId(migrated.id);
        } else {
          setConversations([]);
          setActiveId(null);
        }
      }
    } catch {
      setConversations([]);
      setActiveId(null);
    }
    loadedRef.current = true;
  }, [storageKey, legacyKey]);

  useEffect(() => {
    if (!storageKey || !loadedRef.current) return;
    try { localStorage.setItem(storageKey, JSON.stringify(conversations.slice(0, 60))); } catch {}
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [conversations, storageKey]);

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
      updateActiveMessages(conversationId, [...next, { role: "assistant", content: data.reply, id: makeId() }]);
    } catch (e) {
      setError(e?.message || "No se pudo conectar con la IA de Elsewhere. Inténtalo de nuevo.");
    } finally { setSending(false); }
  };

  const deleteActive = () => {
    if (sending || !activeId) return;
    setConversations((current) => current.filter((conversation) => conversation.id !== activeId));
    setActiveId(null);
    setError("");
  };

  const sortedConversations = useMemo(
    () => [...conversations].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [conversations],
  );

  return (
    <main className="groq-chat-page mx-auto flex min-h-[calc(100dvh-9.5rem)] max-w-3xl flex-col pb-2">
      {historyOpen && <button aria-label="Cerrar historial" className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-[1px]" onClick={() => setHistoryOpen(false)} />}
      <aside aria-label="Historial de conversaciones" className={`fixed inset-y-0 left-0 z-[70] flex w-[min(88vw,340px)] flex-col border-r border-border bg-background shadow-2xl transition-transform duration-200 ${historyOpen ? "translate-x-0" : "-translate-x-full"}`} aria-hidden={!historyOpen}>
        <div className="flex items-center justify-between border-b border-border px-4 py-4">
          <div className="flex items-center gap-2 font-semibold"><MessageSquare className="h-5 w-5 text-primary" /> Conversaciones</div>
          <button type="button" aria-label="Cerrar historial" onClick={() => setHistoryOpen(false)} className="rounded-full p-2 text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
        <button type="button" onClick={newConversation} disabled={sending} className="mx-3 mt-3 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"><Plus className="h-4 w-4" /> Nueva conversación</button>
        <div className="flex-1 space-y-1 overflow-y-auto p-3">
          {!sortedConversations.length && <p className="px-3 py-8 text-center text-sm leading-6 text-muted-foreground">Tus conversaciones aparecerán aquí. El historial se guarda en este dispositivo.</p>}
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

      <header className="mb-4 flex items-center gap-3 rounded-2xl border border-border/70 bg-card/70 p-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm"><Bot className="h-5 w-5" /></div>
        <div className="min-w-0"><h1 className="font-display text-xl font-medium">Elsewhere <span className="text-primary">·</span> AI</h1><p className="mt-1 text-xs leading-5 text-muted-foreground">Consulta tus viajes y preferencias, y gestiona tu planificación hablando con naturalidad.</p></div>
      </header>

      <section className="flex min-h-[52vh] flex-1 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
        <div className="flex-1 space-y-5 overflow-y-auto p-3 sm:p-5">
          {!messages.length && <div className="mx-auto flex max-w-md flex-col items-center py-9 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary/60"><Sparkles className="h-6 w-6 text-primary" /></div>
            <h2 className="text-lg font-medium">¿En qué te ayudo con tu próximo viaje?</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Puedo consultar la información guardada en Elsewhere. Si quieres que cambie algo, dímelo claramente y te indicaré qué se ha podido guardar.</p>
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-1">{starters.map(({ icon: Icon, label }) => <button key={label} type="button" onClick={() => send(label)} disabled={sending} className="flex items-center gap-3 rounded-2xl border border-border bg-background/60 px-4 py-3 text-left text-sm transition hover:border-primary/40 hover:bg-secondary/20 disabled:opacity-50"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/40 text-primary"><Icon className="h-4 w-4" /></span>{label}</button>)}</div>
          </div>}
          {messages.map((message) => <div key={message.id} className={`flex w-full ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            {message.role !== "user" && <div className="mr-2 mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Bot className="h-4 w-4" /></div>}
            <div className={`min-w-0 max-w-[96%] break-words rounded-2xl px-3.5 py-3 sm:max-w-[92%] sm:px-4 ${message.role === "user" ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted/75 text-foreground"}`}>
              {message.role === "user" ? <p className="whitespace-pre-wrap text-sm leading-6">{message.content}</p> : <AssistantContent content={message.content} />}
            </div>
          </div>)}
          {sending && <div className="flex items-center gap-2 pl-9 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" /> Consultando y preparando la respuesta…</div>}
          {error && <div role="alert" className="ml-9 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t border-border bg-card/95 p-3 sm:p-4">
          <div className="flex items-end gap-2 rounded-2xl border border-input bg-background p-2 shadow-sm transition focus-within:ring-2 focus-within:ring-ring/40">
            <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} rows={1} maxLength={4000} placeholder="Pregunta por tus viajes o escribe una idea…" aria-label="Mensaje para la IA de Elsewhere" className="max-h-36 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground" />
            <button type="submit" disabled={!input.trim() || sending} aria-label="Enviar mensaje" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </div>
          <p className="mt-2 px-1 text-[11px] text-muted-foreground">Conversaciones guardadas en este dispositivo. Intro para enviar · Mayús+Intro para nueva línea.</p>
        </form>
      </section>
    </main>
  );
}
