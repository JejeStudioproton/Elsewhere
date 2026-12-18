import { useEffect, useState } from "react";
import { DuffelCardForm, useDuffelCardFormActions, createThreeDSecureSession } from "@duffel/components";
import { LoaderCircle, ShieldCheck, X, CheckCircle2, AlertCircle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

const blankPassenger = () => ({ given_name: "", family_name: "", born_on: "", gender: "", title: "mx", email: "", phone_number: "" });
const money = (value, currency = "EUR") => Number.isFinite(Number(value)) ? Number(value).toLocaleString("es-ES", { style: "currency", currency }) : "Precio no disponible";

export default function TripFlightCheckout({ offer, adults = 1, onClose }) {
  const { ref, createCardForTemporaryUse } = useDuffelCardFormActions();
  const [clientKey, setClientKey] = useState("");
  const [clientKeyLoading, setClientKeyLoading] = useState(true);
  const [liveMode, setLiveMode] = useState(false);
  const [passengers, setPassengers] = useState(() => Array.from({ length: Math.max(1, Math.min(9, adults)) }, blankPassenger));
  const [authorized, setAuthorized] = useState(false);
  const [cardValid, setCardValid] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [pendingPrice, setPendingPrice] = useState(null);
  const [needsStatusCheck, setNeedsStatusCheck] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!supabase) { setError("El servicio de pago no está conectado."); setClientKeyLoading(false); return; }
      try {
        const { data, error: invokeError } = await supabase.functions.invoke("createDuffelClientKey", { body: {} });
        if (invokeError || data?.error) throw new Error(data?.error || invokeError?.message || "No se pudo preparar el pago.");
        if (!active) return;
        setClientKey(data.clientKey || "");
        setLiveMode(data.liveMode === true);
        if (data.liveMode !== true) setError("La cuenta de Duffel está en modo de pruebas. No se pueden emitir billetes reales hasta configurar y autorizar el entorno de producción.");
      } catch (e) { if (active) setError(e?.message || "No se pudo iniciar el checkout."); }
      finally { if (active) setClientKeyLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  const updatePassenger = (index, key, value) => setPassengers((current) => current.map((p, i) => i === index ? { ...p, [key]: value } : p));

  const completePayment = async (cardId, pricedOffer) => {
    let orderSubmissionStarted = false;
    try {
      setError("");
      const session = await createThreeDSecureSession(clientKey, cardId, pricedOffer.id || offer.id, [], true);
      const sessionId = session?.id || session?.three_d_secure_session_id;
      if (session?.status !== "ready_for_payment" || !sessionId) throw new Error("La autenticación bancaria no se ha completado. No se ha enviado la orden.");
      orderSubmissionStarted = true;
      const { data, error: orderError } = await supabase.functions.invoke("createFlightOrder", {
        body: { offerId: pricedOffer.id || offer.id, cardId, threeDSecureSessionId: sessionId, passengers,
          expectedAmount: String(pricedOffer.total_amount), expectedCurrency: pricedOffer.total_currency },
      });
      if (orderError || data?.error) throw new Error(data?.error || orderError?.message || "El proveedor no ha confirmado la reserva.");
      if (data?.confirmed !== true || !data?.orderId || !data?.bookingReference) throw new Error("No se recibió una confirmación verificable. No repitas el pago; comprueba el estado con el proveedor.");
      setConfirmation(data);
      setPendingPrice(null);
      setNeedsStatusCheck(false);
    } catch (e) {
      if (orderSubmissionStarted) setNeedsStatusCheck(true);
      setError(e?.message || "No se ha podido confirmar la compra. Comprueba el estado con el proveedor antes de volver a intentarlo.");
    } finally { setPaying(false); }
  };

  const onCardCreated = async (card) => {
    if (!card?.id) { setPaying(false); setError("El proveedor no ha creado un identificador de tarjeta seguro."); return; }
    try {
      setError("");
      const { data, error: priceError } = await supabase.functions.invoke("priceFlightOffer", { body: { offerId: offer.id, cardId: card.id } });
      if (priceError || data?.error || !data?.offer?.id || data?.offer?.total_amount == null || !data?.offer?.total_currency) {
        throw new Error(data?.error || priceError?.message || "No se pudo verificar el precio final con el proveedor.");
      }
      const pricedOffer = data.offer;
      if (Number(pricedOffer.total_amount) !== Number(offer.price) || pricedOffer.total_currency !== offer.currency) {
        setPendingPrice({ cardId: card.id, offer: pricedOffer });
        setPaying(false);
        return;
      }
      await completePayment(card.id, pricedOffer);
    } catch (e) {
      setError(e?.message || "No se pudo verificar el precio final. No se ha enviado ninguna orden.");
      setPaying(false);
    }
  };

  const startPayment = () => {
    if (needsStatusCheck) { setError("Antes de volver a enviar la orden, comprueba en Duffel si la reserva anterior llegó a crearse."); return; }
    if (!liveMode) { setError("El entorno actual no permite compras reales."); return; }
    if (!authorized) { setError("Necesitas confirmar que tienes autorización del adulto responsable del pago."); return; }
    if (passengers.some((p) => !p.given_name.trim() || !p.family_name.trim() || !p.born_on || !p.gender || !p.email.trim() || !p.phone_number.trim())) {
      setError("Completa todos los datos obligatorios de cada viajero, incluido el género requerido por el proveedor."); return;
    }
    if (passengers.some((p) => new Date(p.born_on).toString() === "Invalid Date" || p.born_on > new Date().toISOString().slice(0, 10))) {
      setError("Revisa las fechas de nacimiento."); return;
    }
    if (!cardValid) { setError("Completa y valida los datos de pago del formulario seguro."); return; }
    setError("");
    setPaying(true);
    createCardForTemporaryUse();
  };

  return <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="flight-checkout-title">
    <div className="max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-background text-foreground shadow-2xl sm:rounded-3xl">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-background/95 px-5 py-4 backdrop-blur"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Checkout seguro</p><h3 id="flight-checkout-title" className="text-xl font-semibold">Finalizar compra de vuelo</h3></div><button onClick={onClose} disabled={paying} className="rounded-full p-2 hover:bg-muted" aria-label="Cerrar"><X className="h-5 w-5" /></button></div>
      <div className="space-y-6 p-5 sm:p-7">
        {confirmation ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5"><CheckCircle2 className="mb-3 h-8 w-8 text-emerald-600" /><h4 className="text-lg font-semibold">Respuesta de reserva recibida</h4><p className="mt-2 text-sm">{confirmation.message}</p><p className="mt-3 text-sm">Referencia: <strong>{confirmation.bookingReference || confirmation.orderId || "Pendiente de confirmación final"}</strong></p><p className="mt-2 text-xs text-muted-foreground">Estado del proveedor: {confirmation.status === "live" ? "producción" : "pruebas"}. Conserva esta referencia y verifica el correo de confirmación antes de dar el viaje por cerrado.</p><button onClick={onClose} className="mt-5 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Cerrar</button></div> : <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-primary/5 p-4"><div><p className="text-sm font-semibold">{offer.validatingAirlines?.join(", ") || "Vuelo seleccionado"}</p><p className="mt-1 text-xs text-muted-foreground">{(offer.itineraries || []).map((it) => (it.segments || []).map((s) => s.from + " → " + s.to).join(" · ")).join(" / ")}</p></div><div className="text-right"><p className="text-2xl font-bold">{money(pendingPrice?.offer?.total_amount ?? offer.price, pendingPrice?.offer?.total_currency ?? offer.currency)}</p><p className="text-xs text-muted-foreground">Total mostrado por el proveedor; se vuelve a consultar antes de emitir</p></div></div>
          <section className="space-y-3"><h4 className="font-semibold">1. Datos de los viajeros</h4><p className="text-sm text-muted-foreground">Introduce los datos exactamente como aparecen en el documento de viaje. No se guardan en el historial local de Elsewhere.</p>{passengers.map((p, i) => <div key={i} className="space-y-3 rounded-2xl border p-4"><p className="text-sm font-semibold">Viajero {i + 1}</p><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs">Nombre<input value={p.given_name} onChange={(e) => updatePassenger(i, "given_name", e.target.value)} autoComplete="given-name" className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm" required /></label><label className="space-y-1 text-xs">Apellidos<input value={p.family_name} onChange={(e) => updatePassenger(i, "family_name", e.target.value)} autoComplete="family-name" className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm" required /></label><label className="space-y-1 text-xs">Fecha de nacimiento<input type="date" value={p.born_on} onChange={(e) => updatePassenger(i, "born_on", e.target.value)} className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm" required /></label><label className="space-y-1 text-xs">Tratamiento<select value={p.title} onChange={(e) => updatePassenger(i, "title", e.target.value)} className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm"><option value="mx">Mx / sin especificar</option><option value="mr">Sr.</option><option value="ms">Sra.</option><option value="mrs">Sra.</option><option value="miss">Srta.</option></select></label><label className="space-y-1 text-xs">Género requerido por el proveedor<select value={p.gender} onChange={(e) => updatePassenger(i, "gender", e.target.value)} className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm"><option value="">Selecciona</option><option value="m">Masculino</option><option value="f">Femenino</option></select></label><label className="space-y-1 text-xs">Correo electrónico<input type="email" value={p.email} onChange={(e) => updatePassenger(i, "email", e.target.value)} autoComplete="email" className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm" required /></label><label className="space-y-1 text-xs sm:col-span-2">Teléfono con prefijo de país<input type="tel" value={p.phone_number} onChange={(e) => updatePassenger(i, "phone_number", e.target.value)} autoComplete="tel" placeholder="+34 ..." className="mt-1 h-10 w-full rounded-lg border bg-background px-3 text-sm" required /></label></div></div>)}</section>
          <section className="space-y-3"><h4 className="font-semibold">2. Pago protegido</h4>{pendingPrice && <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"><strong>El precio ha cambiado.</strong><p className="mt-1">El proveedor devuelve {money(pendingPrice.offer.total_amount, pendingPrice.offer.total_currency)}. No se enviará la orden hasta que confirmes expresamente este total.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={paying} onClick={() => { setPaying(true); completePayment(pendingPrice.cardId, pendingPrice.offer); }} className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground">Confirmar nuevo precio</button><button type="button" disabled={paying} onClick={() => { setPendingPrice(null); setError("Compra cancelada porque cambió el precio."); }} className="rounded-lg border px-4 py-2">Cancelar compra</button></div></div>}<div className="flex items-start gap-2 rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" /><span>El formulario seguro de Duffel envía la tarjeta directamente al proveedor de pagos. Elsewhere no recibe ni almacena el número de tarjeta ni el CVC.</span></div>
            {clientKeyLoading ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Preparando el formulario seguro…</p> : clientKey && liveMode ? <div className="rounded-xl border p-4"><DuffelCardForm ref={ref} clientKey={clientKey} intent="to-create-card-for-temporary-use" onValidateSuccess={() => setCardValid(true)} onValidateFailure={() => setCardValid(false)} onCreateCardForTemporaryUseSuccess={onCardCreated} onCreateCardForTemporaryUseFailure={(e) => { setPaying(false); setError(e?.message || "No se ha podido validar la tarjeta."); }} /></div> : <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">{error || "El checkout real requiere Duffel en producción y autorización para pagos con tarjeta."}</div>}
          </section>
          <label className="flex items-start gap-3 rounded-xl border p-3 text-sm"><input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} className="mt-1" /><span>Confirmo que tengo autorización del adulto responsable y del titular del medio de pago para realizar esta compra. He revisado las condiciones de la tarifa y que el nombre de los viajeros es correcto.</span></label>
          {needsStatusCheck && <div role="alert" className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"><p className="font-semibold">No repitas el pago todavía.</p><p>La solicitud de reserva se envió, pero no se ha recibido una confirmación verificable. Comprueba primero en tu cuenta de Duffel si la orden existe. Solo si has confirmado que no existe, puedes desbloquear un nuevo intento.</p><button type="button" onClick={() => { setNeedsStatusCheck(false); setError("Has desbloqueado un nuevo intento. Comprueba de nuevo los datos y el precio antes de continuar."); }} className="rounded-lg border px-4 py-2 font-semibold">He comprobado Duffel y no existe la reserva</button></div>}
          {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button onClick={onClose} disabled={paying} className="rounded-xl border px-5 py-3 text-sm font-semibold">Cancelar</button><button onClick={startPayment} disabled={paying || clientKeyLoading || !clientKey || !liveMode} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">{paying ? <><LoaderCircle className="h-4 w-4 animate-spin" />Procesando con el proveedor…</> : "Pagar y reservar"}</button></div>
          <p className="text-xs text-muted-foreground">La compra puede ser no reembolsable según la tarifa. Si el proveedor tarda o devuelve un error ambiguo, no repitas el pago hasta comprobar si la reserva ya se creó.</p>
        </>}
      </div>
    </div>
  </div>;
}
