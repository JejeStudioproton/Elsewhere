import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import ChipSelect from "@/components/ui/ChipSelect";
import Segmented from "@/components/ui/Segmented";
import { INTERESTS, PACES, BUDGETS, TRANSPORT, WALKING, CURRENCIES, LANGUAGES } from "@/lib/constants";
import { useI18n } from "@/lib/I18nContext";
import { languageLabel } from "@/lib/translations";

const empty = {
  name: "",
  interests: [],
  pace: "balanced",
  budget: "moderate",
  transportation: "public_transit",
  walking: "moderate",
  daily_start: "09:00",
  daily_end: "22:00",
  language: "English",
  currency: "USD",
};

export default function PreferenceForm({ initial, onSubmit, submitLabel, includeAccount = false, compactOnboarding = false }) {
  const { t, language } = useI18n();
  const [form, setForm] = useState({ ...empty, ...(initial || {}) });
  const [saving, setSaving] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name?.trim()) {
      setError(t("onboarding.errorName"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSubmit(form);
    } catch (err) {
      setError(err.message || t("common.error"));
      setSaving(false);
    }
  };

  const field = "space-y-2";
  const label = "text-sm font-medium text-foreground";

  return (
    <form onSubmit={submit} className="space-y-8">
      <div className={field}>
        <Label className={label}>{t("onboarding.yourName")}</Label>
        <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={t("onboarding.namePlaceholder")} className="h-12" />
      </div>

      <div className={field}>
        <Label className={label}>{t("onboarding.interests")}</Label>
        <p className="text-sm text-muted-foreground">{t("onboarding.interestsDesc")}</p>
        <ChipSelect options={INTERESTS} value={form.interests} onChange={(v) => set("interests", v)} multi />
      </div>

      {compactOnboarding && <button type="button" onClick={() => setShowMore((value) => !value)} className="w-full flex items-center justify-between rounded-2xl border border-border px-4 py-3 text-sm hover:border-primary/40 transition" aria-expanded={showMore}><span>{showMore ? t("onboarding.lessPrefs") : t("onboarding.morePrefs")}</span><span className="text-primary">{showMore ? "−" : "+"}</span></button>}
      {(!compactOnboarding || showMore) && <div className="space-y-8">
      <div className={field}>
        <Label className={label}>{t("onboarding.pace")}</Label>
        <Segmented options={PACES} value={form.pace} onChange={(v) => set("pace", v)} />
      </div>

      <div className={field}>
        <Label className={label}>{t("onboarding.budget")}</Label>
        <Segmented options={BUDGETS} value={form.budget} onChange={(v) => set("budget", v)} />
      </div>

      <div className={field}>
        <Label className={label}>{t("onboarding.transport")}</Label>
        <Segmented options={TRANSPORT} value={form.transportation} onChange={(v) => set("transportation", v)} />
      </div>

      <div className={field}>
        <Label className={label}>{t("onboarding.walking")}</Label>
        <Segmented options={WALKING} value={form.walking} onChange={(v) => set("walking", v)} columns={3} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={field}>
          <Label className={label}>{t("onboarding.dayStart")}</Label>
          <Input type="time" value={form.daily_start} onChange={(e) => set("daily_start", e.target.value)} className="h-12" />
        </div>
        <div className={field}>
          <Label className={label}>{t("onboarding.dayEnd")}</Label>
          <Input type="time" value={form.daily_end} onChange={(e) => set("daily_end", e.target.value)} className="h-12" />
        </div>
      </div>

      </div>}

      {includeAccount && (
        <div className="grid grid-cols-2 gap-4">
          <div className={field}>
            <Label className={label}>{t("settings.language")}</Label>
            <select value={form.language} onChange={(e) => set("language", e.target.value)} className="h-12 w-full rounded-xl border border-input bg-card px-3 text-sm">
              {LANGUAGES.map((l) => <option key={l} value={l}>{languageLabel(l, language)}</option>)}
            </select>
          </div>
          <div className={field}>
            <Label className={label}>{t("settings.currency")}</Label>
            <select value={form.currency} onChange={(e) => set("currency", e.target.value)} className="h-12 w-full rounded-xl border border-input bg-card px-3 text-sm">
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button type="submit" disabled={saving} className="w-full h-12 text-base font-medium">
        {saving ? t("common.saving") : (submitLabel || t("common.save"))}
      </Button>
    </form>
  );
}