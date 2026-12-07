import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/lib/I18nContext";
import { HOME_HERO } from "@/lib/travelImages";
import { Compass, MapPinned, CalendarRange } from "lucide-react";

const features = [
  { icon: Compass, title: "welcome.feature.discover", desc: "welcome.feature.discoverDesc" },
  { icon: CalendarRange, title: "welcome.feature.plan", desc: "welcome.feature.planDesc" },
  { icon: MapPinned, title: "welcome.feature.organize", desc: "welcome.feature.organizeDesc" },
];

export default function Welcome() {
  const { isAuthenticated } = useAuth();
  const { t } = useI18n();
  if (isAuthenticated) return <Navigate to="/home" replace />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between">
        <span className="font-display text-2xl font-medium tracking-tight">Elsewhere</span>
        <nav className="flex items-center gap-2">
          <Link to="/login" className="px-4 py-2 text-sm text-foreground/80 hover:text-foreground">{t("welcome.login")}</Link>
          <Link to="/register" className="px-4 py-2 text-sm rounded-full bg-primary text-primary-foreground hover:opacity-90 transition">{t("welcome.createAccount")}</Link>
        </nav>
      </header>

      <section className="relative">
        <div className="absolute inset-0 cover-img" style={{ backgroundImage: `url(${HOME_HERO})` }} />
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/25 to-background" />
        <div className="relative max-w-6xl mx-auto px-5 md:px-8 pt-24 pb-28 md:pt-36 md:pb-44">
          <p className="text-white/80 text-sm uppercase tracking-[0.25em] mb-4">{t("welcome.eyebrow")}</p>
          <h1 className="font-display text-white text-4xl md:text-6xl font-medium leading-[1.05] max-w-2xl text-balance">
            {t("welcome.heroTitle")}
          </h1>
          <p className="text-white/85 text-lg mt-6 max-w-lg leading-relaxed">
            {t("welcome.heroDesc")}
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link to="/register" className="px-6 py-3.5 rounded-full bg-white text-primary text-sm font-medium hover:bg-white/90 transition text-center">
               {t("welcome.cta")}
            </Link>
            <Link to="/login" className="px-6 py-3.5 rounded-full border border-white/40 text-white text-sm font-medium hover:bg-white/10 transition text-center">
              {t("welcome.haveAccount")}
            </Link>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-24">
        <div className="grid md:grid-cols-3 gap-5">
          {features.map((f) => (
            <div key={f.title} className="rounded-3xl bg-card border border-border p-7">
              <div className="w-11 h-11 rounded-full bg-secondary/50 flex items-center justify-center mb-5">
                <f.icon className="w-5 h-5 text-primary" />
              </div>
              <h3 className="font-display text-xl font-medium mb-2">{t(f.title)}</h3>
              <p className="text-muted-foreground leading-relaxed text-sm">{t(f.desc)}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <span className="font-display text-lg text-foreground">Elsewhere</span>
          <p>{t("welcome.footer")}</p>
        </div>
      </footer>
    </div>
  );
}