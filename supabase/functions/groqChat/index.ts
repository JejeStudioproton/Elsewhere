import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Inicia sesión para hablar con Groq." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const groqKey = Deno.env.get("GROQ_API_KEY");
    if (!supabaseUrl || !anonKey) return json({ error: "La autenticación del chat no está configurada en el servidor." }, 503);
    if (!groqKey) return json({ error: "Falta configurar GROQ_API_KEY como secreto del proyecto Supabase. El chat ya está preparado, pero el proveedor no está activado." }, 503);

    const supabase = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Tu sesión no es válida. Vuelve a iniciar sesión." }, 401);

    const body = await req.json();
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    if (!messages.length || messages.length > 20) return json({ error: "Envía entre 1 y 20 mensajes de contexto." }, 400);
    const safeMessages = messages.map((message: any) => ({
      role: message?.role === "assistant" ? "assistant" : "user",
      content: String(message?.content || "").trim().slice(0, 4000),
    })).filter((message: any) => message.content);
    if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== "user") {
      return json({ error: "El último mensaje debe ser tuyo." }, 400);
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: "Eres Groq, el asistente de IA integrado en Elsewhere, una aplicación para descubrir destinos y planificar viajes. Responde en el idioma del usuario, normalmente español. Sé útil, concreto y honesto; no inventes precios, horarios, disponibilidad ni datos en tiempo real. Ayuda con destinos, itinerarios, presupuestos, transporte, equipaje, seguridad general y decisiones de viaje. Si una recomendación requiere datos actuales que no tienes, dilo claramente y explica cómo comprobarlos. No afirmes que has consultado los datos privados de la app ni que has modificado viajes, reservas o perfiles: en este chat solo puedes conversar y aconsejar. No solicites datos personales innecesarios. Mantén respuestas legibles, estructuradas y adaptadas a la pregunta." },
          ...safeMessages,
        ],
        temperature: 0.6,
        max_completion_tokens: 1200,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Groq API error", response.status, result?.error?.code || result?.error?.type || "provider_error");
      if (response.status === 429) return json({ error: "Groq está recibiendo demasiadas solicitudes. Espera un poco y vuelve a intentarlo." }, 429);
      return json({ error: "Groq no ha podido responder ahora mismo. Inténtalo de nuevo más tarde." }, 502);
    }
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) return json({ error: "Groq devolvió una respuesta vacía. Inténtalo otra vez." }, 502);
    return json({ reply: reply.trim(), model: "openai/gpt-oss-120b" });
  } catch (error) {
    console.error("groqChat failed", error instanceof Error ? error.message : "unknown_error");
    return json({ error: "No se pudo completar la respuesta de Groq. Comprueba la conexión e inténtalo otra vez." }, 500);
  }
});
