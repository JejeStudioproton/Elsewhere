import { useState, useEffect } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import ChipSelect from "@/components/ui/ChipSelect";
import Segmented from "@/components/ui/Segmented";
import SearchAutocomplete from "@/components/search/SearchAutocomplete";
import { INTERESTS, PACES, BUDGETS, CURRENCIES, FOOD_PREFS, ACCOMMODATION_TYPES, img, travelLabel } from "@/lib/constants";
import { bulkCreateTripDays } from "@/lib/tripWrites";
import { resolvePlaceImage } from "@/lib/placeImages";
import { Check, ArrowRight, ArrowLeft, Plus, Minus, Sparkles, MapPin } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";

// Plan a trip — trip-specific questions only.
// Account/profile info (name, general interests, language, currency) is
// collected during onboarding and shown in Profile. Here we pre-fill trip
// style from the user's saved preferences and let them override per-trip.
const STEPS = ["whereWhen", "whosGoing", "budget", "style", "review"];

export default function Plan() {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { preference: pref } = useOutletContext();
  const { user } = useAuth();
  const [friends, setFriends] = useState([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState([]);
  const [step, setStep] = useState(0);
  const [quickMode, setQuickMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [destImage, setDestImage] = useState("");
  const [tutorialDemo, setTutorialDemo] = useState(false);
  const [tutorialDestinationQuery, setTutorialDestinationQuery] = useState("");

  // Pre-fill trip style from saved preferences — not asking again, just
  // letting the user override for this specific trip.
  const [form, setForm] = useState({
    name: "", destination: "",
    destination_type: "", destination_country: "",
    destination_lat: null, destination_lng: null,
    destination_bbox: null, destination_place_id: "",
    start_date: "", end_date: "",
    adults: 2, children: 0, children_ages: [],
    travelers: [{ name: "", pays: true }, { name: "", pays: true }],
    transport_to_destination: "", local_transport: "", already_planned: "",
    total_budget: 0,
    currency: pref?.currency || "EUR",
    budget: pref?.budget || "",
    interests: pref?.interests || [],
    pace: pref?.pace || "",
    accommodation_preference: pref?.accommodation_preference || "any",
    food_preferences: pref?.food_preferences || [],
    must_see_places: [],
    special_requirements: "",
    cover_image: "",
  });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    const total = Math.min(20, Math.max(1, (Number(form.adults) || 0) + (Number(form.children) || 0)));
    setForm((current) => {
      const currentTravelers = Array.isArray(current.travelers) ? current.travelers : [];
      if (currentTravelers.length === total) return current;
      return { ...current, travelers: Array.from({ length: total }, (_, i) => currentTravelers[i] || { name: "", pays: true }) };
    });
  }, [form.adults, form.children]);

  useEffect(() => {
    let active = true;
    if (!supabase || !user?.id) return undefined;
    setFriendsLoading(true);
    supabase.rpc("elsewhere_list_friends").then(({ data, error }) => {
      if (!active) return;
      if (!error) setFriends(data || []);
    }).finally(() => { if (active) setFriendsLoading(false); });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    const resetDemo = () => {
      setTutorialDemo(false);
      setTutorialDestinationQuery("");
      setStep(0);
      setQuickMode(false);
      setSelectedFriendIds([]);
      setDestImage("");
      setForm({
        name: "", destination: "", destination_type: "", destination_country: "",
        destination_lat: null, destination_lng: null, destination_bbox: null, destination_place_id: "",
        start_date: "", end_date: "", adults: 2, children: 0, children_ages: [],
        travelers: [{ name: "", pays: true }, { name: "", pays: true }],
        transport_to_destination: "", local_transport: "", already_planned: "", total_budget: 0,
        currency: pref?.currency || "EUR", budget: pref?.budget || "",
        interests: pref?.interests || [], pace: pref?.pace || "",
        accommodation_preference: pref?.accommodation_preference || "any",
        food_preferences: pref?.food_preferences || [], must_see_places: [],
        special_requirements: "", cover_image: "",
      });
    };
    const handleTutorialStep = (event) => {
      const key = event.detail?.key;
      if (!["planIntro", "planDestination", "planDates", "planTravellers", "planBudget", "planPreferences", "planReview"].includes(key)) return;
      setTutorialDemo(true);
      const destinationStep = ["planIntro", "planDestination", "planDates"].includes(key);
      setTutorialDestinationQuery(destinationStep ? "Barcelona" : "");
      const example = {
        name: "Escapada a Barcelona",
        destination: "Barcelona",
        destination_type: "city",
        destination_country: "España",
        destination_lat: 41.3874,
        destination_lng: 2.1686,
        destination_bbox: null,
        destination_place_id: "tutorial-example-barcelona",
        start_date: "2027-05-10",
        end_date: "2027-05-14",
        adults: 2,
        children: 1,
        children_ages: [10],
        travelers: [{ name: "Alex", pays: true }, { name: "Sam", pays: true }, { name: "Jamie", pays: false }],
        transport_to_destination: "plane",
        local_transport: "public_transport",
        already_planned: "Vuelo de ejemplo · visita a la Sagrada Familia · paseo por el Park Güell",
        total_budget: 1200,
        currency: "EUR",
        budget: BUDGETS.find((value) => value.value === "moderate")?.value || "moderate",
        interests: INTERESTS.slice(0, 2),
        pace: PACES.find((value) => value.value === "balanced")?.value || "balanced",
        accommodation_preference: ACCOMMODATION_TYPES.find((value) => value.value === "hotel")?.value || "hotel",
        food_preferences: FOOD_PREFS.slice(0, 1),
        must_see_places: ["Sagrada Familia", "Park Güell"],
        special_requirements: "Ejemplo: alojamiento cerca del transporte público.",
        cover_image: "",
      };
      setForm((current) => ({ ...current, ...example }));
      setStep(key === "planTravellers" ? 1 : key === "planBudget" ? 2 : key === "planPreferences" ? 3 : key === "planReview" ? 4 : 0);
      setError("");
    };
    window.addEventListener("elsewhere:tutorial-step", handleTutorialStep);
    window.addEventListener("elsewhere:tutorial-reset", resetDemo);
    return () => {
      window.removeEventListener("elsewhere:tutorial-step", handleTutorialStep);
      window.removeEventListener("elsewhere:tutorial-reset", resetDemo);
    };
  }, [pref]);

  // When a destination is selected from search, store the FULL geographic
  // metadata — not just a string. This is what ensures the itinerary
  // generator knows the exact scope (Paris the city ≠ France the country).
  const selectDestination = (r) => {
    const isIsland = ["island", "archipelago", "islet"].includes(String(r.type || "").toLowerCase());
    const destName = isIsland ? r.name : (r.destination || r.name);
    set("destination", destName);
    set("destination_type", r.type || "");
    set("destination_country", r.country || "");
    set("destination_lat", r.latitude ?? r.lat ?? null);
    set("destination_lng", r.longitude ?? r.lng ?? null);
    set("destination_bbox", r.bbox || null);
    set("destination_place_id", r.place_id || r.id || "");
    // Resolve a real destination image via Wikipedia
    if (!r.image) {
      resolvePlaceImage(destName, r.country || "").then((res) => {
        if (res?.image) setDestImage(res.image);
      });
    } else {
      setDestImage(r.image);
    }
  };

  const validateStep = () => {
    setError("");
    if (step === 0) {
      if (!form.name.trim()) return setError(t("plan.errorName"));
      if (form.name.trim().length > 80) return setError(t("plan.errorNameLength"));
      if (!form.destination.trim()) return setError(t("plan.errorDestination"));
      if (!form.start_date || !form.end_date) return setError(t("plan.errorDates"));
      if (new Date(form.end_date) < new Date(form.start_date)) return setError(t("plan.errorEndDate"));
    }
    if (step === 1) {
      const total = (form.adults || 0) + (form.children || 0);
      if (form.adults < 1 || total > 20) return setError(t("plan.errorTravelers"));
    }
    if (step === 2) {
      if (quickMode && !(Number(form.total_budget) > 0)) return setError(language === "Spanish" ? "Indica un presupuesto para continuar en modo rápido." : "Enter a budget to continue in quick mode.");
      if (form.total_budget && (!Number.isFinite(form.total_budget) || form.total_budget < 0))
        return setError(t("plan.errorBudget"));
    }
    return true;
  };

  const next = () => { if (validateStep() !== true) return; if (quickMode && step === 2) return setStep(4); setStep((s) => Math.min(s + 1, STEPS.length - 1)); };
  const back = () => { if (quickMode && step === 4) return setStep(2); if (quickMode && step === 2) return setStep(1); setStep((s) => Math.max(s - 1, 0)); };

  const adjustTraveler = (key, delta) => {
    set(key, Math.max(key === "adults" ? 1 : 0, (form[key] || 0) + delta));
  };

  const setChildAge = (idx, age) => {
    const ages = [...form.children_ages];
    ages[idx] = age;
    set("children_ages", ages);
  };

  const createTrip = async () => {
    if (saving) return;
    if (validateStep() !== true && step === 0) return;
    setSaving(true); setError("");
    try {
      const cover = form.cover_image || destImage || img(form.destination, 1400, 800);
      const trip = await base44.entities.Trip.create({
        ...form,
        travelers: (form.travelers || []).map((person, index) => ({ name: person.name.trim(), pays: Boolean(person.pays), type: index < form.adults ? "adult" : "child" })),
        invited_friend_ids: selectedFriendIds,
        cover_image: cover,
        status: "planning",
      });
      const days = [];
      // Treat calendar dates as UTC date-only values. Local setDate() can
      // drift around daylight-saving transitions and create a wrong trip day.
      const [startYear, startMonth, startDay] = form.start_date.split("-").map(Number);
      const [endYear, endMonth, endDay] = form.end_date.split("-").map(Number);
      const start = new Date(Date.UTC(startYear, startMonth - 1, startDay));
      const end = new Date(Date.UTC(endYear, endMonth - 1, endDay));
      let d = new Date(start);
      let n = 1;
      while (d <= end) {
        days.push({ trip_id: trip.id, date: d.toISOString().slice(0, 10), day_number: n, title: `Day ${n}` });
        d.setUTCDate(d.getUTCDate() + 1);
        n++;
      }
      if (days.length) await bulkCreateTripDays(days);
      if (selectedFriendIds.length && supabase && user?.id) {
        const snapshot = {
          source_trip_id: String(trip.id), name: form.name, destination: form.destination,
          start_date: form.start_date, end_date: form.end_date, cover_image: cover,
          overview: form.already_planned || null, status: "planning",
        };
        const shares = await Promise.allSettled(selectedFriendIds.map((friendId) =>
          supabase.from("shared_trips").insert({ owner_id: user.id, friend_id: friendId, trip_snapshot: snapshot })
        ));
        if (shares.some((result) => result.status === "rejected" || result.value?.error)) console.warn("Some trip shares could not be sent.");
      }
      qc.invalidateQueries({ queryKey: ["my-trips"] });
      navigate(`/trip/${trip.id}`);
    } catch (err) {
      setError(err.message || t("plan.errorCreate"));
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto pt-2 pb-4">
      {tutorialDemo && <div className="mb-4 rounded-xl border border-primary/20 bg-primary/[0.05] px-4 py-3 text-sm text-muted-foreground" role="status">{language === "Spanish" ? "Ejemplo del tutorial: estos datos son ficticios y se borrarán al terminar la guía. No se creará ningún viaje." : "Tutorial example: these details are sample data and will be cleared when the guide ends. No trip will be created."}</div>}
      <div className="text-center mb-8">
        <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{t("nav.plan")}</p>
        <h1 data-tour="plan-title" className="font-display text-3xl md:text-4xl font-medium mt-2">{t("plan.title")}</h1>
        <p className="text-muted-foreground mt-2">{t("plan.subtitle")}</p>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/15 bg-primary/[0.035] p-4">
        <div className="min-w-0">
          <p className="text-sm font-medium">{quickMode ? (language === "Spanish" ? "Modo rápido activado" : "Quick mode enabled") : (language === "Spanish" ? "¿Quieres crear el viaje más rápido?" : "Want to create your trip faster?")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{quickMode ? (language === "Spanish" ? "Destino, fechas, viajeros y presupuesto. Los demás detalles se pueden configurar después." : "Destination, dates, travellers and budget. Other details can be configured later.") : (language === "Spanish" ? "Omite los pasos opcionales y configura los detalles después." : "Skip optional steps and configure details later.")}</p>
        </div>
        <Button type="button" variant={quickMode ? "secondary" : "outline"} onClick={() => { setQuickMode((value) => !value); setStep(0); setError(""); }} className="shrink-0">{quickMode ? (language === "Spanish" ? "Modo completo" : "Full setup") : (language === "Spanish" ? "Crear rápido" : "Quick setup")}</Button>
      </div>
      {/* Stepper */}
      <div data-tour="plan-stepper" className="mb-8 flex items-center justify-center gap-1.5 overflow-x-auto scrollbar-hide" aria-label={language === "Spanish" ? "Progreso de creación del viaje" : "Trip setup progress"}>
        {STEPS.map((s, i) => ({ s, i })).filter(({ i }) => !quickMode || [0, 1, 2, 4].includes(i)).map(({ s, i }, visibleIndex, visibleSteps) => (
          <div key={s} className="flex shrink-0 items-center gap-1.5">
            <span className={"flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium " + (i <= step ? "bg-primary text-primary-foreground" : "bg-secondary/50 text-muted-foreground")}>
              {i < step ? <Check className="h-3.5 w-3.5" /> : visibleIndex + 1}
            </span>
            <span className={"hidden text-sm sm:block " + (i === step ? "font-medium text-foreground" : "text-muted-foreground")}>{t("plan.steps." + s)}</span>
            {visibleIndex < visibleSteps.length - 1 && <span className="h-px w-4 bg-border sm:w-6" />}
          </div>
        ))}
      </div>

      <div className="rounded-3xl bg-card border border-border p-6 md:p-8 shadow-sm">
        {step === 0 && (
          <div className="space-y-5">
            <div className="space-y-2">
              <Label>{t("plan.tripName")}</Label>
              <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={t("plan.namePlaceholder")} className="h-12" />
            </div>
            <div className="space-y-2">
              <Label>{t("plan.destination")}</Label>
              <SearchAutocomplete
                dataTour="plan-destination"
                placeholder={t("plan.destinationPlaceholder")}
                onSelect={selectDestination}
              />
              {form.destination && (
                <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-secondary/20 border border-border">
                  <MapPin className="w-4 h-4 text-primary shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{form.destination}</p>
                    {form.destination_type && (
                      <p className="text-xs text-muted-foreground capitalize">
                        {form.destination_type}{form.destination_country ? ` · ${form.destination_country}` : ""}
                      </p>
                    )}
                  </div>
                  <button onClick={() => {
                    set("destination", ""); set("destination_type", ""); set("destination_country", "");
                    set("destination_lat", null); set("destination_lng", null); set("destination_bbox", null); set("destination_place_id", ""); setDestImage("");
                  }} className="text-xs text-muted-foreground hover:text-foreground">{t("plan.change")}</button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>{t("plan.startDate")}</Label><Input type="date" value={form.start_date} onChange={(e) => { const nextStart = e.target.value; set("start_date", nextStart); if (form.end_date && nextStart && form.end_date < nextStart) set("end_date", nextStart); }} className="h-12" /></div>
              <div className="space-y-2"><Label>{t("plan.endDate")}</Label><Input type="date" min={form.start_date || undefined} value={form.end_date} onChange={(e) => set("end_date", e.target.value)} className="h-12" /></div>
            </div>
            <div className="space-y-2">
              <Label>{language === "Spanish" ? "¿Cómo llegaréis al destino?" : "How will you get to the destination?"}</Label>
              <select value={form.transport_to_destination} onChange={(e) => set("transport_to_destination", e.target.value)} className="h-12 w-full rounded-xl border border-input bg-card px-3 text-sm">
                <option value="">{language === "Spanish" ? "Aún no lo sabemos" : "Not decided yet"}</option>
                {(language === "Spanish" ? [["plane","Avión"],["train","Tren"],["car","Coche"],["bus","Autobús"],["ferry","Barco o ferry"],["other","Otro medio"]] : [["plane","Plane"],["train","Train"],["car","Car"],["bus","Bus"],["ferry","Boat or ferry"],["other","Other"]]).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label>{language === "Spanish" ? "¿Cómo os moveréis durante el viaje?" : "How will you get around during the trip?"}</Label>
              <select value={form.local_transport} onChange={(e) => set("local_transport", e.target.value)} className="h-12 w-full rounded-xl border border-input bg-card px-3 text-sm">
                <option value="">{language === "Spanish" ? "Aún no lo sabemos" : "Not decided yet"}</option>
                {(language === "Spanish" ? [["walk","A pie"],["public_transport","Transporte público"],["rental_car","Coche de alquiler"],["taxi","Taxi o VTC"],["bike","Bicicleta"],["mixed","Combinación de varios medios"]] : [["walk","Walking"],["public_transport","Public transport"],["rental_car","Rental car"],["taxi","Taxi or rideshare"],["bike","Bicycle"],["mixed","A mix of options"]]).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/20">
              <div>
                <p className="font-medium">{t("plan.adults")}</p>
                <p className="text-sm text-muted-foreground">{t("plan.adultsDesc")}</p>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => adjustTraveler("adults", -1)} className="w-9 h-9 rounded-full border border-border flex items-center justify-center hover:bg-secondary/50"><Minus className="w-4 h-4" /></button>
                <span className="w-8 text-center font-medium">{form.adults}</span>
                <button onClick={() => adjustTraveler("adults", 1)} className="w-9 h-9 rounded-full border border-border flex items-center justify-center hover:bg-secondary/50"><Plus className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/20">
                <div>
                  <p className="font-medium">{t("plan.children")}</p>
                  <p className="text-sm text-muted-foreground">{t("plan.childrenDesc")}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={() => { adjustTraveler("children", -1); set("children_ages", form.children_ages.slice(0, Math.max(0, form.children - 1))); }} className="w-9 h-9 rounded-full border border-border flex items-center justify-center hover:bg-secondary/50"><Minus className="w-4 h-4" /></button>
                  <span className="w-8 text-center font-medium">{form.children}</span>
                  <button onClick={() => adjustTraveler("children", 1)} className="w-9 h-9 rounded-full border border-border flex items-center justify-center hover:bg-secondary/50"><Plus className="w-4 h-4" /></button>
                </div>
              </div>
              {form.children > 0 && (
                <div className="space-y-2 pl-2">
                  <p className="text-sm text-muted-foreground">{t("plan.childrenAges")}</p>
                  {Array.from({ length: form.children }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <span className="text-sm w-20">{t("plan.childAge")} {i + 1}</span>
                      <Input type="number" min="0" max="17" value={form.children_ages[i] || ""} onChange={(e) => setChildAge(i, Number(e.target.value))} placeholder={t("plan.age")} className="h-10 w-24" />
                    </div>
                  ))}
                </div>
              )}
            </div>
            <section className="space-y-3 border-t border-border pt-5">
              <div><h3 className="font-medium">{language === "Spanish" ? "¿Quiénes viajarán?" : "Who is travelling?"}</h3><p className="text-sm text-muted-foreground mt-1">{language === "Spanish" ? "Añade los nombres y marca quién contribuirá a pagar el viaje." : "Add names and mark who will contribute to the trip costs."}</p></div>
              {(form.travelers || []).map((person, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border p-3">
                  <div className="space-y-1"><Label>{(language === "Spanish" ? "Viajero " : "Traveller ") + (index + 1)}</Label><Input value={person.name} onChange={(e) => set("travelers", form.travelers.map((p, i) => i === index ? { ...p, name: e.target.value } : p))} placeholder={language === "Spanish" ? "Nombre" : "Name"} className="h-10" /></div>
                  <label className="flex max-w-28 items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={Boolean(person.pays)} onChange={(e) => set("travelers", form.travelers.map((p, i) => i === index ? { ...p, pays: e.target.checked } : p))} className="h-4 w-4 accent-primary" />{language === "Spanish" ? "Contribuye al pago" : "Pays toward costs"}</label>
                </div>
              ))}
            </section>
            <section className="space-y-3 border-t border-border pt-5">
              <div><h3 className="font-medium">{language === "Spanish" ? "Invitar amigos de Elsewhere" : "Invite Elsewhere friends"}</h3><p className="text-sm text-muted-foreground mt-1">{language === "Spanish" ? "Selecciona amigos para compartir los detalles del viaje con ellos." : "Select friends to share the trip details with."}</p></div>
              {!user ? <p className="text-sm text-muted-foreground">{language === "Spanish" ? "Inicia sesión para añadir amigos." : "Sign in to add friends."}</p> : friendsLoading ? <p className="text-sm text-muted-foreground">{language === "Spanish" ? "Cargando amigos…" : "Loading friends…"}</p> : friends.length === 0 ? <p className="text-sm text-muted-foreground">{language === "Spanish" ? "Todavía no tienes amigos añadidos. Puedes encontrarlos en la sección Amigos." : "You have no friends yet. Find people in the Friends section."}</p> : <div className="space-y-2">{friends.map((friend) => { const friendId = friend.id || friend.friend_id || friend.user_id; return <label key={friendId} className="flex items-center gap-3 rounded-xl border border-border p-3"><input type="checkbox" checked={selectedFriendIds.includes(friendId)} onChange={(e) => setSelectedFriendIds((old) => e.target.checked ? [...old, friendId] : old.filter((id) => id !== friendId))} className="h-4 w-4 accent-primary" /><span className="text-sm">{friend.full_name || friend.name || friend.username || (language === "Spanish" ? "Amigo" : "Friend")}</span></label>; })}</div>}
            </section>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div className="space-y-2">
              <Label>{t("plan.budgetLevel")}</Label>
              <Segmented options={BUDGETS.map((option) => ({ ...option, label: travelLabel(option.label, language) }))} value={form.budget} onChange={(v) => set("budget", v)} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("plan.totalBudget")} <span className="text-muted-foreground font-normal">({t("plan.optional")})</span></Label>
                <Input
                  type="number"
                  min="0"
                  value={form.total_budget || ""}
                  onChange={(e) => set("total_budget", Number(e.target.value) || 0)}
                  placeholder="0"
                  className="h-12"
                />
              </div>
              <div className="space-y-2"><Label>{t("plan.currency")}</Label>
                <select value={form.currency} onChange={(e) => set("currency", e.target.value)} className="h-12 w-full rounded-xl border border-input bg-card px-3 text-sm">
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            {pref && (
              <p className="text-sm text-muted-foreground bg-secondary/20 rounded-xl p-3">
                {t("plan.prefilledNote")}
              </p>
            )}
            <div className="space-y-2"><Label>{t("plan.pace")}</Label><Segmented options={PACES.map((option) => ({ ...option, label: travelLabel(option.label, language), desc: travelLabel(option.desc, language) }))} value={form.pace} onChange={(v) => set("pace", v)} /></div>
            <div className="space-y-2"><Label>{t("plan.accommodation")}</Label><Segmented options={ACCOMMODATION_TYPES.map((option) => ({ ...option, label: travelLabel(option.label, language) }))} value={form.accommodation_preference} onChange={(v) => set("accommodation_preference", v)} columns={3} /></div>
            <div className="space-y-2"><Label>{t("plan.interestsForTrip")}</Label><ChipSelect options={INTERESTS} getLabel={(option) => travelLabel(option, language)} value={form.interests} onChange={(v) => set("interests", v)} multi /></div>
            <div className="space-y-2"><Label>{t("plan.foodPrefs")}</Label><ChipSelect options={FOOD_PREFS} getLabel={(option) => travelLabel(option, language)} value={form.food_preferences} onChange={(v) => set("food_preferences", v)} multi /></div>
            <div className="space-y-2"><Label>{t("plan.mustSee")} <span className="text-muted-foreground font-normal">({t("plan.optional")})</span></Label>
              <Input value={form.must_see_places.join(", ")} onChange={(e) => set("must_see_places", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))} placeholder={t("plan.mustSeePlaceholder")} className="h-12" />
            </div>
            <div className="space-y-2"><Label>{language === "Spanish" ? "¿Ya tenéis algo organizado?" : "Have you already planned anything?"} <span className="text-muted-foreground font-normal">({t("plan.optional")})</span></Label>
              <Textarea value={form.already_planned} onChange={(e) => set("already_planned", e.target.value)} rows={3} placeholder={language === "Spanish" ? "Reservas, vuelos, entradas, visitas o actividades con fecha…" : "Bookings, flights, tickets, visits or dated activities…"} />
            </div>
            <div className="space-y-2"><Label>{t("plan.specialReq")} <span className="text-muted-foreground font-normal">({t("plan.optional")})</span></Label>
              <Textarea value={form.special_requirements} onChange={(e) => set("special_requirements", e.target.value)} rows={2} placeholder={t("plan.specialReqPlaceholder")} />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="rounded-2xl overflow-hidden h-40 cover-img" style={{ backgroundImage: `url(${destImage || form.cover_image || img(form.destination || "trip", 1000, 600)})` }} />
            <h3 className="font-display text-2xl font-medium">{form.name || "Your trip"}</h3>
            <p className="text-muted-foreground">
              {form.destination}
              {form.destination_type && <span className="text-xs ml-2 capitalize">({form.destination_type})</span>}
              {" · "}{form.start_date} to {form.end_date}{" · "}{form.adults} adults{form.children > 0 ? `, ${form.children} children` : ""}
            </p>
            <div className="flex flex-wrap gap-2 text-sm">
              {form.budget && <span className="px-3 py-1 rounded-full bg-secondary/40 text-primary">{travelLabel(BUDGETS.find((option) => option.value === form.budget)?.label || form.budget, language)}</span>}
              {form.total_budget > 0 && <span className="px-3 py-1 rounded-full bg-secondary/40 text-primary">{form.total_budget} {form.currency}</span>}
              {form.pace && <span className="px-3 py-1 rounded-full bg-secondary/40 text-primary">{travelLabel(PACES.find((option) => option.value === form.pace)?.label || form.pace, language)}{language === "Spanish" ? " · ritmo" : " pace"}</span>}
              {form.accommodation_preference !== "any" && <span className="px-3 py-1 rounded-full bg-secondary/40 text-primary">{travelLabel(ACCOMMODATION_TYPES.find((option) => option.value === form.accommodation_preference)?.label || form.accommodation_preference, language)}</span>}
              {form.interests.slice(0, 3).map((i) => <span key={i} className="px-3 py-1 rounded-full bg-secondary/40 text-primary">{travelLabel(i, language)}</span>)}
            </div>
            <div className="rounded-2xl bg-primary/5 border border-primary/15 p-4 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium">{t("plan.ready")}</p>
                <p className="text-sm text-muted-foreground mt-1">{t("plan.readyDesc")}</p>
              </div>
            </div>
          </div>
        )}

        {error && <p className="text-sm text-destructive mt-4">{error}</p>}
      </div>

      <div className="flex items-center justify-between mt-6">
        <Button variant="ghost" onClick={back} disabled={step === 0 || saving}><ArrowLeft className="w-4 h-4 mr-1" /> {t("common.back")}</Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={next}>{t("common.continue")} <ArrowRight className="w-4 h-4 ml-1" /></Button>
        ) : (
          <Button onClick={createTrip} disabled={saving || tutorialDemo}>{tutorialDemo ? (language === "Spanish" ? "Ejemplo del tutorial" : "Tutorial example") : saving ? t("plan.creating") : t("plan.createTrip")}</Button>
        )}
      </div>
    </div>
  );
}