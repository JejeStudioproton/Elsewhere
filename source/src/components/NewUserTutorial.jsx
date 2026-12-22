import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

const STEPS = [
  { route: "/home", target: '[data-tour="home-plan-button"]', key: "home" },
  { route: "/explore", target: '[data-tour="explore-search"]', key: "explore" },
  { route: "/plan", target: '[data-tour="plan-destination"]', key: "plan" },
  { route: "/trips", target: '[data-tour="trips-tabs"]', key: "trips" },
  { route: "/map", target: '[data-tour="map-expand"]', key: "map" },
  { route: "/map", target: '[data-tour="map-reload"]', key: "finish" },
];

const COPY = {
  Spanish: {
    homeTitle: "Empieza a planificar", homeBody: "Este botón abre el formulario para crear un viaje. Después podrás elegir destino, fechas, viajeros y presupuesto. Pulsa «Continuar» para ver dónde está; no se creará ningún viaje durante la guía.",
    exploreTitle: "Busca un destino", exploreBody: "Pulsa el campo de búsqueda y escribe una ciudad, región o país. Elige una sugerencia para consultar lugares reales; también puedes investigar el texto escrito si no aparece una sugerencia adecuada.",
    planTitle: "Elige el destino del viaje", planBody: "Este campo busca destinos para tu nuevo viaje. Selecciona un resultado para guardar su ubicación y, en este primer paso, completa también el nombre y las fechas cuando estés listo. La guía no enviará el formulario.",
    tripsTitle: "Cambia entre tus viajes", tripsBody: "Estos controles separan los viajes próximos o en preparación de los ya terminados. Si la lista está vacía, crea primero un viaje desde «Planificar»; esta pantalla no inventa viajes de ejemplo.",
    mapTitle: "Amplía el mapa", mapBody: "Este botón abre el mapa en una vista más amplia. Desde el mapa puedes explorar ubicaciones y usar los marcadores disponibles para consultar lugares.",
    finishTitle: "Recarga el mapa si falla", finishBody: "Si el mapa no termina de cargar, usa este botón para volver a cargarlo. La guía termina aquí; puedes cerrarla en cualquier momento sin modificar tus viajes.",
    next: "Continuar", back: "Atrás", skip: "Omitir guía", finish: "Finalizar", close: "Cerrar guía", step: "GUÍA",
  },
  English: {
    homeTitle: "Start planning", homeBody: "This button opens the form to create a trip. You can then choose a destination, dates, travellers and budget. Select Continue to see it; the guide will not create a trip.",
    exploreTitle: "Search for a destination", exploreBody: "Use this search field to enter a city, region or country. Choose a suggestion to explore real places, or search the text directly if no suitable suggestion appears.",
    planTitle: "Choose your trip destination", planBody: "This field searches destinations for your new trip. Select a result to keep its location; you can also enter the trip name and dates when ready. The guide will not submit the form.",
    tripsTitle: "Switch between your trips", tripsBody: "These controls separate upcoming or in-planning trips from completed ones. If the list is empty, create a trip from Plan first; this screen does not invent sample trips.",
    mapTitle: "Expand the map", mapBody: "This button opens the map in a larger view. Explore locations and use available markers to inspect places.",
    finishTitle: "Reload the map if needed", finishBody: "If the map does not finish loading, use this button to reload it. The guide ends here; you can close it at any time without changing your trips.",
    next: "Continue", back: "Back", skip: "Skip guide", finish: "Finish", close: "Close guide", step: "GUIDE",
  },
};

export default function NewUserTutorial({ open, onClose }) {
  const { language } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const cardRef = useRef(null);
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
      const target = document.querySelector(step.target);
      if (!target || !target.isConnected) { setTargetRect(null); return; }
      const style = window.getComputedStyle(target);
      const rect = target.getBoundingClientRect();
      const unavailable = style.display === "none" || style.visibility === "hidden" ||
        Number(style.opacity) === 0 || rect.width < 2 || rect.height < 2 ||
        target.matches(":disabled, [aria-disabled='true']");
      if (unavailable) { setTargetRect(null); return; }
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) {
        target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
        window.requestAnimationFrame(locate);
        return;
      }
      setTargetRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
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
      if (event.key === "Escape") { onClose(); return; }
      const active = document.activeElement;
      const editing = active && (active.matches("input, textarea, select") || active.isContentEditable);
      if (editing || event.altKey || event.ctrlKey || event.metaKey) return;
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

  return (
    <div className="fixed inset-0 z-[120] pointer-events-none" aria-live="polite">
      {targetRect && (
        <div
          className="fixed rounded-xl border border-[#D8C7A6] shadow-[0_0_0_9999px_rgba(20,29,26,0.58)] transition-[top,left,width,height] duration-200 ease-out"
          style={{ top: targetRect.top - 4, left: targetRect.left - 4, width: targetRect.width + 8, height: targetRect.height + 8, pointerEvents: "none" }}
        />
      )}
      <section
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        className="pointer-events-auto fixed bottom-3 left-1/2 w-[min(360px,calc(100vw-24px))] max-h-[min(72dvh,560px)] -translate-x-1/2 overflow-y-auto rounded-xl border border-[#183B35]/10 bg-[#F7F4EE] p-4 text-[#202522] shadow-[0_12px_36px_rgba(0,0,0,0.18)]"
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
        {!targetRect && <p className="mt-2 text-xs text-[#8A5A24]">{language === "Spanish" ? "No se ha localizado el control de esta etapa. Continúa o vuelve atrás; no se resaltará un elemento distinto." : "This step control could not be located. Continue or go back; a different element will not be highlighted."}</p>}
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
