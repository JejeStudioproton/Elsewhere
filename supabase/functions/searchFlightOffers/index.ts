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
function clean(value: unknown, max = 180): string {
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

  const token = Deno.env.get("DUFFEL_ACCESS_TOKEN");
  if (!token) return json({
    code: "PROVIDER_NOT_CONFIGURED",
    error: "Falta el secreto DUFFEL_ACCESS_TOKEN en Supabase. Añádelo en la sección de secretos de Edge Functions.",
    setupRequired: true,
  }, 503);

  try {
    const body = await request.json();
    const originCode = clean(body.origin, 3).toUpperCase();
    const destinationCode = clean(body.destination, 3).toUpperCase();
    const departureDate = clean(body.departureDate, 10);
    const returnDate = clean(body.returnDate, 10);
    const adults = Math.max(1, Math.min(9, Math.floor(Number(body.adults) || 1)));
    const children = Math.max(0, Math.min(8, Math.floor(Number(body.children) || 0)));

    if (!/^[A-Z]{3}$/.test(originCode) || !/^[A-Z]{3}$/.test(destinationCode) || originCode === destinationCode) {
      return json({ code: "INVALID_AIRPORT", error: "Introduce códigos IATA válidos de tres letras para salida y destino (por ejemplo, TFS y MAD)." }, 400);
    }
    if (!validDate(departureDate) || Date.parse(departureDate) < Date.parse(new Date().toISOString().slice(0, 10))) {
      return json({ code: "INVALID_DEPARTURE_DATE", error: "La fecha de ida no es válida o ya ha pasado." }, 400);
    }
    if (returnDate && (!validDate(returnDate) || Date.parse(returnDate) < Date.parse(departureDate))) {
      return json({ code: "INVALID_RETURN_DATE", error: "La vuelta debe ser igual o posterior a la ida." }, 400);
    }
    if (children > 0) {
      return json({ code: "CHILD_AGES_REQUIRED", error: "Para consultar tarifas con niños, Elsewhere debe pedir la edad de cada niño. Por ahora, busca con adultos solamente para evitar mostrar tarifas incorrectas." }, 400);
    }

    const slices: Record<string, string>[] = [{ origin: originCode, destination: destinationCode, departure_date: departureDate }];
    if (returnDate) slices.push({ origin: destinationCode, destination: originCode, departure_date: returnDate });

    const response = await fetch("https://api.duffel.com/air/offer_requests?return_offers=true", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Duffel-Version": "v2",
      },
      body: JSON.stringify({ data: {
        slices,
        passengers: Array.from({ length: adults }, () => ({ type: "adult" })),
        cabin_class: "economy",
      } }),
      signal: AbortSignal.timeout(25000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const providerError = Array.isArray(payload?.errors) ? payload.errors.map((e: any) => clean(e?.message || e?.title, 160)).filter(Boolean).join("; ") : "";
      const safeMessage = providerError || (response.status === 401 ? "Duffel ha rechazado el token. Comprueba que sea válido y corresponda al entorno de prueba." : "Duffel no ha podido completar la búsqueda. Comprueba las fechas, los aeropuertos y los permisos del token.");
      return json({ code: "PROVIDER_SEARCH_FAILED", error: safeMessage, providerStatus: response.status }, 502);
    }

    const rawOffers = Array.isArray(payload?.data?.offers) ? payload.data.offers : [];
    const offers = rawOffers.map((offer: any) => {
      const itineraries = (Array.isArray(offer.slices) ? offer.slices : []).map((slice: any) => {
        const segments = (Array.isArray(slice.segments) ? slice.segments : []).map((segment: any) => ({
          from: segment.origin?.iata_code || "",
          to: segment.destination?.iata_code || "",
          departureAt: segment.departing_at || null,
          arrivalAt: segment.arriving_at || null,
          carrier: segment.operating_carrier?.iata_code || segment.marketing_carrier?.iata_code || "",
          airline: segment.operating_carrier?.name || segment.marketing_carrier?.name || "Aerolínea",
          flightNumber: segment.marketing_carrier_flight_number || "",
        }));
        return {
          duration: slice.duration || null,
          segments: segments.map((segment: any) => ({ ...segment, stops: Math.max(0, segments.length - 1) })),
        };
      });
      return {
        id: String(offer.id || ""),
        price: Number(offer.total_amount),
        currency: offer.total_currency || "EUR",
        totalDuration: itineraries.map((i: any) => i.duration).filter(Boolean),
        itineraries,
        validatingAirlines: [...new Set((Array.isArray(offer.slices) ? offer.slices : []).flatMap((slice: any) =>
          (Array.isArray(slice.segments) ? slice.segments : []).map((segment: any) =>
            segment.operating_carrier?.name || segment.marketing_carrier?.name || "").filter(Boolean)))],
        source: "Duffel",
        bookingNote: "Oferta devuelta por Duffel; el precio y la disponibilidad deben reconfirmarse antes de comprar.",
      };
    }).filter((offer: any) => Number.isFinite(offer.price) && offer.price >= 0 && offer.itineraries.length > 0);

    return json({
      source: "Duffel",
      environment: payload?.data?.live_mode === true ? "production" : "test",
      searchedAt: new Date().toISOString(),
      currency: offers[0]?.currency || "EUR",
      count: offers.length,
      offers,
      message: offers.length ? "" : "Duffel no ha devuelto tarifas para esta combinación. Prueba otras fechas o aeropuertos; el entorno de pruebas puede devolver resultados limitados.",
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return json({
      code: timedOut ? "PROVIDER_TIMEOUT" : "SEARCH_UNAVAILABLE",
      error: timedOut ? "Duffel ha tardado demasiado. Inténtalo de nuevo." : "No se ha podido completar la búsqueda de vuelos en este momento.",
    }, 502);
  }
});
