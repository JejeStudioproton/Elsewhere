import { useNavigate, Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import PreferenceForm from "@/components/PreferenceForm";
import { img } from "@/lib/constants";
import { useI18n } from "@/lib/I18nContext";

export default function Onboarding() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { t } = useI18n();
  const { data: pref, isLoading } = useQuery({
    queryKey: ["my-preference"],
    queryFn: async () => (await base44.entities.Preference.list())[0],
  });

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><div className="w-8 h-8 border-4 border-secondary border-t-primary rounded-full animate-spin" /></div>;
  }
  if (pref) return <Navigate to="/home" replace />;

  const handleSubmit = async (form) => {
    await base44.entities.Preference.create(form);
    try { await base44.auth.updateMe({ full_name: form.name }); } catch {}
    await qc.invalidateQueries({ queryKey: ["my-preference"] });
    navigate("/home");
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-xl mx-auto px-5 md:px-8 py-10 md:py-16">
        <div className="text-center mb-10">
          <div className="w-16 h-16 mx-auto rounded-2xl cover-img mb-6" style={{ backgroundImage: `url(${img("elsewhere-mark", 200, 200)})` }} />
          <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground mb-3">{t("onboarding.welcome")}</p>
          <h1 className="font-display text-3xl md:text-4xl font-medium text-balance">{t("onboarding.title")}</h1>
          <p className="text-muted-foreground mt-3 leading-relaxed">{t("onboarding.subtitle")}</p>
        </div>
        <div className="rounded-3xl bg-card border border-border p-6 md:p-8 shadow-sm">
          <PreferenceForm onSubmit={handleSubmit} submitLabel={t("onboarding.finish")} />
        </div>
      </div>
    </div>
  );
}