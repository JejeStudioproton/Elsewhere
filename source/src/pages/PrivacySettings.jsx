import { Link } from "react-router-dom";
import { useState } from "react";
import { ArrowLeft, Shield, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useI18n } from "@/lib/I18nContext";

export default function PrivacySettings() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [confirm, setConfirm] = useState(false);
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
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5 sm:p-6"><div><h2 className="font-medium">{t("privacy.accountData")}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{t("privacy.accountDataDesc")}</p></div><div className="rounded-2xl bg-secondary/25 p-4"><h2 className="text-sm font-medium">{t("privacy.localHistory")}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{t("privacy.localHistoryDesc")}</p></div>{!confirm ? <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm hover:border-destructive/40 hover:text-destructive"><Trash2 className="h-4 w-4" />{t("privacy.clearHistory")}</button> : <div className="space-y-3 rounded-2xl border border-destructive/30 p-4"><p className="text-sm">{t("privacy.confirmClear")}</p><div className="flex gap-2"><button onClick={clearHistory} className="rounded-full bg-destructive px-4 py-2 text-sm text-destructive-foreground">{t("privacy.yesClear")}</button><button onClick={() => setConfirm(false)} className="rounded-full border border-border px-4 py-2 text-sm">{t("common.cancel")}</button></div></div>}</section>
  </main>;
}
