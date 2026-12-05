import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Luggage, Search, X, RefreshCw } from "lucide-react";
import TripCard, { tripStatus } from "@/components/trip/TripCard";
import EmptyState from "@/components/EmptyState";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";

const localizedMessages = {
  noMatches: {
    English: "No trips match your search.", Spanish: "Ningún viaje coincide con la búsqueda.",
    French: "Aucun voyage ne correspond à votre recherche.", German: "Keine Reise entspricht deiner Suche.",
    Italian: "Nessun viaggio corrisponde alla ricerca.", Portuguese: "Nenhuma viagem corresponde à pesquisa.",
    Japanese: "検索に一致する旅行はありません。", Mandarin: "没有符合搜索条件的旅行。",
  },
  loadError: {
    English: "Your trips couldn't be loaded. Check your connection and try again.",
    Spanish: "No se han podido cargar tus viajes. Comprueba la conexión e inténtalo de nuevo.",
    French: "Impossible de charger vos voyages. Vérifiez votre connexion et réessayez.",
    German: "Deine Reisen konnten nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.",
    Italian: "Impossibile caricare i viaggi. Controlla la connessione e riprova.",
    Portuguese: "Não foi possível carregar as viagens. Verifique a ligação e tente novamente.",
    Japanese: "旅行を読み込めませんでした。接続を確認して、もう一度お試しください。",
    Mandarin: "无法加载旅行。请检查网络连接后重试。",
  },
  retry: {
    English: "Try again", Spanish: "Volver a intentar", French: "Réessayer",
    German: "Erneut versuchen", Italian: "Riprova", Portuguese: "Tentar novamente",
    Japanese: "再試行", Mandarin: "重试",
  },
};

export default function Trips() {
  const { t, language } = useI18n();
  const [tab, setTab] = useState("upcoming");
  const [search, setSearch] = useState("");
  const {
    data: trips = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => base44.entities.Trip.list("-start_date", 100),
  });

  const upcoming = trips.filter((t) => ["upcoming", "ongoing", "planning"].includes(tripStatus(t))).sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
  const past = trips.filter((t) => tripStatus(t) === "completed").sort((a, b) => new Date(b.start_date) - new Date(a.start_date));
  const list = (tab === "upcoming" ? upcoming : past).filter((trip) => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return true;
    return [trip.name, trip.destination, trip.status]
      .some((value) => String(value || "").toLocaleLowerCase().includes(query));
  });
  const message = (key) => localizedMessages[key][language] || localizedMessages[key].English;

  return (
    <div className="space-y-8 pt-2">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-medium">{t("trips.myTrips")}</h1>
        <p className="text-muted-foreground mt-2">{t("trips.allJourneys")}</p>
      </div>

      <div className="relative max-w-xl">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("common.search") + "…"}
          aria-label={t("common.search")}
          className="w-full h-12 pl-11 pr-11 rounded-2xl bg-card border border-border text-sm outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary transition"
        />
        {search && <button type="button" onClick={() => setSearch("")} aria-label={language === "Spanish" ? "Borrar búsqueda" : "Clear search"} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-secondary/60"><X className="w-4 h-4 text-muted-foreground" /></button>}
      </div>

      <div className="inline-flex p-1 rounded-full bg-secondary/40 border border-border">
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
        <div role="alert" className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card px-6 py-12 text-center">
          <p className="max-w-md text-sm text-muted-foreground">{message("loadError")}</p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            {message("retry")}
          </button>
        </div>
      ) : list.length === 0 && search.trim() ? (
        <p role="status" className="py-12 text-center text-sm text-muted-foreground">{message("noMatches")}</p>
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
          {list.map((t) => <TripCard key={t.id} trip={t} />)}
        </div>
      )}
    </div>
  );
}
