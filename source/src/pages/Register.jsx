import React, { useState } from "react";
import { Link } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Lock, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import { safeReturnTo } from "@/lib/authReturnTo";
import { useI18n } from "@/lib/I18nContext";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);
  const returnTo = safeReturnTo();
  const { t } = useI18n();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError(t("auth.passwordsDoNotMatch"));
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setError(t("auth.supabaseNotConfigured"));
      return;
    }
    setLoading(true);
    try {
      const base = import.meta.env.BASE_URL || "/";
      const emailRedirectTo = window.location.origin + base;
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo, data: { full_name: "" } },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        window.location.assign(returnTo === "/" ? base : returnTo);
      } else {
        setRegistered(true);
      }
    } catch (err) {
      setError(err.message || t("auth.registrationFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError("");
    if (!isSupabaseConfigured || !supabase) {
      setError("Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the deployment settings.");
      return;
    }
    const base = import.meta.env.BASE_URL || "/";
    const redirectTo = window.location.origin + base + (returnTo === "/" ? "" : returnTo.replace(/^\//, ""));
    const { error: authError } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (authError) setError(authError.message);
  };

  return (
    <AuthLayout icon={UserPlus} title={registered ? t("auth.checkEmail") : t("auth.createAccount")} subtitle={registered ? t("auth.confirmEmailSubtitle") : t("auth.createAccountSubtitle")} footer={<><span>{t("auth.alreadyHaveAccount")} </span><Link to="/login" className="text-primary font-medium hover:underline">{t("auth.login")}</Link></>}>
      {registered ? (
        <div className="rounded-lg bg-muted p-4 text-sm text-foreground">{t("auth.confirmationLinkSentTo")} <strong>{email}</strong>. {t("auth.confirmationNext")}</div>
      ) : (
        <>
          <Button variant="outline" className="w-full h-12 text-sm font-medium mb-6" onClick={handleGoogle}><GoogleIcon className="w-5 h-5 mr-2" />{t("auth.continueGoogle")}</Button>
          <div className="relative mb-6"><div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div><div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-3 text-muted-foreground">{t("common.or")}</span></div></div>
          {error && <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="email">{t("auth.email")}</Label><div className="relative"><Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" /><Input id="email" type="email" autoComplete="email" placeholder={t("auth.emailPlaceholder")} value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10 h-12" required /></div></div>
            <div className="space-y-2"><Label htmlFor="password">{t("auth.password")}</Label><div className="relative"><Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" /><Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10 h-12" minLength={8} required /></div></div>
            <div className="space-y-2"><Label htmlFor="confirmPassword">{t("auth.confirmPassword")}</Label><Input id="confirmPassword" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="h-12" minLength={8} required /></div>
            <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>{loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t("auth.creatingAccount")}</> : t("auth.createAccount")}</Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
