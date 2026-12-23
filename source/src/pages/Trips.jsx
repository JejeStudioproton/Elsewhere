import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Luggage, Compass } from "lucide-react";
import TripCard, { tripStatus } from "@/components/trip/TripCard";
import EmptyState from "@/components/EmptyState";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";
import "@/components/trip/travel-experience.css";

export default function Trips() {
  const { t } = useI18n();
  const [tab, setTab] = useState("upcoming");
  const { data: trips = [], isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => base44.entities.Trip.list("-start_date", 100),
  });

  const upcoming = trips.filter((t) => ["upcoming", "ongoing", "planning"].includes(tripStatus(t))).sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
  const past = trips.filter((t) => tripStatus(t) === "completed").sort((a, b) => new Date(b.start_date) - new Date(a.start_date));
  const list = tab === "upcoming" ? upcoming : past;

  return (
    <div className="travel-hub space-y-8 pt-2">
      <div>
        <h1 data-tour="trips-title" className="font-display text-3xl md:text-4xl font-medium">{t("trips.myTrips")}</h1>
        <p className="text-muted-foreground mt-2">{t("trips.allJourneys")}</p>
      </div>

      <div data-tour="trips-tabs" className="inline-flex p-1 rounded-full bg-secondary/40 border border-border">
        {["upcoming", "past"].map((tabKey) => (
          <button
            key={tabKey}
            onClick={() => setTab(tabKey)}
            className={`px-5 py-2 rounded-full text-sm font-medium capitalize transition ${tab === tabKey ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {tabKey === "upcoming" ? `${t("trips.upcoming")} (${upcoming.length})` : `${t("trips.past")} (${past.length})`}
          </button>
        ))}
      </div>

      {isLoading ? (
        <Loader label={t("trips.loadingTrips")} />
      ) : isError ? (
        <section role="alert" className="rounded-3xl border border-destructive/30 bg-destructive/5 p-6 space-y-3">
          <h2 className="font-display text-xl font-medium">{t("trips.loadFailed") || "No se pudieron cargar tus viajes"}</h2>
          <p className="text-sm text-muted-foreground">{error?.message || t("common.connectionTryAgain") || "Comprueba la conexión e inténtalo de nuevo."}</p>
          <button type="button" onClick={() => refetch()} disabled={isFetching} className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60">
            {isFetching ? (t("common.loading") || "Reintentando…") : (t("common.retry") || "Reintentar")}
          </button>
        </section>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Luggage}
          title={tab === "upcoming" ? t("trips.noUpcoming") : t("trips.noPast")}
          description={tab === "upcoming" ? t("trips.noUpcomingDesc") : t("trips.noPastDesc")}
          actionLabel={tab === "upcoming" ? t("nav.planTrip") : undefined}
          actionTo={tab === "upcoming" ? "/plan" : undefined}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((trip) => (
            <div key={trip.id} className="min-w-0 space-y-2">
              <TripCard trip={trip} />
              <Link
                to={`/trip/${trip.id}/companion`}
                className="flex items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm font-medium text-primary transition hover:bg-primary/10"
              >
                <Compass className="h-4 w-4" />
                {t("travelCenter.title")}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
