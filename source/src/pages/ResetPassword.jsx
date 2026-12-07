import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Loader2, AlertTriangle } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { useI18n } from "@/lib/I18nContext";

export default function ResetPassword() {
  const { t } = useI18n();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError(t("auth.passwordsDoNotMatch"));
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setError(t("auth.supabaseNotConfigured"));
      return;
    }
    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setUpdated(true);
      window.setTimeout(() => navigate("/login"), 1800);
    } catch (err) {
      setError(err.message || t("auth.resetPasswordFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout icon={updated ? Lock : AlertTriangle} title={updated ? t("auth.passwordUpdated") : t("auth.newPassword")} subtitle={updated ? t("auth.passwordUpdatedSubtitle") : t("auth.newPasswordSubtitle")} footer={<Link to="/login" className="text-primary font-medium hover:underline">{t("auth.backToLogin")}</Link>}>
      {updated ? <p className="text-sm text-foreground text-center">{t("auth.canSignInNow")}</p> : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div role="alert" className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
          <div className="space-y-2"><Label htmlFor="password">{t("auth.newPassword")}</Label><div className="relative"><Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" /><Input id="password" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="pl-10 h-12" minLength={8} required /></div></div>
          <div className="space-y-2"><Label htmlFor="confirm">{t("auth.confirmPassword")}</Label><Input id="confirm" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="h-12" minLength={8} required /></div>
          <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>{loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t("auth.updatingPassword")}</> : t("auth.updatePassword")}</Button>
        </form>
      )}
    </AuthLayout>
  );
}
