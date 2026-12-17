import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, CalendarClock, Trash2, Pencil, MapPin, Users } from "lucide-react";
import TripBookingSearch from "@/components/trip/TripBookingSearch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CURRENCIES } from "@/lib/constants";
import { useI18n } from "@/lib/I18nContext";

export default function TripReservations({ tripId, currency, trip }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    type: "restaurant", name: "", date: "", time: "",
    location: "", party_size: 2, confirmation: "",
    cost: 0, currency: currency || "EUR", notes: "",
  });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const RES_TYPES = [
    { value: "restaurant", label: t("type.restaurant") },
    { value: "activity", label: t("type.activity") },
    { value: "transport", label: t("type.transport") },
    { value: "other", label: t("type.other") },
  ];

  const { data: reservations = [], isLoading } = useQuery({
    queryKey: ["trip-reservations", tripId],
    queryFn: () => base44.entities.Reservation.filter({ trip_id: tripId }, "date", 50),
  });

  const openAdd = () => {
    setEditing(null);
    setError("");
    setForm({ type: "restaurant", name: "", date: "", time: "", location: "", party_size: 2, confirmation: "", cost: "", currency: currency || "EUR", notes: "" });
    setOpen(true);
  };
  const openEdit = (r) => {
    setEditing(r);
    setError("");
    setForm({ ...r, cost: r.cost ?? "", currency: r.currency || currency || "EUR" });
    setOpen(true);
  };

  const save = async () => {
    const name = form.name.trim();
    const cost = form.cost === "" ? 0 : Number(form.cost);
    const partySize = Number(form.party_size);
    if (!name) { setError("Introduce el nombre de la reserva."); return; }
    if (!Number.isFinite(cost) || cost < 0) { setError("El coste debe ser cero o un importe positivo."); return; }
    if (!Number.isInteger(partySize) || partySize < 1) { setError("El número de personas debe ser al menos 1."); return; }
    setSaving(true);
    setError("");
    try {
      const payload = { ...form, name, cost, party_size: partySize, currency: form.currency || currency || "EUR" };
      if (editing) await base44.entities.Reservation.update(editing.id, payload);
      else await base44.entities.Reservation.create({ ...payload, trip_id: tripId });
      await qc.invalidateQueries({ queryKey: ["trip-reservations", tripId] });
      setOpen(false);
    } catch (e) {
      setError(e?.message || "No se pudo guardar la reserva. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!confirm(t("trip.deleteReservation"))) return;
    setError("");
    try {
      await base44.entities.Reservation.delete(id);
      await qc.invalidateQueries({ queryKey: ["trip-reservations", tripId] });
    } catch (e) {
      setError(e?.message || "No se pudo eliminar la reserva. Inténtalo de nuevo.");
    }
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">{t("trip.loadingReservations")}</p>;

  return (
    <div className="space-y-3">
      <TripBookingSearch trip={trip} kind="activities" />
      {error && !open && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl font-medium inline-flex items-center gap-2"><CalendarClock className="w-5 h-5 text-primary" strokeWidth={1.5} /> {t("trip.reservationsTitle")}</h3>
        <button onClick={openAdd} className="inline-flex items-center gap-1.5 text-sm px-3.5 py-2 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition">
          <Plus className="w-4 h-4" /> {t("common.add")}
        </button>
      </div>

      {reservations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {t("trip.noReservations")}
        </div>
      ) : (
        <div className="space-y-3">
          {reservations.map((r) => (
            <div key={r.id} className="group rounded-2xl bg-card border border-border p-4 flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-primary/8 flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5 text-primary" strokeWidth={1.5} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium break-words">{r.name}</p>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-secondary/40 text-primary capitalize">{r.type}</span>
                </div>
                <div className="flex flex-wrap gap-3 mt-1.5 text-xs text-muted-foreground">
                  {r.date && <span>{new Date(`${String(r.date).slice(0, 10)}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })}</span>}
                  {r.time && <span>{r.time}</span>}
                  {r.location && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{r.location}</span>}
                  {r.party_size > 0 && <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{r.party_size}</span>}
                </div>
                {(r.confirmation || Number(r.cost) > 0) && (
                  <div className="flex flex-wrap gap-3 mt-2 text-xs">
                    {r.confirmation && <span className="text-muted-foreground">{t("trip.confirmationLabel")} {r.confirmation}</span>}
                    {Number(r.cost) > 0 && <span className="font-medium text-foreground">{Number(r.cost).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {r.currency || currency || "EUR"}</span>}
                  </div>
                )}
                {r.notes && <p className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap break-words">{r.notes}</p>}
              </div>
              <div className="flex flex-col gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition">
                <button aria-label={`Editar reserva ${r.name}`} onClick={() => openEdit(r)} className="p-2 rounded-lg hover:bg-secondary/50 focus-visible:outline focus-visible:outline-2"><Pencil className="w-4 h-4 text-muted-foreground" /></button>
                <button aria-label={`Eliminar reserva ${r.name}`} onClick={() => remove(r.id)} className="p-2 rounded-lg hover:bg-destructive/10 focus-visible:outline focus-visible:outline-2"><Trash2 className="w-4 h-4 text-destructive" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={(nextOpen) => { if (!saving) setOpen(nextOpen); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? t("trip.editReservation") : t("trip.addReservationTitle")}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2 max-h-[60vh] overflow-y-auto">
            {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <div className="space-y-2">
              <Label>{t("form.type")}</Label>
              <div className="flex flex-wrap gap-2">
                {RES_TYPES.map((tp) => (
                  <button type="button" key={tp.value} onClick={() => set("type", tp.value)} className={`px-3 py-1.5 rounded-full text-sm border transition ${form.type === tp.value ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/40"}`}>
                    {tp.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2"><Label>{t("form.name")}</Label><Input required value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Nombre de la reserva" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.date")}</Label><Input type="date" value={form.date || ""} onChange={(e) => set("date", e.target.value)} /></div>
              <div className="space-y-2"><Label>{t("form.time")}</Label><Input type="time" value={form.time || ""} onChange={(e) => set("time", e.target.value)} /></div>
            </div>
            <div className="space-y-2"><Label>{t("form.location")}</Label><Input value={form.location || ""} onChange={(e) => set("location", e.target.value)} placeholder="Dirección o zona" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.partySize")}</Label><Input type="number" min="1" step="1" value={form.party_size ?? 1} onChange={(e) => set("party_size", e.target.value === "" ? "" : Number(e.target.value))} /></div>
              <div className="space-y-2"><Label>{t("trip.confirmationLabel")}</Label><Input value={form.confirmation || ""} onChange={(e) => set("confirmation", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.cost")}</Label><Input type="number" min="0" step="0.01" value={form.cost ?? ""} onChange={(e) => set("cost", e.target.value === "" ? "" : e.target.value)} /></div>
              <div className="space-y-2"><Label>{t("form.currency")}</Label>
                <select value={form.currency || currency || "EUR"} onChange={(e) => set("currency", e.target.value)} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm">
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2"><Label>{t("form.notes")}</Label><Textarea value={form.notes || ""} onChange={(e) => set("notes", e.target.value)} rows={2} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button disabled={saving} onClick={save}>{saving ? "Guardando…" : editing ? t("common.save") : t("common.add")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}