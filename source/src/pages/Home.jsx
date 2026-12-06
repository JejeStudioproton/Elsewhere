import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useOutletContext } from "react-router-dom";
import { Plus, Compass, Bookmark, ArrowRight, Luggage, MapPin, Sparkles, TrendingUp, Clock, Heart, History, Navigation } from "lucide-react";
import { img } from "@/lib/constants";
import { HOME_HERO, DESTINATION_IMAGES, DESTINATION_TAGLINES, placeImage } from "@/lib/travelImages";
import { getRecentlyViewed } from "@/lib/recentlyViewed";
import TripCard, { tripStatus, formatDateRange } from "@/components/trip/TripCard";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";
import WeatherCard from "@/components/trip/WeatherCard";
import { resolvePlaceImage } from "@/lib/placeImages";

export default function Home() {
  const { preference } = useOutletContext();
  const { t } = useI18n();
  const { data: trips = [], isLoading: tripsLoading } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => base44.entities.Trip.list("-start_date", 50),
  });
  const { data: items = [] } = useQuery({
    queryKey: ["all-collection-items"],
    queryFn: () => base44.entities.CollectionItem.list("-created_date", 50),
  });
  const { data: places = [] } = useQuery({
    queryKey: ["places", "featured"],
    queryFn: () => base44.entities.Place.list("-created_date", 30),
  });

  const name = preference?.name?.split(" ")[0] || t("home.defaultTraveler");

  const sorted = [...trips].sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
  const upcomingTrip = sorted.find((t) => {
    const s = tripStatus(t);
    return s === "upcoming" || s === "ongoing";
  });
  const currentTrips = sorted.filter((trip) => tripStatus(trip) === "ongoing");
  const currentTrip = currentTrips[0] || null;
  const { data: activeTripDays = [] } = useQuery({
    queryKey: ["home-active-days", currentTrip?.id],
    queryFn: () => base44.entities.TripDay.filter({ trip_id: currentTrip.id }, "day_number", 100),
    enabled: !!currentTrip,
  });
  const localToday = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; })();
  const activeDay = activeTripDays.find((day) => day.date === localToday) || activeTripDays[0];
  const { data: activeTripActivities = [] } = useQuery({
    queryKey: ["home-active-activities", currentTrip?.id, activeDay?.id],
    queryFn: () => base44.entities.Activity.filter({ trip_id: currentTrip.id, trip_day_id: activeDay.id }, "order", 200),
    enabled: !!currentTrip && !!activeDay,
  });
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const orderedActiveActivities = [...activeTripActivities].sort((a,b) => (a.start_time || "").localeCompare(b.start_time || ""));
  const activeNow = orderedActiveActivities.find((a) => {
    if (!a.start_time || activeDay?.date !== localToday) return false;
    const [sh, sm] = a.start_time.split(":").map(Number);
    const [eh, em] = (a.end_time || a.start_time).split(":").map(Number);
    return nowMinutes >= sh * 60 + sm && nowMinutes < (a.end_time ? eh * 60 + em : 24 * 60);
  });
  const activeNext = orderedActiveActivities.find((a) => {
    if (!a.start_time) return false;
    const [sh, sm] = a.start_time.split(":").map(Number);
    return activeDay?.date === localToday ? sh * 60 + sm > nowMinutes : true;
  });
  const planningTrips = sorted.filter((t) => { const s = tripStatus(t); return s === "planning" || s === "upcoming"; }).slice(0, 6);
  const recentTrips = trips.filter((t) => tripStatus(t) === "completed").slice(0, 4);
  const destinations = [...new Set(places.map((p) => p.destination).filter(Boolean))].slice(0, 6);
  const homeDestinations = destinations.length ? destinations : ["Tokyo", "Lisbon", "Paris", "Rome", "Bali", "New York", "Kyoto", "Marrakech", "Cape Town", "Iceland", "Santorini", "Mexico City"];
  const trending = places.length ? places.slice(0, 10) : [
    { id: "popular-eiffel", name: "Eiffel Tower", destination: "Paris", category: "attraction" },
    { id: "popular-colosseum", name: "Colosseum", destination: "Rome", category: "attraction" },
    { id: "popular-sagrada", name: "Sagrada Família", destination: "Barcelona", category: "attraction" },
    { id: "popular-shibuya", name: "Shibuya Crossing", destination: "Tokyo", category: "landmark" },
    { id: "popular-machu", name: "Machu Picchu", destination: "Cusco, Peru", category: "landmark" },
    { id: "popular-taj", name: "Taj Mahal", destination: "Agra, India", category: "landmark" },
  ];
  const savedPlaces = items.slice(0, 8);
  const recentlyViewed = getRecentlyViewed().filter((v) => !items.some((i) => i.place_id === v.id)).slice(0, 6);
  const completedActivityIds = (() => { try { const saved = JSON.parse(localStorage.getItem(`elsewhere_trip_completed_${currentTrip?.id}`) || "[]"); return Array.isArray(saved) ? saved : []; } catch { return []; } })();
  const completedScheduledCount = orderedActiveActivities.filter((activity) => completedActivityIds.includes(activity.id)).length;
  const scheduleProgress = orderedActiveActivities.length ? Math.min(100, Math.round(completedScheduledCount / orderedActiveActivities.length * 100)) : 0;

  // Personalized: match places to user interests
  const userInterests = preference?.interests || [];
  const personalized = userInterests.length > 0
    ? places.filter((p) => {
        const hay = `${p.name} ${p.description} ${p.category}`.toLowerCase();
        return userInterests.some((i) => hay.includes(i.toLowerCase().split(" ")[0]));
      }).slice(0, 6)
    : places.slice(4, 10);

  if (tripsLoading) return <Loader label={t("home.loadingTrips")} />;

  return (
    <div className="space-y-14 pt-2 pb-6">
      {/* Welcome — centered, premium */}
      <div className="text-center pt-2">
        <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Elsewhere</p>
        <h1 className="font-display text-4xl md:text-5xl font-medium mt-3 text-balance">
          {t("home.greeting")}, {name}
        </h1>
        <p className="text-muted-foreground mt-3 max-w-md mx-auto leading-relaxed">
          {t("home.subtitle")}
        </p>
      </div>

      {currentTrip && (
        <section className="space-y-4" aria-labelledby="home-now-heading">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-xs uppercase tracking-[0.2em] text-primary">{t("home.currentTrips")}</p><h2 id="home-now-heading" className="font-display text-2xl font-medium mt-1">{currentTrip.destination}</h2><p className="text-sm text-muted-foreground mt-1">{currentTrip.name}</p></div>
            <Link to={`/trip/${currentTrip.id}/on-trip`} className="shrink-0 rounded-full bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium inline-flex items-center gap-2"><Navigation className="w-4 h-4" />{t("home.openTrip")}</Link>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-3xl bg-primary text-primary-foreground p-5 md:p-6 space-y-4">
              <div><p className="text-xs uppercase tracking-[0.2em] opacity-75">{t("home.now")}</p><h3 className="font-display text-xl mt-1">{activeNow?.title || t("home.noCurrentActivity")}</h3>{activeNow?.start_time && <p className="text-sm opacity-80 mt-1">{activeNow.start_time}{activeNow.end_time ? ` – ${activeNow.end_time}` : ""}</p>}</div>
              <div className="border-t border-white/20 pt-4"><p className="text-xs uppercase tracking-[0.2em] opacity-75">{t("home.next")}</p><h3 className="font-display text-lg mt-1">{activeNext?.title || t("home.noNextActivity")}</h3>{activeNext?.start_time && <p className="text-sm opacity-80 mt-1">{activeNext.start_time}</p>}</div>
              <div className="pt-1"><div className="flex justify-between text-xs opacity-80 mb-1"><span>{t("home.dayProgress")}</span><span>{completedScheduledCount}/{orderedActiveActivities.length}</span></div><div className="h-1.5 rounded-full bg-white/20 overflow-hidden"><div className="h-full bg-white/90" style={{ width: `${scheduleProgress}%` }} /></div></div>
              <Link to={`/trip/${currentTrip.id}/on-trip`} className="inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4"><Navigation className="w-4 h-4" />{t("home.directionsAndTimeline")}</Link>
            </div>
            <WeatherCard place={currentTrip.destination} compact />
          </div>
          {currentTrips.length > 0 && <div><SectionHeader title={t("home.currentTrips")} to="/trips" cta={t("home.viewAll")} /><div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">{currentTrips.map((trip) => <Link key={trip.id} to={`/trip/${trip.id}/on-trip`} className="shrink-0 rounded-2xl border border-border bg-card p-4 min-w-56"><p className="text-xs text-muted-foreground">{trip.destination}</p><p className="font-medium mt-1">{trip.name}</p><span className="text-xs text-primary mt-2 inline-flex items-center gap-1">{t("home.openTrip")} <ArrowRight className="w-3 h-3" /></span></Link>)}</div></div>}
        </section>
      )}

      {/* Inspiration hero stays secondary while a trip is in progress. */}
      {!currentTrip && <div className="relative rounded-[2rem] overflow-hidden h-80 md:h-[28rem] cover-img" style={{ backgroundImage: `url(${HOME_HERO})` }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />
        <div className="absolute inset-0 flex flex-col items-center justify-end md:justify-center text-center text-white px-6 pb-10 md:pb-0">
          <p className="text-xs uppercase tracking-[0.3em] opacity-80">{t("home.nextJourney")}</p>
          <h2 className="font-display text-4xl md:text-6xl font-medium mt-3 text-balance max-w-2xl">{t("home.startsHere")}</h2>
          <p className="mt-4 text-sm md:text-base opacity-90 max-w-md mx-auto leading-relaxed">
            {t("home.heroDesc")}
          </p>
          <Link to="/plan" className="inline-flex items-center gap-2 mt-7 px-7 py-3.5 rounded-full bg-white text-primary text-sm font-medium hover:bg-white/90 transition">
            <Plus className="w-4 h-4" /> {t("home.planNewTrip")}
          </Link>
        </div>
      </div>}

      {/* Quick actions — rectangular cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { to: "/plan", icon: Plus, label: t("nav.planTrip"), sub: t("home.newItinerary") },
          { to: "/explore", icon: Compass, label: t("home.explorePlaces"), sub: t("explore.title") },
          { to: "/trips", icon: Luggage, label: t("nav.trips"), sub: t("home.allJourneys") },
          { to: "/saved", icon: Bookmark, label: t("nav.saved"), sub: t("home.yourCollections") },
        ].map((a) => (
          <Link key={a.to} to={a.to} className="group flex items-center gap-3 p-4 rounded-2xl bg-card border border-border hover:border-primary/30 hover:shadow-sm transition">
            <div className="w-10 h-10 rounded-xl bg-primary/8 flex items-center justify-center shrink-0">
              <a.icon className="w-5 h-5 text-primary" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium leading-tight">{a.label}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{a.sub}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Upcoming trip — separate section */}
      {upcomingTrip && (
        <section>
          <SectionHeader title={t("home.upcomingTrips")} to={`/trip/${upcomingTrip.id}`} cta={t("home.open")} icon={Clock} />
          <Link to={`/trip/${upcomingTrip.id}`} className="group block relative rounded-3xl overflow-hidden h-72 md:h-80 cover-img" style={{ backgroundImage: `url(${upcomingTrip.cover_image || DESTINATION_IMAGES[upcomingTrip.destination] || img(upcomingTrip.destination, 1600, 900)})` }}>
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" />
            <div className="absolute top-5 left-5">
              <span className="text-xs font-medium px-3 py-1 rounded-full bg-white/90 text-primary capitalize">{tripStatus(upcomingTrip)}</span>
            </div>
            <div className="absolute bottom-6 left-6 right-6 text-white">
              <p className="text-xs uppercase tracking-[0.25em] opacity-80">{upcomingTrip.destination}</p>
              <h2 className="font-display text-3xl md:text-4xl font-medium mt-2 text-balance">{upcomingTrip.name}</h2>
              <p className="mt-2 text-sm opacity-90">{formatDateRange(upcomingTrip.start_date, upcomingTrip.end_date)} · {(upcomingTrip.adults || 1) + (upcomingTrip.children || 0)} {t("home.travelers")}</p>
              <span className="inline-flex items-center gap-1.5 mt-5 text-sm font-medium">{t("home.openItinerary")} <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" /></span>
            </div>
          </Link>
        </section>
      )}

      {/* Continue planning */}
      {planningTrips.length > 0 && (
        <section>
          <SectionHeader title={t("home.continuePlanning")} to="/trips" cta={t("home.viewAll")} />
          <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2">
            {planningTrips.map((t) => (
              <Link key={t.id} to={`/trip/${t.id}`} className="shrink-0 w-72 group relative rounded-3xl overflow-hidden h-44 cover-img" style={{ backgroundImage: `url(${t.cover_image || DESTINATION_IMAGES[t.destination] || img(t.destination, 600, 400)})` }}>
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <p className="text-xs uppercase tracking-widest opacity-80">{t.destination}</p>
                  <h3 className="font-display text-xl font-medium mt-1 truncate">{t.name}</h3>
                  <p className="text-xs opacity-80 mt-1">{formatDateRange(t.start_date, t.end_date)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Recommended destinations */}
      {homeDestinations.length > 0 && (
        <section>
          <SectionHeader title={t("home.recommendedDestinations")} to="/explore" cta={t("home.exploreAll")} />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {homeDestinations.map((d) => (
              <Link key={d} to={`/explore?destination=${encodeURIComponent(d)}`} className="group relative block rounded-3xl overflow-hidden h-52 cover-img" style={{ backgroundImage: `url(${DESTINATION_IMAGES[d] || img(d, 600, 400)})` }}>
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <h3 className="font-display text-xl font-medium">{d}</h3>
                  {DESTINATION_TAGLINES[d] && <p className="text-xs opacity-80 mt-1 line-clamp-2">{DESTINATION_TAGLINES[d]}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Trending places */}
      {trending.length > 0 && (
        <section>
          <SectionHeader title={t("home.trendingPlaces")} to="/explore" cta={t("home.seeMore")} icon={TrendingUp} />
          <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2">
            {trending.map((p) => <PopularPlaceCard key={p.id} place={p} />)}
          </div>
        </section>
      )}

      {/* Personalized recommendations */}
      {personalized.length > 0 && (
        <section>
          <SectionHeader title={t("home.pickedForYou")} to="/explore" cta={t("home.seeMore")} icon={Sparkles} />
          <p className="text-sm text-muted-foreground -mt-2 mb-4">
            {userInterests.length > 0 ? `${t("home.basedOnInterests")} ${userInterests.slice(0, 3).join(", ")}` : t("home.placesYoullLove")}
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {personalized.map((p) => (
              <Link key={p.id} to={`/place/${p.id}`} className="group rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
                <div className="h-32 cover-img" style={{ backgroundImage: `url(${placeImage(p)})` }} />
                <div className="p-3">
                  <p className="text-sm font-medium truncate">{p.name}</p>
                  <p className="text-xs text-muted-foreground inline-flex items-center gap-1 mt-0.5 truncate">
                    <MapPin className="w-3 h-3" />{p.destination}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Saved places */}
      {savedPlaces.length > 0 && (
        <section>
          <SectionHeader title={t("home.savedPlaces")} to="/saved" cta={t("home.viewAll")} icon={Heart} />
          <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2">
            {savedPlaces.map((s) => (
              <Link key={s.id} to={s.place_id ? `/place/${s.place_id}` : "/saved"} className="shrink-0 w-44 rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
                <div className="h-28 cover-img" style={{ backgroundImage: `url(${s.place_image || img(s.place_name, 400, 300)})` }} />
                <div className="p-3">
                  <p className="text-sm font-medium truncate">{s.place_name}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.place_destination}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Recently viewed */}
      {recentlyViewed.length > 0 && (
        <section>
          <SectionHeader title={t("home.recentlyViewed")} icon={History} />
          <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2">
            {recentlyViewed.map((v) => (
              <Link key={v.id} to={`/place/${v.id}`} className="shrink-0 w-40 rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
                <div className="h-28 cover-img" style={{ backgroundImage: `url(${v.image || img(v.name, 300, 200)})` }} />
                <div className="p-3">
                  <p className="text-sm font-medium truncate">{v.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{v.destination}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Travel inspiration */}
      <section>
        <SectionHeader title={t("home.inspiration")} icon={Sparkles} />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { name: "Tokyo", title: "home.tokyoTitle", label: "home.cityGuide" },
            { name: "Bali", title: "home.baliTitle", label: "home.escape" },
            { name: "Lisbon", title: "home.lisbonTitle", label: "home.cityGuide" },
            { name: "Paris", title: "home.parisTitle", label: "home.cityGuide" },
            { name: "Rome", title: "home.romeTitle", label: "home.cityGuide" },
            { name: "New York", title: "home.newYorkTitle", label: "home.cityGuide" },
            { name: "Kyoto", title: "home.kyotoTitle", label: "home.cityGuide" },
            { name: "Santorini", title: "home.santoriniTitle", label: "home.escape" },
            { name: "Marrakech", title: "home.marrakechTitle", label: "home.cityGuide" },
            { name: "Cape Town", title: "home.capeTownTitle", label: "home.nature" },
            { name: "Iceland", title: "home.icelandTitle", label: "home.nature" },
            { name: "Swiss Alps", title: "home.swissAlpsTitle", label: "home.nature" },
          ].map((destination, destinationIndex) => (
            <Link key={destination.name} to={`/explore?destination=${encodeURIComponent(destination.name)}`} className="group relative block rounded-3xl overflow-hidden h-56 md:h-64 cover-img" style={{ backgroundImage: DESTINATION_IMAGES[destination.name] ? `url(${DESTINATION_IMAGES[destination.name]})` : `linear-gradient(135deg, ${["#183B35", "#315A50", "#7B5B46", "#536C78", "#6B7550", "#8A695C"][destinationIndex % 6]} 0%, #D8C7A6 100%)` }}>
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <p className="text-xs uppercase tracking-[0.2em] opacity-80">{t(destination.label)}</p>
                <h3 className="font-display text-2xl font-medium mt-1">{t(destination.title)}</h3>
                <p className="text-xs opacity-80 mt-1 inline-flex items-center gap-1">{t("home.exploreDest")} <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" /></p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent trips */}
      {recentTrips.length > 0 && (
        <section>
          <SectionHeader title={t("home.recentTrips")} to="/trips" cta={t("home.viewAll")} />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentTrips.map((t) => <TripCard key={t.id} trip={t} />)}
          </div>
        </section>
      )}
    </div>
  );
}

function PopularPlaceCard({ place }) {
  const { t } = useI18n();
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    let active = true;
    if (place.image) { setPhoto(place.image); return () => { active = false; }; }
    resolvePlaceImage(place.name, place.destination || "").then((result) => { if (active && result?.image) setPhoto(result.image); });
    return () => { active = false; };
  }, [place.id, place.name, place.destination, place.image]);
  return <Link to={`/explore?destination=${encodeURIComponent(place.destination || place.name)}`} className="shrink-0 w-48 group rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
    <div className="h-36 cover-img bg-gradient-to-br from-primary/30 to-secondary" style={photo ? { backgroundImage: `url(${photo})` } : {}} role="img" aria-label={place.name} />
    <div className="p-3"><p className="text-sm font-medium truncate">{place.name}</p><p className="text-xs text-muted-foreground inline-flex items-center gap-1 mt-0.5 truncate"><MapPin className="w-3 h-3" />{place.destination}</p><p className="text-[11px] text-primary mt-2">{t("home.explorePlace")}</p></div>
  </Link>;
}

function SectionHeader({ title, to, cta, icon: Icon }) {
  return (
    <div className="flex items-end justify-between mb-5">
      <h2 className="font-display text-2xl font-medium inline-flex items-center gap-2">
        {Icon && <Icon className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />}
        {title}
      </h2>
      {to && (
        <Link to={to} className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          {cta} <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      )}
    </div>
  );
}