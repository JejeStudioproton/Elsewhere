import { Link, useOutletContext } from "react-router-dom";
import { ArrowLeft, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import FriendsPanel from "@/components/FriendsPanel";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";

export default function FriendsPage() {
  const { preference } = useOutletContext();
  const { user } = useAuth();
  const { t } = useI18n();
  const { data: trips = [], isLoading } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => base44.entities.Trip.list("-start_date", 100),
  });
  if (!preference || isLoading) return <Loader label={t("profile.loadingProfile")} />;
  return <main className="mx-auto max-w-3xl space-y-6 pb-8 pt-2">
    <Link to="/profile" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Volver a Perfil</Link>
    <header className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary/50"><Users className="h-6 w-6" /></div><div><h1 className="font-display text-3xl font-medium">Amigos</h1><p className="mt-1 text-sm text-muted-foreground">Encuentra personas y comparte resúmenes de tus viajes.</p></div></div>
    </header>
    <section className="rounded-3xl border border-border bg-card p-4 sm:p-6"><FriendsPanel trips={trips} displayName={preference?.name} avatarUrl={preference?.photo} /></section>
  </main>;
}
