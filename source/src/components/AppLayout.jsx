import { useEffect } from "react";
import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/lib/I18nContext";
import { Home, Compass, Plus, Luggage, LogOut, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const qc = useQueryClient();
  const { t, setLanguage } = useI18n();
  const { data: pref, isLoading } = useQuery({
    queryKey: ["my-preference"],
    queryFn: async () => (await base44.entities.Preference.list())[0],
  });

  // Sync the language from the Preference entity to the I18n provider.
  // This ensures the app uses the user's saved language on every load.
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
  if (!pref) return <Navigate to="/onboarding" replace />;

  const handleLogout = () => {
    logout(false);
    window.location.href = "/login";
  };

  const navItems = [
    { to: "/home", label: t("nav.home"), icon: Home },
    { to: "/explore", label: t("nav.explore"), icon: Compass },
    { to: "/plan", label: t("nav.plan"), icon: Plus, center: true },
    { to: "/trips", label: t("nav.trips"), icon: Luggage },
    { to: "/travel-center", label: "Centro de viaje", icon: Compass },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Desktop top navigation */}
      <header className="hidden md:flex sticky top-0 z-40 bg-background/85 backdrop-blur-md border-b border-border">
        <div className="max-w-6xl w-full mx-auto px-8 h-16 flex items-center justify-between">
          <Link to="/home" className="font-display text-2xl font-medium tracking-tight">
            Elsewhere
          </Link>
          <nav className="flex items-center gap-1">
            {navItems.filter((i) => !i.center).map((item) => {
              const active = location.pathname === item.to || (item.to !== "/home" && location.pathname.startsWith(item.to)) || (item.to === "/trips" && location.pathname.startsWith("/trip/"));
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm transition",
                    active ? "bg-primary text-primary-foreground" : "text-foreground/70 hover:bg-secondary/50"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
            <Link to="/plan" className="ml-2 inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm bg-secondary text-primary font-medium hover:bg-secondary/80 transition">
              <Plus className="w-4 h-4" /> {t("nav.planTrip")}
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link to="/profile" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><UserRound className="w-4 h-4" /><span className="hidden lg:block">{pref.name || user?.email}</span></Link>
            <button onClick={handleLogout} className="p-2 rounded-full hover:bg-secondary/50 text-muted-foreground" aria-label={t("profile.logout")}>
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-border bg-background/90"><Link to="/home" className="font-display text-xl font-medium">Elsewhere</Link><Link to="/profile" aria-label="Perfil" title="Perfil" className="w-10 h-10 rounded-full border border-border overflow-hidden flex items-center justify-center text-primary bg-card shrink-0">{(pref?.photo || pref?.avatar_url || pref?.avatar || pref?.profile_image || pref?.image) ? <img src={pref.photo || pref.avatar_url || pref.avatar || pref.profile_image || pref.image} alt="" className="w-full h-full object-cover" /> : <span className="text-sm font-medium">{(pref?.name || user?.email || "?").split(" ").filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>}</Link></div>
      <main className="max-w-6xl w-full mx-auto px-4 md:px-8 pt-4 pb-28 md:pb-12">
        <Outlet context={{ preference: pref, refreshPref: () => qc.invalidateQueries({ queryKey: ["my-preference"] }) }} />
      </main>

      {/* Mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur-md border-t border-border">
        <div className="flex items-end justify-around h-16 px-2">
          {navItems.map((item) => {
            const active = location.pathname === item.to || (item.to !== "/home" && location.pathname.startsWith(item.to));
            const Icon = item.icon;
            if (item.center) {
              return (
                <Link key={item.to} to={item.to} className="flex flex-col items-center -mt-6">
                  <span className="w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg">
                    <Icon className="w-6 h-6" />
                  </span>
                  <span className="text-[10px] mt-1 text-primary font-medium">{item.label}</span>
                </Link>
              );
            }
            return (
              <Link key={item.to} to={item.to} aria-current={active ? "page" : undefined} className="flex flex-col items-center justify-center gap-1 flex-1 py-1.5 rounded-xl transition">
                <span className={cn("w-9 h-9 rounded-xl flex items-center justify-center transition-colors", active ? "bg-secondary text-primary" : "text-muted-foreground")}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className={cn("text-[10px]", active ? "text-primary font-semibold" : "text-muted-foreground")}>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}