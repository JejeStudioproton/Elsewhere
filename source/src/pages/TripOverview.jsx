import { useEffect, useState } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Users, CalendarDays, Settings, Map, Wallet, Bookmark, ArrowLeft, Plus, Sparkles, Compass, Plane, BedDouble, CalendarClock, ListChecks, Wand2, ChevronRight, ReceiptText, RadioTower, Download, FileText, FileSpreadsheet, Archive, ChevronDown, TrainFront } from "lucide-react";
import { img } from "@/lib/constants";
import { DESTINATION_IMAGES } from "@/lib/travelImages";
import { tripStatus, formatDateRange } from "@/components/trip/TripCard";
import { generateFullItinerary, applyGeneratedItinerary } from "@/lib/itinerary";
import { saveActivityItem, saveTripDayItem, reorderActivities } from "@/lib/tripWrites";
import ItineraryDay from "@/components/itinerary/ItineraryDay";
import ItineraryQualityPanel from "@/components/itinerary/ItineraryQualityPanel";
import ActivityEditor from "@/components/itinerary/ActivityEditor";
import TripSettingsDialog from "@/components/itinerary/TripSettingsDialog";
import TripFlights from "@/components/trip/TripFlights";
import TripAccommodation from "@/components/trip/TripAccommodation";
import TripReservations from "@/components/trip/TripReservations";
import TripBudget from "@/components/trip/TripBudget";
import { lazy, Suspense } from "react";
const TripMap = lazy(() => import("@/components/trip/TripMap"));
const offlineKey = (tripId) => `elsewhere:trip-offline:v1:${tripId}`;
function readOfflineTrip(tripId) {
  try { const value = JSON.parse(localStorage.getItem(offlineKey(tripId)) || "null"); return value && typeof value === "object" ? value : {}; }
  catch { return {}; }
}
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";
import WeatherCard from "@/components/trip/WeatherCard";
import TripPrepPanel from "@/components/trip/TripPrepPanel";
import Transport from "@/pages/Transport";
import "@/components/trip/travel-experience.css";

const TABS = [
  { key: "overview", labelKey: "trip.overview", icon: Sparkles },
  { key: "itinerary", labelKey: "trip.itinerary", icon: ListChecks },
  { key: "transport", label: "Transportes", icon: TrainFront },
  { key: "map", labelKey: "trip.map", icon: Map },
  { key: "flights", labelKey: "trip.flights", icon: Plane },
  { key: "accommodation", labelKey: "trip.stay", icon: BedDouble },
  { key: "reservations", labelKey: "trip.reservations", icon: CalendarClock },
  { key: "budget", labelKey: "trip.budget", icon: Wallet },
  { key: "saved", labelKey: "trip.savedTab", icon: Bookmark },
];

export default function TripOverview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { t, language } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(() => TABS.some((item) => item.key === searchParams.get("tab")) ? searchParams.get("tab") : "overview");
  const changeTab = (nextTab) => {
    setTab(nextTab);
    setSearchParams((current) => { const next = new URLSearchParams(current); next.set("tab", nextTab); return next; }, { replace: true });
  };
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [activeDay, setActiveDay] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [addingDay, setAddingDay] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [, setGenResult] = useState(null);
  const [error, setError] = useState("");
  const [offlineSnapshot] = useState(() => readOfflineTrip(id));
  const [lastSyncedAt, setLastSyncedAt] = useState(() => readOfflineTrip(id).savedAt || null);

  const { data: trip, isLoading } = useQuery({
    queryKey: ["trip", id],
    queryFn: () => base44.entities.Trip.get(id),
  });
  const { data: days = [], isSuccess: daysQuerySuccess, isError: daysQueryError, isFetchedAfterMount: daysFetchedAfterMount } = useQuery({
    queryKey: ["trip-days", id],
    queryFn: () => base44.entities.TripDay.filter({ trip_id: id }, "day_number", 100),
    initialData: () => Array.isArray(offlineSnapshot.days) ? offlineSnapshot.days : undefined,
  });
  const { data: activities = [], isSuccess: activitiesQuerySuccess, isError: activitiesQueryError, isFetchedAfterMount: activitiesFetchedAfterMount } = useQuery({
    queryKey: ["trip-activities", id],
    queryFn: () => base44.entities.Activity.filter({ trip_id: id }, "order", 500),
    initialData: () => Array.isArray(offlineSnapshot.activities) ? offlineSnapshot.activities : undefined,
  });
  useEffect(() => {
    if (!daysQuerySuccess || !activitiesQuerySuccess || !daysFetchedAfterMount || !activitiesFetchedAfterMount || daysQueryError || activitiesQueryError) return;
    const savedAt = new Date().toISOString();
    try {
      localStorage.setItem(offlineKey(id), JSON.stringify({ days, activities, savedAt }));
      setLastSyncedAt(savedAt);
    } catch (storageError) {
      console.warn("Could not cache trip itinerary for offline use", storageError);
    }
  }, [id, days, activities, daysQuerySuccess, activitiesQuerySuccess, daysQueryError, activitiesQueryError, daysFetchedAfterMount, activitiesFetchedAfterMount]);

  const { data: items = [] } = useQuery({
    queryKey: ["all-collection-items"],
    queryFn: () => base44.entities.CollectionItem.list("-created_date", 500),
  });
  const { data: flights = [], isLoading: flightsLoading, isError: flightsError } = useQuery({
    queryKey: ["trip-flights", id],
    queryFn: () => base44.entities.Flight.filter({ trip_id: id }, "departure_time", 50),
  });
  const { data: accommodations = [], isLoading: staysLoading, isError: staysError } = useQuery({
    queryKey: ["trip-accommodation", id],
    queryFn: () => base44.entities.Accommodation.filter({ trip_id: id }, "check_in", 50),
  });
  const { data: reservations = [], isLoading: reservationsLoading, isError: reservationsError } = useQuery({
    queryKey: ["trip-reservations", id],
    queryFn: () => base44.entities.Reservation.filter({ trip_id: id }, "date", 50),
  });
  const { data: expenses = [], isLoading: expensesLoading, isError: expensesError } = useQuery({
    queryKey: ["trip-expenses", id],
    queryFn: () => base44.entities.Expense.filter({ trip_id: id }, "-date", 500),
  });

  const addItineraryDay = async () => {
    if (addingDay) return;
    const usedNumbers = new Set(sortedDays.map((day) => Number(day.day_number)).filter(Number.isFinite));
    let dayNumber = 1;
    while (usedNumbers.has(dayNumber)) dayNumber += 1;
    if (!trip.start_date) {
      setError(language === "Spanish" ? "Añade primero la fecha de inicio del viaje." : "Set the trip start date first.");
      return;
    }
    const date = new Date(String(trip.start_date) + "T12:00:00");
    if (Number.isNaN(date.getTime())) {
      setError(language === "Spanish" ? "La fecha de inicio no es válida." : "The trip start date is invalid.");
      return;
    }
    date.setDate(date.getDate() + dayNumber - 1);
    const dateValue = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
    if (trip.end_date && dateValue > trip.end_date) {
      setError(language === "Spanish" ? "Ya has añadido todos los días incluidos en las fechas del viaje. Amplía la fecha de fin en Ajustes si necesitas más." : "All days in the trip date range are already added. Extend the end date in Settings to add more.");
      return;
    }
    setAddingDay(true);
    setError("");
    try {
      await saveTripDayItem({ trip_id: id, day_number: dayNumber, date: dateValue, title: "" });
      await qc.invalidateQueries({ queryKey: ["trip-days", id] });
    } catch (err) {
      setError(err.message || (language === "Spanish" ? "No se pudo añadir el día." : "Could not add the day."));
    } finally {
      setAddingDay(false);
    }
  };
  const openAdd = (dayId) => { setEditing(null); setActiveDay(dayId); setEditorOpen(true); };
  const openEdit = (a) => { setEditing(a); setActiveDay(a.trip_day_id); setEditorOpen(true); };

  const saveActivity = async (form) => {
    const order = (activities.filter((a) => a.trip_day_id === form.trip_day_id).length) + 1;
    if (editing) await saveActivityItem({ id: editing.id, ...form, trip_id: id });
    else await saveActivityItem({ ...form, trip_id: id, order });
    qc.invalidateQueries({ queryKey: ["trip-activities", id] });
  };

  const deleteActivity = async (a) => {
    if (!confirm(t("trip.removeActivity"))) return;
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

  const saveSettings = async (form) => {
    await base44.entities.Trip.update(id, form);
    qc.invalidateQueries({ queryKey: ["trip", id] });
    qc.invalidateQueries({ queryKey: ["my-trips"] });
  };


  const itineraryRows = () => [
    ["day", "date", "activity", "start_time", "end_time", "place", "notes"],
    ...activities.map((activity) => {
      const day = sortedDays.find((item) => item.id === activity.trip_day_id);
      return [day?.day_number || "", day?.date || "", activity.title || "", activity.start_time || "", activity.end_time || "", activity.place_name || "", activity.notes || ""];
    }),
  ];
  const csvText = () => "\uFEFF" + itineraryRows().map((row) => row.map((value) => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
  const calendarText = () => {
    const dateTime = (day, time) => {
      const date = String(day || "").replace(/-/g, "");
      const clock = String(time || "09:00").replace(":", "") + "00";
      return date.length === 8 ? date + "T" + clock : "";
    };
    const escapeIcs = (value) => String(value || "").replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\r?\n/g, "\\n");
    const events = activities.map((activity) => {
      const day = sortedDays.find((item) => item.id === activity.trip_day_id);
      const start = dateTime(day?.date, activity.start_time);
      if (!start) return "";
      const end = dateTime(day?.date, activity.end_time || activity.start_time || "10:00");
      return ["BEGIN:VEVENT", "UID:elsewhere-" + String(activity.id || activity.title).replace(/[^a-zA-Z0-9-]/g, "") + "@elsewhere.app", "DTSTART:" + start, "DTEND:" + (end && end > start ? end : start), "SUMMARY:" + escapeIcs(activity.title || "Activity"), activity.place_name ? "LOCATION:" + escapeIcs(activity.place_name) : "", activity.notes ? "DESCRIPTION:" + escapeIcs(activity.notes) : "", "END:VEVENT"].filter(Boolean).join("\r\n");
    }).filter(Boolean);
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Elsewhere//Travel Planner//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
  };
  const downloadBlob = (filename, contents, type) => {
    const url = URL.createObjectURL(contents instanceof Blob ? contents : new Blob([contents], { type }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = filename; document.body.appendChild(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  };
  const exportItinerary = async (format) => {
    const safeName = (trip?.name || "viaje").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "viaje";
    try {
      if (format === "csv") downloadBlob("elsewhere-" + safeName + ".csv", csvText(), "text/csv;charset=utf-8");
      if (format === "pdf") {
        const { jsPDF } = await import("jspdf");
        const pdf = new jsPDF(); let y = 18;
        pdf.setFontSize(19); pdf.text(trip?.name || "Mi viaje", 14, y); y += 9;
        pdf.setFontSize(10); pdf.text([trip?.destination, trip?.start_date, trip?.end_date].filter(Boolean).join(" · "), 14, y); y += 10;
        for (const day of sortedDays) {
          if (y > 270) { pdf.addPage(); y = 18; }
          pdf.setFontSize(13); pdf.text("Día " + day.day_number + " · " + (day.date || ""), 14, y); y += 7;
          for (const a of activities.filter((item) => item.trip_day_id === day.id).sort((x, z) => String(x.start_time || "").localeCompare(String(z.start_time || "")))) {
            if (y > 278) { pdf.addPage(); y = 18; }
            pdf.setFontSize(10); const lines = pdf.splitTextToSize([a.start_time, a.title, a.place_name].filter(Boolean).join(" — "), 180); pdf.text(lines, 18, y); y += lines.length * 5 + 2;
            if (a.notes) { const notes = pdf.splitTextToSize(a.notes, 175); pdf.text(notes, 22, y); y += notes.length * 4 + 2; }
          }
          y += 4;
        }
        pdf.save("elsewhere-" + safeName + ".pdf");
      }
      if (format === "zip") {
        const files = [{name:"itinerario.csv",data:csvText()},{name:"calendario.ics",data:calendarText()}];
        const encoder = new TextEncoder();
        const crc32 = (bytes) => { let crc = -1; for (const b of bytes) { crc ^= b; for (let k=0;k<8;k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xEDB88320 : 0); } return (crc ^ -1) >>> 0; };
        const chunks = [], central = []; let offset = 0;
        const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [...u16(v & 65535), ...u16(Math.floor(v / 65536))];
        for (const file of files) {
          const name = encoder.encode(file.name), data = encoder.encode(file.data), crc = crc32(data);
          const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...name, ...data]);
          chunks.push(local);
          central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name]));
          offset += local.length;
        }
        const centralSize = central.reduce((sum, item) => sum + item.length, 0);
        const endRecord = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(centralSize), ...u32(offset), ...u16(0)]);
        downloadBlob("elsewhere-" + safeName + ".zip", new Blob([...chunks, ...central, endRecord], {type:"application/zip"}), "application/zip");
      }
      setError("");
      setDownloadOpen(false);
    } catch (exportError) {
      setError(language === "Spanish" ? "No se pudo exportar el itinerario. Inténtalo de nuevo." : "Could not export the itinerary. Please try again.");
    }
  };

  const buildItinerary = async () => {
    if (generating) return;
    if (activities.length > 0) {
      if (!confirm(t("trip.confirmRegenerate"))) return;
    }
    setGenerating(true);
    setGenResult(null);
    setError("");
    try {
      const { data: result, realPlaces } = await generateFullItinerary(id, language);
      if (!Array.isArray(result?.days) || result.days.length === 0) {
        throw new Error(t("trip.generateError"));
      }
      await applyGeneratedItinerary(id, result.days, trip.destination, realPlaces);
      if (result.overview) {
        await base44.entities.Trip.update(id, { overview: result.overview });
      }
      qc.invalidateQueries({ queryKey: ["trip-activities", id] });
      qc.invalidateQueries({ queryKey: ["trip", id] });
      setGenResult(result);
      changeTab("itinerary");
    } catch (err) {
      setError(err.message || t("trip.generateError"));
    } finally {
      // Always re-enable the button, on success and on failure.
      setGenerating(false);
    }
  };

  const deleteTrip = async () => {
    await base44.entities.Activity.deleteMany({ trip_id: id });
    await base44.entities.TripDay.deleteMany({ trip_id: id });
    await base44.entities.Trip.delete(id);
    qc.invalidateQueries({ queryKey: ["my-trips"] });
    navigate("/trips");
  };

  if (isLoading) return <Loader label={t("trip.loadingTrip")} />;
  if (!trip) return <div className="py-20 text-center text-muted-foreground">{t("trip.notFound")} <Link to="/trips" className="underline">{t("trip.backToTrips")}</Link></div>;

  const cover = trip.cover_image || DESTINATION_IMAGES[trip.destination] || img(trip.destination, 1400, 800);
  const sortedDays = [...days].sort((a, b) => a.day_number - b.day_number);
  const status = tripStatus(trip);
  const statusLabel = status === "ongoing" ? t("trip.statusOngoing") : status === "completed" ? t("trip.statusCompleted") : status === "planning" ? t("trip.statusPlanning") : t("trip.statusUpcoming");
  const totalTravelers = (trip.adults || 1) + (trip.children || 0);
  const savedItems = items.filter((i) => i.place_destination === trip.destination);

  return (
    <div className="trip-experience space-y-6 pt-2 pb-4">
      <Link to="/travel-center" className="flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 hover:bg-primary/10 transition">
        <span className="flex items-center gap-3"><span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><Compass className="w-5 h-5" /></span><span><span className="block text-sm font-medium">{t("travelCenter.title")}</span><span className="block text-xs text-muted-foreground mt-1">{t("trip.travelCenterSummary")}</span></span></span>
        <span className="text-primary text-sm shrink-0">{t("common.open")} →</span>
      </Link>
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> {t("common.back")}
      </button>

      {/* Cover */}
      <div className="relative rounded-[2rem] overflow-hidden h-56 md:h-72 cover-img" style={{ backgroundImage: `url(${cover})` }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
        <div className="absolute bottom-5 left-5 right-5 text-white flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-white/90 text-primary capitalize">{statusLabel}</span>
              {status === "ongoing" && (
                <Link to={`/trip/${id}/on-trip`} onClick={(e) => e.stopPropagation()} className="text-xs font-medium px-2.5 py-1 rounded-full bg-primary text-primary-foreground">
                  {t("trip.onTrip")} →
                </Link>
              )}
            </div>
            <p className="text-xs uppercase tracking-[0.2em] opacity-80 mt-3">{trip.destination}</p>
            <h1 className="font-display text-3xl md:text-4xl font-medium mt-1 text-balance">{trip.name}</h1>
          </div>
          <button onClick={() => setSettingsOpen(true)} className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15 backdrop-blur text-white text-sm hover:bg-white/25 transition">
          <Settings className="w-4 h-4" /> {t("trip.settings")}
          </button>
        </div>
      </div>

      {/* Meta */}
      <div className="flex flex-wrap gap-5 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2"><CalendarDays className="w-4 h-4" />{formatDateRange(trip.start_date, trip.end_date)}</span>
        <span className="inline-flex items-center gap-2"><Users className="w-4 h-4" />{trip.adults || 1} {t("plan.adults")}{trip.children > 0 ? `, ${trip.children} ${t("plan.children")}` : ""}</span>
        {trip.total_budget > 0 && <span className="inline-flex items-center gap-2">{trip.total_budget} {trip.currency || 'EUR'} {t("plan.totalBudget")}</span>}
        {trip.budget && <span className="inline-flex items-center gap-2 capitalize">{t("trip.budgetStyle", { style: trip.budget })}</span>}
        {trip.pace && <span className="inline-flex items-center gap-2 capitalize">{t("trip.paceStyle", { pace: trip.pace })}</span>}
      </div>

      {/* Tab navigation */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-1">
        {TABS.map((tb) => (
          <button
            key={tb.key}
            data-tour={`trip-tab-${tb.key}`}
            onClick={() => changeTab(tb.key)}
            className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm border transition ${tab === tb.key ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border hover:border-primary/40"}`}
          >
            <tb.icon className="w-4 h-4" /> {tb.label || t(tb.labelKey)}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === "overview" && (
        <div className="space-y-6">
          <WeatherCard place={trip.destination} />
          <TripPrepPanel tripId={id} />
          {trip.overview && <p className="text-foreground/80 leading-relaxed max-w-2xl">{trip.overview}</p>}
          {trip.interests?.length > 0 && (
            <div>
              <h3 className="font-display text-lg font-medium mb-3">{t("trip.interests")}</h3>
              <div className="flex flex-wrap gap-2">
                {trip.interests.map((i) => <span key={i} className="px-3 py-1 rounded-full bg-secondary/40 text-primary text-sm">{i}</span>)}
              </div>
            </div>
          )}
          {trip.must_see_places?.length > 0 && (
            <div>
              <h3 className="font-display text-lg font-medium mb-3">{t("trip.mustSee")}</h3>
              <div className="flex flex-wrap gap-2">
                {trip.must_see_places.map((p) => <span key={p} className="px-3 py-1 rounded-full bg-secondary/40 text-primary text-sm">{p}</span>)}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: t("trip.statsDays"), value: sortedDays.length },
              { label: t("trip.statsActivities"), value: activities.length },
              { label: t("trip.statsSaved"), value: savedItems.length },
              { label: t("trip.statsTravelers"), value: totalTravelers },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-card border border-border p-4 text-center">
                <p className="font-display text-2xl font-medium">{s.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
          <section className="space-y-3">
            <h3 className="font-display text-xl font-medium">{t("trip.quickAccess")}</h3>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { key: "itinerary", label: t("trip.itinerary"), value: activities.length, icon: ListChecks },
                { key: "map", label: t("trip.map"), value: activities.filter((activity) => activity.place_lat != null && activity.place_lng != null && Number.isFinite(Number(activity.place_lat)) && Number.isFinite(Number(activity.place_lng))).length, icon: Map },
                { key: "flights", label: t("trip.flights"), value: flightsLoading || flightsError ? "—" : flights.length, icon: Plane },
                { key: "accommodation", label: t("trip.stay"), value: staysLoading || staysError ? "—" : accommodations.length, icon: BedDouble },
                { key: "reservations", label: t("trip.reservations"), value: reservationsLoading || reservationsError ? "—" : reservations.length, icon: CalendarClock },
                { key: "saved", label: t("trip.savedTab"), value: savedItems.length, icon: Bookmark },
                { key: "budget", label: t("trip.budget"), value: `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(Number(trip.total_budget || 0))} ${trip.currency || "EUR"}`, icon: Wallet },
                { key: "expenses", tab: "budget", label: t("trip.expensesLogged"), value: expensesLoading || expensesError ? "—" : expenses.length, icon: ReceiptText },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.key} type="button" onClick={() => changeTab(item.tab || item.key)} className="group min-w-0 rounded-2xl border border-border bg-card p-4 text-left transition hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex items-center justify-between gap-2 text-muted-foreground"><Icon className="h-4 w-4 shrink-0 text-primary" /><ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" /></span>
                    <span className="mt-3 block truncate text-sm font-medium">{item.label}</span>
                    <span className="mt-1 block truncate text-xl font-semibold tabular-nums">{item.value}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {status !== "completed" ? (
            <div className="rounded-2xl bg-primary/5 border border-primary/15 p-5">
              <div className="flex items-start gap-3">
                <Wand2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium">{t("trip.buildItinerary")}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {activities.length > 0
                      ? t("trip.regenerateDesc")
                      : t("trip.generateDesc")}
                  </p>
                </div>
              </div>
              <button
                onClick={buildItinerary}
                disabled={generating}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition disabled:opacity-50"
              >
                <Wand2 className="w-4 h-4" />
                {generating ? t("trip.generating") : activities.length > 0 ? t("trip.regenerate") : t("trip.generate")}
              </button>
              {error && <p className="text-sm text-destructive mt-3">{error}</p>}
            </div>
          ) : (
            <div className="rounded-2xl bg-secondary/30 border border-border p-5">
              <p className="text-sm text-muted-foreground">{t("trip.completedInfo")}</p>
            </div>
          )}
        </div>
      )}

      {tab === "itinerary" && (
        <p className="mb-3 text-xs text-muted-foreground" role="status">
          {daysQueryError || activitiesQueryError
            ? (lastSyncedAt
              ? `Modo sin conexión · Última sincronización: ${new Date(lastSyncedAt).toLocaleString()}`
              : "Sin conexión y sin itinerario guardado en este dispositivo.")
            : (lastSyncedAt
              ? `Última sincronización: ${new Date(lastSyncedAt).toLocaleString()}`
              : "Sincronizando itinerario…")}
        </p>
      )}
      {tab === "itinerary" && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-2xl font-medium">{t("trip.itinerary")}</h2>
              <p className="text-sm text-muted-foreground mt-1">
                {activities.length} {t("trip.statsActivities").toLowerCase()} · {sortedDays.length} {t("trip.statsDays").toLowerCase()}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button type="button" onClick={() => setDownloadOpen((open) => !open)} aria-expanded={downloadOpen} className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-sm font-medium transition hover:border-primary/40 hover:bg-primary/5">
                  <Download className="h-4 w-4 text-primary" /> {language === "Spanish" ? "Descargar" : "Download"} <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {downloadOpen && <div className="absolute right-0 top-full z-30 mt-2 w-52 rounded-2xl border border-border bg-card p-1.5 shadow-xl">
                  <button type="button" onClick={() => exportItinerary("pdf")} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-secondary/50"><FileText className="h-4 w-4 text-primary" /><span>PDF <span className="block text-xs text-muted-foreground">{language === "Spanish" ? "Para imprimir o compartir" : "Print or share"}</span></span></button>
                  <button type="button" onClick={() => exportItinerary("csv")} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-secondary/50"><FileSpreadsheet className="h-4 w-4 text-primary" /><span>CSV <span className="block text-xs text-muted-foreground">{language === "Spanish" ? "Hojas de cálculo" : "Spreadsheets"}</span></span></button>
                  <button type="button" onClick={() => exportItinerary("zip")} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-secondary/50"><Archive className="h-4 w-4 text-primary" /><span>ZIP <span className="block text-xs text-muted-foreground">{language === "Spanish" ? "CSV + calendario ICS" : "CSV + ICS calendar"}</span></span></button>
                </div>}
              </div>
              {status !== "completed" && (
                <button
                  type="button"
                  onClick={buildItinerary}
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 px-3.5 py-2 text-sm font-medium text-primary transition hover:bg-primary/10 disabled:opacity-50"
                >
                  <Wand2 className={`h-4 w-4 ${generating ? "animate-pulse" : ""}`} />
                  {generating ? t("trip.generating") : activities.length > 0 ? t("trip.regenerate") : t("trip.generate")}
                </button>
              )}
              <button type="button" onClick={addItineraryDay} disabled={addingDay} className="inline-flex items-center gap-1.5 text-sm px-3.5 py-2 rounded-full border border-border bg-card hover:border-primary/40 transition disabled:opacity-50"><Plus className="w-4 h-4" /> {addingDay ? (language === "Spanish" ? "Añadiendo…" : "Adding…") : t("itinerary.add") + " " + t("trip.day")}</button>
              {sortedDays.length > 0 && <button onClick={() => openAdd(sortedDays[0].id)} className="inline-flex items-center gap-1.5 text-sm px-3.5 py-2 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition"><Plus className="w-4 h-4" /> {t("trip.addActivity")}</button>}
            </div>
          </div>
          {error && <p role="alert" className="mb-4 rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>}

          <section className="mb-5 rounded-3xl border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{language === "Spanish" ? "Logística del viaje" : "Trip logistics"}</p>
                <h3 className="mt-1 font-display text-xl font-medium">{language === "Spanish" ? "Alojamientos y desplazamientos" : "Stays and transport"}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{language === "Spanish" ? "Consulta aquí las reservas guardadas junto al plan diario." : "See saved bookings alongside your daily plan."}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => changeTab("accommodation")} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-sm transition hover:border-primary/40 hover:bg-primary/5"><BedDouble className="h-4 w-4 text-primary" />{language === "Spanish" ? "Añadir alojamiento" : "Add stay"}</button>
                <button type="button" onClick={() => changeTab("transport")} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-sm transition hover:border-primary/40 hover:bg-primary/5"><TrainFront className="h-4 w-4 text-primary" />{language === "Spanish" ? "Organizar desplazamientos" : "Plan transport"}</button>
              </div>
            </div>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-border/80 bg-background/70 p-3.5">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><BedDouble className="h-4 w-4 text-primary" />{language === "Spanish" ? "Alojamientos" : "Accommodation"} <span className="text-xs font-normal text-muted-foreground">({accommodations.length})</span></div>
                {staysLoading ? <p className="text-sm text-muted-foreground">{language === "Spanish" ? "Cargando alojamientos…" : "Loading stays…"}</p> : accommodations.length ? <div className="space-y-2">{accommodations.map((stay) => <div key={stay.id} className="rounded-xl bg-secondary/30 p-3"><p className="font-medium">{stay.name}</p>{stay.address && <p className="mt-0.5 text-sm text-muted-foreground">{stay.address}</p>}<p className="mt-1 text-xs text-muted-foreground">{[stay.check_in ? (language === "Spanish" ? "Entrada: " : "Check-in: ") + stay.check_in : "", stay.check_out ? (language === "Spanish" ? "Salida: " : "Check-out: ") + stay.check_out : ""].filter(Boolean).join(" · ") || (language === "Spanish" ? "Fechas sin indicar" : "Dates not set")}</p></div>)}</div> : <p className="text-sm text-muted-foreground">{language === "Spanish" ? "Aún no has guardado ningún alojamiento para este viaje." : "No stays saved for this trip yet."}</p>}
              </div>
              <div className="rounded-2xl border border-border/80 bg-background/70 p-3.5">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Plane className="h-4 w-4 text-primary" />{language === "Spanish" ? "Desplazamientos guardados" : "Saved journeys"} <span className="text-xs font-normal text-muted-foreground">({flights.length})</span></div>
                {flightsLoading ? <p className="text-sm text-muted-foreground">{language === "Spanish" ? "Cargando desplazamientos…" : "Loading journeys…"}</p> : flights.length ? <div className="space-y-2">{flights.map((flight) => <div key={flight.id} className="rounded-xl bg-secondary/30 p-3"><p className="font-medium">{flight.departure_airport || "—"} <span className="text-primary">→</span> {flight.arrival_airport || "—"}</p><p className="mt-0.5 text-sm text-muted-foreground">{[flight.airline, flight.flight_number].filter(Boolean).join(" · ") || (language === "Spanish" ? "Trayecto guardado" : "Saved journey")}</p><p className="mt-1 text-xs text-muted-foreground">{flight.departure_time ? new Date(flight.departure_time).toLocaleString(language === "Spanish" ? "es-ES" : "en-GB", { dateStyle: "medium", timeStyle: "short" }) : (language === "Spanish" ? "Fecha y hora sin indicar" : "Date and time not set")}</p></div>)}</div> : <p className="text-sm text-muted-foreground">{language === "Spanish" ? "Todavía no hay vuelos o trayectos guardados. Puedes añadirlos desde vuelos o transportes." : "No flights or journeys saved yet. Add them from Flights or Transport."}</p>}
                <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => changeTab("flights")} className="text-sm font-medium text-primary hover:underline">{language === "Spanish" ? "Gestionar vuelos" : "Manage flights"} →</button><button type="button" onClick={() => changeTab("transport")} className="text-sm font-medium text-primary hover:underline">{language === "Spanish" ? "Ver otros transportes" : "Other transport"} →</button></div>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{language === "Spanish" ? "Aquí se muestran las reservas guardadas. Una búsqueda de transporte no cuenta como reserva hasta que se guarde en el viaje." : "Only saved bookings appear here. A transport search is not a booking until saved to the trip."}</p>
          </section>
          <ItineraryQualityPanel days={sortedDays} activities={activities} />
          {sortedDays.length === 0 ? (
            <div className="rounded-3xl bg-card border border-border p-8 text-center text-muted-foreground">{t("trip.noDays")}</div>
          ) : (
            <div className="space-y-4">
              {sortedDays.map((day) => (
                <ItineraryDay key={day.id} day={day} destination={trip.destination} activities={activities.filter((a) => a.trip_day_id === day.id)} onAdd={() => openAdd(day.id)} onEdit={openEdit} onDelete={deleteActivity} onMove={moveActivity} />
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "transport" && <Transport embedded trip={trip} />}
      {tab === "map" && <Suspense fallback={<Loader label={t("common.loading") || "Cargando mapa…"} />}><TripMap trip={trip} days={sortedDays} activities={activities} /></Suspense>}
      {tab === "flights" && (
        <section className="space-y-5">
          <Link
            to={`/trip/${id}/flight-globe`}
            className="group flex items-center justify-between gap-4 overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/[0.08] via-card to-secondary/40 p-4 transition hover:border-primary/45 hover:shadow-sm sm:p-5"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
                <RadioTower className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-base font-medium sm:text-lg">Ver mi vuelo en tiempo real</span>
                <span className="mt-1 block text-sm text-muted-foreground">Abre Flight Globe para explorar aviones y rutas aéreas en directo.</span>
              </span>
            </span>
            <span aria-hidden="true" className="shrink-0 rounded-full bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition group-hover:translate-x-0.5 sm:px-4 sm:text-sm">Ver globo ↗</span>
          </Link>
          <TripFlights tripId={id} currency={trip.currency} trip={trip} />
        </section>
      )}
      {tab === "accommodation" && <TripAccommodation tripId={id} currency={trip.currency} trip={trip} />}
      {tab === "reservations" && <TripReservations tripId={id} currency={trip.currency} trip={trip} />}
      {tab === "budget" && <TripBudget tripId={id} trip={trip} />}

      {tab === "saved" && (
        <section>
          <h3 className="font-display text-xl font-medium mb-4 inline-flex items-center gap-2"><Bookmark className="w-5 h-5 text-primary" strokeWidth={1.5} /> {t("trip.savedIn")} {trip.destination}</h3>
          {savedItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              {t("trip.noSavedPlaces")} <Link to="/explore" className="underline text-primary">{t("saved.explorePlaces")}</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {savedItems.map((s) => (
                <Link key={s.id} to={s.place_id ? `/place/${s.place_id}` : "/saved"} className="group rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
                  <div className="h-28 cover-img" style={{ backgroundImage: `url(${s.place_image || img(s.place_name, 400, 300)})` }} />
                  <div className="p-3">
                    <p className="text-sm font-medium truncate">{s.place_name}</p>
                    <p className="text-xs text-muted-foreground truncate">{s.place_category}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      <ActivityEditor open={editorOpen} onOpenChange={setEditorOpen} days={sortedDays} activity={editing} defaultDayId={activeDay} onSave={saveActivity} />
      <TripSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} trip={trip} onSave={saveSettings} onDelete={deleteTrip} />
    </div>
  );
}