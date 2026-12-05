import { cn } from "@/lib/utils";

export default function Segmented({ options, value, onChange, columns }) {
  return (
    <div className={cn("grid gap-2", columns === 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3")}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            "text-left p-4 rounded-2xl border transition",
            value === opt.value
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-card text-foreground border-border hover:border-primary/40"
          )}
        >
          <span className="block text-sm font-medium">{opt.label}</span>
          {opt.desc && (
            <span className={cn("block text-xs mt-0.5", value === opt.value ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {opt.desc}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}