import { useEffect, useState } from "react";
import { Check, Plus, Trash2, Luggage, ListChecks, FileText } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";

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
  const [syncStatus, setSyncStatus] = useState("loading");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [userId, setUserId] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    const key = "elsewhere_trip_prep_" + tripId;
    async function load() {
      let localItems = null;
      try { localItems = JSON.parse(localStorage.getItem(key) || "null"); } catch {}
      if (!isSupabaseConfigured || !supabase) {
        if (active) { setItems(Array.isArray(localItems) ? localItems : DEFAULT_ITEMS); setSyncStatus("local"); setReady(true); }
        return;
      }
      try {
        const auth = await supabase.auth.getUser();
        if (auth.error) throw auth.error;
        const uid = auth.data && auth.data.user && auth.data.user.id;
        if (!uid) throw new Error("No hay sesión activa.");
        const remote = await supabase.from("trip_prep_items").select("items, updated_at, created_by_id").eq("trip_id", tripId).maybeSingle();
        if (remote.error) throw remote.error;
        let nextItems;
        let savedAt;
        if (remote.data && remote.data.created_by_id === uid && Array.isArray(remote.data.items)) {
          nextItems = remote.data.items; savedAt = remote.data.updated_at || null;
        } else {
          nextItems = Array.isArray(localItems) ? localItems : DEFAULT_ITEMS; savedAt = new Date().toISOString();
          const saved = await supabase.from("trip_prep_items").upsert({ trip_id: tripId, created_by_id: uid, items: nextItems, updated_at: savedAt }, { onConflict: "trip_id" });
          if (saved.error) throw saved.error;
        }
        if (active) { setItems(nextItems); setUserId(uid); setLastSyncedAt(savedAt); setSyncStatus("synced"); setReady(true); try { localStorage.setItem(key, JSON.stringify(nextItems)); } catch {} }
      } catch (error) {
        console.warn("Trip checklist sync unavailable", error);
        if (active) { setItems(Array.isArray(localItems) ? localItems : DEFAULT_ITEMS); setSyncStatus("error"); setReady(true); }
      }
    }
    setReady(false); load();
    return () => { active = false; };
  }, [tripId, retryCount]);

  useEffect(() => {
    if (!ready) return;
    const key = "elsewhere_trip_prep_" + tripId;
    try { localStorage.setItem(key, JSON.stringify(items)); } catch {}
    if (!userId || !supabase) return;
    const timer = setTimeout(async () => {
      setSyncStatus("saving");
      const savedAt = new Date().toISOString();
      const result = await supabase.from("trip_prep_items").upsert({ trip_id: tripId, created_by_id: userId, items: items, updated_at: savedAt }, { onConflict: "trip_id" });
      if (result.error) { setSyncStatus("error"); } else { setSyncStatus("synced"); setLastSyncedAt(savedAt); }
    }, 500);
    return () => clearTimeout(timer);
  }, [items, ready, tripId, userId, retryCount]);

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
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[11px] text-muted-foreground" role="status">{syncStatus === "loading" ? "Cargando lista…" : syncStatus === "saving" ? "Sincronizando cambios…" : syncStatus === "synced" ? "Sincronizada" + (lastSyncedAt ? " · " + new Date(lastSyncedAt).toLocaleString() : "") : syncStatus === "error" ? "No se pudo sincronizar. Los cambios siguen guardados en este dispositivo." : "Guardada en este dispositivo."}</p>{syncStatus === "error" && <button type="button" onClick={() => { setReady(false); setUserId(null); setSyncStatus("loading"); setRetryCount((count) => count + 1); }} className="text-xs font-medium text-primary underline underline-offset-2">Reintentar sincronización</button>}</div>
    </section>
  );
}
