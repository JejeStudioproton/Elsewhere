import React, { useState } from "react";
import { Link } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, ArrowLeft, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { useI18n } from "@/lib/I18nContext";

export default function ForgotPassword() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!isSupabaseConfigured || !supabase) {
      setError(t("auth.supabaseNotConfigured"));
      return;
    }
    setLoading(true);
    try {
      const base = import.meta.env.BASE_URL || "/";
      const redirectTo = window.location.origin + base + "reset-password";
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (resetError) throw resetError;
      setSent(true);
    } catch (err) {
      setError(err.message || t("auth.resetEmailFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout icon={Mail} title={t("auth.resetPassword")} subtitle={t("auth.resetSubtitle")} footer={<Link to="/login" className="text-primary font-medium hover:underline"><ArrowLeft className="w-3 h-3 inline mr-1" />{t("auth.backToLogin")}</Link>}>
      {sent ? <p className="text-sm text-foreground text-center">{t("auth.resetEmailSent") }</p> : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div role="alert" className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
          <div className="space-y-2"><Label htmlFor="email">{t("auth.emailAddress")}</Label><div className="relative"><Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" /><Input id="email" type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10 h-12" required /></div></div>
          <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>{loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t("auth.sending")}</> : t("auth.sendResetLink")}</Button>
        </form>
      )}
    </AuthLayout>
  );
}
