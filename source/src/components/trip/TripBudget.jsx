import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Wallet, Trash2, TrendingDown } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CURRENCIES, travelLabel } from "@/lib/constants";
import { useI18n } from "@/lib/I18nContext";

const EXPENSE_CATEGORIES = [
  { value: "accommodation", label: "Accommodation", color: "bg-blue-100 text-blue-700" },
  { value: "flights", label: "Flights", color: "bg-purple-100 text-purple-700" },
  { value: "food", label: "Food", color: "bg-amber-100 text-amber-700" },
  { value: "activities", label: "Activities", color: "bg-green-100 text-green-700" },
  { value: "transport", label: "Transport", color: "bg-cyan-100 text-cyan-700" },
  { value: "shopping", label: "Shopping", color: "bg-pink-100 text-pink-700" },
  { value: "other", label: "Other", color: "bg-gray-100 text-gray-700" },
];

export default function TripBudget({ tripId, trip }) {
  const qc = useQueryClient();
  const { t, language } = useI18n();
  const spanish = language === "Spanish";
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ category: "food", amount: 0, currency: trip?.currency || "EUR", description: "", date: "", paid_by: "" });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["trip-expenses", tripId],
    queryFn: () => base44.entities.Expense.filter({ trip_id: tripId }, "-date", 500),
  });

  const currency = trip?.currency || "EUR";
  const totalBudget = Math.max(0, Number(trip?.total_budget) || 0);
  // Never add amounts in different currencies: without an exchange rate that total would be misleading.
  const totalSpent = useMemo(() => expenses.reduce((sum, e) => sum + ((e.currency || currency) === currency ? (Number(e.amount) || 0) : 0), 0), [expenses, currency]);
  const otherCurrencyTotals = useMemo(() => expenses.reduce((totals, e) => {
    const code = e.currency || currency;
    if (code !== currency) totals[code] = (totals[code] || 0) + (Number(e.amount) || 0);
    return totals;
  }, {}), [expenses, currency]);
  const remaining = totalBudget - totalSpent;
  const byCategory = useMemo(() => {
    const map = {};
    EXPENSE_CATEGORIES.forEach((c) => { map[c.value] = 0; });
    expenses.filter((e) => (e.currency || currency) === currency).forEach((e) => { map[e.category] = (map[e.category] || 0) + (Number(e.amount) || 0); });
    return map;
  }, [expenses, currency]);

  const openAdd = () => {
    const now = new Date();
    const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    setError("");
    setForm({ category: "food", amount: "", currency, description: "", date: localDate, paid_by: "" });
    setOpen(true);
  };

  const save = async () => {
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) { setError(spanish ? "Introduce un importe mayor que cero." : "Enter an amount greater than zero."); return; }
    if (!form.currency) { setError(spanish ? "Selecciona una moneda." : "Select a currency."); return; }
    setSaving(true); setError("");
    try {
      await base44.entities.Expense.create({ ...form, amount, trip_id: tripId });
      await qc.invalidateQueries({ queryKey: ["trip-expenses", tripId] });
      setOpen(false);
    } catch (e) {
      setError(e?.message || (spanish ? "No se pudo guardar el gasto. Inténtalo de nuevo." : "The expense could not be saved. Please try again."));
    } finally { setSaving(false); }
  };

  const remove = async (id) => {
    if (!confirm(spanish ? "¿Eliminar este gasto? Esta acción no se puede deshacer." : "Delete this expense? This cannot be undone.")) return;
    setError("");
    try {
      await base44.entities.Expense.delete(id);
      await qc.invalidateQueries({ queryKey: ["trip-expenses", tripId] });
    } catch (e) { setError(e?.message || (spanish ? "No se pudo eliminar el gasto. Inténtalo de nuevo." : "The expense could not be deleted. Please try again.")); }
  };

  const pct = totalBudget > 0 ? Math.min(100, (totalSpent / totalBudget) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl font-medium inline-flex items-center gap-2"><Wallet className="w-5 h-5 text-primary" strokeWidth={1.5} /> {spanish ? "Presupuesto" : "Budget"}</h3>
        <button onClick={openAdd} className="inline-flex items-center gap-1.5 text-sm px-3.5 py-2 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition">
          <Plus className="w-4 h-4" /> {spanish ? "Añadir gasto" : "Add expense"}
        </button>
      </div>

      {/* Summary card */}
      <div className="rounded-3xl bg-card border border-border p-6">
        <div className="flex items-end justify-between mb-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground">{spanish ? "Total gastado" : "Total spent"}</p>
            <p className="font-display text-3xl font-medium mt-1">{totalSpent.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}</p>
          </div>
          {totalBudget > 0 && (
            <div className="text-right">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">{spanish ? "Presupuesto" : "Budget"}</p>
              <p className="font-display text-xl font-medium mt-1">{totalBudget.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}</p>
            </div>
          )}
        </div>
        {totalBudget > 0 && (
          <>
            <div className="h-2 rounded-full bg-secondary/40 overflow-hidden">
              <div className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
            </div>
            <p className={`text-sm mt-2 ${remaining < 0 ? "text-destructive" : "text-muted-foreground"}`}>
              {remaining >= 0 ? `${remaining.toLocaleString(spanish ? "es-ES" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency} ${spanish ? "disponibles" : "remaining"}` : `${Math.abs(remaining).toLocaleString(spanish ? "es-ES" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency} ${spanish ? "por encima del presupuesto" : "over budget"}`}
            </p>
          </>
        )}
      </div>

      {Object.keys(otherCurrencyTotals).length > 0 && <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm"><p className="font-medium">{spanish ? "Los gastos en otras monedas se muestran por separado" : "Expenses in other currencies are shown separately"}</p><p className="mt-1 text-muted-foreground">{spanish ? `Se excluyen del presupuesto en ${currency} porque no se ha aplicado ningún tipo de cambio.` : `They are excluded from the ${currency} budget totals because no exchange rate has been applied.`}</p><div className="mt-2 flex flex-wrap gap-2">{Object.entries(otherCurrencyTotals).map(([code, amount]) => <span key={code} className="rounded-full bg-background px-3 py-1 font-medium">{amount.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {code}</span>)}</div></div>}

      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      {/* By category */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {EXPENSE_CATEGORIES.map((c) => (
          <div key={c.value} className="rounded-2xl bg-card border border-border p-4">
            <div className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium mb-2 ${c.color}`}>{t(`budget.category.${c.value}`)}</div>
            <p className="font-display text-lg font-medium">{(byCategory[c.value] || 0).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs text-muted-foreground">{currency}</span></p>
          </div>
        ))}
      </div>

      {/* Expense list */}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{spanish ? "Cargando gastos…" : "Loading expenses…"}</p>
      ) : expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {spanish ? "Todavía no hay gastos registrados. Añade el primero para empezar a controlar el presupuesto." : "No expenses tracked yet. Add your first expense to start managing your budget."}
        </div>
      ) : (
        <div className="space-y-2">
          {expenses.map((e) => {
            const cat = EXPENSE_CATEGORIES.find((c) => c.value === e.category);
            return (
              <div key={e.id} className="group flex items-center gap-3 p-3 rounded-xl bg-card border border-border">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${cat?.color || "bg-gray-100 text-gray-700"}`}>
                  <TrendingDown className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{e.description || (cat ? travelLabel(cat.label, language) : travelLabel(e.category, language))}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.date ? new Date(`${e.date.slice(0, 10)}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : ""}{e.paid_by ? ` · ${e.paid_by}` : ""}
                  </p>
                </div>
                <p className="text-sm font-medium">{e.amount} {e.currency}</p>
                <button onClick={() => remove(e.id)} aria-label={spanish ? `Eliminar gasto ${e.description || (cat ? travelLabel(cat.label, language) : e.category)}` : `Delete expense ${e.description || cat?.label || e.category}`} className="p-1.5 rounded-lg hover:bg-destructive/10 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition">
                  <Trash2 className="w-4 h-4 text-destructive" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{spanish ? "Añadir un gasto" : "Add an expense"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <div className="space-y-2">
              <Label>{spanish ? "Categoría" : "Category"}</Label>
              <div className="flex flex-wrap gap-2">
                {EXPENSE_CATEGORIES.map((c) => (
                  <button key={c.value} onClick={() => set("category", c.value)} className={`px-3 py-1.5 rounded-full text-sm border transition ${form.category === c.value ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/40"}`}>
                    {travelLabel(c.label, language)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{spanish ? "Importe" : "Amount"}</Label><Input type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => set("amount", e.target.value)} /></div>
              <div className="space-y-2"><Label>{spanish ? "Moneda" : "Currency"}</Label>
                <select value={form.currency} onChange={(e) => set("currency", e.target.value)} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm">
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2"><Label>{spanish ? "Descripción" : "Description"}</Label><Input value={form.description} onChange={(e) => set("description", e.target.value)} placeholder={spanish ? "Cena en un restaurante" : "Dinner at Le Bistrot"} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>{spanish ? "Fecha" : "Date"}</Label><Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} /></div>
              <div className="space-y-2"><Label>{spanish ? "Pagado por" : "Paid by"}</Label><Input value={form.paid_by} onChange={(e) => set("paid_by", e.target.value)} placeholder={spanish ? "Nombre" : "Name"} /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>{spanish ? "Cancelar" : "Cancel"}</Button>
            <Button disabled={saving} onClick={save}>{saving ? (spanish ? "Guardando…" : "Saving…") : (spanish ? "Añadir gasto" : "Add expense")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}