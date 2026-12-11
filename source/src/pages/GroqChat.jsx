import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Bot, Trash2, Send, Sparkles, LoaderCircle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";

const starters = [
  "Ayúdame a organizar un viaje",
  "¿Qué debería mejorar de mi itinerario?",
  "Recomiéndame lugares menos turísticos",
];

export default function GroqChat() {
  const { user } = useAuth();
  const storageKey = user?.id ? `elsewhere-groq-chat-v1-${user.id}` : null;
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(saved)) setMessages(saved.slice(-80));
    } catch { setMessages([]); }
  }, [storageKey]);

  useEffect(() => {
    if (storageKey) {
      try { localStorage.setItem(storageKey, JSON.stringify(messages.slice(-80))); } catch {}
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, storageKey]);

  const send = async (value = input) => {
    const text = value.trim();
    if (!text || sending) return;
    const next = [...messages, { role: "user", content: text, id: crypto.randomUUID() }];
    setMessages(next);
    setInput("");
    setSending(true);
    setError("");
    try {
      const history = next.slice(-20).map(({ role, content }) => ({ role, content }));
      if (!supabase) throw new Error("La conexión con el servidor no está configurada.");
      const { data, error: invokeError } = await supabase.functions.invoke("groqChat", {
        body: { messages: history },
      });
      if (invokeError) {
        const details = invokeError.context && typeof invokeError.context.json === "function"
          ? await invokeError.context.json().catch(() => null)
          : null;
        throw new Error(details?.error || invokeError.message || "No se pudo conectar con el servidor de Groq.");
      }
      if (data?.error) throw new Error(data.error);
      const reply = data?.reply;
      if (!reply || typeof reply !== "string") throw new Error("Groq no devolvió una respuesta válida. Inténtalo otra vez.");
      setMessages((current) => [...current, { role: "assistant", content: reply, id: crypto.randomUUID() }]);
    } catch (e) {
      setError(e?.message || "No se pudo conectar con Groq. Inténtalo de nuevo.");
    } finally { setSending(false); }
  };

  const clear = () => {
    if (sending) return;
    setMessages([]);
    setError("");
    if (storageKey) { try { localStorage.removeItem(storageKey); } catch {} }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-9.5rem)] max-w-3xl flex-col pb-2">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link to="/account-settings" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Ajustes</Link>
        <button type="button" onClick={clear} disabled={!messages.length || sending} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary/40 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" /> Borrar chat</button>
      </div>
      <header className="mb-5 flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Bot className="h-6 w-6" /></div>
        <div><h1 className="font-display text-2xl font-medium">Habla con Groq</h1><p className="mt-1 text-sm text-muted-foreground">Tu asistente de IA para planificar y mejorar viajes.</p></div>
      </header>
      <section className="flex min-h-[48vh] flex-1 flex-col overflow-hidden rounded-3xl border border-border bg-card">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {!messages.length && <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-secondary/60"><Sparkles className="h-6 w-6 text-primary" /></div>
            <h2 className="text-lg font-medium">¿Qué quieres preparar?</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Puedes hablar con Groq con naturalidad. Te ayudará con ideas, destinos, itinerarios y decisiones de viaje.</p>
            <div className="mt-6 flex w-full flex-col gap-2">{starters.map((item) => <button key={item} type="button" onClick={() => send(item)} disabled={sending} className="rounded-2xl border border-border px-4 py-3 text-left text-sm transition hover:border-primary/40 hover:bg-secondary/30 disabled:opacity-50">{item}</button>)}</div>
          </div>}
          {messages.map((message) => <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[80%] ${message.role === "user" ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-secondary/60 text-foreground"}`}>{message.content}</div>
          </div>)}
          {sending && <div className="flex justify-start"><div className="flex items-center gap-2 rounded-2xl rounded-bl-md bg-secondary/60 px-4 py-3 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" /> Groq está pensando…</div></div>}
          {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t border-border p-3 sm:p-4">
          <div className="flex items-end gap-2 rounded-2xl border border-input bg-background p-2 focus-within:ring-2 focus-within:ring-ring">
            <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} rows={1} maxLength={4000} placeholder="Escribe a Groq…" aria-label="Mensaje para Groq" className="max-h-36 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground" />
            <button type="submit" disabled={!input.trim() || sending} aria-label="Enviar mensaje" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </div>
          <p className="mt-2 px-1 text-[11px] text-muted-foreground">El historial se guarda solo en este dispositivo. Comprueba horarios, precios y recomendaciones antes de viajar.</p>
        </form>
      </section>
    </main>
  );
}
