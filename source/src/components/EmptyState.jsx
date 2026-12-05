import { Link } from "react-router-dom";

export default function EmptyState({ icon: Icon, title, description, actionLabel, actionTo, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6">
      {Icon && (
        <div className="w-14 h-14 rounded-full bg-secondary/40 flex items-center justify-center mb-5">
          <Icon className="w-6 h-6 text-primary" />
        </div>
      )}
      <h3 className="text-xl font-medium text-foreground mb-2">{title}</h3>
      <p className="text-muted-foreground max-w-sm mb-6 leading-relaxed">{description}</p>
      {actionTo && (
        <Link to={actionTo} className="inline-flex items-center px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition">
          {actionLabel}
        </Link>
      )}
      {onAction && !actionTo && (
        <button onClick={onAction} className="inline-flex items-center px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition">
          {actionLabel}
        </button>
      )}
    </div>
  );
}