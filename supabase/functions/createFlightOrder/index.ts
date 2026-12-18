const corsHeaders = {
  "Access-Control-Allow-Origin": "https://jejestudioproton.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function clean(v: unknown, max = 180): string { return String(v ?? "").trim().slice(0, max); }
function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day && date <= new Date();
}
function isValidEmail(value: string): boolean {
  return value.length <= 180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return value.length <= 40 && digits.length >= 7 && digits.length <= 15;
}
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && origin !== "https://jejestudioproton.github.io") return json({ error: "Origen no permitido." }, 403);
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Usa POST." }, 405);
  const token = Deno.env.get("DUFFEL_ACCESS_TOKEN");
  if (!token) return json({ error: "Falta DUFFEL_ACCESS_TOKEN en Supabase." }, 503);
  if (Deno.env.get("DUFFEL_LIVE_BOOKING_ENABLED") !== "true" || Deno.env.get("DUFFEL_PAYMENTS_APPROVED") !== "true") {
    return json({ error: "La emisión y los cobros reales siguen desactivados hasta completar la autorización de producción y la revisión del responsable de la cuenta." }, 403);
  }
  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return json({ error: "El cuerpo de la solicitud debe ser JSON válido." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "La solicitud de reserva no tiene un formato válido." }, 400);
    }
    const offerId = clean(body.offerId, 100);
    const cardId = clean(body.cardId, 100);
    const threeDSecureSessionId = clean(body.threeDSecureSessionId, 100);
    const expectedAmount = clean(body.expectedAmount, 24);
    const expectedCurrency = clean(body.expectedCurrency, 3).toUpperCase();
    const passengers = Array.isArray(body.passengers) ? body.passengers : [];
    if (passengers.length > 9) {
      return json({ error: "La reserva admite como máximo 9 viajeros por solicitud." }, 400);
    }
    if (!/^off_[A-Za-z0-9_-]+$/.test(offerId) || !/^tcd_[A-Za-z0-9_-]+$/.test(cardId) || !/^3ds_[A-Za-z0-9_-]+$/.test(threeDSecureSessionId) || !/^\d+(?:\.\d{1,4})?$/.test(expectedAmount) || !/^[A-Z]{3}$/.test(expectedCurrency)) {
      return json({ error: "La oferta o la autorización de pago no es válida. Vuelve a iniciar el proceso." }, 400);
    }
    if (!passengers.length || passengers.some((p: any) => {
      const bornOn = clean(p?.born_on, 10);
      const email = clean(p?.email, 180);
      const phone = clean(p?.phone_number, 40);
      return !clean(p?.given_name, 80) ||
        !clean(p?.family_name, 80) ||
        !isValidDateOnly(bornOn) ||
        !["m", "f"].includes(clean(p?.gender, 20)) ||
        !isValidEmail(email) ||
        !isValidPhone(phone);
    })) {
      return json({ error: "Cada viajero debe incluir nombre, apellidos, una fecha de nacimiento válida, género, correo válido y teléfono válido." }, 400);
    }
    const apiHeaders = { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json", "Duffel-Version": "v2" };
    const offerResponse = await fetch(`https://api.duffel.com/air/offers/${encodeURIComponent(offerId)}`, { headers: apiHeaders, signal: AbortSignal.timeout(15000) });
    const offerPayload = await offerResponse.json().catch(() => ({}));
    const offer = offerPayload?.data;
    if (!offerResponse.ok || !offer?.id || !offer?.total_amount || !offer?.total_currency) {
      return json({ error: "La tarifa ha caducado o ya no está disponible. Busca vuelos otra vez antes de pagar." }, 409);
    }
    if (offer.live_mode !== true) {
      return json({ error: "Esta tarifa pertenece al entorno de pruebas. No se puede emitir un billete real con ella." }, 409);
    }
    if (String(offer.total_amount) !== expectedAmount || offer.total_currency !== expectedCurrency) {
      return json({ error: "El precio o la moneda han cambiado desde la última confirmación. No se ha enviado ninguna orden; vuelve a consultar y confirma el total actualizado." }, 409);
    }
    if (Number(offer.passengers?.length || 0) !== passengers.length) {
      return json({ error: "El número de viajeros no coincide con la tarifa. Vuelve a buscar con el número correcto de adultos." }, 400);
    }
    const orderResponse = await fetch("https://api.duffel.com/air/orders", {
      method: "POST",
      headers: apiHeaders,
      body: JSON.stringify({ data: {
        type: "instant",
        selected_offers: [offerId],
        passengers: passengers.map((p: any) => ({
          given_name: clean(p.given_name, 80),
          family_name: clean(p.family_name, 80),
          born_on: clean(p.born_on, 10),
          gender: clean(p.gender, 20),
          title: ["mr","ms","mrs","miss","mx"].includes(clean(p.title, 10).toLowerCase()) ? clean(p.title, 10).toLowerCase() : "mx",
          email: clean(p.email, 180),
          phone_number: clean(p.phone_number, 40),
        })),
        payments: [{ type: "card", currency: offer.total_currency, amount: offer.total_amount, three_d_secure_session_id: threeDSecureSessionId }],
      } }),
      signal: AbortSignal.timeout(130000),
    });
    const orderPayload = await orderResponse.json().catch(() => ({}));
    if (!orderResponse.ok) {
      const providerMessage = Array.isArray(orderPayload?.errors) ? orderPayload.errors.map((e: any) => clean(e?.message || e?.title, 180)).filter(Boolean).join("; ") : "";
      return json({ error: providerMessage || "El proveedor no ha confirmado la reserva. No vuelvas a intentarlo automáticamente; comprueba el estado en la cuenta de Duffel antes de repetir el pago." }, 502);
    }
    const order = orderPayload?.data;
    if (!order?.id || !order?.booking_reference) {
      return json({ error: "El proveedor respondió sin una confirmación reconocible. Comprueba el estado de la reserva en Duffel antes de repetir el pago." }, 502);
    }
    return json({
      confirmed: true,
      orderId: order?.id || null,
      bookingReference: order?.booking_reference || null,
      status: order?.live_mode === true ? "live" : "test",
      totalAmount: order?.total_amount || offer.total_amount,
      currency: order?.total_currency || offer.total_currency,
      message: order?.id ? "El proveedor ha creado la reserva." : "El proveedor informa de que la reserva se ha procesado; los detalles pueden tardar en aparecer.",
    }, 201);
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return json({ error: timeout ? "El proveedor ha tardado demasiado. No repitas el pago hasta comprobar si la reserva existe." : "No se ha podido completar la reserva. Comprueba el estado con el proveedor antes de volver a pagar." }, 502);
  }
});