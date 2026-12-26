import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useOutletContext } from "react-router-dom";
import { Plus, Compass, Bookmark, ArrowRight, Luggage, MapPin, Sparkles, TrendingUp, Clock, Heart, History, Activity } from "lucide-react";
import { img } from "@/lib/constants";
import { HOME_HERO, DESTINATION_IMAGES, DESTINATION_TAGLINES, placeImage } from "@/lib/travelImages";
import { resolvePlaceImage } from "@/lib/placeImages";
import { getRecentlyViewed } from "@/lib/recentlyViewed";
import TripCard, { tripStatus, formatDateRange } from "@/components/trip/TripCard";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";
import WeatherCard from "@/components/trip/WeatherCard";

// The first-ever visit keeps the original hero. Later visits to Home (including
// returning from another screen and reopening the app) rotate through curated
// real travel/nature photography without changing any other image in the app.
const HOME_HERO_ROTATION_KEY = "elsewhere:home-hero-rotation:v1";
const HOME_HERO_GALLERY = [
  "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1800&q=85",
  "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1800&q=85",
  "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1800&q=85",
  "https://images.unsplash.com/photo-1472396961693-142e6e269027?auto=format&fit=crop&w=1800&q=85",
  "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1800&q=85",
  "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1800&q=85",
  "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1800&q=85",
  "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1800&q=85",
];

export default function Home() {
  const { preference } = useOutletContext();
  const [heroImage, setHeroImage] = useState(HOME_HERO);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(HOME_HERO_ROTATION_KEY);
      if (stored === null) {
        // Preserve the existing first-visit image exactly as requested.
        window.localStorage.setItem(HOME_HERO_ROTATION_KEY, "0");
        setHeroImage(HOME_HERO);
        return;
      }
      const previousIndex = Number.parseInt(stored, 10);
      const safeIndex = Number.isFinite(previousIndex) && previousIndex >= 0 ? previousIndex : 0;
      const nextIndex = safeIndex % HOME_HERO_GALLERY.length;
      setHeroImage(HOME_HERO_GALLERY[nextIndex]);
      window.localStorage.setItem(HOME_HERO_ROTATION_KEY, String((nextIndex + 1) % HOME_HERO_GALLERY.length));
    } catch {
      // If storage is unavailable, the original hero remains usable.
      setHeroImage(HOME_HERO);
    }
  }, []);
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
  const [weatherPlace, setWeatherPlace] = useState(() => localStorage.getItem("elsewhere_weather_place") || "Santa Cruz de Tenerife");
  const handleWeatherPlaceChange = (value) => {
    const clean = value.trim();
    if (!clean) return;
    setWeatherPlace(clean);
    localStorage.setItem("elsewhere_weather_place", clean);
  };

  const sorted = [...trips].sort((a, b) => new Date(a.start_date) - new Date(b.start_date));

  const upcomingTrip = sorted.find((t) => {
    const s = tripStatus(t);
    return s === "upcoming" || s === "ongoing";
  });
  const planningTrips = sorted.filter((t) => { const s = tripStatus(t); return s === "planning" || s === "upcoming"; }).slice(0, 6);

  const { data: activityDays = [] } = useQuery({
    queryKey: ["home-trip-days", upcomingTrip?.id],
    queryFn: () => base44.entities.TripDay.filter({ trip_id: upcomingTrip.id }, "day_number", 100),
    enabled: !!upcomingTrip?.id,
  });
  const todayDate = new Date();
  const tripStartDate = upcomingTrip?.start_date ? new Date(`${upcomingTrip.start_date}T00:00:00`) : null;
  const todayTripDayNumber = tripStartDate && !Number.isNaN(tripStartDate.getTime())
    ? Math.floor((new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate()) - new Date(tripStartDate.getFullYear(), tripStartDate.getMonth(), tripStartDate.getDate())) / 86400000) + 1
    : null;
  const todayTripDay = activityDays.find((day) => Number(day.day_number) === todayTripDayNumber);
  const { data: todayActivities = [] } = useQuery({
    queryKey: ["home-trip-activities", upcomingTrip?.id, todayTripDay?.id],
    queryFn: () => base44.entities.Activity.filter({ trip_id: upcomingTrip.id, trip_day_id: todayTripDay.id }, "order", 200),
    enabled: !!upcomingTrip?.id && !!todayTripDay?.id,
  });
  const currentMinute = todayDate.getHours() * 60 + todayDate.getMinutes();
  const parseClock = (value) => {
    if (!value || !/^\d{1,2}:\d{2}$/.test(value)) return null;
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const orderedTodayActivities = [...todayActivities]
    .map((activity) => ({ ...activity, startMinute: parseClock(activity.start_time), endMinute: parseClock(activity.end_time) }))
    .filter((activity) => activity.startMinute !== null)
    .sort((a, b) => a.startMinute - b.startMinute);
  const currentItineraryActivity = orderedTodayActivities.find((activity) => activity.startMinute <= currentMinute && (activity.endMinute === null || activity.endMinute >= currentMinute));
  const nextItineraryActivity = orderedTodayActivities.find((activity) => activity.startMinute > currentMinute);
  const homeNextActivity = currentItineraryActivity || nextItineraryActivity;
  const recentTrips = trips.filter((t) => tripStatus(t) === "completed").slice(0, 4);
  const destinations = [...new Set(places.map((p) => p.destination))].slice(0, 6);
  const trending = places.slice(0, 10);
  const savedPlaces = items.slice(0, 8);
  const recentlyViewed = getRecentlyViewed().filter((v) => !items.some((i) => i.place_id === v.id)).slice(0, 6);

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
      <div className="text-center pt-2 relative">
        <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Elsewhere</p>
        <h1 data-tour="home-title" className="font-display text-4xl md:text-5xl font-medium mt-3 text-balance">
          {t("home.greeting")}, {name}
        </h1>
        <p className="text-muted-foreground mt-3 max-w-md mx-auto leading-relaxed">
          {t("home.subtitle")}
        </p>
      </div>

      {/* Stable hero: keep the same image and headline regardless of trip status. */}
      <div className="relative rounded-[2rem] overflow-hidden h-80 md:h-[28rem] bg-muted">
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          decoding="async"
          onError={(event) => {
            const fallback = "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1800&q=85";
            if (event.currentTarget.src !== fallback) event.currentTarget.src = fallback;
          }}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />
        <div className="absolute inset-0 flex flex-col items-center justify-end md:justify-center text-center text-white px-6 pb-10 md:pb-0">
          <p className="text-xs uppercase tracking-[0.3em] opacity-80">Elsewhere</p>
          <h2 className="font-display text-4xl md:text-6xl font-medium mt-3 text-balance max-w-2xl">{t("home.startsHere")}</h2>
          <p className="mt-4 text-sm md:text-base opacity-90 max-w-md mx-auto leading-relaxed">
            {t("home.heroDesc")}
          </p>
          <Link to="/plan" data-tour="home-plan-button" className="inline-flex items-center gap-2 mt-7 px-7 py-3.5 rounded-full bg-white text-primary text-sm font-medium hover:bg-white/90 transition">
            <Plus className="w-4 h-4" />
            {t("home.planNewTrip")}
          </Link>
        </div>
      </div>

      {homeNextActivity && (
        <Link to={`/trip/${upcomingTrip.id}`} className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-border bg-card p-3 transition hover:border-primary/40 hover:shadow-sm sm:gap-5 sm:p-4">
          <HomeActivityImage activity={homeNextActivity} trip={upcomingTrip} />
          <span className="min-w-0 flex-1 py-1">
            <span className="block text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">{currentItineraryActivity ? t("home.activityNow") : t("home.nextInItinerary")}</span>
            <span className="mt-1 block truncate font-display text-xl font-medium">{homeNextActivity.title || t("home.scheduledActivity")}</span>
            <span className="mt-1 block text-sm text-muted-foreground">{currentItineraryActivity ? (homeNextActivity.end_time ? t("home.inProgressEndsAt", { time: homeNextActivity.end_time }) : t("home.inProgress")) : t("home.startsAt", { time: homeNextActivity.start_time })}{homeNextActivity.place_name ? ` · ${homeNextActivity.place_name}` : ""}</span>
            <span className="mt-2 block truncate text-xs text-muted-foreground">{upcomingTrip.destination} · {upcomingTrip.name}</span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground transition group-hover:translate-x-1" />
        </Link>
      )}

      {/* Quick actions — restored directly beneath the main hero */}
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

      <section aria-label={t("weather.title")} className="mx-auto w-full max-w-3xl">
        <Link to="/weather" aria-label={t("weather.openDetailedForecast")} className="group block rounded-[1.6rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          <WeatherCard place={weatherPlace} widget />
        </Link>
      </section>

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
      {destinations.length > 0 && (
        <section>
          <SectionHeader title={t("home.recommendedDestinations")} to="/explore" cta={t("home.exploreAll")} />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {destinations.map((d) => (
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
            {trending.map((p) => (
              <Link key={p.id} to={`/place/${p.id}`} className="shrink-0 w-44 group rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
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
                <SavedPlaceImage item={s} />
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
                <RecentPlaceImage place={v} />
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


function HomeActivityImage({ activity, trip }) {
  const fallbackImage = trip?.cover_image || DESTINATION_IMAGES[trip?.destination] || img(trip?.destination || "travel", 600, 500);
  const [source, setSource] = useState(activity?.place_image || fallbackImage);

  useEffect(() => {
    let active = true;
    setSource(activity?.place_image || fallbackImage);
    if (!activity?.place_image && activity?.place_name) {
      resolvePlaceImage(activity.place_name, trip?.destination || "")
        .then((result) => {
          if (active && result?.image) setSource(result.image);
        })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [activity?.id, activity?.place_image, activity?.place_name, trip?.destination, fallbackImage]);

  return (
    <span className="relative block h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-muted sm:h-28 sm:w-32">
      <img
        src={source}
        alt={activity?.place_name ? `Foto de ${activity.place_name}` : `Foto del itinerario de ${trip?.destination || ""}`}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (source !== fallbackImage) setSource(fallbackImage);
        }}
        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
      />
    </span>
  );
}

function SavedPlaceImage({ item }) {
  const isPhoto = (value) => typeof value === "string" && (value.startsWith("https://") || value.startsWith("http://")) && !value.toLowerCase().includes(".svg");
  const [source, setSource] = useState(isPhoto(item?.place_image) ? item.place_image : null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setSource(isPhoto(item?.place_image) ? item.place_image : null);
    setFailed(false);
    if (!isPhoto(item?.place_image) && item?.place_name) {
      resolvePlaceImage(item.place_name, item.place_destination || "")
        .then((result) => {
          if (active && isPhoto(result?.image)) setSource(result.image);
        })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [item?.id, item?.place_image, item?.place_name, item?.place_destination]);

  const recover = () => {
    if (failed) { setSource(null); return; }
    setFailed(true);
    resolvePlaceImage(item?.place_name, item?.place_destination || "")
      .then((result) => setSource(isPhoto(result?.image) ? result.image : null))
      .catch(() => setSource(null));
  };

  return (
    <div className="h-28 cover-img bg-muted">
      {source ? <img src={source} alt={item?.place_name ? `Foto de ${item.place_name}` : ""} loading="lazy" decoding="async" onError={recover} className="h-full w-full object-cover" />
        : <div aria-label="Fotografía no disponible" className="h-full w-full bg-gradient-to-br from-[#183B35] via-[#46685D] to-[#D8C7A6]" />}
    </div>
  );
}

function RecentPlaceImage({ place }) {
  const isPhoto = (value) => typeof value === "string" && (value.startsWith("https://") || value.startsWith("http://")) && !value.toLowerCase().includes(".svg");
  const [source, setSource] = useState(isPhoto(place?.image) ? place.image : null);
  const [retried, setRetried] = useState(false);

  useEffect(() => {
    let active = true;
    setSource(isPhoto(place?.image) ? place.image : null);
    setRetried(false);
    if (!isPhoto(place?.image) && place?.name) {
      resolvePlaceImage(place.name, place.destination || "")
        .then((result) => {
          if (active && isPhoto(result?.image)) setSource(result.image);
        })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [place?.id, place?.image, place?.name, place?.destination]);

  const recover = () => {
    if (retried) { setSource(null); return; }
    setRetried(true);
    resolvePlaceImage(place?.name, place?.destination || "")
      .then((result) => setSource(isPhoto(result?.image) ? result.image : null))
      .catch(() => setSource(null));
  };

  return (
    <div className="h-28 cover-img bg-muted">
      {source ? <img src={source} alt={place?.name ? `Foto de ${place.name}` : ""} loading="lazy" decoding="async" onError={recover} className="h-full w-full object-cover" />
        : <div aria-label="Fotografía no disponible" className="h-full w-full bg-gradient-to-br from-[#183B35] via-[#46685D] to-[#D8C7A6]" />}
    </div>
  );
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