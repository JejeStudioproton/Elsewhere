import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, X, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

const STEPS = [
  { route: "/home", target: '[data-tour="home-title"]', key: "home" },
  { route: "/explore", target: '[data-tour="explore-title"]', key: "explore" },
  { route: "/plan", target: '[data-tour="plan-title"]', key: "plan" },
  { route: "/trips", target: '[data-tour="trips-title"]', key: "trips" },
  { route: "/map", target: '[data-tour="map-title"]', key: "map" },
  { route: "/map", target: '[data-tour="nav-map"]', key: "finish" },
];

const COPY = {
  Spanish: {
    homeTitle: "Tu espacio de viaje", homeBody: "Aquí tienes una visión general de tus viajes, ideas y recomendaciones. Este es tu punto de partida.",
    exploreTitle: "Descubre lugares", exploreBody: "Desde Explorar puedes buscar destinos y lugares reales. Abre sus fichas y guarda los que te interesen.",
    planTitle: "Crea un viaje", planBody: "Pulsa aquí para empezar un plan: elige destino, fechas, viajeros, presupuesto y estilo.",
    tripsTitle: "Tus viajes, reunidos", tripsBody: "Aquí volverás a tus viajes guardados para consultar y organizar sus itinerarios.",
    mapTitle: "Oriéntate en el mapa", mapBody: "Sitúa los lugares y explora la zona para preparar mejor tus desplazamientos.",
    finishTitle: "Ya conoces lo esencial", finishBody: "Puedes moverte por la app y volver a abrir esta guía desde el icono de ayuda cuando quieras.",
    next: "Siguiente", back: "Anterior", skip: "Saltar", finish: "Terminar", close: "Cerrar guía", step: "PASO",
  },
  English: {
    homeTitle: "Your travel space", homeBody: "Get an overview of your trips, ideas and recommendations. This is your starting point.",
    exploreTitle: "Discover places", exploreBody: "Search for destinations and real places in Explore. Open details and save the ones you like.",
    planTitle: "Create a trip", planBody: "Start a plan here: choose your destination, dates, travellers, budget and travel style.",
    tripsTitle: "All your trips in one place", tripsBody: "Return here to find saved trips and review or organise their itineraries.",
    mapTitle: "Find your way around", mapBody: "Locate places and explore the area to plan your journeys more effectively.",
    finishTitle: "You're ready to go", finishBody: "Explore the app and reopen this guide from the help icon whenever you need it.",
    next: "Next", back: "Back", skip: "Skip", finish: "Finish", close: "Close guide", step: "STEP",
  },
};

export default function NewUserTutorial({ open, onClose }) {
  const { language } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const copy = COPY[language] || COPY.English;
  const step = STEPS[index];
  const finalStep = index === STEPS.length - 1;

  useEffect(() => {
    if (!open) { setIndex(0); setTargetRect(null); return; }
    if (location.pathname !== step.route) {
      navigate(step.route);
      return;
    }
    let frame;
    let cancelled = false;
    const locate = () => {
      if (cancelled) return;
      const element = document.querySelector(step.target);
      if (element) {
        const rect = element.getBoundingClientRect();
        setTargetRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
      } else {
        const heading = document.querySelector("main h1, main h2, h1, h2");
        if (heading) {
          const rect = heading.getBoundingClientRect();
          setTargetRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
        } else setTargetRect(null);
      }
    };
    frame = window.requestAnimationFrame(() => window.setTimeout(locate, 100));
    const onResize = () => locate();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    const observer = new MutationObserver(locate);
    observer.observe(document.body, { childList: true, subtree: true });
    locate();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
      observer.disconnect();
    };
  }, [open, index, location.pathname, step, navigate]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") advance();
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(0, current - 1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;
  const advance = () => {
    if (finalStep) { onClose(); navigate("/home"); return; }
    const next = index + 1;
    setIndex(next);
    navigate(STEPS[next].route);
  };
  const title = copy[step.key + "Title"];
  const body = copy[step.key + "Body"];
  const tooltipTop = targetRect ? (targetRect.top + targetRect.height + 16 + 220 < window.innerHeight ? targetRect.top + targetRect.height + 14 : Math.max(12, targetRect.top - 210)) : null;
  const tooltipLeft = targetRect ? Math.min(Math.max(12, targetRect.left + targetRect.width / 2 - 160), window.innerWidth - 332) : null;

  return (
    <div className="fixed inset-0 z-[120] pointer-events-none" aria-live="polite">
      {targetRect && <>
        <div className="fixed rounded-2xl border-2 border-[#D8C7A6] shadow-[0_0_0_9999px_rgba(12,24,21,0.68)] transition-all duration-300" style={{ top: targetRect.top - 5, left: targetRect.left - 5, width: targetRect.width + 10, height: targetRect.height + 10, pointerEvents: "none" }} />
        <div className="fixed h-2.5 w-2.5 rounded-full bg-[#D8C7A6] shadow-[0_0_0_6px_rgba(216,199,166,0.2)]" style={{ top: targetRect.top + targetRect.height + 1, left: targetRect.left + targetRect.width / 2 - 5 }} />
      </>}
      <section role="dialog" aria-modal="false" aria-labelledby="tour-title" className="pointer-events-auto fixed w-[min(320px,calc(100vw-24px))] rounded-2xl border border-white/10 bg-[#183B35] p-5 text-[#F7F4EE] shadow-2xl transition-all duration-300" style={targetRect ? { top: tooltipTop, left: tooltipLeft } : { bottom: 24, left: 12 }}>
        <div className="mb-3 flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.18em] text-[#D8C7A6]"><Sparkles className="h-3.5 w-3.5" />{copy.step} {index + 1} / {STEPS.length}</span><button type="button" onClick={onClose} aria-label={copy.close} className="rounded-full p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button></div>
        <div className="mb-3 h-1 w-full overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#D8C7A6] transition-all" style={{ width: ((index + 1) / STEPS.length) * 100 + "%" }} /></div>
        <h2 id="tour-title" className="font-display text-xl font-medium leading-tight">{title}</h2>
        <p className="mt-2 text-sm leading-5 text-white/75">{body}</p>
        <div className="mt-5 flex items-center justify-between gap-2"><div className="flex items-center gap-2">{index > 0 && <button type="button" onClick={() => { setIndex(index - 1); navigate(STEPS[index - 1].route); }} className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[11px] text-white/45 transition hover:text-white/80"><ArrowLeft className="h-3 w-3" />{copy.back}</button>}<button type="button" onClick={onClose} className="rounded-full px-2 py-1.5 text-[11px] text-white/35 transition hover:text-white/75">{copy.skip}</button></div><button type="button" onClick={advance} className="inline-flex items-center gap-2 rounded-full bg-[#D8C7A6] px-4 py-2 text-xs font-semibold text-[#183B35] transition hover:brightness-105">{finalStep ? copy.finish : copy.next}<ArrowRight className="h-3.5 w-3.5" /></button></div>
      </section>
    </div>
  );
}
