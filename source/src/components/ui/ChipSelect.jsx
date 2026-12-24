import { cn } from "@/lib/utils";

export default function ChipSelect({ options, value, onChange, multi = false, getLabel = (option) => option }) {
  const isSelected = (opt) => (multi ? (value || []).includes(opt) : value === opt);
  const toggle = (opt) => {
    if (multi) {
      onChange(isSelected(opt) ? (value || []).filter((v) => v !== opt) : [...(value || []), opt]);
    } else {
      onChange(opt);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => toggle(opt)}
          className={cn(
            "px-4 py-2 rounded-full text-sm border transition",
            isSelected(opt)
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-card text-foreground border-border hover:border-primary/40"
          )}
        >
          {getLabel(opt)}
        </button>
      ))}
    </div>
  );
}