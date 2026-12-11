import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowLeft, Settings, Mail, KeyRound, Bot, ChevronRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";

export default function AccountSettings() {
  const { preference, refreshPref } = useOutletContext();
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  if (!preference) return <Loader label={t("profile.loadingProfile")} />;
  const save = async (e) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    setSaving(true);
    try {
      await base44.entities.Preference.update(preference.id, { name: clean });
      try { await base44.auth.updateMe({ full_name: clean }); } catch {}
      await refreshPref();
      toast({ title: t("account.updated"), description: t("account.nameSaved") });
    } catch (error) {
      toast({ title: t("account.saveFailed"), description: error?.message || t("account.tryAgain"), variant: "destructive" });
    } finally { setSaving(false); }
  };
  const reset = async () => {
    if (!supabase || !user?.email) { toast({ title: t("account.unavailable"), description: t("account.noCompatibleSession"), variant: "destructive" }); return; }
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo });
    if (error) toast({ title: t("account.resetFailed"), description: error.message, variant: "destructive" });
    else toast({ title: t("account.emailRequested"), description: t("account.resetEmailNote") });
  };
  return <main className="mx-auto max-w-2xl space-y-6 pb-8 pt-2">
    <Link to="/profile" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />{t("account.backToProfile")}</Link>
    <header><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary/50"><Settings className="h-6 w-6" /></div><h1 className="font-display text-3xl font-medium">{t("account.title")}</h1><p className="mt-2 text-sm text-muted-foreground">{t("account.description")}</p></header>
    <Link to="/groq-chat" className="group flex items-center gap-4 rounded-3xl border border-primary/20 bg-primary/[0.04] p-5 transition hover:border-primary/40 hover:bg-primary/[0.07] sm:p-6"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Bot className="h-6 w-6" /></div><div className="min-w-0 flex-1"><p className="font-medium">Hablar con Groq</p><p className="mt-1 text-sm text-muted-foreground">Abre un chat con el asistente de IA para resolver dudas y preparar viajes.</p></div><ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" /></Link>
    <section className="space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-6">
      <form onSubmit={save} className="space-y-4"><div className="space-y-2"><label htmlFor="account-name" className="text-sm font-medium">{t("account.displayName")}</label><input id="account-name" value={name || preference.name || ""} onChange={(e) => setName(e.target.value)} maxLength={80} required className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" /></div><button disabled={saving} className="rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground disabled:opacity-50">{saving ? t("account.saving") : t("account.saveName")}</button></form>
      <div className="border-t border-border pt-5"><div className="flex items-center gap-3"><Mail className="h-5 w-5 text-muted-foreground" /><div><p className="text-sm font-medium">{t("account.accessEmail")}</p><p className="mt-1 break-all text-sm text-muted-foreground">{user?.email || "No disponible"}</p></div></div><p className="mt-2 text-xs text-muted-foreground">{t("account.emailChangeNote")}</p></div>
      <div className="border-t border-border pt-5"><div className="flex items-center gap-3"><KeyRound className="h-5 w-5 text-muted-foreground" /><div><p className="text-sm font-medium">{t("account.password")}</p><p className="mt-1 text-sm text-muted-foreground">{t("account.resetInstructions")}</p></div></div><button type="button" onClick={reset} className="mt-3 rounded-full border border-border px-4 py-2.5 text-sm hover:bg-secondary/30">{t("account.sendInstructions")}</button></div>
    </section>
  </main>;
}
