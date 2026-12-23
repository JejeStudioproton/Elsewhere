import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/lib/I18nContext";
import { Home, Compass, Plus, Luggage, MapPinned, CircleHelp, Plane } from "lucide-react";
import NewUserTutorial from "@/components/NewUserTutorial";
import { cn } from "@/lib/utils";

export default function AppLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const qc = useQueryClient();
  const { t, setLanguage, language } = useI18n();
  const [tutorialOpen, setTutorialOpen] = useState(false);

  // Show the tutorial after onboarding, or on the next app visit for users
  // who have never been shown it. Keep the receipt per account on this device.
  useEffect(() => {
    if (!user?.id) return;
    const seenKey = `elsewhere:tutorial-seen:v2:${user.id}`;
    try {
      if (window.sessionStorage.getItem("elsewhere:start-tutorial-after-onboarding") === "1") {
        window.sessionStorage.removeItem("elsewhere:start-tutorial-after-onboarding");
        window.localStorage.setItem(seenKey, "1");
        setTutorialOpen(true);
        return;
      }
      if (window.localStorage.getItem(seenKey) !== "1") {
        window.localStorage.setItem(seenKey, "1");
        setTutorialOpen(true);
      }
    } catch {
      // If storage is unavailable, still show the tutorial for this session.
      setTutorialOpen(true);
    }
  }, [user?.id]);

  const { data: pref, isLoading, isError, error, refetch, isFetching } = useQuery({
    // Scope the cache to the authenticated user and only request that user's row.
    // This avoids relying on an unfiltered table read during app startup.
    queryKey: ["my-preference", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (!user?.id) throw new Error("No hay una sesión de usuario activa.");
      const preferences = await base44.entities.Preference.filter(
        { created_by_id: user.id },
        "-updated_date",
        1,
      );
      return preferences[0] ?? null;
    },
    retry: 1,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (pref?.language) setLanguage(pref.language);
  }, [pref?.language, setLanguage]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-4 border-secondary border-t-primary rounded-full animate-spin" />
      </div>
    );
  }
  if (isError && !pref) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="max-w-md text-center py-10">
          <h2 className="font-display text-2xl font-medium mb-3">{t("app.preferenceLoadFailed")}</h2>
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">{t("app.preferenceLoadFailedDesc")}</p>
          {error?.message && <p className="text-xs text-muted-foreground mb-4 break-words">{error.message}</p>}
          <button onClick={() => refetch()} disabled={isFetching} className="px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-60 transition">{isFetching ? t("common.loading") : t("common.retry")}</button>
        </div>
      </div>
    );
  }
  if (!pref) return <Navigate to="/onboarding" replace />;

  const navItems = [
    { to: "/home", label: t("nav.home"), icon: Home },
    { to: "/explore", label: t("nav.explore"), icon: Compass },
    { to: "/plan", label: t("nav.plan"), icon: Plus, center: true },
    { to: "/trips", label: t("nav.trips"), icon: Luggage },
    { to: "/map", label: t("nav.travelCenter"), icon: MapPinned },
  ];

  const profileImage = pref.photo || pref.avatar_url || pref.avatar || pref.profile_image || pref.image;
  const initials = (pref.name || user?.email || "?").split(" ").filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden overscroll-none bg-background text-foreground">
      <a href="#main-content" className="sr-only z-[100] rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">Saltar al contenido</a>
      {/* Keep the same compact header on phones, tablets and desktop. */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
          <Link to="/home" className="font-display text-xl font-medium tracking-tight">Elsewhere</Link>
          <div className="flex items-center gap-2">
            <Link to="/airplane-mode" aria-label={language === "Spanish" ? "Modo avión" : "Airplane mode"} title={language === "Spanish" ? "Modo avión" : "Airplane mode"} className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Plane className="h-5 w-5" /></Link>
            <button type="button" onClick={() => setTutorialOpen(true)} aria-label={language === "Spanish" ? "Abrir tutorial de Elsewhere" : "Open Elsewhere tutorial"} title={language === "Spanish" ? "Guía rápida" : "Quick guide"} className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><CircleHelp className="h-5 w-5" /></button>
            <Link to="/profile" aria-label={t("common.profile")} title={t("common.profile")} className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-primary">
              {profileImage ? <img src={profileImage} alt="" className="h-full w-full object-cover" /> : <span className="text-xs font-medium">{initials}</span>}
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="app-native-scroll mx-auto w-full max-w-5xl flex-1 overflow-x-hidden overflow-y-auto px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] [scrollbar-gutter:stable] focus:outline-none">
        <Outlet context={{ preference: pref, refreshPref: () => qc.invalidateQueries({ queryKey: ["my-preference"] }) }} />
      </main>

      {/* The primary navigation stays at the bottom at every screen width. */}
      <nav aria-label={t("common.primaryNavigation")} className="app-native-nav relative z-40 shrink-0 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-end justify-around px-2">
          {navItems.map((item) => {
            const active = location.pathname === item.to ||
              (item.to !== "/home" && location.pathname.startsWith(item.to)) ||
              (item.to === "/trips" && location.pathname.startsWith("/trip/"));
            const Icon = item.icon;
            if (item.center) {
              return (
                <Link key={item.to} to={item.to} data-tour={`nav-${item.to.slice(1)}`} aria-current={active ? "page" : undefined} className="flex min-w-0 flex-1 flex-col items-center -mt-6 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="mt-1 text-[10px] font-medium text-primary">{item.label}</span>
                </Link>
              );
            }
            return (
              <Link key={item.to} to={item.to} data-tour={`nav-${item.to.slice(1)}`} aria-current={active ? "page" : undefined} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl transition-colors", active ? "bg-secondary text-primary" : "text-muted-foreground")}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className={cn("max-w-full truncate text-[10px]", active ? "font-semibold text-primary" : "text-muted-foreground")}>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      <NewUserTutorial open={tutorialOpen} onClose={() => setTutorialOpen(false)} preference={pref} />
    </div>
  );
}
