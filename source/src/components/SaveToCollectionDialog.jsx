import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Folder, Plus, Trash2, Pencil } from "lucide-react";
import { createCollection, addToCollection, renameCollection, deleteCollection } from "@/lib/collections";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";

export default function SaveToCollectionDialog({ place, open, onOpenChange }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [savingTo, setSavingTo] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");

  const { data: collections = [], isLoading } = useQuery({
    queryKey: ["my-collections"],
    queryFn: () => base44.entities.Collection.list("-created_date", 100),
    enabled: open,
  });

  const { data: items = [] } = useQuery({
    queryKey: ["all-collection-items"],
    queryFn: () => base44.entities.CollectionItem.list("-created_date", 500),
    enabled: open,
  });

  useEffect(() => {
    if (open) { setNewName(""); setError(""); setEditingId(null); setSavingTo(null); }
  }, [open]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreating(true); setError("");
    try {
      const col = await createCollection(newName.trim());
      await addToCollection(col.id, place);
      qc.invalidateQueries({ queryKey: ["my-collections"] });
      qc.invalidateQueries({ queryKey: ["all-collection-items"] });
      onOpenChange(false);
    } catch (e) { setError(e.message || t("saved.couldNotCreate")); }
    finally { setCreating(false); }
  };

  const handleSaveTo = async (colId) => {
    setSavingTo(colId); setError("");
    try {
      await addToCollection(colId, place);
      qc.invalidateQueries({ queryKey: ["all-collection-items"] });
      onOpenChange(false);
    } catch (e) { setError(e.message || t("saved.couldNotSave")); }
    finally { setSavingTo(null); }
  };

  const handleRename = async (colId) => {
    if (!editName.trim()) return;
    await renameCollection(colId, editName.trim());
    qc.invalidateQueries({ queryKey: ["my-collections"] });
    setEditingId(null);
  };

  const handleDelete = async (colId) => {
    if (!confirm(t("saved.deleteCollection"))) return;
    await deleteCollection(colId);
    qc.invalidateQueries({ queryKey: ["my-collections"] });
    qc.invalidateQueries({ queryKey: ["all-collection-items"] });
  };

  const isInCollection = (colId) =>
    items.some((i) => i.collection_id === colId && i.place_id === (place?.id || place?.place_id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("saved.saveToCollection")}</DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <Loader label={t("saved.loadingCollectionsShort")} />
        ) : (
          <div className="space-y-4 py-2 max-h-[50vh] overflow-y-auto">
            {/* Create new */}
            <div className="flex items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t("saved.newCollectionPlaceholder")}
                className="h-11"
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              />
              <Button onClick={handleCreate} disabled={creating || !newName.trim()} size="icon" className="h-11 w-11 shrink-0">
                <Plus className="w-4 h-4" />
              </Button>
            </div>

            {/* Existing collections */}
            {collections.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                {t("saved.createFirstCollection")}
              </p>
            ) : (
              <div className="space-y-1.5">
                {collections.map((col) => {
                  const inCol = isInCollection(col.id);
                  const count = items.filter((i) => i.collection_id === col.id).length;
                  return (
                    <div key={col.id} className="flex items-center gap-2 group">
                      {editingId === col.id ? (
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onBlur={() => handleRename(col.id)}
                          onKeyDown={(e) => e.key === "Enter" && handleRename(col.id)}
                          autoFocus
                          className="h-10 flex-1"
                        />
                      ) : (
                        <button
                          onClick={() => !inCol && handleSaveTo(col.id)}
                          disabled={inCol || savingTo === col.id}
                          className={`flex-1 flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition ${
                            inCol
                              ? "border-primary/30 bg-primary/5 cursor-default"
                              : "border-border hover:border-primary/40 hover:bg-secondary/30"
                          }`}
                        >
                          <Folder className={`w-5 h-5 shrink-0 ${inCol ? "text-primary" : "text-muted-foreground"}`} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium truncate">{col.name}</p>
                            <p className="text-xs text-muted-foreground">{count} {count === 1 ? t("saved.placeSingular") : t("saved.placePlural")}</p>
                          </div>
                          {inCol && <Check className="w-4 h-4 text-primary shrink-0" />}
                        </button>
                      )}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                        <button onClick={() => { setEditingId(col.id); setEditName(col.name); }} className="p-1.5 rounded-lg hover:bg-secondary/50" aria-label={t("saved.rename")}>
                          <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                        </button>
                        <button onClick={() => handleDelete(col.id)} className="p-1.5 rounded-lg hover:bg-destructive/10" aria-label={t("saved.deleteLabel")}>
                          <Trash2 className="w-3.5 h-3.5 text-destructive" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("saved.close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}