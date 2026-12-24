import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

const STEPS = [
  { route: "/home", target: '[data-tour="nav-explore"]', key: "exploreNav" },
  { route: "/explore", target: '[data-tour="explore-search"]', key: "explore" },
  { route: "/plan", target: '[data-tour="plan-destination"]', key: "plan" },
  { route: "/trips", target: '[data-tour="trips-tabs"]', key: "trips" },
  { route: "/map", target: '[data-tour="map-expand"]', key: "map" },
  { route: "/trips", target: '[data-tour="trips-title"]', key: "itinerary" },
  { route: "/profile", target: '[data-tour="profile-overview"]', key: "profile" },
];

const COPY = {
  Spanish: {
    exploreNavTitle: "Empieza por explorar",
    exploreNavBody: "La navegación principal conecta las áreas de Elsewhere: Explorar sirve para descubrir lugares, Planificar crea un viaje, Mis viajes reúne tus viajes y Mapa muestra los marcadores disponibles. Puedes volver a estas secciones cuando quieras; esta guía no cambia tus datos.",
    exploreTitle: "Busca destinos y lugares reales",
    exploreBody: "Busca ciudades, países, barrios, monumentos y otros lugares. Selecciona una sugerencia para abrir su ficha y consultar la información disponible. En la pantalla del lugar puedes guardar el sitio o iniciar un viaje con ese destino; las tarjetas destacadas de esta pantalla sirven para descubrir, no sustituyen la ficha completa. Los resultados dependen de la información disponible y pueden tardar en cargar.",
    planTitle: "Crea un viaje paso a paso",
    planBody: "Elige destino y fechas y completa los datos que te pida el formulario: viajeros, quién participa en los gastos, amigos que quieras incluir, transporte para llegar y moverte allí, presupuesto, alojamiento, ritmo, preferencias y necesidades especiales. Indica también lo que ya tengas reservado u organizado para evitar duplicarlo. Revisa el resumen antes de crear el viaje. La guía no envía el formulario, no crea viajes ni invita a nadie.",
    tripsTitle: "Encuentra y organiza tus viajes",
    tripsBody: "Usa las pestañas para distinguir viajes en preparación o próximos de los que ya terminaron. Abre una tarjeta para entrar en su espacio y consultar los datos guardados. Desde ahí podrás acceder a las herramientas que estén disponibles para ese viaje: itinerario, mapa, vuelos, alojamiento, reservas, presupuesto y lugares guardados. Si una sección está vacía, añade la información cuando la tengas; no significa que exista una reserva confirmada.",
    mapTitle: "Usa el mapa ampliado",
    mapBody: "El mapa general permite orientarte, desplazarte y explorar los marcadores que estén cargados. Abre un marcador para consultar el lugar y, cuando haya datos suficientes, usa su ficha para guardarlo o incorporarlo a un viaje. El mapa no garantiza que todos los lugares tengan marcador ni sustituye la comprobación de rutas, horarios o distancias reales.",
    itineraryTitle: "Tu viaje tiene más herramientas",
    itineraryBody: "Abre un viaje desde Mis viajes y entra en su itinerario para revisar los días y actividades, añadir o editar planes y consultar las fotos disponibles. Utiliza el resto de secciones para organizar vuelos, alojamiento, reservas, presupuesto y lugares guardados. Distingue entre una idea, un plan añadido y una reserva confirmada: guardar información en Elsewhere no compra billetes ni confirma una reserva por sí solo. Si todavía no tienes viajes, crea uno desde Planificar.",
    profileTitle: "Tu perfil y tus preferencias",
    profileBody: "Perfil reúne tu identidad y la configuración personal de Elsewhere. Desde aquí puedes cambiar tu foto, consultar tus viajes, lugares guardados y colecciones, ajustar preferencias de viaje, idioma, moneda y notificaciones, abrir Amigos y Comunidad, revisar Cuenta y Privacidad y acceder a las conexiones disponibles. El modo avión abre un espacio de entretenimiento dentro de la app; no desconecta el Wi-Fi ni los datos del dispositivo. Revisa Privacidad para gestionar los datos que guarda la aplicación.",
    next: "Continuar", back: "Atrás", skip: "Omitir guía", finish: "Finalizar", close: "Cerrar guía", step: "GUÍA",
    missing: "No se ha encontrado el control exacto de esta etapa. No se resaltará otro elemento por error; puedes continuar o volver atrás.",
  },
  English: {
    exploreNavTitle: "Start by exploring",
    exploreNavBody: "The bottom navigation takes you to the main areas. Select Explore to discover destinations and places; Plan creates a trip, My Trips collects your journeys, and Map opens the general map.",
    exploreTitle: "Search real destinations and places",
    exploreBody: "Type at least two characters in this field and wait for suggestions. Select a result to open its details or discover places in that area. You can search for cities, landmarks and other places; you do not need to type anything during this guide.",
    planTitle: "Create a trip step by step",
    planBody: "Choose a destination from the suggestions and enter your dates. The form then guides you through travellers, budget and travel style, before letting you review everything. This guide will not submit the form or create a trip.",
    tripsTitle: "Find and organise your trips",
    tripsBody: "These tabs separate upcoming or planned trips from completed ones. Open a trip card to see its details. Inside, Itinerary lets you review and edit activities, alongside Map, Flights, Accommodation, Reservations, Budget and Saved places.",
    mapTitle: "Use the expanded map",
    mapBody: "This control expands the map to give you more room. Move around and explore available markers; if the map takes time to appear, wait for it to finish loading before trying Reload. You do not need to change anything now.",
    itineraryTitle: "Your trip has more tools",
    itineraryBody: "Open any trip from My Trips. In the Itinerary tab you can review days and activities, add or edit plans, and see available photos. Other tabs contain saved flights and stays, reservations, budget and saved places. If you have no trips yet, create one from Plan to explore these tools.",
    profileTitle: "Your profile and preferences",
    profileBody: "Profile brings together your identity and Elsewhere settings. Change your photo, review trips, saved places and collections, adjust travel preferences, language, currency and notifications, open Friends and Community, review Account and Privacy, and access available connections. Airplane mode opens an in-app entertainment space; it does not turn off your device’s Wi-Fi or mobile data. Use Privacy to review how the app stores your data.",
    next: "Continue", back: "Back", skip: "Skip guide", finish: "Finish", close: "Close guide", step: "GUIDE",
    missing: "The exact control for this step could not be found. A different element will not be highlighted by mistake; continue or go back.",
  },
};

export default function NewUserTutorial({ open, onClose }) {
  const { language } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [cardSide, setCardSide] = useState("bottom");
  const cardRef = useRef(null);
  const copy = COPY[language] || COPY.English;
  const step = STEPS[index];
  const finalStep = index === STEPS.length - 1;

  useEffect(() => {
    if (!open) { setIndex(0); setTargetRect(null); return undefined; }
    if (location.pathname !== step.route) {
      navigate(step.route);
      return undefined;
    }
    let frame;
    let timer;
    let cancelled = false;
    const locate = () => {
      if (cancelled) return;
      const target = document.querySelector(step.target);
      if (!target || !target.isConnected) { setTargetRect(null); return; }
      const style = window.getComputedStyle(target);
      let rect = target.getBoundingClientRect();
      const unavailable = style.display === "none" || style.visibility === "hidden" ||
        Number(style.opacity) === 0 || rect.width < 2 || rect.height < 2 ||
        target.matches(":disabled, [aria-disabled='true']");
      if (unavailable) { setTargetRect(null); return; }
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) {
        target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
        frame = window.requestAnimationFrame(locate);
        return;
      }
      setTargetRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
      setCardSide(rect.top + rect.height / 2 > window.innerHeight / 2 ? "top" : "bottom");
    };
    frame = window.requestAnimationFrame(() => { timer = window.setTimeout(locate, 120); });
    const onResize = () => locate();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    const observer = new MutationObserver(locate);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "aria-hidden", "disabled"] });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
      observer.disconnect();
    };
  }, [open, index, location.pathname, step, navigate]);

  const goTo = (nextIndex) => {
    const safeIndex = Math.max(0, Math.min(STEPS.length - 1, nextIndex));
    setIndex(safeIndex);
    navigate(STEPS[safeIndex].route);
  };
  const advance = () => {
    if (finalStep) { onClose(); navigate("/home"); return; }
    goTo(index + 1);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") { onClose(); return; }
      const active = document.activeElement;
      const editing = active && (active.matches("input, textarea, select") || active.isContentEditable);
      if (editing || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowRight") advance();
      if (event.key === "ArrowLeft") goTo(index - 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, index, onClose]);

  if (!open) return null;
  const title = copy[step.key + "Title"];
  const body = copy[step.key + "Body"];

  return (
    <div className="fixed inset-0 z-[120] pointer-events-none" aria-live="polite">
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed rounded-xl border-2 border-[#D8C7A6] shadow-[0_0_0_9999px_rgba(20,29,26,0.58)] transition-[top,left,width,height] duration-200 ease-out"
          style={{ top: targetRect.top - 4, left: targetRect.left - 4, width: targetRect.width + 8, height: targetRect.height + 8, pointerEvents: "none" }}
        />
      )}
      <section
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        className={"pointer-events-auto fixed left-1/2 w-[min(410px,calc(100vw-24px))] -translate-x-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-[#183B35]/12 bg-[#F7F4EE] p-4 sm:p-5 text-[#202522] shadow-[0_18px_50px_rgba(0,0,0,0.24)] " + (cardSide === "top" ? "top-3 max-h-[min(48dvh,390px)]" : "bottom-3 max-h-[min(48dvh,390px)]")}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-[10px] font-semibold tracking-[0.16em] text-[#64736B]">{copy.step} · {String(index + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}</span>
          <button type="button" onClick={onClose} aria-label={copy.close} className="rounded-full p-2 text-[#64736B] transition hover:bg-black/5 hover:text-[#202522] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183B35]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mb-4 flex items-center gap-1.5" aria-hidden="true">
          {STEPS.map((item, itemIndex) => (
            <span key={item.key} className={"h-1 flex-1 rounded-full transition-colors " + (itemIndex <= index ? "bg-[#183B35]" : "bg-[#183B35]/12")} />
          ))}
        </div>
        <h2 id="tour-title" className="font-display text-lg font-medium leading-snug">{title}</h2>
        <p className="mt-2 text-[13px] leading-5 text-[#59615C]">{body}</p>
        {!targetRect && <p role="status" className="mt-3 rounded-lg bg-[#D8C7A6]/25 px-3 py-2 text-xs leading-5 text-[#76501F]">{copy.missing}</p>}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#183B35]/10 pt-3">
          <div className="flex items-center gap-1 sm:gap-2">
            {index > 0 && (
              <button type="button" onClick={() => goTo(index - 1)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs text-[#59615C] transition hover:bg-black/5 hover:text-[#202522]">
                <ArrowLeft className="h-3 w-3" />{copy.back}
              </button>
            )}
            <button type="button" onClick={onClose} className="rounded-lg px-2.5 py-2 text-xs text-[#747B76] transition hover:bg-black/5 hover:text-[#202522]">{copy.skip}</button>
          </div>
          <button type="button" onClick={advance} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#183B35] px-3.5 py-2.5 text-xs font-medium text-white transition hover:bg-[#244D45] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183B35] focus-visible:ring-offset-2">
            {finalStep ? copy.finish : copy.next}<ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
}
