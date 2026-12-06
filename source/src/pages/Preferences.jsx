import { Link, useNavigate } from "react-router-dom";
import { useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";
import PreferenceForm from "@/components/PreferenceForm";
import { useI18n } from "@/lib/I18nContext";
import { useToast } from "@/components/ui/use-toast";
import Loader from "@/components/Loader";

export default function Preferences() {
  const { preference, refreshPref } = useOutletContext();
  const { t } = useI18n();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSave = async (form) => {
    await base44.entities.Preference.update(preference.id, form);
    try { await base44.auth.updateMe({ full_name: form.name }); } catch {}
    await refreshPref();
    qc.invalidateQueries({ queryKey: ["my-trips"] });
    toast({ title: t("profile.prefsSaved") });
    navigate("/profile");
  };

  if (!preference) return <Loader label={t("profile.loadingProfile")} />;

  return (
    <div className="max-w-3xl mx-auto pt-2 pb-8 space-y-6">
      <Link to="/profile" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> {t("common.back")}
      </Link>
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-medium">{t("profile.travelPrefs")}</h1>
        <p className="text-muted-foreground mt-2">Personaliza los destinos y experiencias que Elsewhere te recomienda.</p>
      </div>
      <div className="rounded-3xl bg-card border border-border p-5 md:p-8 shadow-sm">
        <PreferenceForm initial={preference} onSubmit={handleSave} submitLabel={t("profile.savePrefs")} includeAccount />
      </div>
    </div>
  );
}
