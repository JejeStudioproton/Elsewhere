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
    setForm({ type: "restaurant", name: "", date: "", time: "", location: "", party_size: 2, confirmation: "", cost: 0, currency: currency || "EUR", notes: "" });
    setOpen(true);
  };
  const openEdit = (r) => { setEditing(r); setForm(r); setOpen(true); };

  const save = async () => {
    if (!form.name.trim()) return;
    if (editing) await base44.entities.Reservation.update(editing.id, form);
    else await base44.entities.Reservation.create({ ...form, trip_id: tripId });
    qc.invalidateQueries({ queryKey: ["trip-reservations", tripId] });
    setOpen(false);
  };

  const remove = async (id) => {
    if (!confirm(t("trip.deleteReservation"))) return;
    await base44.entities.Reservation.delete(id);
    qc.invalidateQueries({ queryKey: ["trip-reservations", tripId] });
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">{t("trip.loadingReservations")}</p>;

  return (
    <div className="space-y-3">
      <TripBookingSearch trip={trip} kind="activities" />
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
                <div className="flex items-center gap-2">
                  <p className="font-medium">{r.name}</p>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-secondary/40 text-primary capitalize">{r.type}</span>
                </div>
                <div className="flex flex-wrap gap-3 mt-1.5 text-xs text-muted-foreground">
                  {r.date && <span>{new Date(r.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
                  {r.time && <span>{r.time}</span>}
                  {r.location && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{r.location}</span>}
                  {r.party_size > 0 && <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{r.party_size}</span>}
                </div>
                {(r.confirmation || r.cost > 0) && (
                  <div className="flex flex-wrap gap-3 mt-2 text-xs">
                    {r.confirmation && <span className="text-muted-foreground">{t("trip.confirmationLabel")} {r.confirmation}</span>}
                    {r.cost > 0 && <span className="font-medium text-foreground">{r.cost} {r.currency}</span>}
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition">
                <button onClick={() => openEdit(r)} className="p-1.5 rounded-lg hover:bg-secondary/50"><Pencil className="w-4 h-4 text-muted-foreground" /></button>
                <button onClick={() => remove(r.id)} className="p-1.5 rounded-lg hover:bg-destructive/10"><Trash2 className="w-4 h-4 text-destructive" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? t("trip.editReservation") : t("trip.addReservationTitle")}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2 max-h-[60vh] overflow-y-auto">
            <div className="space-y-2">
              <Label>{t("form.type")}</Label>
              <div className="flex flex-wrap gap-2">
                {RES_TYPES.map((tp) => (
                  <button key={tp.value} onClick={() => set("type", tp.value)} className={`px-3 py-1.5 rounded-full text-sm border transition ${form.type === tp.value ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/40"}`}>
                    {tp.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2"><Label>{t("form.name")}</Label><Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Le Bistrot Paul Bert" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.date")}</Label><Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} /></div>
              <div className="space-y-2"><Label>{t("form.time")}</Label><Input type="time" value={form.time} onChange={(e) => set("time", e.target.value)} /></div>
            </div>
            <div className="space-y-2"><Label>{t("form.location")}</Label><Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="Address or area" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.partySize")}</Label><Input type="number" min="1" value={form.party_size} onChange={(e) => set("party_size", Number(e.target.value))} /></div>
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
            <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button onClick={save}>{editing ? t("common.save") : t("common.add")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}