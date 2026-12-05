import { useState } from "react";
import { Link2, Check, Copy } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

export default function ServerUrlCard({ url }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked by the browser: the URL stays selectable in the field.
    }
  };

  return (
    <div className="rounded-3xl bg-card border border-border p-5 md:p-6">
      <p className="text-xs uppercase tracking-wide text-muted-foreground inline-flex items-center gap-2">
        <Link2 className="w-3.5 h-3.5" strokeWidth={1.5} /> {t("connect.urlLabel")}
      </p>
      <div className="mt-3 flex flex-col sm:flex-row gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
          aria-label={t("connect.urlLabel")}
          className="flex-1 h-12 px-4 rounded-xl bg-muted/60 border border-border text-sm font-mono text-foreground/80"
        />
        <button
          onClick={copy}
          className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? t("connect.copied") : t("connect.copy")}
        </button>
      </div>
    </div>
  );
}