import { useState } from "react";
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
  const [trips, setTrips] = useState([]);
  const [days, setDays] = useState([]);
  const [tripId, setTripId] = useState("");
  const [dayId, setDayId] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useQuery({
    queryKey: ["trips-for-add"],
    queryFn: async () => {
      if (!open) return [];
      setLoading(true);
      const t = await base44.entities.Trip.list("-start_date", 50);
      setTrips(t);
      setLoading(false);
      return t;
    },
    enabled: open,
  });

  const loadDays = async (id) => {
    const d = await base44.entities.TripDay.filter({ trip_id: id }, "day_number", 50);
    setDays(d);
    setDayId(d[0]?.id || "");
  };

  const submit = async () => {
    if (!tripId) { setError(t("addToTrip.chooseTrip")); return; }
    setSaving(true); setError("");
    try {
      let day = dayId;
      if (!day) {
        const trip = trips.find((tp) => tp.id === tripId);
        const newDay = await saveTripDayItem({ trip_id: tripId, date: trip?.start_date, day_number: 1, title: t("addToTrip.dayN", { n: 1 }) });
        day = newDay.id;
      }
      const existing = await base44.entities.Activity.filter({ trip_day_id: day }, "order", 100);
      const order = (existing.length ? Math.max(...existing.map((a) => a.order || 0)) : 0) + 1;
      await saveActivityItem({
        trip_day_id: day, trip_id: tripId, title: place.name,
        place_id: place.id, place_name: place.name, place_image: place.image,
        place_lat: place.latitude || place.lat || null,
        place_lng: place.longitude || place.lng || null,
        start_time: "", end_time: "", duration: place.estimated_duration || "",
        notes: place.description || "", order,
      });
      qc.invalidateQueries({ queryKey: ["trip-activities"] });
      onAdded?.();
      onOpenChange(false);
      setTripId(""); setDays([]); setDayId("");
    } catch (err) {
      setError(err.message || t("addToTrip.couldNotAdd"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("addToTrip.title")}</DialogTitle>
          <DialogDescription>{t("addToTrip.desc", { name: place?.name || "" })}</DialogDescription>
        </DialogHeader>
        {loading ? (
          <Loader label={t("addToTrip.loadingTrips")} />
        ) : trips.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">{t("addToTrip.noTrips")}</p>
        ) : (
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium">{t("addToTrip.trip")}</label>
              <select value={tripId} onChange={(e) => { setTripId(e.target.value); loadDays(e.target.value); }} className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm">
                <option value="">{t("addToTrip.selectTrip")}</option>
                {trips.map((tp) => <option key={tp.id} value={tp.id}>{tp.name} — {tp.destination}</option>)}
              </select>
            </div>
            {tripId && (
              <div>
                <label className="text-sm font-medium">{t("addToTrip.day")}</label>
                <select value={dayId} onChange={(e) => setDayId(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm">
                  {days.length === 0 && <option value="">{t("addToTrip.createNewDay")}</option>}
                  {days.map((d) => <option key={d.id} value={d.id}>{d.title || t("addToTrip.dayN", { n: d.day_number })}</option>)}
                </select>
              </div>
            )}
          </div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={submit} disabled={saving || !tripId || trips.length === 0}>{saving ? t("addToTrip.adding") : t("addToTrip.addToTrip")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}