import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Compass, ArrowRight, CalendarDays, MapPin, PlaneTakeoff, Search, X, Clock3, CheckCircle2 } from "lucide-react";
import Loader from "@/components/Loader";
import EmptyState from "@/components/EmptyState";
import { tripStatus, formatDateRange } from "@/components/trip/TripCard";
import { img } from "@/lib/constants";
import { useI18n } from "@/lib/I18nContext";

export default function TravelCenter() {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const { data: trips = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => base44.entities.Trip.list("-start_date", 100),
  });

  const orderedTrips = useMemo(() => [...trips].sort((a, b) => {
    const priority = (trip) => ({ ongoing: 0, upcoming: 1, planning: 2, completed: 3 }[tripStatus(trip)] ?? 4);
    return priority(a) - priority(b) || new Date(a.start_date || 0) - new Date(b.start_date || 0);
  }), [trips]);

  const counts = useMemo(() => orderedTrips.reduce((acc, trip) => {
    const status = tripStatus(trip);
    acc.all += 1;
    if (status === "ongoing") acc.ongoing += 1;
    else if (status === "upcoming") acc.upcoming += 1;
    else if (status === "planning") acc.planning += 1;
    else if (status === "completed") acc.completed += 1;
    return acc;
  }, { all: 0, ongoing: 0, upcoming: 0, planning: 0, completed: 0 }), [orderedTrips]);

  const visibleTrips = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return orderedTrips.filter((trip) => {
      const status = tripStatus(trip);
      const matchesStatus = statusFilter === "all" || status === statusFilter;
      const matchesSearch = !query || [trip.name, trip.destination, trip.description]
        .filter(Boolean).join(" ").toLocaleLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [orderedTrips, search, statusFilter]);

  const nextTrip = orderedTrips.find((trip) => ["ongoing", "upcoming", "planning"].includes(tripStatus(trip)));
  const filters = [
    { id: "all", label: t("travelCenter.filterAll"), count: counts.all },
    { id: "ongoing", label: t("trip.statusOngoing"), count: counts.ongoing },
    { id: "upcoming", label: t("trip.statusUpcoming"), count: counts.upcoming },
    { id: "planning", label: t("trip.statusPlanning"), count: counts.planning },
    { id: "completed", label: t("trip.statusCompleted"), count: counts.completed },
  ];

  if (isLoading) return <Loader label={t("trips.loading")} />;
  if (isError) return <EmptyState icon={Compass} title={t("trips.loadFailed")} description={t("common.connectionTryAgain")} actionLabel={t("common.retry")} onAction={refetch} />;

  const statusLabel = (status) => status === "ongoing" ? t("trip.statusOngoing") : status === "completed" ? t("trip.statusCompleted") : status === "planning" ? t("trip.statusPlanning") : t("trip.statusUpcoming");

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-8 pt-2">
      <section className="relative isolate overflow-hidden rounded-[1.75rem] border border-border bg-card">
        <div className="absolute inset-0 -z-10 opacity-[0.13]" style={{ backgroundImage: "radial-gradient(circle at 85% 15%, currentColor 0, transparent 34%), radial-gradient(circle at 15% 100%, currentColor 0, transparent 28%)" }} />
        <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-end md:p-9">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-1.5 text-xs font-medium tracking-wide text-muted-foreground">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              {t("travelCenter.eyebrow")}
            </div>
            <h1 className="font-display text-3xl font-medium tracking-tight md:text-5xl">{t("travelCenter.title")}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground md:text-base">{t("travelCenter.description")}</p>
          </div>
          <div className="flex items-center gap-3 md:justify-end">
            <div className="rounded-2xl border border-border bg-background/75 px-4 py-3">
              <p className="text-2xl font-semibold tabular-nums">{counts.all}</p>
              <p className="text-xs text-muted-foreground">{t("travelCenter.totalTrips")}</p>
            </div>
            <Link to="/plan" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90">
              <PlaneTakeoff className="h-4 w-4" /> {t("travelCenter.newTrip")} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {orderedTrips.length === 0 ? (
        <EmptyState icon={PlaneTakeoff} title={t("travelCenter.noTrips")} description={t("travelCenter.noTripsDesc")} actionLabel={t("plan.title")} actionTo="/plan" />
      ) : (
        <>
          {nextTrip && statusFilter === "all" && !search.trim() && (
            <section className="overflow-hidden rounded-3xl border border-border bg-card">
              <div className="grid md:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)]">
                <div className="relative min-h-52 bg-muted md:min-h-64">
                  <img src={nextTrip.cover_image || img(nextTrip.destination || nextTrip.name, 1000, 700)} alt={nextTrip.destination || nextTrip.name || t("travelCenter.title")} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                  <span className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-black/35 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                    <Clock3 className="h-3.5 w-3.5" /> {statusLabel(tripStatus(nextTrip))}
                  </span>
                </div>
                <div className="flex flex-col justify-center p-6 md:p-8">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">{t("travelCenter.continueJourney")}</p>
                  <h2 className="mt-2 font-display text-2xl font-medium md:text-3xl">{nextTrip.name || nextTrip.destination}</h2>
                  <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="h-4 w-4 shrink-0" />{nextTrip.destination}</p>
                  <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4 shrink-0" />{formatDateRange(nextTrip.start_date, nextTrip.end_date)}</p>
                  <Link to={`/trip/${nextTrip.id}/companion`} className="mt-6 inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90">
                    {t("travelCenter.open")} <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </section>
          )}

          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-2xl font-medium">{t("travelCenter.chooseTrip")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t("travelCenter.orderHint")}</p>
              </div>
              <div className="flex w-full items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 sm:max-w-xs">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("travelCenter.searchTrips")} aria-label={t("travelCenter.searchTrips")} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
                {search && <button type="button" onClick={() => setSearch("")} aria-label={t("travelCenter.clearTripFilters")} className="rounded-full p-1 text-muted-foreground hover:bg-muted"><X className="h-3.5 w-3.5" /></button>}
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t("travelCenter.filterTrips")}>
              {filters.map((filter) => (
                <button key={filter.id} type="button" onClick={() => setStatusFilter(filter.id)} aria-pressed={statusFilter === filter.id}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm transition ${statusFilter === filter.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}>
                  {filter.label}<span className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${statusFilter === filter.id ? "bg-primary-foreground/15" : "bg-muted"}`}>{filter.count}</span>
                </button>
              ))}
            </div>

            {visibleTrips.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center">
                <Search className="mx-auto h-6 w-6 text-muted-foreground" />
                <h3 className="mt-3 font-medium">{t("travelCenter.noTripMatches")}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t("travelCenter.noTripMatchesDesc")}</p>
                <button type="button" onClick={() => { setSearch(""); setStatusFilter("all"); }} className="mt-4 inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4">{t("travelCenter.clearTripFilters")}</button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visibleTrips.map((trip) => {
                  const status = tripStatus(trip);
                  return (
                    <Link key={trip.id} to={`/trip/${trip.id}/companion`} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card transition duration-200 hover:-translate-y-0.5 hover:border-secondary-foreground/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <div className="relative h-44 overflow-hidden bg-muted">
                        <img src={trip.cover_image || img(trip.destination || trip.name, 700, 420)} alt={trip.destination || trip.name || t("travelCenter.title")} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" loading="lazy" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                          {status === "completed" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />} {statusLabel(status)}
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-4">
                        <h3 className="truncate font-display text-xl font-medium">{trip.name || trip.destination}</h3>
                        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{trip.destination}</span></p>
                        <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{formatDateRange(trip.start_date, trip.end_date)}</p>
                        <span className="mt-4 flex items-center justify-between border-t border-border pt-3 text-sm font-medium text-foreground">
                          {t("travelCenter.open")} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
