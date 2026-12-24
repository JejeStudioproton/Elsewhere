import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

const STEPS = [
  { route: "/home", target: "[data-tour=\"nav-home\"]", key: "home" },
  { route: "/home", target: "[data-tour=\"nav-explore\"]", key: "exploreNav", waitForPath: "/explore" },
  { route: "/explore", target: "[data-tour=\"explore-search\"]", key: "explore" },
  { route: "/explore", target: "[data-tour=\"nav-plan\"]", key: "planNav", waitForPath: "/plan" },
  { route: "/plan", target: "[data-tour=\"plan-title\"]", key: "planIntro" },
  { route: "/plan", target: "[data-tour=\"plan-destination\"]", key: "planDestination" },
  { route: "/plan", target: "[data-tour=\"plan-stepper\"]", key: "planDates" },
  { route: "/plan", target: "[data-tour=\"plan-stepper\"]", key: "planTravellers" },
  { route: "/plan", target: "[data-tour=\"plan-stepper\"]", key: "planBudget" },
  { route: "/plan", target: "[data-tour=\"plan-stepper\"]", key: "planPreferences" },
  { route: "/plan", target: "[data-tour=\"plan-stepper\"]", key: "planReview" },
  { route: "/plan", target: "[data-tour=\"nav-trips\"]", key: "tripsNav", waitForPath: "/trips" },
  { route: "/trips", target: "[data-tour=\"trips-title\"]", key: "tripsList", waitForPath: "/trip/" },
  { route: "/trip", target: "[data-tour=\"trip-tab-overview\"]", key: "tripOverview" },
  { route: "/trip", target: "[data-tour=\"trip-tab-itinerary\"]", key: "tripItinerary" },
  { route: "/trip", target: "[data-tour=\"trip-tab-transport\"]", key: "tripTransport" },
  { route: "/trip", target: "[data-tour=\"trip-tab-map\"]", key: "tripMap" },
  { route: "/trip", target: "[data-tour=\"trip-tab-flights\"]", key: "tripFlights" },
  { route: "/trip", target: "[data-tour=\"trip-tab-accommodation\"]", key: "tripStay" },
  { route: "/trip", target: "[data-tour=\"trip-tab-reservations\"]", key: "tripReservations" },
  { route: "/trip", target: "[data-tour=\"trip-tab-budget\"]", key: "tripBudget" },
  { route: "/trip", target: "[data-tour=\"trip-tab-saved\"]", key: "tripSaved" },
  { route: "/trips", target: "[data-tour=\"nav-map\"]", key: "mapNav", waitForPath: "/map" },
  { route: "/map", target: "[data-tour=\"map-title\"]", key: "mapIntro" },
  { route: "/map", target: "[data-tour=\"map-expand\"]", key: "mapExpand" },
  { route: "/map", target: "[data-tour=\"nav-profile\"]", key: "profileNav", waitForPath: "/profile" },
  { route: "/profile", target: "[data-tour=\"profile-overview\"]", key: "profileIdentity" },
  { route: "/profile", target: "[data-tour=\"profile-airplane\"]", key: "profileAirplane" },
  { route: "/profile", target: "[data-tour=\"profile-preferences\"]", key: "profilePreferences" },
  { route: "/profile", target: "[data-tour=\"profile-ai\"]", key: "profileAI" },
  { route: "/profile", target: "[data-tour=\"profile-community\"]", key: "profileCommunity" },
  { route: "/profile", target: "[data-tour=\"profile-friends\"]", key: "profileFriends" },
  { route: "/profile", target: "[data-tour=\"profile-account\"]", key: "profileAccount" },
  { route: "/profile", target: "[data-tour=\"profile-overview\"]", key: "finish" },
];

const COPY = {
  Spanish: {
    homeTitle: "Inicio",
    homeBody: "Aquí tienes el punto de partida: descubre recomendaciones, retoma tus planes y accede rápidamente a las funciones principales.",
    exploreNavTitle: "Explorar",
    exploreNavBody: "Explorar sirve para descubrir ciudades, regiones y lugares, consultar sus fichas y guardar sitios. Pulsa Explorar en la barra inferior para entrar.",
    exploreTitle: "Descubre lugares",
    exploreBody: "Busca cualquier destino y abre su ficha para ver información, imágenes y sitios de interés. Desde la ficha podrás guardar el lugar o usarlo para crear un viaje.",
    planNavTitle: "Planificar un viaje",
    planNavBody: "Aquí crearás un viaje con destino, fechas, viajeros y preferencias. Pulsa Planificar un viaje para abrir el formulario.",
    planIntroTitle: "Crea tu viaje",
    planIntroBody: "El formulario se divide en etapas. Puedes usar el modo rápido o completar todos los detalles; todavía no se crea nada hasta confirmar al final.",
    planDestinationTitle: "1. Destino y fechas",
    planDestinationBody: "Pon un nombre al viaje, elige el destino y las fechas. También puedes indicar cómo llegarás y cómo te moverás allí.",
    planDatesTitle: "2. Etapas del formulario",
    planDatesBody: "La barra de progreso muestra en qué etapa estás. Primero define destino y fechas; usa Continuar para pasar a viajeros, presupuesto, preferencias y revisión.",
    planTravellersTitle: "3. Viajeros y amigos",
    planTravellersBody: "Indica adultos y niños, añade nombres y marca quién contribuirá a los gastos. Si tienes amigos en Elsewhere, puedes seleccionar con quién compartir los detalles.",
    planBudgetTitle: "4. Presupuesto",
    planBudgetBody: "Elige el estilo de presupuesto e indica el total y la moneda si ya los sabes. Sirve para organizar y controlar el coste del viaje.",
    planPreferencesTitle: "5. Preferencias",
    planPreferencesBody: "Ajusta el ritmo, alojamiento, intereses, comida, lugares imprescindibles y cualquier reserva o actividad que ya tengas organizada.",
    planReviewTitle: "6. Revisa y crea",
    planReviewBody: "Antes de crear el viaje, revisa los datos y avanza con Atrás si necesitas corregir algo. El viaje se guarda al pulsar Crear viaje.",
    tripsNavTitle: "Mis viajes",
    tripsNavBody: "Aquí se reúnen los viajes que estás preparando y los que ya has terminado. Pulsa Mis viajes para ver la lista.",
    tripsListTitle: "Abre un viaje",
    tripsListBody: "Pulsa una tarjeta de viaje para entrar en su espacio de organización. Si todavía no tienes ninguno, termina primero la creación de un viaje; también puedes saltar esta guía.",
    tripOverviewTitle: "Resumen",
    tripOverviewBody: "El resumen reúne los datos esenciales, el tiempo y accesos rápidos para consultar las partes más importantes del viaje.",
    tripItineraryTitle: "Itinerario",
    tripItineraryBody: "Organiza los días y actividades en orden. Puedes generar o ajustar el itinerario y exportarlo para consultarlo fuera de la app.",
    tripTransportTitle: "Transportes",
    tripTransportBody: "Consulta y organiza cómo llegar y cómo desplazarte durante el viaje, junto con la información de transporte disponible.",
    tripMapTitle: "Mapa del viaje",
    tripMapBody: "Sitúa los lugares y actividades del viaje en el mapa para entender dónde están y cómo se relacionan.",
    tripFlightsTitle: "Vuelos",
    tripFlightsBody: "Guarda y consulta los vuelos relacionados con el viaje. La disponibilidad de información depende de los datos que hayas añadido o que pueda cargar Elsewhere.",
    tripStayTitle: "Alojamiento",
    tripStayBody: "Reúne la información del alojamiento que hayas guardado para tenerla junto al resto del viaje.",
    tripReservationsTitle: "Reservas",
    tripReservationsBody: "Centraliza reservas, entradas y actividades con fecha para no tener que buscarlas en conversaciones o notas separadas.",
    tripBudgetTitle: "Presupuesto",
    tripBudgetBody: "Consulta el presupuesto del viaje y organiza los gastos para comparar lo previsto con lo que llevas registrado.",
    tripSavedTitle: "Guardados",
    tripSavedBody: "Accede a los lugares y elementos guardados para tenerlos a mano mientras preparas el itinerario.",
    mapNavTitle: "Mapa",
    mapNavBody: "El mapa permite situar lugares y consultar la información geográfica de tus viajes. Pulsa Mapa en la barra inferior para abrirlo.",
    mapIntroTitle: "Explora el mapa",
    mapIntroBody: "Úsalo para orientarte y relacionar destinos y lugares. Selecciona los elementos disponibles para consultar sus detalles.",
    mapExpandTitle: "Pantalla completa",
    mapExpandBody: "Este control amplía el mapa para aprovechar toda la pantalla. Vuelve a pulsarlo para salir de la vista ampliada.",
    profileNavTitle: "Perfil",
    profileNavBody: "Desde el perfil accedes a tu configuración, preferencias, modo avión, IA, comunidad y opciones de cuenta. Pulsa el icono de perfil de la parte superior.",
    profileIdentityTitle: "Tu perfil",
    profileIdentityBody: "Aquí puedes consultar la identidad de tu cuenta y cambiar tu foto de perfil.",
    profileAirplaneTitle: "Modo avión",
    profileAirplaneBody: "Abre un espacio de viaje con experiencias y juegos pensados para usar durante el trayecto. El interruptor abre una confirmación; no cambia la conexión del dispositivo.",
    profilePreferencesTitle: "Preferencias",
    profilePreferencesBody: "Define tus gustos de viaje, como presupuesto, alojamiento, comida y ritmo. Se utilizan para adaptar la planificación a tus preferencias.",
    profileAITitle: "IA de viaje",
    profileAIBody: "Abre el asistente para hacer preguntas, explorar ideas y preparar viajes. Comprueba sus respuestas importantes antes de tomar decisiones.",
    profileCommunityTitle: "Comunidad",
    profileCommunityBody: "Comparte fotos y momentos de viaje, consulta publicaciones y participa con amigos según las funciones disponibles en tu cuenta.",
    profileFriendsTitle: "Amigos",
    profileFriendsBody: "Busca personas y gestiona conexiones para compartir detalles de viajes y relacionarte dentro de Elsewhere.",
    profileAccountTitle: "Cuenta y privacidad",
    profileAccountBody: "En estos apartados puedes revisar datos de cuenta, idioma, privacidad y opciones de configuración.",
    finishTitle: "¡Listo!",
    finishBody: "Ya conoces las funciones principales de Elsewhere. Explora destinos, crea un viaje y organiza cada parte desde su espacio.",
    next: "Siguiente", back: "Atrás", skip: "Saltar guía", finish: "Terminar", close: "Cerrar guía", step: "PASO",
    missing: "Este control no está visible ahora. Si aún no tienes un viaje, puedes saltar esta parte y continuar.",
  },
  English: {
    homeTitle: "Home",
    homeBody: "Start here to discover recommendations, resume your plans and access the app's main features.",
    exploreNavTitle: "Explore",
    exploreNavBody: "Explore helps you discover cities, regions and places, open their details and save locations. Select Explore in the bottom navigation to enter.",
    exploreTitle: "Discover places",
    exploreBody: "Search for a destination and open its details to see information, images and points of interest. From a place page you can save it or use it to create a trip.",
    planNavTitle: "Plan a trip",
    planNavBody: "Create a trip with a destination, dates, travellers and preferences. Select Plan a trip to open the form.",
    planIntroTitle: "Create your trip",
    planIntroBody: "The form is divided into stages. You can use quick setup or fill in all details; nothing is created until you confirm at the end.",
    planDestinationTitle: "1. Destination and dates",
    planDestinationBody: "Name your trip, choose the destination and dates. You can also specify how you will arrive and get around locally.",
    planDatesTitle: "2. Form stages",
    planDatesBody: "The progress bar shows your current stage. Start with destination and dates, then continue to travellers, budget, preferences and review.",
    planTravellersTitle: "3. Travellers and friends",
    planTravellersBody: "Set adults and children, add names and mark who contributes to costs. If you have Elsewhere friends, you can select people to share trip details with.",
    planBudgetTitle: "4. Budget",
    planBudgetBody: "Choose a budget style and enter a total and currency if known. This helps organise and track trip costs.",
    planPreferencesTitle: "5. Preferences",
    planPreferencesBody: "Set pace, accommodation, interests, food, must-see places and any bookings or activities already arranged.",
    planReviewTitle: "6. Review and create",
    planReviewBody: "Review the details before creating the trip. Go back to correct anything; the trip is saved when you select Create trip.",
    tripsNavTitle: "My trips",
    tripsNavBody: "Find trips you are preparing and trips you have completed. Select My trips to see the list.",
    tripsListTitle: "Open a trip",
    tripsListBody: "Select a trip card to enter its planning space. If you have none yet, create one first; you can also skip this guide.",
    tripOverviewTitle: "Overview",
    tripOverviewBody: "The overview brings together essential details, weather and shortcuts to the main parts of your trip.",
    tripItineraryTitle: "Itinerary",
    tripItineraryBody: "Arrange days and activities in order. You can generate or adjust the itinerary and export it for use outside the app.",
    tripTransportTitle: "Transport",
    tripTransportBody: "Review and organise how to reach your destination and get around during the trip.",
    tripMapTitle: "Trip map",
    tripMapBody: "See trip places and activities on a map to understand where they are and how they relate.",
    tripFlightsTitle: "Flights",
    tripFlightsBody: "Save and review flights associated with the trip. Available information depends on what you add or Elsewhere can load.",
    tripStayTitle: "Accommodation",
    tripStayBody: "Keep saved accommodation details alongside the rest of your trip.",
    tripReservationsTitle: "Reservations",
    tripReservationsBody: "Keep bookings, tickets and dated activities together instead of scattered across notes and conversations.",
    tripBudgetTitle: "Budget",
    tripBudgetBody: "Review the trip budget and organise expenses to compare planned costs with what you have recorded.",
    tripSavedTitle: "Saved items",
    tripSavedBody: "Access saved places and items while building your itinerary.",
    mapNavTitle: "Map",
    mapNavBody: "The map helps you locate places and understand the geography of your trips. Select Map in the bottom navigation to open it.",
    mapIntroTitle: "Explore the map",
    mapIntroBody: "Use it to orient yourself and relate destinations and places. Select available items to see their details.",
    mapExpandTitle: "Full screen",
    mapExpandBody: "This control expands the map to fill the screen. Select it again to return to the normal view.",
    profileNavTitle: "Profile",
    profileNavBody: "From Profile you can access settings, preferences, airplane mode, AI, community and account options. Select the profile icon at the top.",
    profileIdentityTitle: "Your profile",
    profileIdentityBody: "View your account identity and change your profile photo here.",
    profileAirplaneTitle: "Airplane mode",
    profileAirplaneBody: "Open a travel space with experiences and games designed for the journey. The switch asks for confirmation; it does not change your device's network connection.",
    profilePreferencesTitle: "Preferences",
    profilePreferencesBody: "Set travel preferences such as budget, accommodation, food and pace. These help tailor trip planning to you.",
    profileAITitle: "Travel AI",
    profileAIBody: "Open the assistant to ask questions, explore ideas and prepare trips. Verify important information before making decisions.",
    profileCommunityTitle: "Community",
    profileCommunityBody: "Share travel photos and moments, browse posts and interact with friends using the features available to your account.",
    profileFriendsTitle: "Friends",
    profileFriendsBody: "Find people and manage connections to share trip details and interact within Elsewhere.",
    profileAccountTitle: "Account and privacy",
    profileAccountBody: "Review account details, language, privacy and other settings in these sections.",
    finishTitle: "You're ready!",
    finishBody: "You now know the main features of Elsewhere. Explore destinations, create a trip and organise every part from its own space.",
    next: "Next", back: "Back", skip: "Skip guide", finish: "Finish", close: "Close guide", step: "STEP",
    missing: "This control is not visible right now. If you do not have a trip yet, you can skip this part and continue.",
  },
};

function routeMatches(route, pathname) {
  return route === "/trip" ? pathname.startsWith("/trip/") : pathname === route;
}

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
  const closeTutorial = () => {
    window.dispatchEvent(new CustomEvent("elsewhere:tutorial-reset"));
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent("elsewhere:tutorial-step", { detail: { key: step.key } }));
  }, [open, step.key]);

  useEffect(() => {
    if (!open) { setIndex(0); setTargetRect(null); return undefined; }
    if (step.waitForPath && location.pathname.startsWith(step.waitForPath)) {
      setIndex((current) => current === index ? Math.min(current + 1, STEPS.length - 1) : current);
      return undefined;
    }
    if (!routeMatches(step.route, location.pathname)) {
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
      // Keep the highlighted control visible. Scroll the page (or its nearest
      // scrollable ancestor) when a step points below/above the current viewport.
      // Fixed/sticky navigation controls must not trigger page scrolling.
      const pinned = style.position === "fixed" || style.position === "sticky";
      const outsideVerticalViewport = rect.top < 8 || rect.bottom > window.innerHeight - 8;
      const outsideHorizontalViewport = rect.right < 0 || rect.left > window.innerWidth;
      if (!pinned && (outsideVerticalViewport || outsideHorizontalViewport)) {
        target.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
        frame = window.requestAnimationFrame(() => {
          frame = window.requestAnimationFrame(locate);
        });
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
    let safeIndex = Math.max(0, Math.min(STEPS.length - 1, nextIndex));

    // The trip detail route requires a real trip ID. If the user has no trip
    // open, skip its internal tabs rather than navigating to the invalid /trip URL.
    const enteringTripSections = STEPS[safeIndex]?.key === "tripOverview";
    const hasOpenTrip = /^\/trip\/[^/]+(?:\/|$)/.test(location.pathname);
    if (enteringTripSections && !hasOpenTrip) {
      safeIndex = STEPS.findIndex((item) => item.key === "mapNav");
      if (safeIndex < 0) safeIndex = STEPS.length - 1;
    }

    setIndex(safeIndex);
    if (!routeMatches(STEPS[safeIndex].route, location.pathname)) {
      navigate(STEPS[safeIndex].route);
    }
  };
  const advance = () => {
    if (finalStep) { closeTutorial(); navigate("/home"); return; }
    goTo(index + 1);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") { closeTutorial(); return; }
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
          <button type="button" onClick={closeTutorial} aria-label={copy.close} className="rounded-full p-2 text-[#64736B] transition hover:bg-black/5 hover:text-[#202522] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183B35]">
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
            <button type="button" onClick={closeTutorial} className="rounded-lg px-2.5 py-2 text-xs text-[#747B76] transition hover:bg-black/5 hover:text-[#202522]">{copy.skip}</button>
          </div>
          <button type="button" onClick={advance} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#183B35] px-3.5 py-2.5 text-xs font-medium text-white transition hover:bg-[#244D45] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183B35] focus-visible:ring-offset-2">
            {finalStep ? copy.finish : copy.next}<ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
}
