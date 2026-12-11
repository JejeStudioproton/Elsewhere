import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { saveActivityItem, saveTripDayItem } from "@/lib/tripWrites";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";

export default function AddToTripDialog({ place, open, onOpenChange, onAdded }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [tripId, setTripId] = useState("");
  const [dayId, setDayId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
      setTripId("");
      setDayId("");
      setError("");
    }
  }, [open]);

  useEffect(() => {
    if (days.length > 0 && !days.some((day) => day.id === dayId)) {
      setDayId(days[0].id);
    } else if (days.length === 0 && dayId) {
      setDayId("");
    }
  }, [days, dayId]);

  const submit = async () => {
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

        {loadingTrips ? (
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
          <Button onClick={submit} disabled={saving || loading || !tripId || trips.length === 0 || tripsError || daysError}>
            {saving ? t("addToTrip.adding") : t("addToTrip.addToTrip")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
