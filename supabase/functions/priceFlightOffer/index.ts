const corsHeaders = {
  "Access-Control-Allow-Origin": "https://jejestudioproton.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function clean(v: unknown, max = 120): string { return String(v ?? "").trim().slice(0, max); }
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && origin !== "https://jejestudioproton.github.io") return json({ error: "Origen no permitido." }, 403);
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Usa POST." }, 405);
  const token = Deno.env.get("DUFFEL_ACCESS_TOKEN");
  if (!token) return json({ error: "Falta DUFFEL_ACCESS_TOKEN en Supabase." }, 503);
  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return json({ error: "El cuerpo de la solicitud debe ser JSON válido." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "La solicitud de precio no tiene un formato válido." }, 400);
    }
    const offerId = clean(body.offerId, 100);
    const cardId = clean(body.cardId, 100);
    if (!/^off_[A-Za-z0-9_-]+$/.test(offerId) || !/^tcd_[A-Za-z0-9_-]+$/.test(cardId)) return json({ error: "La oferta o tarjeta tokenizada no es válida." }, 400);
    const headers = { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json", "Duffel-Version": "v2" };
    const response = await fetch(`https://api.duffel.com/air/offers/${encodeURIComponent(offerId)}/actions/price`, {
      method: "POST",
      headers,
      body: JSON.stringify({ data: { intended_payment_methods: [{ type: "card", card_id: cardId }] } }),
      signal: AbortSignal.timeout(20000),
    });
    const payload = await response.json().catch(() => ({}));
    const offer = payload?.data;
    if (!response.ok || !offer?.id || offer.total_amount == null || !offer.total_currency) {
      const providerMessage = Array.isArray(payload?.errors) ? payload.errors.map((e: any) => clean(e?.message || e?.title, 160)).filter(Boolean).join("; ") : "";
      return json({ error: providerMessage || "El proveedor no ha podido confirmar el precio final. No se ha creado ninguna reserva." }, response.status === 404 ? 409 : 502);
    }
    return json({ offer: { id: offer.id, total_amount: String(offer.total_amount), total_currency: String(offer.total_currency), live_mode: offer.live_mode === true } });
  } catch (error) {
    return json({ error: error instanceof Error && error.name === "TimeoutError" ? "La consulta del precio final ha tardado demasiado. No se ha enviado ninguna orden." : "No se pudo consultar el precio final." }, 502);
  }
});
