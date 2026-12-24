import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Plane, Trash2, Pencil } from "lucide-react";
import TripBookingSearch from "@/components/trip/TripBookingSearch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CURRENCIES } from "@/lib/constants";
import { useI18n } from "@/lib/I18nContext";

export default function TripFlights({ tripId, currency, trip }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const FLIGHT_TYPES = [
    { value: "departure", label: t("type.departure") },
    { value: "return", label: t("type.return") },
    { value: "connection", label: t("type.connection") },
  ];

  const { data: flights = [], isLoading } = useQuery({
    queryKey: ["trip-flights", tripId],
    queryFn: () => base44.entities.Flight.filter({ trip_id: tripId }, "departure_time", 50),
  });

  const [form, setForm] = useState({
    type: "departure", airline: "", flight_number: "",
    departure_airport: "", arrival_airport: "",
    departure_time: "", arrival_time: "",
    terminal: "", gate: "", confirmation: "",
    cost: 0, currency: currency || "EUR", notes: "",
  });

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const openAdd = () => {
    setFormError("");
    setEditing(null);
    setForm({ type: "departure", airline: "", flight_number: "", departure_airport: "", arrival_airport: "", departure_time: "", arrival_time: "", terminal: "", gate: "", confirmation: "", cost: 0, currency: currency || "EUR", notes: "" });
    setOpen(true);
  };

  const openEdit = (f) => {
    setFormError("");
    setEditing(f);
    setForm(f);
    setOpen(true);
  };

  const save = async () => {
    if (saving) return;
    setFormError("");
    const departureAirport = String(form.departure_airport || "").trim().toUpperCase();
    const arrivalAirport = String(form.arrival_airport || "").trim().toUpperCase();
    if (!departureAirport || !arrivalAirport) {
      setFormError("Indica los aeropuertos de salida y llegada.");
      return;
    }
    if (departureAirport === arrivalAirport) {
      setFormError("La salida y la llegada no pueden ser el mismo aeropuerto.");
      return;
    }
    if (!form.departure_time || !form.arrival_time) {
      setFormError("Indica la fecha y hora de salida y llegada.");
      return;
    }
    const departure = new Date(form.departure_time);
    const arrival = new Date(form.arrival_time);
    if (Number.isNaN(departure.getTime()) || Number.isNaN(arrival.getTime()) || arrival <= departure) {
      setFormError("La llegada debe ser posterior a la salida. Comprueba también las fechas.");
      return;
    }
    const cost = Number(form.cost);
    if (!Number.isFinite(cost) || cost < 0) {
      setFormError("El coste debe ser un número igual o superior a cero.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        departure_airport: departureAirport,
        arrival_airport: arrivalAirport,
        cost,
        currency: CURRENCIES.includes(form.currency) ? form.currency : (currency || "EUR"),
      };
      let shouldPrepareExperience = !editing;
      if (editing) {
        const routeChanged =
          String(editing.departure_airport || "").toUpperCase() !== departureAirport ||
          String(editing.arrival_airport || "").toUpperCase() !== arrivalAirport ||
          String(editing.departure_time || "") !== String(payload.departure_time || "") ||
          String(editing.arrival_time || "") !== String(payload.arrival_time || "");
        shouldPrepareExperience = routeChanged;
        delete payload.id;
        delete payload.created_date;
        delete payload.updated_date;
        delete payload.created_by_id;
        delete payload.trip_id;
        await base44.entities.Flight.update(editing.id, payload);
      } else {
        await base44.entities.Flight.create({ ...payload, trip_id: tripId });
      }
      // Prepare the destination experience silently in the backend. Never block
      // saving the flight or show generation UI to the traveler.
      if (shouldPrepareExperience) {
        void base44.functions.invoke("prepareDestinationExperience", { trip_id: tripId, force: Boolean(editing && shouldPrepareExperience) })
          .catch((error) => console.warn("Background destination preparation failed:", error?.message || "unknown error"));
      }
      await qc.invalidateQueries({ queryKey: ["trip-flights", tripId] });
      setOpen(false);
    } catch (error) {
      setFormError(error?.message || "No se pudo guardar el vuelo. Comprueba la conexión e inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!confirm(t("trip.deleteFlight"))) return;
    await base44.entities.Flight.delete(id);
    qc.invalidateQueries({ queryKey: ["trip-flights", tripId] });
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">{t("trip.loadingFlights")}</p>;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold inline-flex items-center gap-2"><Plane className="w-4 h-4 text-primary" strokeWidth={1.5} /> ¿Tu vuelo no aparece en la búsqueda?</h3>
          <p className="mt-1 text-sm text-muted-foreground">Añádelo manualmente con los datos de tu billete. No necesitas encontrarlo en los resultados.</p>
        </div>
        <button onClick={openAdd} className="inline-flex shrink-0 items-center justify-center gap-1.5 text-sm px-4 py-2.5 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition">
          <Plus className="w-4 h-4" /> Añadir vuelo manualmente
        </button>
      </div>
      <TripBookingSearch trip={trip} kind="flights" />
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl font-medium inline-flex items-center gap-2"><Plane className="w-5 h-5 text-primary" strokeWidth={1.5} /> {t("trip.flightsTitle")}</h3>
      </div>

      {flights.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {t("trip.noFlights")}
        </div>
      ) : (
        <div className="space-y-3">
          {flights.map((f) => (
            <div key={f.id} className="group rounded-2xl bg-card border border-border p-4 flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-primary/8 flex items-center justify-center shrink-0">
                <Plane className="w-5 h-5 text-primary" strokeWidth={1.5} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-secondary/40 text-primary capitalize">{f.type}</span>
                  {f.airline && <span className="text-sm font-medium">{f.airline}</span>}
                  {f.flight_number && <span className="text-sm text-muted-foreground">{f.flight_number}</span>}
                </div>
                <div className="flex items-center gap-3 mt-2 text-sm">
                  <div>
                    <p className="font-medium">{f.departure_airport || "—"}</p>
                    <p className="text-xs text-muted-foreground">{f.departure_time || ""}</p>
                  </div>
                  <div className="flex-1 border-t border-dashed border-border mx-1" />
                  <div className="text-right">
                    <p className="font-medium">{f.arrival_airport || "—"}</p>
                    <p className="text-xs text-muted-foreground">{f.arrival_time || ""}</p>
                  </div>
                </div>
                {(f.terminal || f.gate || f.confirmation) && (
                  <div className="flex flex-wrap gap-3 mt-2 text-xs text-muted-foreground">
                    {f.terminal && <span>{t("trip.terminal")} {f.terminal}</span>}
                    {f.gate && <span>{t("trip.gate")} {f.gate}</span>}
                    {f.confirmation && <span>{t("trip.confirmationLabel")} {f.confirmation}</span>}
                  </div>
                )}
                {f.cost > 0 && <p className="text-sm font-medium mt-2">{f.cost} {f.currency}</p>}
              </div>
              <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition">
                <button onClick={() => openEdit(f)} className="p-1.5 rounded-lg hover:bg-secondary/50"><Pencil className="w-4 h-4 text-muted-foreground" /></button>
                <button onClick={() => remove(f.id)} className="p-1.5 rounded-lg hover:bg-destructive/10"><Trash2 className="w-4 h-4 text-destructive" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={(nextOpen) => { if (!saving) { setOpen(nextOpen); if (!nextOpen) setFormError(""); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? t("trip.editFlight") : t("trip.addFlightTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2 max-h-[60vh] overflow-y-auto">
            {formError && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{formError}</p>}
            <div className="space-y-2">
              <Label>{t("form.type")}</Label>
              <div className="flex gap-2">
                {FLIGHT_TYPES.map((tp) => (
                  <button key={tp.value} onClick={() => set("type", tp.value)} className={`flex-1 px-3 py-2 rounded-xl text-sm border transition ${form.type === tp.value ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/40"}`}>
                    {tp.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.airline")}</Label><Input value={form.airline} onChange={(e) => set("airline", e.target.value)} placeholder="Iberia" /></div>
              <div className="space-y-2"><Label>{t("form.flightNumber")}</Label><Input value={form.flight_number} onChange={(e) => set("flight_number", e.target.value)} placeholder="IB 1234" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.departureAirport")}</Label><Input value={form.departure_airport} onChange={(e) => set("departure_airport", e.target.value)} placeholder="MAD" /></div>
              <div className="space-y-2"><Label>{t("form.arrivalAirport")}</Label><Input value={form.arrival_airport} onChange={(e) => set("arrival_airport", e.target.value)} placeholder="CDG" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.departureTime")}</Label><Input type="datetime-local" value={form.departure_time} onChange={(e) => set("departure_time", e.target.value)} /></div>
              <div className="space-y-2"><Label>{t("form.arrivalTime")}</Label><Input type="datetime-local" value={form.arrival_time} onChange={(e) => set("arrival_time", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2"><Label>{t("trip.terminal")}</Label><Input value={form.terminal} onChange={(e) => set("terminal", e.target.value)} /></div>
              <div className="space-y-2"><Label>{t("trip.gate")}</Label><Input value={form.gate} onChange={(e) => set("gate", e.target.value)} /></div>
              <div className="space-y-2"><Label>{t("trip.confirmationLabel")}</Label><Input value={form.confirmation} onChange={(e) => set("confirmation", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.cost")}</Label><Input type="number" value={form.cost} onChange={(e) => set("cost", Number(e.target.value))} /></div>
              <div className="space-y-2"><Label>{t("form.currency")}</Label>
                <select value={form.currency} onChange={(e) => set("currency", e.target.value)} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm">
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2"><Label>{t("form.notes")}</Label><Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button disabled={saving} onClick={save}>{saving ? "Guardando…" : editing ? t("common.save") : t("trip.addFlight")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}