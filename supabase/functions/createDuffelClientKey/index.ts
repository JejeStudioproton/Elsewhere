const corsHeaders = {
  "Access-Control-Allow-Origin": "https://jejestudioproton.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && origin !== "https://jejestudioproton.github.io") return json({ error: "Origen no permitido." }, 403);
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Usa POST." }, 405);
  const token = Deno.env.get("DUFFEL_ACCESS_TOKEN");
  if (!token) return json({ error: "Falta DUFFEL_ACCESS_TOKEN en los secretos de Supabase." }, 503);
  try {
    const response = await fetch("https://api.duffel.com/identity/component_client_keys", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json", "Duffel-Version": "v2" },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(12000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.data?.component_client_key) {
      return json({ error: response.status === 401 ? "Duffel ha rechazado el token configurado." : "Duffel no ha podido preparar el formulario de pago. Comprueba los permisos de la cuenta." }, 502);
    }
    const liveMode = token.startsWith("duffel_live_");
    const bookingEnabled = Deno.env.get("DUFFEL_LIVE_BOOKING_ENABLED") === "true" && Deno.env.get("DUFFEL_PAYMENTS_APPROVED") === "true";
    return json({ clientKey: payload.data.component_client_key, liveMode: liveMode && bookingEnabled });
  } catch {
    return json({ error: "No se ha podido iniciar el pago con el proveedor." }, 502);
  }
});