import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Check, Globe, Bell } from "lucide-react";
import { LANGUAGES } from "@/lib/constants";
import { languageLabel } from "@/lib/translations";
import { useI18n } from "@/lib/I18nContext";

export function LanguageDialog({ open, onOpenChange, current, onSave }) {
  const { t, language } = useI18n();
  const [selected, setSelected] = useState(current || "English");
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) setSelected(current || "English"); }, [open, current]);

  const save = async () => {
    setSaving(true);
    try { await onSave(selected); onOpenChange(false); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="inline-flex items-center gap-2"><Globe className="w-5 h-5 text-primary" /> {t("settings.language")}</DialogTitle>
          <DialogDescription>{t("settings.languageDesc")}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2 py-2 max-h-[50vh] overflow-y-auto">
          {LANGUAGES.map((lang) => (
            <button
              key={lang}
              onClick={() => setSelected(lang)}
              className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm transition ${selected === lang ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}
            >
              {languageLabel(lang, language)}
              {selected === lang && <Check className="w-4 h-4 text-primary" />}
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? "…" : t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NotificationsDialog({ open, onOpenChange, prefs, onSave }) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    notify_trip_reminders: true,
    notify_recommendations: true,
    notify_reservations: true,
    notify_offers: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && prefs) {
      setForm({
        notify_trip_reminders: prefs.notify_trip_reminders ?? true,
        notify_recommendations: prefs.notify_recommendations ?? true,
        notify_reservations: prefs.notify_reservations ?? true,
        notify_offers: prefs.notify_offers ?? false,
      });
    }
  }, [open, prefs]);

  const items = [
    { key: "notify_trip_reminders", label: t("settings.tripReminders"), desc: t("settings.tripRemindersDesc") },
    { key: "notify_recommendations", label: t("settings.recommendations"), desc: t("settings.recommendationsDesc") },
    { key: "notify_reservations", label: t("settings.reservationReminders"), desc: t("settings.reservationRemindersDesc") },
    { key: "notify_offers", label: t("settings.travelOffers"), desc: t("settings.travelOffersDesc") },
  ];

  const save = async () => {
    setSaving(true);
    try { await onSave(form); onOpenChange(false); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="inline-flex items-center gap-2"><Bell className="w-5 h-5 text-primary" /> {t("settings.notifications")}</DialogTitle>
          <DialogDescription>{t("settings.notificationsDesc")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          {items.map((item) => (
            <div key={item.key} className="flex items-start justify-between gap-4 p-3 rounded-xl border border-border">
              <div className="min-w-0">
                <Label className="text-sm font-medium">{item.label}</Label>
                <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
              </div>
              <Switch
                checked={form[item.key]}
                onCheckedChange={(v) => setForm((f) => ({ ...f, [item.key]: v }))}
              />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? "…" : t("settings.savePrefs")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}