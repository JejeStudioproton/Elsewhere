const corsHeaders = {
  "Access-Control-Allow-Origin": "https://jejestudioproton.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function clean(value: unknown, max = 120): string {
  return String(value ?? "").trim().slice(0, max);
}
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && origin !== "https://jejestudioproton.github.io") return json({ error: "Origen no permitido." }, 403);
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Usa POST." }, 405);

  const clientId = Deno.env.get("AMADEUS_CLIENT_ID");
  const clientSecret = Deno.env.get("AMADEUS_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    return json({
      code: "PROVIDER_NOT_CONFIGURED",
      error: "La búsqueda de alojamientos dentro de Elsewhere requiere activar el proveedor de datos. No se muestran precios simulados.",
      setupRequired: true,
    }, 503);
  }

  try {
    const body = await request.json();
    const cityCode = clean(body.cityCode, 3).toUpperCase();
    const checkInDate = clean(body.checkInDate, 10);
    const checkOutDate = clean(body.checkOutDate, 10);
    const adults = Math.max(1, Math.min(9, Math.floor(Number(body.adults) || 1)));
    const rooms = Math.max(1, Math.min(8, Math.floor(Number(body.rooms) || 1)));
    const currency = /^[A-Z]{3}$/.test(clean(body.currency, 3).toUpperCase()) ? clean(body.currency, 3).toUpperCase() : "EUR";

    if (!/^[A-Z]{3}$/.test(cityCode)) return json({ code: "INVALID_CITY_CODE", error: "Introduce el código IATA de la ciudad (por ejemplo, PAR para París o MAD para Madrid)." }, 400);
    if (!validDate(checkInDate) || !validDate(checkOutDate) || checkInDate < new Date().toISOString().slice(0, 10) || checkOutDate <= checkInDate) {
      return json({ code: "INVALID_STAY_DATES", error: "Selecciona fechas válidas; la salida debe ser posterior a la entrada." }, 400);
    }

    const host = (Deno.env.get("AMADEUS_API_HOST") || "https://api.amadeus.com").replace(/\/$/, "");
    const tokenResponse = await fetch(host + "/v1/security/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(12000),
    });
    if (!tokenResponse.ok) return json({ code: "PROVIDER_AUTH_FAILED", error: "El proveedor no ha aceptado las credenciales de búsqueda." }, 502);
    const token = await tokenResponse.json();
    const auth = { Authorization: "Bearer " + token.access_token, Accept: "application/json" };

    const hotelParams = new URLSearchParams({ cityCode, radius: "20", radiusUnit: "KM", hotelSource: "ALL" });
    const hotelsResponse = await fetch(host + "/v1/reference-data/locations/hotels/by-city?" + hotelParams, {
      headers: auth, signal: AbortSignal.timeout(15000),
    });
    const hotelsPayload = await hotelsResponse.json().catch(() => ({}));
    if (!hotelsResponse.ok) {
      const detail = Array.isArray(hotelsPayload?.errors) ? clean(hotelsPayload.errors[0]?.detail || hotelsPayload.errors[0]?.title, 180) : "";
      return json({ code: "HOTEL_LOOKUP_FAILED", error: detail || "No se pudieron encontrar hoteles en esa ciudad. Prueba otro código IATA." }, 502);
    }
    const hotels = Array.isArray(hotelsPayload.data) ? hotelsPayload.data : [];
    const hotelIds = hotels.map((hotel: any) => clean(hotel.hotelId, 20)).filter(Boolean).slice(0, 10);
    if (!hotelIds.length) return json({ source: "Amadeus", searchedAt: new Date().toISOString(), offers: [], count: 0, message: "No se encontraron hoteles para esa ciudad en el proveedor." });

    const offerParams = new URLSearchParams({
      hotelIds: hotelIds.join(","),
      adults: String(adults),
      checkInDate,
      checkOutDate,
      roomQuantity: String(rooms),
      currency,
      bestRateOnly: "true",
    });
    const offersResponse = await fetch(host + "/v3/shopping/hotel-offers?" + offerParams, {
      headers: auth, signal: AbortSignal.timeout(18000),
    });
    const offersPayload = await offersResponse.json().catch(() => ({}));
    if (!offersResponse.ok) {
      const detail = Array.isArray(offersPayload?.errors) ? clean(offersPayload.errors[0]?.detail || offersPayload.errors[0]?.title, 180) : "";
      return json({ code: "HOTEL_OFFERS_FAILED", error: detail || "No se pudieron consultar precios para esas fechas. Prueba otras fechas o alojamientos." }, 502);
    }

    const offers = (Array.isArray(offersPayload.data) ? offersPayload.data : []).map((item: any) => {
      const hotel = item.hotel || {};
      const available = (item.offers || []).filter((offer: any) => Number.isFinite(Number(offer.price?.total)) && Number(offer.price.total) >= 0);
      const offer = available.sort((a: any, b: any) => Number(a.price.total) - Number(b.price.total))[0];
      if (!offer) return null;
      return {
        id: clean(offer.id || hotel.hotelId, 80),
        hotelId: clean(hotel.hotelId, 20),
        name: clean(hotel.name || "Alojamiento", 160),
        cityCode: clean(hotel.cityCode || cityCode, 3),
        rating: clean(hotel.rating, 2),
        checkInDate,
        checkOutDate,
        price: Number(offer.price.total),
        currency: clean(offer.price.currency || currency, 3),
        roomType: clean(offer.room?.typeEstimated?.category || offer.room?.description?.text || "", 140),
        cancellation: clean(offer.policies?.cancellations?.[0]?.description?.text || "", 180),
        source: "Amadeus",
        bookingNote: "Precio indicativo del proveedor; confirma disponibilidad, impuestos y condiciones antes de reservar.",
      };
    }).filter(Boolean).sort((a: any, b: any) => a.price - b.price);

    return json({
      source: "Amadeus",
      environment: host.includes("test.api.amadeus.com") ? "test" : "production",
      searchedAt: new Date().toISOString(),
      currency,
      count: offers.length,
      offers,
      message: offers.length ? "" : "El proveedor no devolvió tarifas disponibles para esas fechas.",
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return json({ code: timedOut ? "PROVIDER_TIMEOUT" : "SEARCH_UNAVAILABLE", error: timedOut ? "El proveedor de alojamientos ha tardado demasiado. Inténtalo de nuevo." : "No se pudo completar la búsqueda de alojamientos." }, 502);
  }
});