import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, BedDouble, Trash2, Pencil, MapPin, CalendarDays } from "lucide-react";
import TripBookingSearch from "@/components/trip/TripBookingSearch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CURRENCIES } from "@/lib/constants";
import { formatDateRange } from "@/components/trip/TripCard";
import { useI18n } from "@/lib/I18nContext";

export default function TripAccommodation({ tripId, currency, trip }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: "", address: "", type: "hotel",
    check_in: "", check_out: "", confirmation: "",
    room: "", cost: 0, currency: currency || "EUR", notes: "",
  });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const ACC_TYPES = [
    { value: "hotel", label: t("type.hotel") },
    { value: "apartment", label: t("type.apartment") },
    { value: "hostel", label: t("type.hostel") },
    { value: "boutique", label: t("type.boutique") },
    { value: "resort", label: t("type.resort") },
    { value: "other", label: t("type.other") },
  ];

  const { data: accs = [], isLoading } = useQuery({
    queryKey: ["trip-accommodation", tripId],
    queryFn: () => base44.entities.Accommodation.filter({ trip_id: tripId }, "check_in", 50),
  });

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", address: "", type: "hotel", check_in: "", check_out: "", confirmation: "", room: "", cost: 0, currency: currency || "EUR", notes: "" });
    setOpen(true);
  };
  const openEdit = (a) => { setEditing(a); setForm(a); setOpen(true); };

  const save = async () => {
    if (!form.name.trim()) return;
    if (editing) await base44.entities.Accommodation.update(editing.id, form);
    else await base44.entities.Accommodation.create({ ...form, trip_id: tripId });
    qc.invalidateQueries({ queryKey: ["trip-accommodation", tripId] });
    setOpen(false);
  };

  const remove = async (id) => {
    if (!confirm(t("trip.deleteAccommodation"))) return;
    await base44.entities.Accommodation.delete(id);
    qc.invalidateQueries({ queryKey: ["trip-accommodation", tripId] });
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">{t("trip.loadingAccommodation")}</p>;

  return (
    <div className="space-y-3">
      <TripBookingSearch trip={trip} kind="stays" />
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl font-medium inline-flex items-center gap-2"><BedDouble className="w-5 h-5 text-primary" strokeWidth={1.5} /> {t("trip.accommodationTitle")}</h3>
        <button onClick={openAdd} className="inline-flex items-center gap-1.5 text-sm px-3.5 py-2 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition">
          <Plus className="w-4 h-4" /> {t("common.add")}
        </button>
      </div>

      {accs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {t("trip.noAccommodation")}
        </div>
      ) : (
        <div className="space-y-3">
          {accs.map((a) => (
            <div key={a.id} className="group rounded-2xl bg-card border border-border p-4 flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-primary/8 flex items-center justify-center shrink-0">
                <BedDouble className="w-5 h-5 text-primary" strokeWidth={1.5} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium">{a.name}</p>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-secondary/40 text-primary capitalize">{a.type}</span>
                </div>
                {a.address && <p className="text-sm text-muted-foreground inline-flex items-center gap-1 mt-1"><MapPin className="w-3.5 h-3.5" />{a.address}</p>}
                {(a.check_in || a.check_out) && (
                  <p className="text-sm text-muted-foreground inline-flex items-center gap-1 mt-1"><CalendarDays className="w-3.5 h-3.5" />{formatDateRange(a.check_in, a.check_out)}</p>
                )}
                <div className="flex flex-wrap gap-3 mt-2 text-xs text-muted-foreground">
                  {a.room && <span>{t("trip.room")} {a.room}</span>}
                  {a.confirmation && <span>{t("trip.confirmationLabel")} {a.confirmation}</span>}
                  {a.cost > 0 && <span className="font-medium text-foreground">{a.cost} {a.currency}</span>}
                </div>
              </div>
              <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition">
                <button onClick={() => openEdit(a)} className="p-1.5 rounded-lg hover:bg-secondary/50"><Pencil className="w-4 h-4 text-muted-foreground" /></button>
                <button onClick={() => remove(a.id)} className="p-1.5 rounded-lg hover:bg-destructive/10"><Trash2 className="w-4 h-4 text-destructive" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? t("trip.editAccommodation") : t("trip.addAccommodationTitle")}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2 max-h-[60vh] overflow-y-auto">
            <div className="space-y-2"><Label>{t("form.name")}</Label><Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Hotel Belvedere" /></div>
            <div className="space-y-2"><Label>{t("form.address")}</Label><Input value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="123 Rue de Rivoli, Paris" /></div>
            <div className="space-y-2">
              <Label>{t("form.type")}</Label>
              <div className="flex flex-wrap gap-2">
                {ACC_TYPES.map((tp) => (
                  <button key={tp.value} onClick={() => set("type", tp.value)} className={`px-3 py-1.5 rounded-full text-sm border transition ${form.type === tp.value ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/40"}`}>
                    {tp.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("form.checkIn")}</Label><Input type="date" value={form.check_in} onChange={(e) => set("check_in", e.target.value)} /></div>
              <div className="space-y-2"><Label>{t("form.checkOut")}</Label><Input type="date" value={form.check_out} onChange={(e) => set("check_out", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{t("trip.room")}</Label><Input value={form.room} onChange={(e) => set("room", e.target.value)} placeholder="Deluxe king" /></div>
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