import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { useI18n } from "@/lib/I18nContext";
import { Camera, LogOut, Bookmark, Luggage, Settings, Bell, Globe, Coins, Shield, ChevronRight, Heart, Folder, Bot, Plug, Users, Images } from "lucide-react";
import FriendsPanel from "@/components/FriendsPanel";

import { LanguageDialog, NotificationsDialog } from "@/components/SettingsDialog";
import { useToast } from "@/components/ui/use-toast";
import { tripStatus } from "@/components/trip/TripCard";
import Loader from "@/components/Loader";

export default function Profile() {
  const { preference, refreshPref } = useOutletContext();
  const { user, logout } = useAuth();
  const { t, setLanguage } = useI18n();
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);

  const { data: trips = [] } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => base44.entities.Trip.list("-start_date", 100),
  });
  const { data: collections = [] } = useQuery({
    queryKey: ["my-collections"],
    queryFn: () => base44.entities.Collection.list("-created_date", 100),
  });
  const { data: items = [] } = useQuery({
    queryKey: ["all-collection-items"],
    queryFn: () => base44.entities.CollectionItem.list("-created_date", 500),
  });

  const handlePhoto = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    if (!supabase || !user?.id) {
      toast({ title: "No se pudo guardar la foto", description: "No hay una sesión de Supabase activa.", variant: "destructive" });
      return;
    }
    if (!file.type?.startsWith("image/") && !/\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/i.test(file.name || "")) {
      toast({ title: "Archivo no compatible", description: "Selecciona un archivo de imagen.", variant: "destructive" });
      return;
    }

    setUploading(true);
    try {
      // Normalize gallery images to JPEG and resize them. This avoids rejecting
      // photos only because their original format or file size differs.
      const imageUrl = URL.createObjectURL(file);
      let bitmap;
      try {
        if (typeof createImageBitmap === "function") {
          try {
            bitmap = await createImageBitmap(file);
          } catch {
            // Some browsers can decode a format through <img> even when
            // createImageBitmap does not support it.
          }
        }
        if (!bitmap) {
          bitmap = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error("Este formato de imagen no se puede abrir en el navegador. Prueba a exportarla como JPG o PNG."));
            image.src = imageUrl;
          });
        }
        const maxDimension = 1600;
        const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("El navegador no ha podido procesar esta imagen.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
        if (!blob) throw new Error("No se ha podido convertir la imagen a JPG. Prueba con otra foto.");
        if (blob.size > 5 * 1024 * 1024) throw new Error("La imagen sigue ocupando más de 5 MB después de optimizarla.");
        const safeName = (file.name || "profile-photo").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${user.id}/${Date.now()}-${safeName || "profile-photo"}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(path, blob, { cacheControl: "3600", upsert: false, contentType: "image/jpeg" });
        if (uploadError) throw uploadError;

        const { data } = supabase.storage.from("avatars").getPublicUrl(path);
        if (!data?.publicUrl) throw new Error("La foto se ha subido, pero no se pudo obtener su URL pública.");
        await base44.entities.Preference.update(preference.id, { photo: data.publicUrl });
        await refreshPref();
        toast({ title: t("profile.photoUpdated") });
      } finally {
        if (bitmap && typeof bitmap.close === "function") bitmap.close();
        URL.revokeObjectURL(imageUrl);
      }
    } catch (error) {
      console.error("Profile photo upload failed:", error);
      const detail = error?.message || "Error desconocido";
      const description = /bucket.*not found/i.test(detail)
        ? "Falta configurar el bucket avatars en Supabase."
        : /row-level security|policy|permission|unauthorized|forbidden/i.test(detail)
          ? "Supabase ha rechazado la subida por permisos. Hay que revisar la configuración del almacenamiento."
          : detail;
      toast({ title: "No se pudo guardar la foto", description, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleLogout = () => { logout(false); window.location.href = "/login"; };

  const saveLanguage = async (lang) => {
    await base44.entities.Preference.update(preference.id, { language: lang });
    setLanguage(lang); // Update the I18n provider so the UI changes immediately
    await refreshPref();
    toast({ title: t("profile.languageUpdated") });
  };

  const saveNotifications = async (prefs) => {
    await base44.entities.Preference.update(preference.id, prefs);
    await refreshPref();
    toast({ title: t("profile.notifSaved") });
  };

  const saveAccount = async (e) => {
    e.preventDefault();
    const cleanName = accountName.trim();
    if (!cleanName) {
      toast({ title: "Falta el nombre", description: "Escribe el nombre que quieres mostrar.", variant: "destructive" });
      return;
    }
    setSavingAccount(true);
    try {
      await base44.entities.Preference.update(preference.id, { name: cleanName });
      try { await base44.auth.updateMe({ full_name: cleanName }); } catch {}
      await refreshPref();
      toast({ title: "Cuenta actualizada", description: "El nombre del perfil se ha guardado." });
      setAccountOpen(false);
    } catch (error) {
      toast({ title: "No se pudo guardar la cuenta", description: error?.message || "Inténtalo de nuevo.", variant: "destructive" });
    } finally {
      setSavingAccount(false);
    }
  };

  const sendPasswordReset = async () => {
    if (!supabase || !user?.email) {
      toast({ title: "No se pudo enviar el correo", description: "No hay una sesión de cuenta compatible activa.", variant: "destructive" });
      return;
    }
    try {
      const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo });
      if (error) throw error;
      toast({ title: "Correo solicitado", description: `Si la cuenta permite recuperar la contraseña, recibirás instrucciones en ${user.email}.` });
    } catch (error) {
      toast({ title: "No se pudo solicitar el cambio", description: error?.message || "Inténtalo de nuevo.", variant: "destructive" });
    }
  };

  const clearRecentlyViewed = () => {
    try {
      localStorage.removeItem("elsewhere_recently_viewed");
      toast({ title: "Historial reciente borrado", description: "Se ha eliminado el historial local de lugares vistos en este navegador. Tus viajes y guardados no se han borrado." });
    } catch {
      toast({ title: "No se pudo borrar el historial", description: "El navegador no permite modificar el almacenamiento local.", variant: "destructive" });
    }
  };

  const initials = (preference?.name || user?.email || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const photo = preference?.photo;

  const upcoming = trips.filter((t) => ["upcoming", "ongoing", "planning"].includes(tripStatus(t))).length;
  const past = trips.filter((t) => tripStatus(t) === "completed").length;

  if (!preference) return <Loader label={t("profile.loadingProfile")} />;

  return (
    <div className="max-w-4xl mx-auto pt-2 pb-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-medium">{t("profile.title")}</h1>
        <p className="text-muted-foreground mt-2">{t("profile.subtitle")}</p>
      </div>

      {/* Identity card */}
      <div className="rounded-3xl bg-gradient-to-br from-primary/10 via-card to-secondary/20 border border-primary/10 p-6 md:p-8 flex items-center gap-5">
        <div className="relative">
          <div className="w-20 h-20 rounded-full overflow-hidden bg-secondary/50 flex items-center justify-center cover-img" style={photo ? { backgroundImage: `url(${photo})` } : {}}>
            {!photo && <span className="font-display text-2xl text-primary">{initials}</span>}
          </div>
          <button onClick={() => fileRef.current?.click()} disabled={uploading} className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow" aria-label="Change photo">
            <Camera className="w-4 h-4" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-medium truncate">{preference?.name || t("profile.yourName")}</h2>
          <p className="text-sm text-muted-foreground truncate">{user?.email}</p>
          {uploading && <p className="text-xs text-muted-foreground mt-1">{t("profile.uploading")}</p>}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Link to="/trips" className="rounded-2xl bg-card border border-border p-4 text-center hover:border-primary/30 transition">
          <Luggage className="w-5 h-5 text-primary mx-auto mb-2" strokeWidth={1.5} />
          <p className="font-display text-2xl font-medium">{trips.length}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{t("profile.trips")}</p>
        </Link>
        <Link to="/saved" className="rounded-2xl bg-card border border-border p-4 text-center hover:border-primary/30 transition">
          <Bookmark className="w-5 h-5 text-primary mx-auto mb-2" strokeWidth={1.5} />
          <p className="font-display text-2xl font-medium">{items.length}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{t("profile.saved")}</p>
        </Link>
        <Link to="/saved" className="rounded-2xl bg-card border border-border p-4 text-center hover:border-primary/30 transition">
          <Folder className="w-5 h-5 text-primary mx-auto mb-2" strokeWidth={1.5} />
          <p className="font-display text-2xl font-medium">{collections.length}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{t("profile.collections")}</p>
        </Link>
      </div>

      {/* Preferences live on a separate screen to keep this profile concise. */}
      <Link to="/preferences" className="rounded-2xl bg-card border border-border p-5 flex items-center gap-4 hover:border-primary/40 transition">
        <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center"><Settings className="w-5 h-5 text-primary" /></div>
        <div className="flex-1 min-w-0"><p className="font-medium">{t("profile.travelPrefs")}</p><p className="text-sm text-muted-foreground mt-1">Edita tus intereses y preferencias de viaje</p></div>
        <ChevronRight className="w-5 h-5 text-muted-foreground" />
      </Link>

      {/* Quick links */}
      <div className="rounded-3xl bg-card border border-border divide-y divide-border overflow-hidden">
        {[
          { to: "/trips", icon: Luggage, label: t("nav.trips"), sub: `${upcoming} ${t("profile.upcoming").toLowerCase()} · ${past} ${t("profile.past").toLowerCase()}` },
          { to: "/saved", icon: Heart, label: t("saved.title"), sub: `${collections.length} ${t("profile.collections").toLowerCase()}` },
          { to: "/map", icon: Globe, label: t("explore.map"), sub: t("explore.subtitle") },
          { to: "/community", icon: Images, label: "Comunidad", sub: "Publica fotos y momentos de viaje con tus amigos" },
        ].map((item) => (
          <Link key={item.to} to={item.to} className="flex items-center gap-4 p-4 hover:bg-secondary/30 transition">
            <div className="w-10 h-10 rounded-xl bg-primary/8 flex items-center justify-center shrink-0">
              <item.icon className="w-5 h-5 text-primary" strokeWidth={1.5} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{item.label}</p>
              <p className="text-xs text-muted-foreground">{item.sub}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </Link>
        ))}
      </div>

      {/* Friends and social sharing */}
      <section className="overflow-hidden rounded-3xl border border-border bg-card">
        <button type="button" onClick={() => setFriendsOpen((open) => !open)} aria-expanded={friendsOpen} className="flex w-full items-center gap-4 p-5 text-left transition hover:bg-secondary/25">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary/40"><Users className="h-5 w-5 text-muted-foreground" strokeWidth={1.5} /></div>
          <div className="min-w-0 flex-1"><h2 className="font-medium">Amigos</h2><p className="mt-1 text-sm text-muted-foreground">Busca usuarios, acepta solicitudes y comparte viajes</p></div>
          <ChevronRight className={`h-5 w-5 text-muted-foreground transition-transform ${friendsOpen ? "rotate-90" : ""}`} />
        </button>
        {friendsOpen && <div className="border-t border-border p-4 sm:p-5"><FriendsPanel trips={trips} displayName={preference?.name} avatarUrl={photo} /></div>}
      </section>

      {/* Settings */}
      <div className="rounded-3xl bg-card border border-border divide-y divide-border overflow-hidden">
        <button onClick={() => setLangOpen(true)} className="w-full flex items-center gap-4 p-4 hover:bg-secondary/30 transition text-left">
          <div className="w-10 h-10 rounded-xl bg-secondary/40 flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />
          </div>
          <div className="flex-1 min-w-0"><p className="text-sm font-medium">{t("settings.language")}</p></div>
          <span className="text-sm text-muted-foreground">{preference?.language || "English"}</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>
        <div className="flex items-center gap-4 p-4">
          <div className="w-10 h-10 rounded-xl bg-secondary/40 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />
          </div>
          <div className="flex-1 min-w-0"><p className="text-sm font-medium">{t("settings.currency")}</p></div>
          <span className="text-sm text-muted-foreground">{preference?.currency || "USD"}</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </div>
        <button onClick={() => setNotifOpen(true)} className="w-full flex items-center gap-4 p-4 hover:bg-secondary/30 transition text-left">
          <div className="w-10 h-10 rounded-xl bg-secondary/40 flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />
          </div>
          <div className="flex-1 min-w-0"><p className="text-sm font-medium">{t("settings.notifications")}</p></div>
          <span className="text-sm text-muted-foreground">{t("settings.manage")}</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>
        <button onClick={() => setPrivacyOpen((open) => !open)} aria-expanded={privacyOpen} className="w-full flex items-center gap-4 p-4 text-left hover:bg-secondary/30 transition">
          <div className="w-10 h-10 rounded-xl bg-secondary/40 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />
          </div>
          <div className="flex-1 min-w-0"><p className="text-sm font-medium">{t("settings.privacy")}</p><p className="text-xs text-muted-foreground mt-1">Datos guardados y control del historial local</p></div>
          <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${privacyOpen ? "rotate-90" : ""}`} />
        </button>
        <button onClick={() => { setAccountName(preference?.name || ""); setAccountOpen((open) => !open); }} aria-expanded={accountOpen} className="w-full flex items-center gap-4 p-4 text-left hover:bg-secondary/30 transition">
          <div className="w-10 h-10 rounded-xl bg-secondary/40 flex items-center justify-center shrink-0">
            <Settings className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />
          </div>
          <div className="flex-1 min-w-0"><p className="text-sm font-medium">{t("settings.account")}</p><p className="text-xs text-muted-foreground mt-1">Nombre, correo y contraseña</p></div>
          <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${accountOpen ? "rotate-90" : ""}`} />
        </button>
      </div>

      {privacyOpen && (
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4" aria-label="Privacidad">
          <div>
            <h3 className="font-medium">Tus datos en Elsewhere</h3>
            <p className="text-sm text-muted-foreground mt-1">Tus viajes, colecciones y preferencias están asociados a tu cuenta. Esta opción no cambia la visibilidad de esos datos en el servidor.</p>
          </div>
          <div className="rounded-xl bg-secondary/25 p-4">
            <p className="text-sm font-medium">Historial local de lugares vistos</p>
            <p className="text-sm text-muted-foreground mt-1">Elsewhere guarda en este navegador una lista breve de lugares vistos para mostrarlos en Inicio. Puedes borrarla sin eliminar viajes ni lugares guardados.</p>
          </div>
          <button type="button" onClick={clearRecentlyViewed} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm hover:border-destructive/40 hover:text-destructive transition">
            Borrar historial local
          </button>
          <p className="text-xs text-muted-foreground">Los datos del navegador y los datos de tu cuenta son distintos. Este botón solo borra el historial local de lugares vistos.</p>
        </section>
      )}

      {accountOpen && (
        <section className="rounded-2xl border border-border bg-card p-5 space-y-5" aria-label="Configuración de cuenta">
          <form onSubmit={saveAccount} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="account-display-name" className="text-sm font-medium">Nombre del perfil</label>
              <input id="account-display-name" value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={80} required className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Correo de acceso</label>
              <div className="rounded-xl border border-border bg-secondary/20 px-3 py-3 text-sm text-muted-foreground break-all">{user?.email || "No disponible"}</div>
              <p className="text-xs text-muted-foreground">El correo se muestra aquí; cambiarlo requiere un flujo de verificación y no se modifica desde este formulario.</p>
            </div>
            <button type="submit" disabled={savingAccount} className="rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50">{savingAccount ? "Guardando…" : "Guardar nombre"}</button>
          </form>
          <div className="border-t border-border pt-4">
            <h3 className="text-sm font-medium">Contraseña</h3>
            <p className="text-sm text-muted-foreground mt-1">Solicita un correo para restablecer la contraseña de esta cuenta.</p>
            <button type="button" onClick={sendPasswordReset} className="mt-3 rounded-full border border-border px-4 py-2.5 text-sm hover:bg-secondary/30 transition">Enviar instrucciones de recuperación</button>
          </div>
        </section>
      )}

      <div className="rounded-3xl bg-card border border-border overflow-hidden"><Link to="/connect" className="w-full flex items-center gap-4 p-4 hover:bg-secondary/30 transition text-left" aria-label={t("connect.title")}>
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <Plug className="w-5 h-5 text-primary" strokeWidth={1.5} />
          </div>
          <div className="flex-1 min-w-0"><p className="text-sm font-medium">{t("connect.title")}</p><p className="text-xs text-muted-foreground mt-1">{t("connect.subtitle")}</p></div>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </Link></div>
      <LanguageDialog open={langOpen} onOpenChange={setLangOpen} current={preference?.language} onSave={saveLanguage} />
      <NotificationsDialog open={notifOpen} onOpenChange={setNotifOpen} prefs={preference} onSave={saveNotifications} />

      {/* Log out */}
      <button onClick={handleLogout} className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full border border-border text-sm hover:border-destructive/40 hover:text-destructive transition">
        <LogOut className="w-4 h-4" /> {t("profile.logout")}
      </button>
    </div>
  );
}