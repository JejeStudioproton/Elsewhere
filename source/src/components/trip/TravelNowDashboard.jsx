import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useI18n } from "@/lib/I18nContext";
import { base44 } from "@/api/base44Client";
import {
  Activity, Clock3, MapPin, Plane, Hotel, CalendarClock, Navigation,
  ArrowRight, RefreshCw, CircleCheck, Compass,
} from "lucide-react";

function validDate(value) {
  if (!value) return null;
  const date = typeof value === "string" && /^\\d{4}-\\d{2}-\\d{2}$/.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function clockMinutes(value) {
  if (!value || !/^\d{1,2}:\d{2}$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(value, locale = "es-ES") {
  const date = validDate(value);
  return date ? new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(date) : "";
}

function distanceKm(a, b) {
  if (!a || !b) return null;
  const rad = (n) => (n * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export default function TravelNowDashboard({ trip, tripId, position, onLocate, locating, onOpenTab }) {
  const { t, language } = useI18n();
  const dateLocale = ({ English: "en-US", Spanish: "es-ES", French: "fr-FR", German: "de-DE", Italian: "it-IT", Portuguese: "pt-PT", Japanese: "ja-JP", Mandarin: "zh-CN" })[language] || "en-US";
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const daysQuery = useQuery({
    queryKey: ["trip-days", tripId],
    queryFn: () => base44.entities.TripDay.filter({ trip_id: tripId }, "day_number", 100),
    enabled: !!tripId,
  });
  const activitiesQuery = useQuery({
    queryKey: ["trip-activities", tripId],
    queryFn: () => base44.entities.Activity.filter({ trip_id: tripId }, "order", 500),
    enabled: !!tripId,
  });
  const flightsQuery = useQuery({
    queryKey: ["trip-flights", tripId],
    queryFn: () => base44.entities.Flight.filter({ trip_id: tripId }, "departure_time", 50),
    enabled: !!tripId,
  });
  const staysQuery = useQuery({
    queryKey: ["trip-accommodation", tripId],
    queryFn: () => base44.entities.Accommodation.filter({ trip_id: tripId }, "check_in", 50),
    enabled: !!tripId,
  });
  const reservationsQuery = useQuery({
    queryKey: ["trip-reservations", tripId],
    queryFn: () => base44.entities.Reservation.filter({ trip_id: tripId }, "date", 50),
    enabled: !!tripId,
  });

  const snapshot = useMemo(() => {
    const start = validDate(trip?.start_date);
    const end = validDate(trip?.end_date);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startDay = start ? new Date(start.getFullYear(), start.getMonth(), start.getDate()) : null;
    const dayNumber = startDay ? Math.floor((today - startDay) / 86400000) + 1 : null;
    const days = [...(daysQuery.data || [])].sort((a, b) => (a.day_number || 0) - (b.day_number || 0));
    const day = days.find((d) => Number(d.day_number) === dayNumber);
    const activities = (activitiesQuery.data || []).filter((a) => day && a.trip_day_id === day.id)
      .map((a) => ({ ...a, startMinutes: clockMinutes(a.start_time), endMinutes: clockMinutes(a.end_time) }))
      .sort((a, b) => (a.startMinutes ?? 9999) - (b.startMinutes ?? 9999));
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const currentActivity = activities.find((a) => a.startMinutes !== null && a.startMinutes <= currentMinutes && (a.endMinutes === null || a.endMinutes >= currentMinutes));
    const nextActivity = activities.find((a) => a.startMinutes !== null && a.startMinutes > currentMinutes);
    const upcomingReservations = (reservationsQuery.data || []).map((r) => ({
      ...r, when: validDate(r.date && r.time ? `${r.date}T${r.time}` : r.date),
    })).filter((r) => r.when && r.when >= now).sort((a, b) => a.when - b.when);
    const nextFlight = (flightsQuery.data || []).map((f) => ({ ...f, when: validDate(f.departure_time) }))
      .filter((f) => f.when && f.when >= now).sort((a, b) => a.when - b.when)[0];
    const nextStay = (staysQuery.data || []).map((a) => ({ ...a, when: validDate(a.check_in) }))
      .filter((a) => a.when && a.when >= now).sort((a, b) => a.when - b.when)[0];
    const inTripDates = (!start || today >= startDay) && (!end || today <= new Date(end.getFullYear(), end.getMonth(), end.getDate()));
    const near = position ? activities.filter((a) => a.place_lat != null && a.place_lng != null && Number.isFinite(Number(a.place_lat)) && Number.isFinite(Number(a.place_lng)))
      .map((a) => ({ ...a, km: distanceKm(position, { lat: Number(a.place_lat), lng: Number(a.place_lng) }) }))
      .sort((a, b) => a.km - b.km)[0] : null;
    return { start, end, dayNumber, day, activities, currentActivity, nextActivity, upcomingReservations, nextFlight, nextStay, inTripDates, near };
  }, [trip, now, daysQuery.data, activitiesQuery.data, reservationsQuery.data, flightsQuery.data, staysQuery.data, position]);

  const loading = daysQuery.isLoading || activitiesQuery.isLoading || flightsQuery.isLoading || staysQuery.isLoading || reservationsQuery.isLoading;
  const errors = [daysQuery, activitiesQuery, flightsQuery, staysQuery, reservationsQuery].some((q) => q.isError);
  const refresh = () => Promise.all([daysQuery.refetch(), activitiesQuery.refetch(), flightsQuery.refetch(), staysQuery.refetch(), reservationsQuery.refetch()]);
  const dateLabel = new Intl.DateTimeFormat(dateLocale, { weekday: "long", day: "numeric", month: "long" }).format(now);
  const timeLabel = formatTime(now, dateLocale);

  const statusText = !trip?.start_date ? t("travelNow.datesMissing") : snapshot.inTripDates ? t("travelNow.withinDates") : snapshot.start && now < snapshot.start ? t("travelNow.notStarted") : t("travelNow.finished");
  const activityTitle = snapshot.currentActivity?.title || snapshot.nextActivity?.title;
  const activityStatus = snapshot.currentActivity ? t("travelNow.activityInProgress") : snapshot.nextActivity ? t("travelNow.nextActivityToday") : t("travelNow.noUpcomingActivity");
  const activityTime = snapshot.currentActivity?.end_time ? t("travelNow.untilTime", { time: snapshot.currentActivity.end_time }) : snapshot.nextActivity?.start_time ? t("travelNow.startsAtTime", { time: snapshot.nextActivity.start_time }) : "";

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Activity className="h-5 w-5" /></span>
          <div>
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-xl font-medium">{t("travelNow.title")}</h2><span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />{t("travelNow.liveBadge")}</span></div>
            <p className="mt-1 text-sm text-muted-foreground capitalize">{dateLabel} · {timeLabel} · {trip?.destination || t("community.destinationFallback")}</p>
          </div>
        </div>
        <button type="button" onClick={refresh} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />{t("common.refresh")}</button>
      </div>

      {errors && <p role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-muted-foreground">{t("travelNow.partialDataError")}</p>}

      <div className="grid gap-3 md:grid-cols-[1.25fr_1fr]">
        <article className="rounded-2xl bg-primary p-4 text-primary-foreground sm:p-5">
          <p className="text-xs uppercase tracking-wide opacity-75">{t("travelNow.nowWhat")}</p>
          <h3 className="mt-2 font-display text-2xl font-medium">{activityTitle || (snapshot.inTripDates ? t("travelNow.chooseNextPlan") : t("travelNow.prepareTrip"))}</h3>
          <p className="mt-2 text-sm opacity-85">{activityStatus}{activityTime ? ` · ${activityTime}` : ""}</p>
          {snapshot.currentActivity?.place_name || snapshot.nextActivity?.place_name ? <p className="mt-3 flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 shrink-0" />{snapshot.currentActivity?.place_name || snapshot.nextActivity?.place_name}</p> : null}
          {snapshot.near && <p className="mt-2 text-xs opacity-85">{t("travelNow.nearestItineraryPlace", { name: snapshot.near.title, distance: snapshot.near.km < 1 ? `${Math.round(snapshot.near.km * 1000)} m` : `${snapshot.near.km.toFixed(1)} km` })}</p>}
          {!snapshot.currentActivity && !snapshot.nextActivity && <p className="mt-3 text-sm opacity-85">{t("travelNow.noPlanNote")}</p>}
          <button type="button" onClick={() => onOpenTab("bookings")} className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-primary hover:bg-white/90">{t("travelNow.viewAgenda")} <ArrowRight className="h-4 w-4" /></button>
        </article>
        <article className="min-w-0">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="font-display text-lg font-medium">{t("travelNow.tripStatus")}</h3>
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><span className={`h-2 w-2 rounded-full ${snapshot.inTripDates ? "bg-emerald-500" : "bg-muted-foreground/50"}`} aria-hidden="true" />{statusText}</span>
          </div>
          <p className="py-3 text-sm text-muted-foreground">{snapshot.dayNumber && snapshot.dayNumber > 0 ? t("travelNow.dayLabel", { day: snapshot.dayNumber, title: snapshot.day?.title || t("travelNow.todayItinerary") }) : t("travelNow.checkDates")}</p>
          <div className="divide-y divide-border">
            <div className="flex items-center gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/60 text-primary"><Navigation className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{position ? t("travelNow.locationAvailable") : t("travelNow.whereAreYou")}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{position ? t("travelNow.locationCoordinates", { lat: position.lat.toFixed(4), lng: position.lng.toFixed(4) }) : t("travelNow.locationHint")}</p>
              </div>
              <button type="button" onClick={onLocate} disabled={locating} className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium transition hover:bg-secondary disabled:opacity-50">{locating ? t("travelCenter.locating") : position ? t("common.refresh") : t("travelNow.locate")}</button>
            </div>
            <div className="flex items-center gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/60 text-primary"><Plane className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1"><p className="text-sm font-medium">{snapshot.nextFlight ? t("travelNow.nextFlight", { flight: snapshot.nextFlight.flight_number || snapshot.nextFlight.airline || t("travelNow.noNumber") }) : t("travelNow.flights")}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{snapshot.nextFlight ? `${formatTime(snapshot.nextFlight.when, dateLocale)} · ${snapshot.nextFlight.departure_airport || t("travelNow.originUnspecified")}` : t("travelNow.noFutureFlights")}</p></div>
            </div>
            <div className="flex items-center gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/60 text-primary"><CalendarClock className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1"><p className="text-sm font-medium">{snapshot.upcomingReservations[0]?.name || t("travelNow.nextReservation")}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{snapshot.upcomingReservations[0] ? `${formatTime(snapshot.upcomingReservations[0].when, dateLocale)} · ${snapshot.upcomingReservations[0].location || t("travelNow.locationUnspecified")}` : t("travelNow.noFutureReservations")}</p></div>
            </div>
            <div className="flex items-center gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/60 text-primary"><Hotel className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1"><p className="text-sm font-medium">{snapshot.nextStay?.name || t("travelCenter.accommodation")}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{snapshot.nextStay ? `${snapshot.nextStay.when.toLocaleDateString(dateLocale)} · ${snapshot.nextStay.address || t("travelNow.addressUnspecified")}` : t("travelNow.noFutureStay")}</p></div>
            </div>
          </div>
        </article>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button type="button" onClick={() => onOpenTab("overview")} className="rounded-2xl border border-border p-3 text-left transition hover:border-primary/40 hover:bg-secondary/20"><Compass className="h-4 w-4 text-primary" /><p className="mt-2 text-sm font-medium">{t("travelNow.weatherMap")}</p><p className="mt-1 text-xs text-muted-foreground">{t("travelNow.destinationConditions")}</p></button>
        <button type="button" onClick={() => onOpenTab("places")} className="rounded-2xl border border-border p-3 text-left transition hover:border-primary/40 hover:bg-secondary/20"><MapPin className="h-4 w-4 text-primary" /><p className="mt-2 text-sm font-medium">{t("travelCenter.tabPlaces")}</p><p className="mt-1 text-xs text-muted-foreground">{t("travelNow.exploreNearDestination")}</p></button>
        <button type="button" onClick={() => onOpenTab("bookings")} className="rounded-2xl border border-border p-3 text-left transition hover:border-primary/40 hover:bg-secondary/20"><CalendarClock className="h-4 w-4 text-primary" /><p className="mt-2 text-sm font-medium">{t("travelNow.agenda")}</p><p className="mt-1 text-xs text-muted-foreground">{t("travelCenter.flightsAndBookings")}</p></button>
        <button type="button" onClick={() => onOpenTab("tools")} className="rounded-2xl border border-border p-3 text-left transition hover:border-primary/40 hover:bg-secondary/20"><CircleCheck className="h-4 w-4 text-primary" /><p className="mt-2 text-sm font-medium">{t("travelCenter.tabTools")}</p><p className="mt-1 text-xs text-muted-foreground">{t("travelCenter.currencyAndTranslation")}</p></button>
      </div>
      {loading && <p className="text-xs text-muted-foreground">{t("travelNow.refreshingSavedInfo")}</p>}
      <p className="text-xs leading-5 text-muted-foreground">{t("travelNow.footerNote")}</p>
    </section>
  );
}
