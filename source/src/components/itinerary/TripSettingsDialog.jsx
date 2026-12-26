import { useState, useEffect } from "react";
import { ChevronDown, ChevronUp, ImagePlus, LoaderCircle } from "lucide-react";
import { resolvePlaceGallery } from "@/lib/placeImages";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import DestinationPicker from "@/components/itinerary/DestinationPicker";
import { useI18n } from "@/lib/I18nContext";

export default function TripSettingsDialog({ open, onOpenChange, trip, onSave, onDelete }) {
  const { t, language } = useI18n();
  const isSpanish = language === "Spanish";
  const [form, setForm] = useState({});
  const [picked, setPicked] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [gallery, setGallery] = useState([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [customImageUrl, setCustomImageUrl] = useState("");

  useEffect(() => {
    if (open && trip) { setForm({ ...trip }); setPicked(null); setError(""); setAdvancedOpen(false); setCustomImageUrl(""); setGallery([]); }
  }, [open, trip]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const destinationChanged = (form.destination || "").trim() !== (trip?.destination || "").trim();

  // Apply the geographic metadata of the destination the user actually picked,
  // so name, coordinates, scope and bounding box always describe the same place.
  const buildPayload = () => {
    const payload = { ...form };
    if (picked) {
      payload.destination = picked.name || payload.destination;
      payload.destination_type = picked.type || "";
      payload.destination_country = picked.country || "";
      payload.destination_lat = picked.latitude;
      payload.destination_lng = picked.longitude;
      payload.destination_place_id = picked.place_id || "";
      if (Array.isArray(picked.bbox) && picked.bbox.length === 4) {
        payload.destination_bbox = picked.bbox;
      }
    }
    return payload;
  };

  const validate = () => {
    if (!form.name?.trim()) return setError(t("plan.errorName"));
    if (form.name.trim().length > 80) return setError(t("plan.errorNameLength"));
    if (!form.destination?.trim()) return setError(t("plan.errorDestination"));
    // A changed destination must be re-resolved: otherwise the trip would keep
    // the previous place's coordinates and the map would show somewhere else.
    if (destinationChanged && !picked) return setError(t("trip.destMustSelect"));
    if (!form.start_date || !form.end_date) return setError(t("plan.errorDates"));
    if (new Date(form.end_date) < new Date(form.start_date)) return setError(t("plan.errorEndDate"));
    if (form.adults < 1 || (form.adults || 0) + (form.children || 0) > 20) return setError(t("plan.errorTravelers"));
    const budget = Number(form.total_budget);
    if (form.total_budget && (!Number.isFinite(budget) || budget < 0)) return setError(t("plan.errorBudget"));
    return true;
  };

  const save = async () => {
    setError("");
    if (validate() !== true) return;
    setSaving(true);
    try {
      await onSave(buildPayload());
      onOpenChange(false);
    } catch (err) {
      setError(err.message || t("plan.errorCreate"));
    } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!confirm(t("trip.deleteTripConfirm"))) return;
    setDeleting(true);
    try { await onDelete(); onOpenChange(false); } finally { setDeleting(false); }
  };

  if (!form) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("trip.settingsTitle")}</DialogTitle>
          <DialogDescription>{t("trip.settingsDesc")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2 max-h-[60vh] overflow-y-auto">
          <div className="space-y-2">
            <Label>{t("form.tripName")}</Label>
            <Input value={form.name || ""} onChange={(e) => set("name", e.target.value)} maxLength={80} />
          </div>
          <div className="space-y-2">
            <Label>{t("form.destination")}</Label>
            <DestinationPicker
              value={form.destination || ""}
              onChange={(v) => { set("destination", v); setPicked(null); }}
              onPick={(r) => { set("destination", r.name); setPicked(r); }}
              picked={picked}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("form.startDate")}</Label>
              <Input type="date" value={form.start_date || ""} onChange={(e) => set("start_date", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("form.endDate")}</Label>
              <Input type="date" value={form.end_date || ""} onChange={(e) => set("end_date", e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("form.adults")}</Label>
              <Input type="number" min="1" value={form.adults ?? 1} onChange={(e) => set("adults", Number(e.target.value))} />
            </div>
            <div className="space-y-2">
              <Label>{t("form.children")}</Label>
              <Input type="number" min="0" value={form.children ?? 0} onChange={(e) => set("children", Number(e.target.value))} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>{t("form.totalBudget")}</Label>
            <Input type="number" min="0" value={form.total_budget ?? 0} onChange={(e) => set("total_budget", Number(e.target.value) || 0)} />
          </div>
          <section className="rounded-xl border border-border overflow-hidden">
            <button type="button" onClick={async () => {
              const nextOpen = !advancedOpen;
              setAdvancedOpen(nextOpen);
              if (nextOpen && gallery.length === 0 && !galleryLoading) {
                setGalleryLoading(true);
                try {
                  const results = await resolvePlaceGallery({ name: form.destination || trip?.destination || "", destination: form.destination_country || trip?.destination_country || form.destination || "" }, form.cover_image || null);
                  setGallery((results || []).filter((item) => item?.url && /^https?:\/\//i.test(item.url) && !/\.svg(?:$|[?#])/i.test(item.url)));
                } catch { setGallery([]); }
                finally { setGalleryLoading(false); }
              }
            }} aria-expanded={advancedOpen} className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-secondary/30">
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-medium"><ImagePlus className="h-4 w-4 text-primary" />{isSpanish ? "Configuración avanzada" : "Advanced settings"}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{isSpanish ? "Personaliza la portada del viaje y otros detalles." : "Customize the trip cover and other details."}</span>
              </span>
              {advancedOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
            </button>
            {advancedOpen && <div className="space-y-4 border-t border-border p-4">
              <div className="space-y-2">
                <Label>{t("form.coverImage")}</Label>
                <p className="text-xs text-muted-foreground">{isSpanish ? "Elige otra fotografía relacionada con el destino o pega una URL nueva. La dirección actual no se muestra." : "Choose another photo related to the destination or paste a new URL. The current address is not displayed."}</p>
                {form.cover_image && <div className="overflow-hidden rounded-xl border border-border"><img src={form.cover_image} alt={isSpanish ? "Vista previa de la portada actual" : "Current cover preview"} className="h-32 w-full object-cover" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} /></div>}
                {galleryLoading ? <p className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />{isSpanish ? "Buscando fotografías…" : "Searching photographs…"}</p> :
                  gallery.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{gallery.map((item) => <button key={item.url} type="button" onClick={() => { set("cover_image", item.url); setCustomImageUrl(""); }} className={"overflow-hidden rounded-xl border text-left transition " + (form.cover_image === item.url ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/60")}><img src={item.url} alt={item.title || (isSpanish ? "Fotografía del destino" : "Destination photo")} className="h-24 w-full object-cover" loading="lazy" /><span className="block truncate px-2 py-1.5 text-xs">{item.title || (isSpanish ? "Fotografía" : "Photo")}</span>{form.cover_image === item.url && <span className="block px-2 pb-2 text-xs font-medium text-primary">{isSpanish ? "Seleccionada" : "Selected"}</span>}</button>)}</div> :
                  <p className="text-sm text-muted-foreground">{isSpanish ? "No se encontraron más fotografías automáticamente. Puedes pegar una URL." : "No additional photos were found automatically. You can paste a URL."}</p>}
                <div className="space-y-2 pt-2">
                  <Label>{isSpanish ? "Usar una URL nueva" : "Use a new URL"}</Label>
                  <Input value={customImageUrl} onChange={(e) => setCustomImageUrl(e.target.value)} placeholder="https://…" type="url" autoComplete="off" />
                  <Button type="button" variant="outline" className="w-full" onClick={() => {
                    const value = customImageUrl.trim();
                    try {
                      const parsed = new URL(value);
                      if (!["http:", "https:"].includes(parsed.protocol) || /\.svg(?:$|[?#])/i.test(parsed.pathname)) throw new Error("invalid");
                      set("cover_image", value);
                      setCustomImageUrl("");
                      setError("");
                    } catch { setError(isSpanish ? "Introduce una URL válida de una fotografía (http o https), no un SVG." : "Enter a valid photo URL (http or https), not an SVG."); }
                  }}>{isSpanish ? "Aplicar URL" : "Apply URL"}</Button>
                </div>
              </div>
            </div>}
          </section>
          <div className="space-y-2">
            <Label>{t("form.overview")}</Label>
            <Textarea value={form.overview || ""} onChange={(e) => set("overview", e.target.value)} rows={4} placeholder="A short summary of this trip…" />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter className="flex !flex-col gap-3 sm:!flex-row sm:justify-between">
          <Button variant="destructive" onClick={remove} disabled={deleting} className="sm:mr-auto">{deleting ? t("trip.deleting") : t("trip.deleteTrip")}</Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
            <Button onClick={save} disabled={saving}>{saving ? t("common.saving") : t("trip.saveChanges")}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}