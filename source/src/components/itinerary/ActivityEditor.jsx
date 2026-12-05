import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/I18nContext";

const computeDuration = (s, e) => {
  if (!s || !e) return "";
  const [sh, sm] = s.split(":").map(Number);
  const [eh, em] = e.split(":").map(Number);
  let mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  if (mins <= 0) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
};

export default function ActivityEditor({ open, onOpenChange, days, activity, defaultDayId, onSave }) {
  const { t } = useI18n();
  const [form, setForm] = useState({ title: "", trip_day_id: "", start_time: "", end_time: "", duration: "", notes: "", place_name: "", place_id: "", place_image: "", place_lat: null, place_lng: null });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setError("");
      setForm({
        title: activity?.title || "",
        trip_day_id: activity?.trip_day_id || defaultDayId || days[0]?.id || "",
        start_time: activity?.start_time || "",
        end_time: activity?.end_time || "",
        duration: activity?.duration || "",
        notes: activity?.notes || "",
        place_name: activity?.place_name || "",
        place_id: activity?.place_id || "",
        place_image: activity?.place_image || "",
        place_lat: activity?.place_lat || null,
        place_lng: activity?.place_lng || null,
      });
    }
  }, [open, activity, defaultDayId, days]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.title.trim()) { setError(t("activity.errorTitle")); return; }
    if (!form.trip_day_id) { setError(t("activity.errorDay")); return; }
    setSaving(true); setError("");
    try {
      const duration = form.duration || computeDuration(form.start_time, form.end_time);
      await onSave({ ...form, duration });
      onOpenChange(false);
    } catch (err) {
      setError(err.message || t("activity.couldNotSave"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{activity ? t("activity.editTitle") : t("activity.addTitle")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>{t("form.title")}</Label>
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder={t("activity.titlePlaceholder")} />
          </div>
          <div className="space-y-2">
            <Label>{t("form.day")}</Label>
            <select value={form.trip_day_id} onChange={(e) => set("trip_day_id", e.target.value)} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm">
              {days.map((d) => <option key={d.id} value={d.id}>{d.title || t("addToTrip.dayN", { n: d.day_number })}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label>{t("form.place")} <span className="text-muted-foreground font-normal">{t("form.optional")}</span></Label>
            <Input value={form.place_name} onChange={(e) => set("place_name", e.target.value)} placeholder={t("activity.placePlaceholder")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("form.start")}</Label>
              <Input type="time" value={form.start_time} onChange={(e) => set("start_time", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("form.end")}</Label>
              <Input type="time" value={form.end_time} onChange={(e) => set("end_time", e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>{t("form.notes")}</Label>
            <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} placeholder={t("activity.notesPlaceholder")} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t("common.saving") : t("trip.saveActivity")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}