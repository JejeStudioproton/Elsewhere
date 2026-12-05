import { useNavigate, useLocation } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useI18n } from '@/lib/I18nContext';

export default function PageNotFound() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-background">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-7xl font-light text-muted-foreground/40">404</h1>
          <div className="h-px w-16 bg-border mx-auto" />
        </div>
        <div className="space-y-3">
          <h2 className="font-display text-2xl font-medium text-foreground">{t("notFound.title")}</h2>
          <p className="text-muted-foreground leading-relaxed">{t("notFound.description")}</p>
        </div>
        <div className="pt-4">
          <button
            onClick={() => navigate("/home")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition"
          >
            <Compass className="w-4 h-4" /> {t("notFound.goHome")}
          </button>
        </div>
      </div>
    </div>
  );
}