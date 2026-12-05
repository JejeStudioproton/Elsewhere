import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import { cn } from "@/lib/utils";

const CLIENTS = [
  { key: "claude", steps: ["connect.claude.step1", "connect.claude.step2", "connect.claude.step3"] },
  { key: "chatgpt", steps: ["connect.chatgpt.step1", "connect.chatgpt.step2", "connect.chatgpt.step3", "connect.chatgpt.step4"] },
  { key: "cursor", steps: ["connect.cursor.step1", "connect.cursor.step2", "connect.cursor.step3"] },
  { key: "others", steps: ["connect.others.step1", "connect.others.step2", "connect.others.step3"] },
];

export default function ClientInstructions({ url }) {
  const { t } = useI18n();
  const [active, setActive] = useState("claude");
  const client = CLIENTS.find((c) => c.key === active);
  const claudeUrl =
    "https://claude.ai/customize/connectors?modal=add-custom-connector" +
    "&connectorName=" + encodeURIComponent("Elsewhere") +
    "&connectorUrl=" + encodeURIComponent(url);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {CLIENTS.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setActive(c.key)}
            className={cn(
              "px-4 py-2 rounded-full text-sm transition border",
              active === c.key
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card border-border text-foreground/70 hover:border-primary/40"
            )}
          >
            {t(`connect.${c.key}`)}
          </button>
        ))}
      </div>

      <div className="rounded-3xl bg-card border border-border p-5 md:p-6">
        <ol className="space-y-3">
          {client.steps.map((step, i) => (
            <li key={step} className="flex gap-3 text-sm">
              <span className="shrink-0 w-6 h-6 rounded-full bg-primary/8 text-primary text-xs font-medium flex items-center justify-center">
                {i + 1}
              </span>
              <span className="text-foreground/80 leading-relaxed">{t(step)}</span>
            </li>
          ))}
        </ol>
        {active === "claude" && (
          <a
            href={claudeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 mt-5 px-5 py-3 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition"
          >
            {t("connect.claude.button")} <ArrowUpRight className="w-4 h-4" />
          </a>
        )}
      </div>
    </section>
  );
}