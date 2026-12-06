import { useEffect, useState } from "react";
import { Check, Plus, Trash2, Luggage, ListChecks, FileText } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

const DEFAULT_ITEMS = [
  { id: "passport", labelKey: "prep.passport", kind: "documents", done: false },
  { id: "booking", labelKey: "prep.booking", kind: "documents", done: false },
  { id: "charger", labelKey: "prep.charger", kind: "packing", done: false },
  { id: "medication", labelKey: "prep.essentials", kind: "packing", done: false },
  { id: "transport", labelKey: "prep.transport", kind: "tasks", done: false },
];

export default function TripPrepPanel({ tripId }) {
  const { t } = useI18n();
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({ packing: "", tasks: "", documents: "" });
  const [active, setActive] = useState("packing");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(`elsewhere_trip_prep_${tripId}`) || "null");
      setItems(Array.isArray(stored) ? stored : DEFAULT_ITEMS);
    } catch { setItems(DEFAULT_ITEMS); }
    setReady(true);
  }, [tripId]);

  useEffect(() => {
    if (ready) localStorage.setItem(`elsewhere_trip_prep_${tripId}`, JSON.stringify(items));
  }, [items, ready, tripId]);

  const tabs = [
    { id: "packing", label: t("prep.packing"), icon: Luggage },
    { id: "tasks", label: t("prep.tasks"), icon: ListChecks },
    { id: "documents", label: t("prep.documents"), icon: FileText },
  ];
  const current = items.filter((item) => item.kind === active);
  const done = current.filter((item) => item.done).length;
  const addItem = (event) => {
    event.preventDefault();
    const label = drafts[active].trim();
    if (!label) return;
    setItems((all) => [...all, { id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, label, kind: active, done: false }]);
    setDrafts((all) => ({ ...all, [active]: "" }));
  };

  return (
    <section className="rounded-3xl border border-border bg-card p-5 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{t("prep.eyebrow")}</p><h3 className="font-display text-xl font-medium mt-1">{t("prep.title")}</h3></div><p className="text-sm text-muted-foreground tabular-nums">{items.filter((i) => i.done).length}/{items.length}</p></div>
      <div className="h-1.5 rounded-full bg-secondary overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${items.length ? items.filter((i) => i.done).length / items.length * 100 : 0}%` }} /></div>
      <div className="flex gap-2 overflow-x-auto">
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => setActive(id)} className={`shrink-0 rounded-full px-3 py-2 text-sm inline-flex items-center gap-2 ${active === id ? "bg-primary text-primary-foreground" : "bg-secondary/40 text-foreground"}`} aria-pressed={active === id}><Icon className="w-4 h-4" />{label}</button>)}
      </div>
      <div className="space-y-2">
        {current.map((item) => <div key={item.id} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-secondary/20"><button type="button" aria-label={item.done ? t("prep.markUndone") : t("prep.markDone")} onClick={() => setItems((all) => all.map((x) => x.id === item.id ? { ...x, done: !x.done } : x))} className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${item.done ? "bg-primary border-primary text-primary-foreground" : "border-border"}`}>{item.done && <Check className="w-3.5 h-3.5" />}</button><span className={`text-sm flex-1 ${item.done ? "line-through text-muted-foreground" : ""}`}>{item.labelKey ? t(item.labelKey) : item.label}</span><button type="button" aria-label={t("prep.delete")} onClick={() => setItems((all) => all.filter((x) => x.id !== item.id))} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button></div>)}
        {!current.length && <p className="text-sm text-muted-foreground py-3">{t("prep.empty")}</p>}
      </div>
      <form onSubmit={addItem} className="flex gap-2"><input value={drafts[active]} onChange={(e) => setDrafts((all) => ({ ...all, [active]: e.target.value }))} placeholder={t("prep.addPlaceholder")} aria-label={t("prep.addPlaceholder")} className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm" /><button type="submit" className="inline-flex items-center justify-center rounded-xl bg-primary text-primary-foreground w-10 h-10" aria-label={t("prep.add")}><Plus className="w-4 h-4" /></button></form>
      <p className="text-[11px] text-muted-foreground">{t("prep.localNotice")}</p>
    </section>
  );
}
