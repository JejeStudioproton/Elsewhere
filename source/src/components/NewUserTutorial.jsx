import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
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
    homeTitle: "Inicio", homeBody: "Consulta tus viajes y vuelve rápidamente a lo que estabas preparando.",
    exploreTitle: "Explorar destinos", exploreBody: "Busca lugares, consulta su información y guarda los que quieras visitar.",
    planTitle: "Preparar un viaje", planBody: "Define el destino, las fechas y tus preferencias para empezar a organizar el viaje.",
    tripsTitle: "Mis viajes", tripsBody: "Accede a tus viajes guardados y revisa sus planes e itinerarios.",
    mapTitle: "Mapa", mapBody: "Consulta dónde están los lugares y cómo se distribuyen por la zona.",
    finishTitle: "Todo listo", finishBody: "Ya conoces las secciones principales. Puedes volver a esta guía desde el botón de ayuda.",
    next: "Continuar", back: "Atrás", skip: "Omitir guía", finish: "Finalizar", close: "Cerrar guía", step: "GUÍA",
  },
  English: {
    homeTitle: "Home", homeBody: "Review your trips and return to what you were planning.",
    exploreTitle: "Explore destinations", exploreBody: "Find places, check their details and save the ones you want to visit.",
    planTitle: "Plan a trip", planBody: "Choose your destination, dates and preferences to start planning.",
    tripsTitle: "My trips", tripsBody: "Open your saved trips and review their plans and itineraries.",
    mapTitle: "Map", mapBody: "See where places are and how they are spread across the area.",
    finishTitle: "You're all set", finishBody: "You now know the main sections. Reopen this guide from the help button whenever you need it.",
    next: "Continue", back: "Back", skip: "Skip guide", finish: "Finish", close: "Close guide", step: "GUIDE",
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
    let timer;
    let cancelled = false;
    const locate = () => {
      if (cancelled) return;
      const element = document.querySelector(step.target);
      const target = element || document.querySelector("main h1, main h2, h1, h2");
      if (target) {
        const rect = target.getBoundingClientRect();
        setTargetRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
      } else setTargetRect(null);
    };
    frame = window.requestAnimationFrame(() => { timer = window.setTimeout(locate, 100); });
    const onResize = () => locate();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    const observer = new MutationObserver(locate);
    observer.observe(document.body, { childList: true, subtree: true });
    locate();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
      observer.disconnect();
    };
  }, [open, index, location.pathname, step, navigate]);

  const advance = () => {
    if (finalStep) { onClose(); navigate("/home"); return; }
    const next = index + 1;
    setIndex(next);
    navigate(STEPS[next].route);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") advance();
      if (event.key === "ArrowLeft") {
        setIndex((current) => {
          const previous = Math.max(0, current - 1);
          navigate(STEPS[previous].route);
          return previous;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;
  const title = copy[step.key + "Title"];
  const body = copy[step.key + "Body"];
  const cardHeight = 205;
  const tooltipTop = targetRect
    ? (targetRect.top + targetRect.height + 16 + cardHeight < window.innerHeight
        ? targetRect.top + targetRect.height + 14
        : Math.max(12, targetRect.top - cardHeight - 14))
    : null;
  const tooltipLeft = targetRect
    ? Math.min(Math.max(12, targetRect.left + targetRect.width / 2 - 160), window.innerWidth - 332)
    : null;

  return (
    <div className="fixed inset-0 z-[120] pointer-events-none" aria-live="polite">
      {targetRect && (
        <div
          className="fixed rounded-xl border border-[#D8C7A6] shadow-[0_0_0_9999px_rgba(20,29,26,0.58)] transition-[top,left,width,height] duration-200 ease-out"
          style={{ top: targetRect.top - 4, left: targetRect.left - 4, width: targetRect.width + 8, height: targetRect.height + 8, pointerEvents: "none" }}
        />
      )}
      <section
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        className="pointer-events-auto fixed w-[min(320px,calc(100vw-24px))] rounded-xl border border-[#183B35]/10 bg-[#F7F4EE] p-4 text-[#202522] shadow-[0_12px_36px_rgba(0,0,0,0.18)] transition-[top,left] duration-200 ease-out"
        style={targetRect ? { top: tooltipTop, left: tooltipLeft } : { bottom: 24, left: 12 }}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-[10px] font-semibold tracking-[0.14em] text-[#64736B]">{copy.step} · {String(index + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}</span>
          <button type="button" onClick={onClose} aria-label={copy.close} className="rounded-md p-1.5 text-[#64736B] transition hover:bg-black/5 hover:text-[#202522] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183B35]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mb-4 flex gap-1" aria-hidden="true">
          {STEPS.map((item, itemIndex) => (
            <span key={item.key} className={"h-1 flex-1 rounded-full " + (itemIndex <= index ? "bg-[#183B35]" : "bg-[#183B35]/12")} />
          ))}
        </div>
        <h2 id="tour-title" className="font-display text-lg font-medium leading-snug">{title}</h2>
        <p className="mt-1.5 text-[13px] leading-5 text-[#59615C]">{body}</p>
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#183B35]/10 pt-3">
          <div className="flex items-center gap-2">
            {index > 0 && (
              <button type="button" onClick={() => { const previous = index - 1; setIndex(previous); navigate(STEPS[previous].route); }} className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-xs text-[#59615C] transition hover:bg-black/5 hover:text-[#202522]">
                <ArrowLeft className="h-3 w-3" />{copy.back}
              </button>
            )}
            <button type="button" onClick={onClose} className="rounded-md px-2 py-2 text-xs text-[#747B76] transition hover:bg-black/5 hover:text-[#202522]">{copy.skip}</button>
          </div>
          <button type="button" onClick={advance} className="inline-flex items-center gap-2 rounded-md bg-[#183B35] px-3.5 py-2.5 text-xs font-medium text-white transition hover:bg-[#244D45] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183B35] focus-visible:ring-offset-2">
            {finalStep ? copy.finish : copy.next}<ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
}
