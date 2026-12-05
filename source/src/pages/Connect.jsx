import { ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import ServerUrlCard from "@/components/connect/ServerUrlCard";
import ClientInstructions from "@/components/connect/ClientInstructions";

export default function Connect() {
  const { t } = useI18n();
  // Resolved from the current origin, so it is right in preview and when published.
  const serverUrl = new URL("/api/mcp", window.location.origin).toString();

  return (
    <div className="max-w-3xl mx-auto space-y-8 pt-2 pb-6">
      <div className="text-center pt-2">
        <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{t("connect.eyebrow")}</p>
        <h1 className="font-display text-4xl md:text-5xl font-medium mt-3 text-balance">{t("connect.title")}</h1>
        <p className="text-muted-foreground mt-3 max-w-lg mx-auto leading-relaxed">{t("connect.subtitle")}</p>
      </div>

      <ServerUrlCard url={serverUrl} />
      <ClientInstructions url={serverUrl} />

      <div className="rounded-2xl bg-card border border-border p-5 flex gap-3">
        <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" strokeWidth={1.5} />
        <p className="text-sm text-foreground/80 leading-relaxed">{t("connect.oauthNote")}</p>
      </div>

      <p className="text-xs text-muted-foreground text-center leading-relaxed">{t("connect.refreshNote")}</p>
    </div>
  );
}