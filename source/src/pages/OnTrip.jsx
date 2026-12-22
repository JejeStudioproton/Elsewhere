import { useState, useMemo, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, Clock, MapPin, Navigation, Coffee, CloudRain, Timer, Zap, MapPinned, Sparkles, Wand2, Check, X, Wallet } from "lucide-react";
import { DESTINATION_IMAGES, placeImage } from "@/lib/travelImages";
import { img } from "@/lib/constants";
import { formatDateRange } from "@/components/trip/TripCard";
import { generateDayPlan, applyDayPlan } from "@/lib/itinerary";
import { saveActivityItem, reorderActivities } from "@/lib/tripWrites";
import ItineraryDay from "@/components/itinerary/ItineraryDay";
import ActivityEditor from "@/components/itinerary/ActivityEditor";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";
import WeatherCard from "@/components/trip/WeatherCard";

const CHANGE_REASONS = [
  { key: "tired", labelKey: "ontrip.reasonTired", icon: Coffee, descKey: "ontrip.reasonTiredDesc" },
  { key: "raining", labelKey: "ontrip.reasonRaining", icon: CloudRain, descKey: "ontrip.reasonRainingDesc" },
  { key: "less_time", labelKey: "ontrip.reasonLessTime", icon: Timer, descKey: "ontrip.reasonLessTimeDesc" },
  { key: "more_time", labelKey: "ontrip.reasonMoreTime", icon: Zap, descKey: "ontrip.reasonMoreTimeDesc" },
  { key: "nearby", labelKey: "ontrip.reasonNearby", icon: MapPinned, descKey: "ontrip.reasonNearbyDesc" },
  { key: "cheaper", labelKey: "ontrip.reasonCheaper", icon: Sparkles, descKey: "ontrip.reasonCheaperDesc" },
];

export default function OnTrip() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { t, language } = useI18n();
  const [selectedDayId, setSelectedDayId] = useState(null);
  const [completedIds, setCompletedIds] = useState([]);
  const [completionReady, setCompletionReady] = useState(false);
  const locale = ({ English: "en", Spanish: "es", French: "fr", German: "de", Italian: "it", Portuguese: "pt", Japanese: "ja", Mandarin: "zh" })[language] || "en";
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [activeDay, setActiveDay] = useState(null);
  const [changeMode, setChangeMode] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genPlan, setGenPlan] = useState(null);
  const [, setSelectedReason] = useState(null);
  const [routeOptimized, setRouteOptimized] = useState(false);

  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(`elsewhere_trip_completed_${id}`) || "[]"); setCompletedIds(Array.isArray(saved) ? saved : []); }
    catch { setCompletedIds([]); }
    setCompletionReady(true);
  }, [id]);
  useEffect(() => { if (completionReady) localStorage.setItem(`elsewhere_trip_completed_${id}`, JSON.stringify(completedIds)); }, [completedIds, completionReady, id]);
  const toggleCompleted = (activityId) => setCompletedIds((current) => current.includes(activityId) ? current.filter((value) => value !== activityId) : [...current, activityId]);

  const { data: trip, isLoading } = useQuery({
    queryKey: ["trip", id],
    queryFn: () => base44.entities.Trip.get(id),
  });
  const { data: days = [] } = useQuery({
    queryKey: ["trip-days", id],
    queryFn: () => base44.entities.TripDay.filter({ trip_id: id }, "day_number", 100),
  });
  const { data: activities = [] } = useQuery({
    queryKey: ["trip-activities", id],
    queryFn: () => base44.entities.Activity.filter({ trip_id: id }, "order", 500),
  });
  const { data: expenses = [] } = useQuery({
    queryKey: ["trip-expenses", id],
    queryFn: () => base44.entities.Expense.filter({ trip_id: id }, "-date", 500),
  });
  const { data: places = [] } = useQuery({
    queryKey: ["places", "all"],
    queryFn: () => base44.entities.Place.list("-created_date", 200),
  });

  // Find today's day
  const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; })();
  const todayDay = useMemo(() => days.find((d) => d.id === selectedDayId) || days.find((d) => d.date === today) || days[0], [days, today, selectedDayId]);
  const selectedIsToday = todayDay?.date === today;
  const todayActivities = useMemo(
    () => activities.filter((a) => a.trip_day_id === todayDay?.id).sort((a, b) => (a.order || 0) - (b.order || 0) || (a.start_time || "").localeCompare(b.start_time || "")),
    [activities, todayDay]
  );
  // Approximate nearest-neighbour ordering is offered only when every stop has
  // coordinates and no fixed start time. It never writes to the saved itinerary.
  const canOptimizeRoute = todayActivities.length >= 2 && todayActivities.every((activity) =>
    !activity.start_time &&
    activity.place_lat !== null && activity.place_lat !== undefined &&
    activity.place_lng !== null && activity.place_lng !== undefined &&
    Number.isFinite(Number(activity.place_lat)) && Number.isFinite(Number(activity.place_lng))
  );
  const routeActivities = useMemo(() => {
    if (!routeOptimized || !canOptimizeRoute) return todayActivities;
    const remaining = [...todayActivities];
    const ordered = [remaining.shift()];
    const distance = (a, b) => {
      const rad = (value) => value * Math.PI / 180;
      const lat1 = rad(Number(a.place_lat));
      const lat2 = rad(Number(b.place_lat));
      const dLat = lat2 - lat1;
      const dLng = rad(Number(b.place_lng) - Number(a.place_lng));
      const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
      return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
    };
    while (remaining.length) {
      const current = ordered[ordered.length - 1];
      let nearestIndex = 0;
      let nearestDistance = distance(current, remaining[0]);
      for (let index = 1; index < remaining.length; index += 1) {
        const candidateDistance = distance(current, remaining[index]);
        if (candidateDistance < nearestDistance) {
          nearestDistance = candidateDistance;
          nearestIndex = index;
        }
      }
      ordered.push(remaining.splice(nearestIndex, 1)[0]);
    }
    return ordered;
  }, [todayActivities, routeOptimized, canOptimizeRoute]);
  const dayRouteUrl = useMemo(() => {
    if (!trip || routeActivities.length < 2) return null;
    const stops = routeActivities.map((activity) => {
      const lat = Number(activity.place_lat);
      const lng = Number(activity.place_lng);
      if (activity.place_lat !== null && activity.place_lat !== undefined && activity.place_lng !== null && activity.place_lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng)) {
        return `${lat},${lng}`;
      }
      return (activity.place_name || `${activity.title || ""} ${trip.destination || ""}`).trim();
    }).filter(Boolean);
    if (stops.length < 2) return null;
    const params = new URLSearchParams({
      api: "1",
      origin: stops[0],
      destination: stops[stops.length - 1],
      travelmode: "walking",
    });
    if (stops.length > 2) params.set("waypoints", stops.slice(1, -1).join("|"));
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }, [routeActivities, trip]);

  // Current / next activity based on time
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const currentActivity = selectedIsToday ? todayActivities.find((a) => {
    if (!a.start_time) return false;
    const [sh, sm] = a.start_time.split(":").map(Number);
    const start = sh * 60 + sm;
    if (!a.end_time) return nowMinutes >= start;
    const [eh, em] = a.end_time.split(":").map(Number);
    return nowMinutes >= start && nowMinutes < eh * 60 + em;
  }) : null;
  const nextActivity = todayActivities.find((a) => {
    if (!a.start_time) return false;
    const [sh, sm] = a.start_time.split(":").map(Number);
    return selectedIsToday ? sh * 60 + sm > nowMinutes : true;
  });

  const totalSpent = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const spentToday = expenses.filter((item) => item.date === today).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const budgetLeft = Number(trip?.total_budget || 0) - totalSpent;
  const minutesUntilNext = nextActivity?.start_time && selectedIsToday ? (() => { const [h,m] = nextActivity.start_time.split(":").map(Number); return Math.max(0, h * 60 + m - nowMinutes); })() : null;

  const nearbyPlaces = useMemo(() => {
    if (!trip) return [];
    return places.filter((p) => p.destination === trip.destination).slice(0, 6);
  }, [places, trip]);

  const openAdd = (dayId) => { setEditing(null); setActiveDay(dayId); setEditorOpen(true); };

  const handleReasonSelect = async (reasonKey) => {
    if (!todayDay) return;
    setSelectedReason(reasonKey);
    setGenerating(true);
    setGenPlan(null);
    try {
      const { data: result, realPlaces } = await generateDayPlan(id, todayDay.date, reasonKey);
      setGenPlan({ ...result, _realPlaces: realPlaces });
    } catch (err) {
      setGenPlan({ error: err.message || "Could not generate suggestions. Try adding an activity manually." });
    } finally {
      setGenerating(false);
    }
  };

  const applyPlan = async () => {
    if (!genPlan?.activities || !todayDay) return;
    setGenerating(true);
    try {
      await applyDayPlan(id, todayDay.id, genPlan.activities, trip.destination, genPlan._realPlaces || []);
      qc.invalidateQueries({ queryKey: ["trip-activities", id] });
      setGenPlan(null);
      setChangeMode(false);
      setSelectedReason(null);
    } catch (err) {
      setGenPlan({ error: err.message });
    } finally {
      setGenerating(false);
    }
  };

  const cancelPlan = () => {
    setGenPlan(null);
    setSelectedReason(null);
    setChangeMode(false);
  };

  const saveActivity = async (form) => {
    const order = (activities.filter((a) => a.trip_day_id === form.trip_day_id).length) + 1;
    if (editing) await saveActivityItem({ id: editing.id, ...form, trip_id: id });
    else await saveActivityItem({ ...form, trip_id: id, order });
    qc.invalidateQueries({ queryKey: ["trip-activities", id] });
  };

  const deleteActivity = async (a) => {
    if (!confirm(t("ontrip.removeActivity"))) return;
    await base44.entities.Activity.delete(a.id);
    qc.invalidateQueries({ queryKey: ["trip-activities", id] });
  };

  const moveActivity = async (a, dir) => {
    const dayActs = [...activities.filter((x) => x.trip_day_id === a.trip_day_id)].sort((x, y) => (x.order || 0) - (y.order || 0));
    const idx = dayActs.findIndex((x) => x.id === a.id);
    const swap = dayActs[idx + dir];
    if (!swap) return;
    await reorderActivities([{ id: a.id, order: swap.order }, { id: swap.id, order: a.order }]);
    qc.invalidateQueries({ queryKey: ["trip-activities", id] });
  };

  if (isLoading) return <Loader label={t("ontrip.loadingTrip")} />;
  if (!trip) return <div className="py-20 text-center text-muted-foreground">{t("trip.notFound")} <Link to="/trips" className="underline">{t("trip.backToTrips")}</Link></div>;

  const cover = trip.cover_image || DESTINATION_IMAGES[trip.destination] || img(trip.destination, 1400, 800);

  return (
    <div className="space-y-6 pt-2 pb-6">
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> {t("ontrip.back")}
      </button>

      {/* On Trip header */}
      <div className="relative rounded-[2rem] overflow-hidden h-48 md:h-56 cover-img" style={{ backgroundImage: `url(${cover})` }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />
        <div className="absolute bottom-5 left-5 right-5 text-white">
          <span className="text-xs font-medium px-3 py-1 rounded-full bg-white/90 text-primary">{t("ontrip.onTrip")}</span>
          <h1 className="font-display text-2xl md:text-3xl font-medium mt-2">{trip.name}</h1>
          <p className="text-sm opacity-90 mt-1">{trip.destination} · {formatDateRange(trip.start_date, trip.end_date)}</p>
        </div>
      </div>

      {days.length > 1 && <div className="space-y-2"><p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{t("ontrip.chooseDay")}</p><div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">{days.map((day) => <button key={day.id} type="button" onClick={() => setSelectedDayId(day.id)} aria-pressed={todayDay?.id === day.id} className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition ${todayDay?.id === day.id ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border hover:border-primary/40"}`}><span className="block text-xs opacity-75">{t("ontrip.day")} {day.day_number}</span><span className="block text-sm font-medium mt-1">{new Date(day.date + "T12:00:00").toLocaleDateString(locale,{weekday:"short",day:"numeric",month:"short"})}</span></button>)}</div></div>}

      {/* Now / Next */}
      <div className="grid md:grid-cols-2 gap-4">
        {currentActivity ? (
          <div className="rounded-3xl bg-primary text-primary-foreground p-6">
            <p className="text-xs uppercase tracking-[0.2em] opacity-80">{t("ontrip.happeningNow")}</p>
            <h3 className="font-display text-2xl font-medium mt-2">{currentActivity.title}</h3>
            {currentActivity.place_name && <p className="text-sm opacity-90 inline-flex items-center gap-1 mt-1"><MapPin className="w-4 h-4" />{currentActivity.place_name}</p>}
            <p className="text-sm opacity-80 inline-flex items-center gap-1 mt-2"><Clock className="w-4 h-4" />{currentActivity.start_time}{currentActivity.end_time ? ` – ${currentActivity.end_time}` : ""}</p>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(currentActivity.place_name || currentActivity.title + " " + trip.destination)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 backdrop-blur text-white text-sm hover:bg-white/25 transition"
            >
              <Navigation className="w-4 h-4" /> {t("ontrip.directions")}
            </a>
          </div>
        ) : (
          <div className="rounded-3xl bg-card border border-border p-6">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{t("ontrip.rightNow")}</p>
            <h3 className="font-display text-xl font-medium mt-2">{t("ontrip.freeTime")}</h3>
            <p className="text-sm text-muted-foreground mt-1">{t("ontrip.noActivity")}</p>
          </div>
        )}

        {nextActivity ? (
          <div className="rounded-3xl bg-card border border-border p-6">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{t("ontrip.upNext")}</p>
            <h3 className="font-display text-xl font-medium mt-2">{nextActivity.title}</h3>
            {nextActivity.place_name && <p className="text-sm text-muted-foreground inline-flex items-center gap-1 mt-1"><MapPin className="w-4 h-4" />{nextActivity.place_name}</p>}
            <p className="text-sm text-muted-foreground inline-flex items-center gap-1 mt-2"><Clock className="w-4 h-4" />{nextActivity.start_time}{nextActivity.end_time ? ` – ${nextActivity.end_time}` : ""}{minutesUntilNext !== null && <span className="ml-1">· {t("ontrip.inMinutes")} {minutesUntilNext} min}</span>}</p>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nextActivity.place_name || nextActivity.title + " " + trip.destination)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm hover:opacity-90 transition"
            >
              <Navigation className="w-4 h-4" /> {t("ontrip.directions")}
            </a>
          </div>
        ) : (
          <div className="rounded-3xl bg-card border border-border p-6">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{t("ontrip.upNext")}</p>
            <h3 className="font-display text-xl font-medium mt-2">{t("ontrip.nothingPlanned")}</h3>
            <p className="text-sm text-muted-foreground mt-1">{t("ontrip.enjoyDay")}</p>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <WeatherCard place={trip.destination} compact />
        <section className="rounded-3xl border border-border bg-card p-5 md:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{t("trip.budget")}</p><h3 className="font-display text-xl font-medium mt-1">{new Intl.NumberFormat(locale,{style:"currency",currency:trip.currency || "EUR",maximumFractionDigits:0}).format(totalSpent)} <span className="text-sm font-normal text-muted-foreground">{t("ontrip.spentTotal")}</span></h3></div><div className="rounded-xl bg-secondary/40 px-3 py-2 text-right"><p className="text-xs text-muted-foreground">{t("ontrip.spentToday")}</p><p className="font-medium">{new Intl.NumberFormat(locale,{style:"currency",currency:trip.currency || "EUR",maximumFractionDigits:0}).format(spentToday)}</p></div></div>
          <div><div className="flex items-center justify-between gap-3 text-sm"><span className="text-muted-foreground">{t("ontrip.budgetRemaining")}</span><span className={budgetLeft < 0 ? "text-destructive font-medium" : "font-medium"}>{trip.total_budget ? new Intl.NumberFormat(locale,{style:"currency",currency:trip.currency || "EUR",maximumFractionDigits:0}).format(budgetLeft) : t("ontrip.noBudget")}</span></div>{trip.total_budget > 0 && <div className="h-2 rounded-full bg-secondary overflow-hidden mt-2"><div className={`h-full ${totalSpent > trip.total_budget ? "bg-destructive" : "bg-primary"}`} style={{width:`${Math.min(100,totalSpent/trip.total_budget*100)}%`}} /></div>}</div>
          <Link to={`/trip/${id}?tab=budget`} className="inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-3 text-sm font-medium"><Wallet className="w-4 h-4" />{t("ontrip.addExpense")}</Link>
        </section>
      </div>

      {/* Change today's plan */}
      <div className="rounded-3xl bg-card border border-border p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display text-xl font-medium">{t("ontrip.todaysPlan")}</h3>
            <p className="text-sm text-muted-foreground mt-0.5">{todayDay ? new Date(todayDay.date + "T12:00:00").toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" }) : t("ontrip.noDaySelected")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canOptimizeRoute && (
              <button
                type="button"
                onClick={() => setRouteOptimized((current) => !current)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-sm font-medium transition ${routeOptimized ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground hover:border-primary/40"}`}
                aria-pressed={routeOptimized}
                title={t("ontrip.optimizeRouteNote")}
              >
                <Navigation className="w-4 h-4" /> {routeOptimized ? t("ontrip.originalOrder") : t("ontrip.optimizeRoute")}
              </button>
            )}
            {dayRouteUrl && (
              <a href={dayRouteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-border bg-background text-foreground text-sm font-medium hover:border-primary/40 transition">
                <Navigation className="w-4 h-4" /> {t("ontrip.openDayRoute")}
              </a>
            )}
            <button
              onClick={() => {
                if (changeMode) { cancelPlan(); } else { setChangeMode(true); }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition"
            >
              <Sparkles className="w-4 h-4" /> {changeMode ? t("ontrip.cancel") : t("ontrip.changePlan")}
            </button>
          </div>
          {routeOptimized && canOptimizeRoute && (
            <p className="mt-3 text-xs text-muted-foreground" aria-live="polite">
              {t("ontrip.optimizeRouteNote")}
            </p>
          )}
        </div>

        {changeMode && !genPlan && (
          <div className="mb-6">
            <p className="text-sm text-muted-foreground mb-3">{t("ontrip.whatsHappening")}</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {CHANGE_REASONS.map((r) => (
                <button
                  key={r.key}
                  onClick={() => handleReasonSelect(r.key)}
                  disabled={generating}
                  className="flex flex-col items-start gap-1 p-4 rounded-2xl border border-border hover:border-primary/40 hover:bg-secondary/30 transition text-left disabled:opacity-50"
                >
                  <r.icon className="w-5 h-5 text-primary" strokeWidth={1.5} />
                  <p className="text-sm font-medium">{t(r.labelKey)}</p>
                  <p className="text-xs text-muted-foreground">{t(r.descKey)}</p>
                </button>
              ))}
            </div>
            {generating && (
              <div className="flex items-center gap-2 mt-4 text-sm text-muted-foreground">
                <div className="w-4 h-4 border-2 border-secondary border-t-primary rounded-full animate-spin" />
                {t("ontrip.findingAlt")}
              </div>
            )}
          </div>
        )}

        {changeMode && genPlan && (
          <div className="mb-6 rounded-2xl bg-primary/5 border border-primary/15 p-5">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="text-sm font-medium inline-flex items-center gap-1.5">
                  <Wand2 className="w-4 h-4 text-primary" /> {t("ontrip.suggestedPlan")}
                </p>
                {genPlan.summary && <p className="text-sm text-muted-foreground mt-1">{genPlan.summary}</p>}
              </div>
              <button onClick={cancelPlan} className="shrink-0 text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            {genPlan.error ? (
              <p className="text-sm text-destructive">{genPlan.error}</p>
            ) : (
              <>
                <div className="space-y-2">
                  {(genPlan.activities || []).map((act, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-card border border-border">
                      <div className="text-xs font-medium text-muted-foreground shrink-0 w-16">{act.start_time}{act.end_time ? `–${act.end_time}` : ""}</div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{act.title}</p>
                        {act.place_name && <p className="text-xs text-muted-foreground mt-0.5 inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{act.place_name}</p>}
                        {act.notes && <p className="text-xs text-muted-foreground mt-1">{act.notes}</p>}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex gap-3 mt-4">
                  <button
                    onClick={applyPlan}
                    disabled={generating}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" /> {generating ? t("ontrip.applying") : t("ontrip.applyPlan")}
                  </button>
                  <button
                    onClick={() => { setGenPlan(null); setSelectedReason(null); }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-border text-sm hover:border-primary/40 transition"
                  >
                    {t("ontrip.tryAnother")}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {todayDay ? (
          <ItineraryDay
            destination={trip.destination}
            day={todayDay}
            activities={todayActivities}
            onAdd={() => openAdd(todayDay.id)}
            onEdit={(a) => { setEditing(a); setActiveDay(a.trip_day_id); setEditorOpen(true); }}
            onDelete={deleteActivity}
            onMove={moveActivity}
            completedIds={completedIds}
            onToggleComplete={toggleCompleted}
            currentActivityId={selectedIsToday ? currentActivity?.id : null}
          />
        ) : (
          <p className="text-sm text-muted-foreground py-6 text-center">{t("ontrip.noDays")}</p>
        )}
      </div>

      {/* Nearby places */}
      {nearbyPlaces.length > 0 && (
        <section>
          <h3 className="font-display text-xl font-medium mb-4">{t("ontrip.nearbyPlaces")}</h3>
          <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2">
            {nearbyPlaces.map((p) => (
              <Link key={p.id} to={`/place/${p.id}`} className="shrink-0 w-44 group rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
                <div className="h-32 cover-img" style={{ backgroundImage: `url(${placeImage(p)})` }} />
                <div className="p-3">
                  <p className="text-sm font-medium truncate">{p.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{p.category}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <ActivityEditor open={editorOpen} onOpenChange={setEditorOpen} days={days} activity={editing} defaultDayId={activeDay} onSave={saveActivity} />
    </div>
  );
}