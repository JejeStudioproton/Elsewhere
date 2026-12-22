import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Compass, MapPinned, CalendarDays, Luggage, Sparkles, ArrowLeft, ArrowRight, X, Check } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

const STEPS = [
  { key: "welcome", icon: Sparkles, route: null },
  { key: "explore", icon: Compass, route: "/explore" },
  { key: "plan", icon: CalendarDays, route: "/plan" },
  { key: "trips", icon: Luggage, route: "/trips" },
  { key: "map", icon: MapPinned, route: "/map" },
  { key: "finish", icon: Check, route: null },
];

const COPY = {
  Spanish: {
    eyebrow: "TU PRIMER VIAJE, MEJOR ORGANIZADO",
    welcomeTitle: "Bienvenido a Elsewhere",
    welcomeBody: "Una guía breve para descubrir lugares, crear un itinerario realista y tener todo tu viaje organizado en un mismo sitio.",
    exploreTitle: "Encuentra lugares que encajen contigo",
    exploreBody: "Explora destinos y lugares, abre sus fichas para revisar la información disponible y guarda tus favoritos para decidir después.",
    exploreTip: "Consejo: guarda primero los lugares que de verdad te interesan.",
    planTitle: "Convierte ideas en un plan",
    planBody: "Define destino, fechas, viajeros, presupuesto y estilo. Después podrás organizar las visitas por días y ajustar el ritmo a tu manera.",
    planTip: "Consejo: deja huecos para comer, desplazarte y descubrir algo sin planear.",
    tripsTitle: "Todo el viaje, bajo control",
    tripsBody: "En Mis viajes puedes volver a tus planes, revisar el itinerario y mantener a mano los preparativos. Comprueba siempre los datos de horarios y reservas.",
    tripsTip: "Importante: una sugerencia no equivale a una reserva confirmada.",
    mapTitle: "Entiende dónde está todo",
    mapBody: "Usa el mapa para situar los lugares y preparar el recorrido. La disponibilidad de rutas y tiempos depende de los datos que haya para cada sitio.",
    mapTip: "Consejo: agrupa las visitas cercanas para reducir desplazamientos.",
    finishTitle: "Ya puedes empezar",
    finishBody: "No necesitas completar todo ahora. Empieza por explorar o crea un viaje cuando tengas destino y fechas.",
    finishTip: "Puedes volver a abrir esta guía desde el icono de ayuda de la parte superior.",
    skip: "Saltar guía",
    next: "Siguiente",
    previous: "Anterior",
    open: "Abrir sección",
    finish: "Empezar a explorar",
    close: "Cerrar tutorial",
    step: "Paso",
    of: "de",
  },
  English: {
    eyebrow: "YOUR FIRST TRIP, BETTER ORGANISED",
    welcomeTitle: "Welcome to Elsewhere",
    welcomeBody: "A quick guide to discover places, build a realistic itinerary and keep your trip organised in one place.",
    exploreTitle: "Find places that fit you",
    exploreBody: "Explore destinations and places, open their details to review available information, and save favourites for later.",
    exploreTip: "Tip: save the places you genuinely want to visit.",
    planTitle: "Turn ideas into a plan",
    planBody: "Set your destination, dates, travellers, budget and style. Then organise visits by day and adjust the pace to suit you.",
    planTip: "Tip: leave room for meals, travel time and unplanned discoveries.",
    tripsTitle: "Keep the whole trip in view",
    tripsBody: "Return to your plans, review your itinerary and keep preparations handy in My trips. Always verify times and booking details.",
    tripsTip: "Important: a suggestion is not a confirmed booking.",
    mapTitle: "See where everything is",
    mapBody: "Use the map to locate places and prepare your route. Route and travel-time availability depends on the data available for each place.",
    mapTip: "Tip: group nearby visits to reduce travel time.",
    finishTitle: "You're ready to begin",
    finishBody: "You don't need to complete everything now. Start exploring or create a trip when you know your destination and dates.",
    finishTip: "You can reopen this guide from the help icon at the top.",
    skip: "Skip guide",
    next: "Next",
    previous: "Back",
    open: "Open section",
    finish: "Start exploring",
    close: "Close tutorial",
    step: "Step",
    of: "of",
  },
};

export default function NewUserTutorial({ open, onClose, preference }) {
  const { language } = useI18n();
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const copy = COPY[language] || COPY.English;
  const step = STEPS[index];
  const Icon = step.icon;
  const finalStep = index === STEPS.length - 1;
  const displayName = String(preference?.name || "").trim();
  const interestLabels = Array.isArray(preference?.interests) ? preference.interests.filter((item) => typeof item === "string" && item.trim()).slice(0, 3) : [];

  useEffect(() => {
    if (!open) setIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setIndex((current) => Math.min(current + 1, STEPS.length - 1));
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(current - 1, 0));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const title = copy[step.key + "Title"];
  const body = copy[step.key + "Body"];
  const tip = copy[step.key + "Tip"];

  const advance = () => {
    if (finalStep) {
      onClose();
      navigate("/explore");
      return;
    }
    if (step.route) navigate(step.route);
    setIndex((current) => Math.min(current + 1, STEPS.length - 1));
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-[#15231f]/55 p-3 backdrop-blur-sm sm:items-center sm:p-6" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="elsewhere-tutorial-title" aria-describedby="elsewhere-tutorial-description" className="relative w-full max-w-lg overflow-hidden rounded-[2rem] border border-border bg-card text-card-foreground shadow-2xl">
        <div className="h-1.5 w-full bg-secondary"><div className="h-full bg-primary transition-all duration-300" style={{ width: ((index + 1) / STEPS.length) * 100 + "%" }} /></div>
        <button type="button" onClick={onClose} aria-label={copy.close} className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X className="h-5 w-5" /></button>
        <div className="p-6 pt-8 sm:p-9">
          <div className="mb-6 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground"><span>{copy.eyebrow}</span><span className="ml-auto mr-10 whitespace-nowrap">{copy.step} {index + 1} {copy.of} {STEPS.length}</span></div>
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm"><Icon className="h-7 w-7" /></div>
          <h2 id="elsewhere-tutorial-title" className="font-display text-3xl font-medium leading-tight tracking-tight">{step.key === "welcome" && displayName ? (language === "Spanish" ? "Bienvenido/a, " : "Welcome, ") + displayName : title}</h2>
          <p id="elsewhere-tutorial-description" className="mt-3 text-sm leading-6 text-muted-foreground sm:text-base">{body}</p>
          {step.key === "welcome" && interestLabels.length > 0 && <div className="mt-4 flex flex-wrap gap-2" aria-label={language === "Spanish" ? "Tus intereses" : "Your interests"}>{interestLabels.map((interest) => <span key={interest} className="rounded-full border border-border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">{interest}</span>)}</div>}
          {tip && <div className="mt-5 flex gap-3 rounded-2xl border border-primary/10 bg-primary/[0.045] p-4"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><p className="text-sm leading-5">{tip}</p></div>}
          <div className="mt-8 flex items-center justify-between gap-3">
            <button type="button" onClick={() => index === 0 ? onClose() : setIndex((current) => current - 1)} className="inline-flex min-h-7 items-center gap-1 rounded-full px-2 text-[11px] font-normal text-muted-foreground/60 transition hover:bg-muted/60 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{index === 0 ? copy.skip : <><ArrowLeft className="h-4 w-4" />{copy.previous}</>}</button>
            <button type="button" onClick={advance} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{finalStep ? copy.finish : step.route ? copy.open : copy.next}{finalStep ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}</button>
          </div>
          <p className="mt-4 text-center text-[11px] text-muted-foreground">Elsewhere · {copy.step} {index + 1}/{STEPS.length}</p>
        </div>
      </section>
    </div>
  );
}
