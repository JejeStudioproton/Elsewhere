import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Bookmark, FolderPlus, Trash2, Pencil, MapPin, Folder, Heart } from "lucide-react";
import { img } from "@/lib/constants";
import { createCollection, renameCollection, deleteCollection } from "@/lib/collections";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Loader from "@/components/Loader";
import EmptyState from "@/components/EmptyState";
import { useI18n } from "@/lib/I18nContext";

export default function Saved() {
  const qc = useQueryClient();
  const { t } = useI18n();
  const [selectedCol, setSelectedCol] = useState(null);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");

  const { data: collections = [], isLoading } = useQuery({
    queryKey: ["my-collections"],
    queryFn: () => base44.entities.Collection.list("-created_date", 100),
  });
  const { data: items = [] } = useQuery({
    queryKey: ["all-collection-items"],
    queryFn: () => base44.entities.CollectionItem.list("-created_date", 500),
  });

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await createCollection(newName.trim());
      setNewName("");
      qc.invalidateQueries({ queryKey: ["my-collections"] });
    } catch (e) { alert(e.message); }
    finally { setCreating(false); }
  };

  const handleRename = async (id) => {
    if (!editName.trim()) return;
    await renameCollection(id, editName.trim());
    qc.invalidateQueries({ queryKey: ["my-collections"] });
    setEditingId(null);
  };

  const handleDelete = async (id) => {
    if (!confirm(t("saved.deleteCollection"))) return;
    await deleteCollection(id);
    if (selectedCol === id) setSelectedCol(null);
    qc.invalidateQueries({ queryKey: ["my-collections"] });
    qc.invalidateQueries({ queryKey: ["all-collection-items"] });
  };

  const handleRemoveItem = async (itemId) => {
    await base44.entities.CollectionItem.delete(itemId);
    qc.invalidateQueries({ queryKey: ["all-collection-items"] });
  };

  const colItems = selectedCol ? items.filter((i) => i.collection_id === selectedCol) : items;
  const activeCol = collections.find((c) => c.id === selectedCol);

  if (isLoading) return <Loader label={t("saved.loadingCollections")} />;

  return (
    <div className="space-y-8 pt-2 pb-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-medium">{t("saved.title")}</h1>
          <p className="text-muted-foreground mt-2">{t("saved.subtitle")}</p>
        </div>
        <Link to="/explore" className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition">
          <FolderPlus className="w-4 h-4" /> Añadir lugares
        </Link>
      </div>

      {/* Create new collection */}
      <div className="flex items-center gap-2">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={t("saved.createPlaceholder")}
          className="h-12"
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
        />
        <Button onClick={handleCreate} disabled={creating || !newName.trim()} className="h-12 px-4 shrink-0">
          <FolderPlus className="w-4 h-4 mr-1" /> {t("saved.new")}
        </Button>
      </div>

      {/* Collections grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {/* All saved */}
        <button
          onClick={() => setSelectedCol(null)}
          className={`text-left p-5 rounded-2xl border transition ${!selectedCol ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/30"}`}
        >
          <Heart className={`w-6 h-6 mb-3 ${!selectedCol ? "text-primary" : "text-muted-foreground"}`} />
          <p className="font-medium">{t("saved.allSaved")}</p>
          <p className="text-xs text-muted-foreground mt-1">{items.length} {t("saved.places")}</p>
        </button>

        {collections.map((col) => {
          const count = items.filter((i) => i.collection_id === col.id).length;
          const isActive = selectedCol === col.id;
          return (
            <div key={col.id} className={`group relative p-5 rounded-2xl border transition ${isActive ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/30"}`}>
              <button onClick={() => setSelectedCol(isActive ? null : col.id)} className="text-left w-full">
                <Folder className={`w-6 h-6 mb-3 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                {editingId === col.id ? (
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={() => handleRename(col.id)}
                    onKeyDown={(e) => e.key === "Enter" && handleRename(col.id)}
                    autoFocus
                    className="h-8 text-sm font-medium px-2"
                  />
                ) : (
                  <p className="font-medium truncate">{col.name}</p>
                )}
                <p className="text-xs text-muted-foreground mt-1">{count} {count === 1 ? t("saved.place") : t("saved.places")}</p>
              </button>
              <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition">
                <button onClick={() => { setEditingId(col.id); setEditName(col.name); }} className="p-1.5 rounded-lg hover:bg-secondary/50" aria-label={t("common.rename")}>
                  <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
                <button onClick={() => handleDelete(col.id)} className="p-1.5 rounded-lg hover:bg-destructive/10" aria-label={t("common.delete")}>
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Items in selected collection */}
      <section>
        <h2 className="font-display text-xl font-medium mb-4">
          {activeCol ? activeCol.name : t("saved.allItems")}
        </h2>
        {colItems.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title={t("saved.noItems")}
            description={activeCol ? t("saved.noItemsDescCol") : t("saved.noItemsDesc")}
            actionLabel={t("saved.explorePlaces")}
            actionTo="/explore"
          />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {colItems.map((item) => {
              const isExternal = item.external_place || (item.place_id && String(item.place_id).startsWith("osm_"));
              const placeState = isExternal ? {
                externalPlace: {
                  id: item.place_id,
                  name: item.place_name,
                  image: item.place_image,
                  destination: item.place_destination,
                  category: item.place_category,
                  address: item.place_address,
                  lat: item.place_lat,
                  lng: item.place_lng,
                  source: "osm",
                },
              } : {};
              return (
              <div key={item.id} className="group relative rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
                <Link to={item.place_id ? `/place/${item.place_id}` : "/explore"} state={placeState} className="block">
                  <div className="h-32 cover-img" style={{ backgroundImage: `url(${item.place_image || img(item.place_name, 400, 300)})` }} />
                </Link>
                <div className="p-3">
                  <p className="text-sm font-medium truncate">{item.place_name}</p>
                  <p className="text-xs text-muted-foreground inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3" />{item.place_destination || t("common.unknown")}
                  </p>
                </div>
                <button
                  onClick={() => handleRemoveItem(item.id)}
                  className="absolute top-2 right-2 p-1.5 rounded-full bg-white/80 backdrop-blur opacity-0 group-hover:opacity-100 transition hover:bg-white"
                  aria-label={t("saved.removeFromCollection")}
                >
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </button>
              </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}