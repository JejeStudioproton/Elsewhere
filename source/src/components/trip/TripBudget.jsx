import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Wallet, Trash2, TrendingDown } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CURRENCIES } from "@/lib/constants";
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
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: "food", amount: 0, currency: trip?.currency || "EUR", description: "", date: "", paid_by: "" });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["trip-expenses", tripId],
    queryFn: () => base44.entities.Expense.filter({ trip_id: tripId }, "-date", 500),
  });

  const totalBudget = trip?.total_budget || 0;
  const totalSpent = useMemo(() => expenses.reduce((sum, e) => sum + (e.amount || 0), 0), [expenses]);
  const remaining = totalBudget - totalSpent;
  const byCategory = useMemo(() => {
    const map = {};
    EXPENSE_CATEGORIES.forEach((c) => { map[c.value] = 0; });
    expenses.forEach((e) => { map[e.category] = (map[e.category] || 0) + (e.amount || 0); });
    return map;
  }, [expenses]);

  const openAdd = () => {
    setForm({ category: "food", amount: 0, currency: trip?.currency || "EUR", description: "", date: new Date().toISOString().slice(0, 10), paid_by: "" });
    setOpen(true);
  };

  const save = async () => {
    if (!form.amount || form.amount <= 0) return;
    await base44.entities.Expense.create({ ...form, trip_id: tripId });
    qc.invalidateQueries({ queryKey: ["trip-expenses", tripId] });
    setOpen(false);
  };

  const remove = async (id) => {
    await base44.entities.Expense.delete(id);
    qc.invalidateQueries({ queryKey: ["trip-expenses", tripId] });
  };

  const pct = totalBudget > 0 ? Math.min(100, (totalSpent / totalBudget) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl font-medium inline-flex items-center gap-2"><Wallet className="w-5 h-5 text-primary" strokeWidth={1.5} /> Budget</h3>
        <button onClick={openAdd} className="inline-flex items-center gap-1.5 text-sm px-3.5 py-2 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition">
          <Plus className="w-4 h-4" /> Add expense
        </button>
      </div>

      {/* Summary card */}
      <div className="rounded-3xl bg-card border border-border p-6">
        <div className="flex items-end justify-between mb-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Total spent</p>
            <p className="font-display text-3xl font-medium mt-1">{totalSpent} {trip?.currency || "EUR"}</p>
          </div>
          {totalBudget > 0 && (
            <div className="text-right">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Budget</p>
              <p className="font-display text-xl font-medium mt-1">{totalBudget} {trip?.currency || "EUR"}</p>
            </div>
          )}
        </div>
        {totalBudget > 0 && (
          <>
            <div className="h-2 rounded-full bg-secondary/40 overflow-hidden">
              <div className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
            </div>
            <p className={`text-sm mt-2 ${remaining < 0 ? "text-destructive" : "text-muted-foreground"}`}>
              {remaining >= 0 ? `${remaining} ${trip?.currency || "EUR"} remaining` : `${Math.abs(remaining)} ${trip?.currency || "EUR"} over budget`}
            </p>
          </>
        )}
      </div>

      {/* By category */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {EXPENSE_CATEGORIES.map((c) => (
          <div key={c.value} className="rounded-2xl bg-card border border-border p-4">
            <div className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium mb-2 ${c.color}`}>{t(`budget.category.${c.value}`)}</div>
            <p className="font-display text-lg font-medium">{byCategory[c.value] || 0} <span className="text-xs text-muted-foreground">{trip?.currency || "EUR"}</span></p>
          </div>
        ))}
      </div>

      {/* Expense list */}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading expenses…</p>
      ) : expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No expenses tracked yet. Add your first expense to start managing your budget.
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
                  <p className="text-sm font-medium truncate">{e.description || cat?.label || e.category}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.date ? new Date(e.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""}{e.paid_by ? ` · ${e.paid_by}` : ""}
                  </p>
                </div>
                <p className="text-sm font-medium">{e.amount} {e.currency}</p>
                <button onClick={() => remove(e.id)} className="p-1.5 rounded-lg hover:bg-destructive/10 opacity-0 group-hover:opacity-100 transition">
                  <Trash2 className="w-4 h-4 text-destructive" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add an expense</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Category</Label>
              <div className="flex flex-wrap gap-2">
                {EXPENSE_CATEGORIES.map((c) => (
                  <button key={c.value} onClick={() => set("category", c.value)} className={`px-3 py-1.5 rounded-full text-sm border transition ${form.category === c.value ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/40"}`}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Amount</Label><Input type="number" value={form.amount} onChange={(e) => set("amount", Number(e.target.value))} /></div>
              <div className="space-y-2"><Label>Currency</Label>
                <select value={form.currency} onChange={(e) => set("currency", e.target.value)} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm">
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2"><Label>Description</Label><Input value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Dinner at Le Bistrot" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} /></div>
              <div className="space-y-2"><Label>Paid by</Label><Input value={form.paid_by} onChange={(e) => set("paid_by", e.target.value)} placeholder="Leo" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>Add expense</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}