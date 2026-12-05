export default function Loader({ label = "Loading" }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
      <div className="w-8 h-8 border-4 border-secondary border-t-primary rounded-full animate-spin mb-3" />
      <p className="text-sm">{label}…</p>
    </div>
  );
}