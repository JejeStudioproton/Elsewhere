import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { saveActivityItem, saveTripDayItem } from "@/lib/tripWrites";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";

export default function AddToTripDialog({ place, open, onOpenChange, onAdded }) {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tripId, setTripId] = useState("");
  const [dayId, setDayId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [creatingTrip, setCreatingTrip] = useState(false);
  const [newTripName, setNewTripName] = useState("");
  const [newTripStart, setNewTripStart] = useState("");
  const [newTripEnd, setNewTripEnd] = useState("");

  const { data: trips = [], isLoading: loadingTrips, isError: tripsError } = useQuery({
    queryKey: ["trips-for-add"],
    queryFn: () => base44.entities.Trip.list("-start_date", 50),
    enabled: open,
    staleTime: 30_000,
  });

  // Use a query keyed by the selected trip to prevent slow responses from a
  // previously selected trip overwriting the current day's options.
  const { data: days = [], isLoading: loadingDays, isError: daysError } = useQuery({
    queryKey: ["trip-days-for-add", tripId],
    queryFn: () => base44.entities.TripDay.filter({ trip_id: tripId }, "day_number", 50),
    enabled: open && !!tripId,
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!open) {
      setTripId(""); setDayId(""); setError(""); setCreatingTrip(false);
      return;
    }
    const start = new Date(); const end = new Date(start); end.setDate(end.getDate() + 2);
    const toDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    setNewTripStart(toDate(start)); setNewTripEnd(toDate(end));
    const destination = String(place?.destination || place?.country || place?.name || "").trim();
    setNewTripName(destination ? `Viaje a ${destination}` : "Mi viaje");
  }, [open, place?.name, place?.destination, place?.country]);

  useEffect(() => {
    if (days.length > 0 && !days.some((day) => day.id === dayId)) {
      setDayId(days[0].id);
    } else if (days.length === 0 && dayId) {
      setDayId("");
    }
  }, [days, dayId]);

  const submit = async () => {
    if (creatingTrip) {
      if (!newTripName.trim()) return setError("Escribe un nombre para el viaje.");
      if (!newTripStart || !newTripEnd || newTripEnd < newTripStart) return setError("Comprueba las fechas del viaje.");
      setSaving(true); setError("");
      try {
        const destination = String(place?.destination || place?.country || place?.name || "").trim();
        const trip = await base44.entities.Trip.create({ name: newTripName.trim(), destination,
          destination_country: place?.country || "", destination_lat: place?.latitude ?? place?.lat ?? null,
          destination_lng: place?.longitude ?? place?.lng ?? null, destination_place_id: place?.id || "",
          start_date: newTripStart, end_date: newTripEnd, adults: 1, children: 0, children_ages: [], total_budget: 0,
          currency: "EUR", interests: [], must_see_places: [place.name], special_requirements: "",
          cover_image: place.image || "", status: "planning" });
        if (!trip?.id) throw new Error("No se pudo crear el viaje.");
        const day = await saveTripDayItem({ trip_id: trip.id, date: newTripStart, day_number: 1, title: language === "Spanish" ? "Día 1" : "Day 1" });
        if (!day?.id) throw new Error("El viaje se creó, pero no se pudo crear su primer día.");
        await saveActivityItem({ trip_day_id: day.id, trip_id: trip.id, title: place.name, place_id: place.id,
          place_name: place.name, place_image: place.image || null, place_lat: place.latitude ?? place.lat ?? null,
          place_lng: place.longitude ?? place.lng ?? null, start_time: "", end_time: "",
          duration: place.estimated_duration || "", notes: place.description || "", order: 1 });
        await Promise.all([qc.invalidateQueries({ queryKey: ["my-trips"] }), qc.invalidateQueries({ queryKey: ["trips-for-add"] }), qc.invalidateQueries({ queryKey: ["trip-activities"] })]);
        onAdded?.(); onOpenChange(false); navigate(`/trip/${trip.id}`);
      } catch (err) { setError(err?.message || "No se pudo crear el viaje con este lugar."); }
      finally { setSaving(false); }
      return;
    }
    if (!tripId) {
      setError(t("addToTrip.chooseTrip"));
      return;
    }
    // Never create a duplicate day because loading the existing days failed.
    if (daysError) {
      setError("No se pudieron cargar los días del viaje. Vuelve a seleccionar el viaje e inténtalo de nuevo.");
      return;
    }
    if (loadingDays) return;

    setSaving(true);
    setError("");
    try {
      let day = dayId || days[0]?.id || "";
      if (!day) {
        const trip = trips.find((item) => item.id === tripId);
        const newDay = await saveTripDayItem({
          trip_id: tripId,
          date: trip?.start_date,
          day_number: 1,
          title: t("addToTrip.dayN", { n: 1 }),
        });
        if (!newDay?.id) throw new Error("No se pudo crear el día del viaje.");
        day = newDay.id;
      }

      const existing = await base44.entities.Activity.filter({ trip_day_id: day }, "order", 100);
      const order = (existing.length ? Math.max(...existing.map((activity) => Number(activity.order) || 0)) : 0) + 1;
      await saveActivityItem({
        trip_day_id: day,
        trip_id: tripId,
        title: place.name,
        place_id: place.id,
        place_name: place.name,
        place_image: place.image || null,
        place_lat: place.latitude ?? place.lat ?? null,
        place_lng: place.longitude ?? place.lng ?? null,
        start_time: "",
        end_time: "",
        duration: place.estimated_duration || "",
        notes: place.description || "",
        order,
      });

      await Promise.all([
        qc.invalidateQueries({ queryKey: ["trip-activities"] }),
        qc.invalidateQueries({ queryKey: ["trip-days-for-add", tripId] }),
      ]);
      onAdded?.();
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || t("addToTrip.couldNotAdd"));
    } finally {
      setSaving(false);
    }
  };

  const loading = loadingTrips || (!!tripId && loadingDays);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("addToTrip.title")}</DialogTitle>
          <DialogDescription>{t("addToTrip.desc", { name: place?.name || "" })}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2 -mt-1 mb-2">
          <Button type="button" variant={!creatingTrip ? "default" : "outline"} onClick={() => { setCreatingTrip(false); setError(""); }}>{language === "Spanish" ? "Añadir a un viaje" : "Add to a trip"}</Button>
          <Button type="button" variant={creatingTrip ? "default" : "outline"} onClick={() => { setCreatingTrip(true); setTripId(""); setDayId(""); setError(""); }}>{language === "Spanish" ? "Crear viaje con este lugar" : "Create trip with this place"}</Button>
        </div>
        {creatingTrip ? (
          <div className="space-y-4 py-2">
            <div><label className="text-sm font-medium">{language === "Spanish" ? "Nombre del viaje" : "Trip name"}</label><input value={newTripName} onChange={(e) => setNewTripName(e.target.value)} maxLength={80} className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm" /></div>
            <div className="rounded-xl border border-border bg-secondary/20 p-3"><p className="text-sm font-medium">{place?.name}</p><p className="text-xs text-muted-foreground mt-1">{[place?.destination, place?.address].filter(Boolean).join(" · ")}</p><p className="text-xs text-muted-foreground mt-2">{language === "Spanish" ? "Este lugar se añadirá automáticamente al primer día." : "This place will be added to the first day."}</p></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label className="text-sm font-medium">{language === "Spanish" ? "Fecha de inicio" : "Start date"}</label><input type="date" value={newTripStart} onChange={(e) => { setNewTripStart(e.target.value); if (newTripEnd && e.target.value > newTripEnd) setNewTripEnd(e.target.value); }} className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm" /></div><div><label className="text-sm font-medium">{language === "Spanish" ? "Fecha de fin" : "End date"}</label><input type="date" value={newTripEnd} min={newTripStart} onChange={(e) => setNewTripEnd(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm" /></div></div>
          </div>
        ) : loadingTrips ? (
          <Loader label={t("addToTrip.loadingTrips")} />
        ) : tripsError ? (
          <p className="text-sm text-destructive py-4">No se pudieron cargar tus viajes. Cierra esta ventana y vuelve a intentarlo.</p>
        ) : trips.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">{t("addToTrip.noTrips")}</p>
        ) : (
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium">{t("addToTrip.trip")}</label>
              <select
                value={tripId}
                onChange={(event) => {
                  setTripId(event.target.value);
                  setDayId("");
                  setError("");
                }}
                className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm"
              >
                <option value="">{t("addToTrip.selectTrip")}</option>
                {trips.map((trip) => <option key={trip.id} value={trip.id}>{trip.name} — {trip.destination}</option>)}
              </select>
            </div>

            {tripId && (
              <div>
                <label className="text-sm font-medium">{t("addToTrip.day")}</label>
                {loadingDays ? (
                  <Loader label="Cargando días del viaje…" />
                ) : daysError ? (
                  <p className="text-sm text-destructive mt-2">No se pudieron cargar los días de este viaje.</p>
                ) : (
                  <select
                    value={dayId}
                    onChange={(event) => setDayId(event.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    {days.length === 0 && <option value="">{t("addToTrip.createNewDay")}</option>}
                    {days.map((day) => <option key={day.id} value={day.id}>{day.title || t("addToTrip.dayN", { n: day.day_number })}</option>)}
                  </select>
                )}
              </div>
            )}
          </div>
        )}

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={submit} disabled={saving || (creatingTrip ? (!newTripName.trim() || !newTripStart || !newTripEnd || newTripEnd < newTripStart) : (loading || !tripId || trips.length === 0 || tripsError || daysError))}>
            {saving ? (language === "Spanish" ? "Creando…" : "Creating…") : (creatingTrip ? (language === "Spanish" ? "Crear viaje y añadir lugar" : "Create trip and add place") : t("addToTrip.addToTrip"))}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
