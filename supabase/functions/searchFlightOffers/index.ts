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
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && origin !== "https://jejestudioproton.github.io") {
    return json({ error: "Origen no permitido." }, 403);
  }
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Usa POST." }, 405);

  const clientId = Deno.env.get("AMADEUS_CLIENT_ID");
  const clientSecret = Deno.env.get("AMADEUS_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    return json({
      code: "PROVIDER_NOT_CONFIGURED",
      error: "La búsqueda de tarifas en Elsewhere necesita configurar AMADEUS_CLIENT_ID y AMADEUS_CLIENT_SECRET como secretos de Supabase. No se muestran precios simulados.",
      setupRequired: true,
    }, 503);
  }

  try {
    const body = await request.json();
    const originCode = clean(body.origin, 3).toUpperCase();
    const destinationCode = clean(body.destination, 3).toUpperCase();
    const departureDate = clean(body.departureDate, 10);
    const returnDate = clean(body.returnDate, 10);
    const adults = Math.max(1, Math.min(9, Math.floor(Number(body.adults) || 1)));
    const children = Math.max(0, Math.min(8, Math.floor(Number(body.children) || 0)));
    const currencyCode = /^[A-Z]{3}$/.test(clean(body.currency, 3).toUpperCase()) ? clean(body.currency, 3).toUpperCase() : "EUR";

    if (!/^[A-Z]{3}$/.test(originCode) || !/^[A-Z]{3}$/.test(destinationCode) || originCode === destinationCode) {
      return json({ code: "INVALID_AIRPORT", error: "Introduce códigos IATA válidos de tres letras para salida y destino (por ejemplo, TFS y MAD)." }, 400);
    }
    if (!validDate(departureDate) || Date.parse(departureDate) < Date.parse(new Date().toISOString().slice(0, 10))) {
      return json({ code: "INVALID_DEPARTURE_DATE", error: "La fecha de ida no es válida o ya ha pasado." }, 400);
    }
    if (returnDate && (!validDate(returnDate) || Date.parse(returnDate) < Date.parse(departureDate))) {
      return json({ code: "INVALID_RETURN_DATE", error: "La vuelta debe ser igual o posterior a la ida." }, 400);
    }

    const host = (Deno.env.get("AMADEUS_API_HOST") || "https://api.amadeus.com").replace(/\/$/, "");
    const tokenResponse = await fetch(`${host}/v1/security/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(12000),
    });
    if (!tokenResponse.ok) {
      return json({ code: "PROVIDER_AUTH_FAILED", error: "Amadeus no ha aceptado las credenciales configuradas. Revisa las claves y el entorno de API." }, 502);
    }
    const token = await tokenResponse.json();
    const params = new URLSearchParams({
      originLocationCode: originCode,
      destinationLocationCode: destinationCode,
      departureDate,
      adults: String(adults),
      currencyCode,
      max: "12",
    });
    if (children > 0) params.set("children", String(children));
    if (returnDate) params.set("returnDate", returnDate);
    const offersResponse = await fetch(`${host}/v2/shopping/flight-offers?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token.access_token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(18000),
    });
    const payload = await offersResponse.json().catch(() => ({}));
    if (!offersResponse.ok) {
      const providerMessage = Array.isArray(payload?.errors) ? clean(payload.errors[0]?.detail || payload.errors[0]?.title, 220) : "";
      return json({ code: "PROVIDER_SEARCH_FAILED", error: providerMessage || "El proveedor no ha podido completar la búsqueda. Comprueba los aeropuertos, fechas y límites de la cuenta." }, 502);
    }

    const dictionaries = payload.dictionaries || {};
    const offers = (Array.isArray(payload.data) ? payload.data : []).map((offer: Record<string, any>) => {
      const itineraries = (offer.itineraries || []).map((itinerary: Record<string, any>) => ({
        duration: itinerary.duration || null,
        segments: (itinerary.segments || []).map((segment: Record<string, any>) => ({
          from: segment.departure?.iataCode || "",
          to: segment.arrival?.iataCode || "",
          departureAt: segment.departure?.at || null,
          arrivalAt: segment.arrival?.at || null,
          carrier: segment.carrierCode || "",
          airline: dictionaries.carriers?.[segment.carrierCode] || segment.carrierCode || "",
          flightNumber: segment.number || "",
          stops: Math.max(0, (itinerary.segments?.length || 1) - 1),
        })),
      }));
      return {
        id: String(offer.id || ""),
        price: Number(offer.price?.grandTotal),
        currency: offer.price?.currency || currencyCode,
        totalDuration: itineraries.map((i: any) => i.duration).filter(Boolean),
        itineraries,
        validatingAirlines: (offer.validatingAirlineCodes || []).map((code: string) => dictionaries.carriers?.[code] || code),
        source: "Amadeus",
        bookingNote: "Oferta de búsqueda; el precio y las condiciones deben reconfirmarse antes de comprar.",
      };
    }).filter((offer: any) => Number.isFinite(offer.price) && offer.price >= 0);

    return json({
      source: "Amadeus",
      environment: host.includes("test.api.amadeus.com") ? "test" : "production",
      searchedAt: new Date().toISOString(),
      currency: currencyCode,
      count: offers.length,
      offers,
      message: offers.length ? "" : "El proveedor no devolvió tarifas para esta combinación. Prueba otras fechas o aeropuertos.",
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return json({ code: timedOut ? "PROVIDER_TIMEOUT" : "SEARCH_UNAVAILABLE", error: timedOut ? "El proveedor ha tardado demasiado. Inténtalo de nuevo." : "No se ha podido completar la búsqueda de vuelos en este momento." }, 502);
  }
});
