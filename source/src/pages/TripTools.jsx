import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, CalendarDays, Download, FileUp, Gauge, HardDriveDownload, Share2, Users, Wallet, WandSparkles } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

const offlineKey = (id) => `elsewhere:trip-offline:v1:${id}`;
function readOffline(id) { try { return JSON.parse(localStorage.getItem(offlineKey(id)) || "null") || {}; } catch { return {}; } }
const text = (spanish, english, isSpanish) => isSpanish ? spanish : english;
const esc = (value) => String(value ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));
const csvCell = (value) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
const dateOnly = (value) => String(value || "").slice(0, 10);

function downloadFile(filename, contents, type) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toIcsDate(day, time) {
  const date = String(day || "").replaceAll("-", "");
  const clock = String(time || "09:00").replace(":", "") + "00";
  return date.length === 8 ? date + "T" + clock : "";
}

export default function TripTools() {
  const { id } = useParams();
  const { language } = useI18n();
  const es = language === "Spanish";
  const qc = useQueryClient();
  const [pace, setPace] = useState("");
  const [message, setMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const [participants, setParticipants] = useState("");
  const [fontScale, setFontScale] = useState(100);

  const { data: trip, isLoading: tripLoading } = useQuery({ queryKey: ["trip", id], queryFn: () => base44.entities.Trip.get(id), initialData: () => readOffline(id).trip || undefined, staleTime: 60_000 });
  const { data: days = [] } = useQuery({ queryKey: ["trip-days", id], queryFn: () => base44.entities.TripDay.filter({ trip_id: id }, "day_number", 100), initialData: () => Array.isArray(readOffline(id).days) ? readOffline(id).days : undefined, staleTime: 60_000 });
  const { data: activities = [] } = useQuery({ queryKey: ["trip-activities", id], queryFn: () => base44.entities.Activity.filter({ trip_id: id }, "order", 500), initialData: () => Array.isArray(readOffline(id).activities) ? readOffline(id).activities : undefined, staleTime: 60_000 });
  const { data: expenses = [] } = useQuery({ queryKey: ["trip-expenses", id], queryFn: () => base44.entities.Expense.filter({ trip_id: id }, "-date", 500), initialData: () => Array.isArray(readOffline(id).expenses) ? readOffline(id).expenses : undefined, staleTime: 60_000 });

  const orderedDays = useMemo(() => [...days].sort((a, b) => Number(a.day_number) - Number(b.day_number)), [days]);
  const dayById = useMemo(() => new Map(orderedDays.map((day) => [day.id, day])), [orderedDays]);
  const orderedActivities = useMemo(() => [...activities].sort((a, b) => {
    const dayA = Number(dayById.get(a.trip_day_id)?.day_number || 0);
    const dayB = Number(dayById.get(b.trip_day_id)?.day_number || 0);
    return dayA - dayB || String(a.start_time || "").localeCompare(String(b.start_time || "")) || Number(a.order || 0) - Number(b.order || 0);
  }), [activities, dayById]);
  const currency = trip?.currency || "EUR";
  const spent = useMemo(() => expenses.reduce((sum, expense) => sum + ((expense.currency || currency) === currency ? Number(expense.amount) || 0 : 0), 0), [expenses, currency]);
  const budget = Math.max(0, Number(trip?.total_budget) || 0);
  const people = useMemo(() => participants.split(",").map((name) => name.trim()).filter(Boolean), [participants]);
  const perPerson = people.length ? spent / people.length : 0;

  const saveOffline = () => {
    try {
      const snapshot = { trip, days: orderedDays, activities: orderedActivities, expenses, savedAt: new Date().toISOString() };
      localStorage.setItem(offlineKey(id), JSON.stringify(snapshot));
      setMessage(text("Copia local guardada. El itinerario y los gastos estarán disponibles en este dispositivo.", "Local copy saved. Your itinerary and expenses are cached on this device.", es));
    } catch {
      setMessage(text("No hay espacio disponible para guardar la copia sin conexión.", "There is not enough browser storage to save an offline copy.", es));
    }
  };

  const exportCsv = () => {
    const rows = [
      ["day", "date", "activity", "start_time", "end_time", "place", "notes"],
      ...orderedActivities.map((activity) => {
        const day = dayById.get(activity.trip_day_id);
        return [day?.day_number || "", day?.date || "", activity.title, activity.start_time, activity.end_time, activity.place_name, activity.notes];
      }),
    ];
    downloadFile(`elsewhere-${(trip?.name || "trip").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`, "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n"), "text/csv;charset=utf-8");
    setMessage(text("Itinerario CSV exportado.", "Itinerary CSV exported.", es));
  };

  const exportIcs = () => {
    const events = orderedActivities.map((activity) => {
      const day = dayById.get(activity.trip_day_id);
      const start = toIcsDate(day?.date, activity.start_time);
      if (!start) return "";
      const end = toIcsDate(day?.date, activity.end_time || activity.start_time || "10:00");
      return [
        "BEGIN:VEVENT",
        `UID:elsewhere-${String(activity.id || activity.title).replace(/[^a-zA-Z0-9-]/g, "")}@elsewhere.app`,
        `DTSTART:${start}`,
        `DTEND:${end && end > start ? end : start}`,
        `SUMMARY:${String(activity.title || "Activity").replace(/[\\,;]/g, "\\$&")}`,
        activity.place_name ? `LOCATION:${String(activity.place_name).replace(/[\\,;]/g, "\\$&")}` : "",
        activity.notes ? `DESCRIPTION:${String(activity.notes).replace(/[\\n\\,;]/g, "\\$&")}` : "",
        "END:VEVENT",
      ].filter(Boolean).join("\r\n");
    }).filter(Boolean);
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Elsewhere//Travel Planner//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
    downloadFile("elsewhere-itinerario.ics", ics, "text/calendar;charset=utf-8");
    setMessage(text("Archivo de calendario exportado. Ábrelo para añadir el viaje a tu calendario.", "Calendar file exported. Open it to add the trip to your calendar.", es));
  };

  const exportPdf = async () => {
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF();
      let y = 18;
      pdf.setFontSize(19);
      pdf.text(trip?.name || (es ? "Mi viaje" : "My trip"), 14, y);
      y += 9;
      pdf.setFontSize(10);
      pdf.text(`${trip?.destination || ""} · ${dateOnly(trip?.start_date)} – ${dateOnly(trip?.end_date)}`, 14, y);
      y += 10;
      for (const day of orderedDays) {
        if (y > 270) { pdf.addPage(); y = 18; }
        pdf.setFontSize(13);
        pdf.text(`${es ? "Día" : "Day"} ${day.day_number} · ${dateOnly(day.date)}`, 14, y);
        y += 7;
        for (const activity of orderedActivities.filter((item) => item.trip_day_id === day.id)) {
          if (y > 278) { pdf.addPage(); y = 18; }
          pdf.setFontSize(10);
          const line = [activity.start_time, activity.title, activity.place_name].filter(Boolean).join(" — ");
          const lines = pdf.splitTextToSize(line, 180);
          pdf.text(lines, 18, y);
          y += lines.length * 5 + 2;
          if (activity.notes) {
            const notes = pdf.splitTextToSize(activity.notes, 175);
            pdf.setTextColor(95);
            pdf.text(notes, 22, y);
            pdf.setTextColor(0);
            y += notes.length * 4 + 2;
          }
        }
        y += 4;
      }
      pdf.save("elsewhere-itinerario.pdf");
      setMessage(text("PDF creado.", "PDF created.", es));
    } catch {
      setMessage(text("No se pudo crear el PDF. Prueba la exportación CSV.", "Could not create the PDF. Try the CSV export instead.", es));
    }
  };

  const savePace = async (value) => {
    setPace(value);
    setMessage("");
    try {
      await base44.entities.Trip.update(id, { pace: value });
      await qc.invalidateQueries({ queryKey: ["trip", id] });
      setMessage(text("Ritmo del viaje actualizado.", "Trip pace updated.", es));
    } catch (error) {
      setMessage(error?.message || text("No se pudo guardar el ritmo.", "Could not save the pace.", es));
    }
  };

  const moveActivity = async (activityId, dayId) => {
    try {
      await base44.entities.Activity.update(activityId, { trip_day_id: dayId });
      await qc.invalidateQueries({ queryKey: ["trip-activities", id] });
      setMessage(text("Actividad movida al nuevo día.", "Activity moved to the selected day.", es));
    } catch (error) {
      setMessage(error?.message || text("No se pudo mover la actividad.", "Could not move the activity.", es));
    }
  };

  const importCsv = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setMessage("");
    try {
      const raw = await file.text();
      const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
      if (lines.length < 2) throw new Error(text("El CSV no contiene actividades.", "The CSV contains no activities.", es));
      const parseRow = (line) => line.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)?.map((cell) => cell.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"')) || [];
      const header = parseRow(lines[0]).map((v) => v.trim().toLowerCase());
      const find = (row, keys) => { const index = header.findIndex((key) => keys.includes(key)); return index >= 0 ? (row[index] || "").trim() : ""; };
      const rows = lines.slice(1).map(parseRow);
      const payload = [];
      for (const row of rows) {
        const title = find(row, ["activity", "title", "actividad", "titulo", "título", "name", "nombre"]);
        const dayNumber = Number(find(row, ["day", "dia", "día", "day_number"])) || 1;
        const day = orderedDays.find((item) => Number(item.day_number) === dayNumber) || orderedDays[0];
        if (!title || !day) continue;
        payload.push({
          trip_id: id, trip_day_id: day.id, title,
          start_time: find(row, ["start_time", "start", "hora_inicio", "hora"]),
          end_time: find(row, ["end_time", "end", "hora_fin"]),
          place_name: find(row, ["place", "place_name", "lugar"]),
          notes: find(row, ["notes", "notes", "notas", "description", "descripcion", "descripción"]),
          order: orderedActivities.length + payload.length + 1,
        });
      }
      if (!payload.length) throw new Error(text("No se encontraron filas válidas. Incluye una columna activity/title y, opcionalmente, day.", "No valid rows found. Include an activity/title column and optionally day.", es));
      for (const activity of payload) await base44.entities.Activity.create(activity);
      await qc.invalidateQueries({ queryKey: ["trip-activities", id] });
      setMessage(text(`Se importaron ${payload.length} actividades.`, `${payload.length} activities imported.`, es));
    } catch (error) {
      setMessage(error?.message || text("No se pudo importar el CSV.", "Could not import the CSV.", es));
    } finally {
      setImporting(false);
      event.target.value = "";
    }
  };

  const shareTrip = async () => {
    const url = window.location.origin + window.location.pathname.replace(/\/trip\/[^/]+\/tools$/, `/trip/${id}`);
    try {
      if (navigator.share) await navigator.share({ title: trip?.name || "Elsewhere", text: trip?.destination || "", url });
      else { await navigator.clipboard.writeText(url); setMessage(text("Enlace copiado.", "Link copied.", es)); }
    } catch (error) {
      if (error?.name !== "AbortError") setMessage(text("No se pudo compartir el enlace desde este navegador.", "This browser could not share the link.", es));
    }
  };

  if (tripLoading) return <div className="py-16 text-center text-muted-foreground" role="status">{text("Cargando herramientas del viaje…", "Loading trip tools…", es)}</div>;
  if (!trip) return <div className="py-16 text-center">{text("No se encontró el viaje.", "Trip not found.", es)} <Link className="underline" to="/trips">{text("Volver a mis viajes", "Back to my trips", es)}</Link></div>;

  const section = "rounded-3xl border border-border bg-card p-5 md:p-6";
  const heading = "flex items-center gap-2 font-display text-xl font-medium";
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8" style={{ fontSize: `${fontScale}%` }}>
      <nav aria-label={text("Ruta de navegación", "Breadcrumb", es)} className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link to="/trips" className="hover:text-foreground underline-offset-4 hover:underline">{text("Mis viajes", "My trips", es)}</Link><span aria-hidden="true">/</span>
        <Link to={`/trip/${id}`} className="hover:text-foreground underline-offset-4 hover:underline">{trip.name}</Link><span aria-hidden="true">/</span><span className="text-foreground" aria-current="page">{text("Herramientas", "Tools", es)}</span>
      </nav>
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div><p className="text-xs uppercase tracking-[.22em] text-muted-foreground">{trip.destination}</p><h1 className="mt-2 font-display text-3xl md:text-4xl">{text("Planifica mejor", "Plan smarter", es)}</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">{text("Exporta, guarda sin conexión, ajusta el ritmo y organiza el presupuesto desde un solo lugar.", "Export, save offline, adjust your pace and organise your budget in one place.", es)}</p></div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setFontScale((value) => Math.max(90, value - 10))} className="rounded-full border border-border px-3 py-2 text-sm" aria-label={text("Reducir tamaño del texto", "Decrease text size", es)}>A−</button>
          <button onClick={() => setFontScale((value) => Math.min(120, value + 10))} className="rounded-full border border-border px-3 py-2 text-sm" aria-label={text("Aumentar tamaño del texto", "Increase text size", es)}>A+</button>
          <button onClick={shareTrip} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground"><Share2 className="h-4 w-4" />{text("Compartir", "Share", es)}</button>
        </div>
      </header>

      {message && <div role="status" aria-live="polite" className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">{message}</div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={section}>
          <h2 className={heading}><CalendarDays className="h-5 w-5 text-primary" />{text("Exportar e importar", "Export and import", es)}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{text("Lleva tu itinerario a otros servicios sin perder los horarios ni las notas.", "Take your itinerary to other services without losing times or notes.", es)}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button onClick={exportPdf} className="rounded-xl border border-border px-4 py-3 text-left hover:border-primary/40"><Download className="mb-2 h-4 w-4 text-primary" /><span className="block text-sm font-medium">PDF</span><span className="text-xs text-muted-foreground">{text("Itinerario imprimible", "Printable itinerary", es)}</span></button>
            <button onClick={exportCsv} className="rounded-xl border border-border px-4 py-3 text-left hover:border-primary/40"><Download className="mb-2 h-4 w-4 text-primary" /><span className="block text-sm font-medium">CSV</span><span className="text-xs text-muted-foreground">{text("Excel y hojas de cálculo", "Spreadsheets", es)}</span></button>
            <button onClick={exportIcs} className="rounded-xl border border-border px-4 py-3 text-left hover:border-primary/40"><CalendarDays className="mb-2 h-4 w-4 text-primary" /><span className="block text-sm font-medium">iCalendar</span><span className="text-xs text-muted-foreground">{text("Google, Apple y Outlook", "Google, Apple and Outlook", es)}</span></button>
            <label className="cursor-pointer rounded-xl border border-border px-4 py-3 hover:border-primary/40"><FileUp className="mb-2 h-4 w-4 text-primary" /><span className="block text-sm font-medium">{text("Importar CSV", "Import CSV", es)}</span><span className="text-xs text-muted-foreground">{text("Columnas: activity/title, day, start_time…", "Columns: activity/title, day, start_time…", es)}</span><input type="file" accept=".csv,text/csv" className="sr-only" onChange={importCsv} disabled={importing} aria-label={text("Seleccionar archivo CSV", "Choose CSV file", es)} /></label>
          </div>
          {importing && <p className="mt-3 text-sm text-muted-foreground" role="status">{text("Importando actividades…", "Importing activities…", es)}</p>}
        </section>

        <section className={section}>
          <h2 className={heading}><HardDriveDownload className="h-5 w-5 text-primary" />{text("Modo sin conexión", "Offline mode", es)}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{text("Guarda una copia local de viaje, días, actividades y gastos en este dispositivo. La copia no se sincroniza si editas sin conexión.", "Save a local copy of the trip, days, activities and expenses on this device. Offline edits are not synchronised automatically.", es)}</p>
          <div className="mt-4 rounded-2xl bg-secondary/20 p-4"><p className="text-sm font-medium">{trip.name}</p><p className="mt-1 text-xs text-muted-foreground">{orderedDays.length} {text("días", "days", es)} · {orderedActivities.length} {text("actividades", "activities", es)} · {expenses.length} {text("gastos", "expenses", es)}</p><button onClick={saveOffline} className="mt-3 rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground">{text("Guardar copia local", "Save offline copy", es)}</button></div>
        </section>

        <section className={section}>
          <h2 className={heading}><Gauge className="h-5 w-5 text-primary" />{text("Ritmo y recomendaciones", "Pace and recommendations", es)}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{text("Ajusta el ritmo que debe respetar el plan. Esto guarda la preferencia del viaje; no reescribe actividades existentes automáticamente.", "Set the pace the itinerary should follow. This saves the trip preference; it does not automatically rewrite existing activities.", es)}</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[["relaxed", text("Relajado", "Relaxed", es)], ["balanced", text("Equilibrado", "Balanced", es)], ["packed", text("Intenso", "Packed", es)]].map(([value, label]) => <button key={value} onClick={() => savePace(value)} aria-pressed={(pace || trip.pace || "balanced") === value} className={`rounded-xl border px-3 py-3 text-sm ${(pace || trip.pace || "balanced") === value ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/40"}`}>{label}</button>)}
          </div>
          <div className="mt-4 space-y-2 text-sm">
            {(budget > 0 && spent > budget * 0.8) && <p className="rounded-xl bg-amber-500/10 p-3">{text("El gasto está por encima del 80 % del presupuesto. Prioriza actividades gratuitas, mercados y transporte público.", "Spending is above 80% of the budget. Prioritise free activities, markets and public transport.", es)}</p>}
            {trip.pace === "packed" && <p className="rounded-xl bg-secondary/30 p-3">{text("Comprueba los tiempos de traslado y deja margen entre reservas.", "Check transfer times and leave buffers between reservations.", es)}</p>}
            {trip.pace === "relaxed" && <p className="rounded-xl bg-secondary/30 p-3">{text("Deja bloques libres para descansar y explorar sin horarios.", "Leave open blocks to rest and explore without a schedule.", es)}</p>}
            <p className="text-xs text-muted-foreground">{text("Las sugerencias se calculan con los datos del viaje; no son precios en tiempo real.", "Suggestions are calculated from trip data; they are not live prices.", es)}</p>
          </div>
        </section>

        <section className={section}>
          <h2 className={heading}><Wallet className="h-5 w-5 text-primary" />{text("Presupuesto y reparto", "Budget and split", es)}</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-secondary/20 p-4"><p className="text-xs text-muted-foreground">{text("Gastado registrado", "Recorded spend", es)}</p><p className="mt-1 text-xl font-semibold">{spent.toLocaleString(es ? "es-ES" : "en-US", { maximumFractionDigits: 2 })} {currency}</p></div>
            <div className="rounded-2xl bg-secondary/20 p-4"><p className="text-xs text-muted-foreground">{text("Presupuesto restante", "Budget remaining", es)}</p><p className={`mt-1 text-xl font-semibold ${budget && budget - spent < 0 ? "text-destructive" : ""}`}>{(budget - spent).toLocaleString(es ? "es-ES" : "en-US", { maximumFractionDigits: 2 })} {currency}</p></div>
          </div>
          {budget > 0 && <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary/50" aria-label={text("Porcentaje del presupuesto gastado", "Budget spent percentage", es)}><div className={`h-full ${spent > budget ? "bg-destructive" : "bg-primary"}`} style={{ width: `${Math.min(100, spent / budget * 100)}%` }} /></div>}
          <label className="mt-4 block text-sm font-medium">{text("Nombres de quienes comparten los gastos (separados por comas)", "People sharing expenses (comma-separated names)", es)}<input value={participants} onChange={(event) => setParticipants(event.target.value)} placeholder={text("Leo, Ana, Alex", "Alex, Sam, Jordan", es)} className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3" /></label>
          {people.length > 0 && <div className="mt-3 rounded-xl border border-border p-3"><p className="text-sm font-medium">{text("Reparto equitativo orientativo", "Estimated equal split", es)}</p><p className="mt-1 text-sm text-muted-foreground">{people.length} {text("personas", "people", es)} · {perPerson.toLocaleString(es ? "es-ES" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency} {text("por persona", "per person", es)}</p><p className="mt-1 text-xs text-muted-foreground">{text("Cálculo local sobre gastos registrados en la moneda del viaje. No registra pagos ni transferencias.", "Local calculation over expenses in the trip currency. It does not record payments or transfers.", es)}</p></div>}
        </section>
      </div>

      <section className={section}>
        <h2 className={heading}><WandSparkles className="h-5 w-5 text-primary" />{text("Mover actividades entre días", "Move activities between days", es)}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{text("Selecciona el día de destino para reorganizar el itinerario. El cambio se guarda en el viaje.", "Choose a destination day to reorganise the itinerary. Changes are saved to the trip.", es)}</p>
        <div className="mt-4 space-y-2">
          {orderedActivities.length === 0 ? <p className="rounded-xl bg-secondary/20 p-4 text-sm text-muted-foreground">{text("Aún no hay actividades para mover.", "There are no activities to move yet.", es)}</p> : orderedActivities.map((activity) => {
            const currentDay = dayById.get(activity.trip_day_id);
            return <div key={activity.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-medium">{activity.title}</p><p className="mt-1 text-xs text-muted-foreground">{text("Día", "Day", es)} {currentDay?.day_number || "—"} · {activity.start_time || text("Sin hora", "No time", es)}</p></div><select aria-label={text(`Mover ${activity.title} a otro día`, `Move ${activity.title} to another day`, es)} value={activity.trip_day_id || ""} onChange={(event) => moveActivity(activity.id, event.target.value)} className="h-10 rounded-lg border border-input bg-background px-3 text-sm" disabled={orderedDays.length < 2}>{orderedDays.map((day) => <option key={day.id} value={day.id}>{text("Día", "Day", es)} {day.day_number} · {dateOnly(day.date)}</option>)}</select></div>;
          })}
        </div>
      </section>

      <div className="flex flex-wrap gap-3"><Link to={`/trip/${id}`} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm hover:bg-muted"><ArrowLeft className="h-4 w-4" />{text("Volver al viaje", "Back to trip", es)}</Link><span className="self-center text-xs text-muted-foreground"><Users className="mr-1 inline h-3.5 w-3.5" />{text("Las funciones de reserva y pago necesitan proveedores conectados; no se simulan transacciones.", "Booking and payment features require connected providers; transactions are not simulated.", es)}</span></div>
    </div>
  );
}
