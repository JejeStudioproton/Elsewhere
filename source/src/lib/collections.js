// Collections service — manages user collections and collection items.
import { base44 } from "@/api/base44Client";

export async function getCollections() {
  return base44.entities.Collection.list("-created_date", 100);
}

export async function getCollectionItems(collectionId) {
  return base44.entities.CollectionItem.filter({ collection_id: collectionId }, "-created_date", 200);
}

export async function getAllCollectionItems() {
  return base44.entities.CollectionItem.list("-created_date", 500);
}

export async function createCollection(name, description = "") {
  return base44.entities.Collection.create({ name, description, type: "custom" });
}

export async function renameCollection(id, name) {
  return base44.entities.Collection.update(id, { name });
}

export async function deleteCollection(id) {
  const items = await base44.entities.CollectionItem.filter({ collection_id: id }, "-created_date", 500);
  if (items.length) await base44.entities.CollectionItem.deleteMany({ collection_id: id });
  return base44.entities.Collection.delete(id);
}

export async function addToCollection(collectionId, place) {
  return base44.entities.CollectionItem.create({
    collection_id: collectionId,
    place_id: place.id || place.place_id || "",
    place_name: place.name || place.place_name,
    place_image: place.image || place.place_image || "",
    place_destination: place.destination || place.place_destination || "",
    place_category: place.category || place.place_category || "",
    place_address: place.address || place.place_address || "",
    place_lat: place.latitude ?? place.lat ?? place.place_lat ?? null,
    place_lng: place.longitude ?? place.lng ?? place.place_lng ?? null,
    external_place: place.external_place === true || place.source === "osm" || String(place.id || "").startsWith("osm_"),
  });
}

export async function removeFromCollection(itemId) {
  return base44.entities.CollectionItem.delete(itemId);
}

export async function isPlaceInCollection(collectionId, placeId) {
  const items = await base44.entities.CollectionItem.filter({ collection_id: collectionId }, "-created_date", 500);
  return items.some((i) => i.place_id === placeId);
}