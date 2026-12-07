import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { Search, UserPlus, Check, X, Users, Share2, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

export default function FriendsPanel({ trips = [], displayName, avatarUrl }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const [term, setTerm] = useState("");
  const [results, setResults] = useState([]);
  const [requests, setRequests] = useState([]);
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [sendingId, setSendingId] = useState("");
  const [selectedFriend, setSelectedFriend] = useState("");
  const [selectedTrip, setSelectedTrip] = useState("");
  const [sharing, setSharing] = useState(false);

  const refresh = async () => {
    if (!supabase || !user?.id) return;
    setLoading(true);
    try {
      const [requestResult, friendResult] = await Promise.all([
        supabase.rpc("elsewhere_list_friend_requests"),
        supabase.rpc("elsewhere_list_friends"),
      ]);
      if (requestResult.error) throw requestResult.error;
      if (friendResult.error) throw friendResult.error;
      setRequests(requestResult.data || []);
      setFriends(friendResult.data || []);
    } catch (error) {
      toast({ title: t("friends.loadFailed"), description: error.message || t("friends.supabaseCheck"), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!supabase || !user?.id) return;
    if (displayName) {
      supabase.from("profiles").update({ full_name: displayName, avatar_url: avatarUrl || null }).eq("id", user.id).then(() => {});
    }
    refresh();
  }, [user?.id, displayName, avatarUrl]);

  const searchUsers = async (e) => {
    e.preventDefault();
    if (term.trim().length < 2) {
      setResults([]);
      return;
    }
    if (!supabase) return;
    setSearching(true);
    try {
      const { data, error } = await supabase.rpc("elsewhere_search_users", { search_term: term.trim() });
      if (error) throw error;
      setResults(data || []);
      if (!(data || []).length) toast({ title: t("friends.noUsersFound"), description: t("friends.noUsersFoundDesc") });
    } catch (error) {
      toast({ title: t("friends.searchFailed"), description: error.message || t("friends.searchMigration"), variant: "destructive" });
    } finally {
      setSearching(false);
    }
  };

  const sendRequest = async (person) => {
    if (!supabase) return;
    setSendingId(person.id);
    try {
      const { error } = await supabase.from("friend_requests").insert({ sender_id: user.id, recipient_id: person.id });
      if (error) throw error;
      setResults((old) => old.filter((p) => p.id !== person.id));
      toast({ title: t("friends.requestSent"), description: t("friends.requestSentDesc", { name: person.full_name }) });
      await refresh();
    } catch (error) {
      toast({ title: t("friends.requestFailed"), description: /duplicate|unique/i.test(error.message || "") ? t("friends.requestExists") : error.message, variant: "destructive" });
    } finally {
      setSendingId("");
    }
  };

  const respond = async (request, status) => {
    try {
      const { error } = await supabase.from("friend_requests").update({ status, updated_at: new Date().toISOString() }).eq("id", request.id).eq("status", "pending");
      if (error) throw error;
      toast({ title: status === "accepted" ? t("friends.nowFriends") : t("friends.requestDeclined") });
      await refresh();
    } catch (error) {
      toast({ title: t("friends.updateRequestFailed"), description: error.message, variant: "destructive" });
    }
  };

  const shareTrip = async (e) => {
    e.preventDefault();
    if (!selectedFriend || !selectedTrip) return;
    const trip = trips.find((item) => String(item.id) === selectedTrip);
    if (!trip) return;
    setSharing(true);
    try {
      const snapshot = {
        source_trip_id: String(trip.id),
        name: trip.name || trip.title || trip.destination || t("community.tripFallback"),
        destination: trip.destination || trip.name || t("friends.destinationUnspecified"),
        start_date: trip.start_date || trip.startDate || null,
        end_date: trip.end_date || trip.endDate || null,
        cover_image: trip.cover_image || trip.image || trip.image_url || null,
        overview: trip.overview || trip.description || null,
        status: trip.status || null,
      };
      const { error } = await supabase.from("shared_trips").insert({ owner_id: user.id, friend_id: selectedFriend, trip_snapshot: snapshot });
      if (error) throw error;
      toast({ title: t("friends.tripShared"), description: t("friends.tripSharedDesc") });
      setSelectedTrip("");
    } catch (error) {
      toast({ title: t("friends.shareTripFailed"), description: /duplicate|unique/i.test(error.message || "") ? t("friends.tripAlreadyShared") : error.message, variant: "destructive" });
    } finally {
      setSharing(false);
    }
  };

  if (!supabase) {
    return <p className="rounded-2xl border border-border p-4 text-sm text-muted-foreground">{t("friends.sessionRequired")}</p>;
  }

  return (
    <div className="space-y-5">
      <form onSubmit={searchUsers} className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input value={term} onChange={(e) => setTerm(e.target.value)} minLength={2} placeholder={t("friends.searchPlaceholder")} className="h-11 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring" />
        </div>
        <button disabled={searching || term.trim().length < 2} className="rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">{searching ? <Loader2 className="h-4 w-4 animate-spin" /> : t("common.search")}</button>
      </form>

      {results.length > 0 && <div className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("friends.results")}</p>
        {results.map((person) => <div key={person.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
          {person.avatar_url ? <img src={person.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="h-10 w-10 rounded-full bg-secondary flex items-center justify-center"><Users className="h-4 w-4" /></div>}
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{person.full_name}</span>
          <button onClick={() => sendRequest(person)} disabled={Boolean(sendingId)} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-2 text-xs hover:bg-secondary/40 disabled:opacity-50"><UserPlus className="h-3.5 w-3.5" />{sendingId === person.id ? t("friends.sending") : t("friends.add")}</button>
        </div>)}
      </div>}

      {requests.some((r) => r.status === "pending" && r.direction === "incoming") && <div className="space-y-2">
        <h3 className="text-sm font-medium">{t("friends.incomingRequests")}</h3>
        {requests.filter((r) => r.status === "pending" && r.direction === "incoming").map((request) => <div key={request.id} className="flex items-center gap-3 rounded-xl bg-secondary/20 p-3">
          <span className="min-w-0 flex-1 truncate text-sm">{request.full_name}</span>
          <button onClick={() => respond(request, "accepted")} aria-label={t("friends.acceptRequest")} className="rounded-full p-2 text-primary hover:bg-secondary"><Check className="h-4 w-4" /></button>
          <button onClick={() => respond(request, "declined")} aria-label={t("friends.rejectRequest")} className="rounded-full p-2 text-muted-foreground hover:bg-secondary"><X className="h-4 w-4" /></button>
        </div>)}
      </div>}

      <div className="space-y-2">
        <h3 className="text-sm font-medium">{t("friends.yourFriends")} ({friends.length})</h3>
        {loading ? <p className="text-sm text-muted-foreground">{t("common.loading")}…</p> : friends.length === 0 ? <p className="rounded-xl bg-secondary/20 p-3 text-sm text-muted-foreground">{t("friends.noFriends")}</p> : friends.map((friend) => <div key={friend.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
          {friend.avatar_url ? <img src={friend.avatar_url} alt="" className="h-9 w-9 rounded-full object-cover" /> : <div className="h-9 w-9 rounded-full bg-secondary flex items-center justify-center"><Users className="h-4 w-4" /></div>}
          <span className="min-w-0 flex-1 truncate text-sm">{friend.full_name}</span>
          <span className="text-xs text-muted-foreground">{t("community.friends").replace(/s$/, "")}</span>
        </div>)}
      </div>

      {friends.length > 0 && trips.length > 0 && <form onSubmit={shareTrip} className="space-y-3 rounded-2xl border border-border p-4">
        <div className="flex items-center gap-2"><Share2 className="h-4 w-4 text-primary" /><h3 className="text-sm font-medium">{t("friends.shareTrip")}</h3></div>
        <p className="text-xs text-muted-foreground">{t("friends.shareTripPrivacy")}</p>
        <select value={selectedFriend} onChange={(e) => setSelectedFriend(e.target.value)} required className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm">
          <option value="">{t("friends.chooseFriend")}</option>
          {friends.map((friend) => <option key={friend.id} value={friend.id}>{friend.full_name}</option>)}
        </select>
        <select value={selectedTrip} onChange={(e) => setSelectedTrip(e.target.value)} required className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm">
          <option value="">{t("friends.chooseTrip")}</option>
          {trips.map((trip) => <option key={trip.id} value={String(trip.id)}>{trip.name || trip.destination || t("friends.unnamedTrip")}{trip.destination ? ` · ${trip.destination}` : ""}</option>)}
        </select>
        <button type="submit" disabled={sharing || !selectedFriend || !selectedTrip} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">{sharing ? t("friends.sharing") : t("friends.shareSummary")}</button>
      </form>}
    </div>
  );
}
