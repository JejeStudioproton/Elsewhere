import { useNavigate, Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PreferenceForm from "@/components/PreferenceForm";
import { img } from "@/lib/constants";
import { useI18n } from "@/lib/I18nContext";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";

export default function Onboarding() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { t } = useI18n();
  const {
    data: pref,
    isLoading,
    error: preferenceError,
  } = useQuery({
    queryKey: ["my-preference"],
    queryFn: async () => {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error(t("onboarding.dbNotConfigured"));
      }

      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) return null;

      const { data, error } = await supabase
        .from("preferences")
        .select("*")
        .eq("created_by_id", user.id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><div className="w-8 h-8 border-4 border-secondary border-t-primary rounded-full animate-spin" /></div>;
  }

  if (pref) return <Navigate to="/home" replace />;

  const handleSubmit = async (form) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error("The database connection is not configured.");
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!user) throw new Error(t("onboarding.sessionExpired"));

    // Save the onboarding answers to Supabase, not the Base44 API.
    const { error: saveError } = await supabase.from("preferences").insert({
      name: form.name.trim(),
      interests: form.interests,
      pace: form.pace,
      budget: form.budget,
      transportation: form.transportation,
      walking: form.walking,
      daily_start: form.daily_start,
      daily_end: form.daily_end,
      language: form.language,
      currency: form.currency,
    });
    if (saveError) throw saveError;

    // Keep the user's display name in Supabase Auth metadata as well.
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        data: { full_name: form.name.trim(), name: form.name.trim() },
      });
      if (updateError) console.error("Could not update auth profile metadata:", updateError);
    } catch (error) {
      console.error("Could not update auth profile metadata:", error);
    }

    await qc.invalidateQueries({ queryKey: ["my-preference"] });
    // The first guided tour is triggered only after successful onboarding.
    try { window.sessionStorage.setItem("elsewhere:start-tutorial-after-onboarding", "1"); } catch {}
    navigate("/home");
  };

  if (preferenceError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-5">
        <div className="max-w-md rounded-3xl bg-card border border-border p-6 text-center">
          <h1 className="font-display text-xl font-medium mb-3">{t("common.error")}</h1>
          <p className="text-sm text-muted-foreground mb-5">
            {t("onboarding.loadPreferencesFailed")}
          </p>
          <button
            type="button"
            onClick={() => qc.invalidateQueries({ queryKey: ["my-preference"] })}
            className="rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-5 md:px-8 py-8 md:py-12">
        <div className="text-center mb-8 rounded-[2rem] bg-primary/[0.04] border border-primary/10 px-5 py-8 md:px-10">
          <div className="w-16 h-16 mx-auto rounded-2xl cover-img mb-6" style={{ backgroundImage: `url(${img("elsewhere-mark", 200, 200)})` }} />
          <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground mb-3">{t("onboarding.welcome")}</p>
          <h1 className="font-display text-3xl md:text-4xl font-medium text-balance">{t("onboarding.title")}</h1>
          <p className="text-muted-foreground mt-3 leading-relaxed">{t("onboarding.subtitle")}</p>
        </div>
        <div className="rounded-3xl bg-card border border-border p-6 md:p-8 shadow-sm">
          <PreferenceForm onSubmit={handleSubmit} submitLabel={t("onboarding.finish")} compactOnboarding />
        </div>
      </div>
    </div>
  );
}
