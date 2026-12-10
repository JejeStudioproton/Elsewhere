import { Link } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Shield, Trash2, Globe2, Loader2, LockKeyhole } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useI18n } from "@/lib/I18nContext";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";

export default function PrivacySettings() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { user } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const [isPrivate, setIsPrivate] = useState(true);
  const [loadingPrivacy, setLoadingPrivacy] = useState(true);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  const loadPrivacy = useCallback(async () => {
    if (!supabase || !user?.id) { setLoadingPrivacy(false); return; }
    const { data, error } = await supabase.from("profiles").select("is_private").eq("id", user.id).maybeSingle();
    if (error) toast({ title: t("privacy.loadVisibilityFailed"), description: error.message, variant: "destructive" });
    else setIsPrivate(data?.is_private !== false);
    setLoadingPrivacy(false);
  }, [user?.id, toast, t]);

  useEffect(() => { loadPrivacy(); }, [loadPrivacy]);

  const saveVisibility = async (nextPrivate) => {
    if (!supabase || !user?.id || savingPrivacy) return;
    const previous = isPrivate;
    setIsPrivate(nextPrivate);
    setSavingPrivacy(true);
    try {
      const { error } = await supabase.from("profiles").update({ is_private: nextPrivate }).eq("id", user.id);
      if (error) throw error;
      toast({ title: nextPrivate ? t("privacy.privateSaved") : t("privacy.publicSaved"), description: nextPrivate ? t("privacy.privateSavedDesc") : t("privacy.publicSavedDesc") });
    } catch (error) {
      setIsPrivate(previous);
      toast({ title: t("privacy.saveVisibilityFailed"), description: error.message, variant: "destructive" });
    } finally { setSavingPrivacy(false); }
  };

  const clearHistory = () => {
    try {
      localStorage.removeItem("elsewhere_recently_viewed");
      setConfirm(false);
      toast({ title: t("privacy.historyCleared"), description: t("privacy.historyClearedDesc") });
    } catch {
      toast({ title: t("privacy.historyClearFailed"), description: t("privacy.storageUnavailable"), variant: "destructive" });
    }
  };
  return <main className="mx-auto max-w-2xl space-y-6 pb-8 pt-2">
    <Link to="/profile" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />{t("common.backToProfile")}</Link>
    <header><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary/50"><Shield className="h-6 w-6" /></div><h1 className="font-display text-3xl font-medium">{t("profile.privacy")}</h1><p className="mt-2 text-sm text-muted-foreground">{t("privacy.description")}</p></header>
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5 sm:p-6">
      <div><h2 className="font-medium">{t("privacy.socialVisibility")}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{t("privacy.socialVisibilityDesc")}</p></div>
      {loadingPrivacy ? <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t("common.loading")}</div> : <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" disabled={savingPrivacy} onClick={() => saveVisibility(false)} aria-pressed={!isPrivate} className={"rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60 " + (!isPrivate ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border hover:border-primary/40")}><span className="flex items-center gap-2 font-semibold"><Globe2 className="h-5 w-5 text-primary" />{t("privacy.publicAccount")}</span><p className="mt-2 text-sm leading-5 text-muted-foreground">{t("privacy.publicAccountDesc")}</p><span className="mt-3 inline-flex text-xs font-semibold">{!isPrivate ? t("privacy.selected") : t("privacy.chooseVisibility")}</span></button>
        <button type="button" disabled={savingPrivacy} onClick={() => saveVisibility(true)} aria-pressed={isPrivate} className={"rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60 " + (isPrivate ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border hover:border-primary/40")}><span className="flex items-center gap-2 font-semibold"><LockKeyhole className="h-5 w-5 text-primary" />{t("privacy.privateAccount")}</span><p className="mt-2 text-sm leading-5 text-muted-foreground">{t("privacy.privateAccountDesc")}</p><span className="mt-3 inline-flex text-xs font-semibold">{isPrivate ? t("privacy.selected") : t("privacy.chooseVisibility")}</span></button>
      </div>}
      {savingPrivacy && <p className="text-xs text-muted-foreground">{t("common.saving")}</p>}
    </section>
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5 sm:p-6"><div><h2 className="font-medium">{t("privacy.accountData")}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{t("privacy.accountDataDesc")}</p></div><div className="rounded-2xl bg-secondary/25 p-4"><h2 className="text-sm font-medium">{t("privacy.localHistory")}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{t("privacy.localHistoryDesc")}</p></div>{!confirm ? <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm hover:border-destructive/40 hover:text-destructive"><Trash2 className="h-4 w-4" />{t("privacy.clearHistory")}</button> : <div className="space-y-3 rounded-2xl border border-destructive/30 p-4"><p className="text-sm">{t("privacy.confirmClear")}</p><div className="flex gap-2"><button onClick={clearHistory} className="rounded-full bg-destructive px-4 py-2 text-sm text-destructive-foreground">{t("privacy.yesClear")}</button><button onClick={() => setConfirm(false)} className="rounded-full border border-border px-4 py-2 text-sm">{t("common.cancel")}</button></div></div>}</section>
  </main>;
}
