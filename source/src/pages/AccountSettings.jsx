import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowLeft, Settings, Mail, KeyRound } from "lucide-react";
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
      toast({ title: "Cuenta actualizada", description: "El nombre del perfil se ha guardado." });
    } catch (error) {
      toast({ title: "No se pudo guardar", description: error?.message || "Inténtalo de nuevo.", variant: "destructive" });
    } finally { setSaving(false); }
  };
  const reset = async () => {
    if (!supabase || !user?.email) { toast({ title: "No disponible", description: "No hay una sesión compatible activa.", variant: "destructive" }); return; }
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo });
    if (error) toast({ title: "No se pudo solicitar el cambio", description: error.message, variant: "destructive" });
    else toast({ title: "Correo solicitado", description: "Si la cuenta permite recuperar la contraseña, recibirás instrucciones por correo." });
  };
  return <main className="mx-auto max-w-2xl space-y-6 pb-8 pt-2">
    <Link to="/profile" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Volver a Perfil</Link>
    <header><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary/50"><Settings className="h-6 w-6" /></div><h1 className="font-display text-3xl font-medium">Configuración de cuenta</h1><p className="mt-2 text-sm text-muted-foreground">Administra la información básica y el acceso a tu cuenta.</p></header>
    <section className="space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-6">
      <form onSubmit={save} className="space-y-4"><div className="space-y-2"><label htmlFor="account-name" className="text-sm font-medium">Nombre visible</label><input id="account-name" value={name || preference.name || ""} onChange={(e) => setName(e.target.value)} maxLength={80} required className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" /></div><button disabled={saving} className="rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground disabled:opacity-50">{saving ? "Guardando…" : "Guardar nombre"}</button></form>
      <div className="border-t border-border pt-5"><div className="flex items-center gap-3"><Mail className="h-5 w-5 text-muted-foreground" /><div><p className="text-sm font-medium">Correo de acceso</p><p className="mt-1 break-all text-sm text-muted-foreground">{user?.email || "No disponible"}</p></div></div><p className="mt-2 text-xs text-muted-foreground">Cambiar el correo requiere un flujo de verificación y no se modifica desde aquí.</p></div>
      <div className="border-t border-border pt-5"><div className="flex items-center gap-3"><KeyRound className="h-5 w-5 text-muted-foreground" /><div><p className="text-sm font-medium">Contraseña</p><p className="mt-1 text-sm text-muted-foreground">Solicita instrucciones para restablecerla por correo.</p></div></div><button type="button" onClick={reset} className="mt-3 rounded-full border border-border px-4 py-2.5 text-sm hover:bg-secondary/30">Enviar instrucciones</button></div>
    </section>
  </main>;
}
