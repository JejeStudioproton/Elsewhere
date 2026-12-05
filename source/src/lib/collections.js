// Collections service backed by Supabase.
// Keep the return shape compatible with the existing UI while translating
// Base44 timestamp names to the Supabase schema.
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error("Supabase is not configured. Check the GitHub Pages environment variables.");
  }
  return supabase;
}

function throwIfError(error) {
  if (error) throw error;
}

function normalizeRow(row) {
  if (!row) return row;
  return {
    ...row,
    created_date: row.created_date ?? row.created_at ?? null,
    updated_date: row.updated_date ?? row.updated_at ?? null,
  };
}

function normalizeRows(rows) {
  return (rows ?? []).map(normalizeRow);
}

export async function getCollections() {
  const client = requireSupabase();
  const { data, error } = await client
    .from("collections")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  throwIfError(error);
  return normalizeRows(data);
}

export async function getCollectionItems(collectionId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("collection_items")
    .select("*")
    .eq("collection_id", collectionId)
    .order("created_at", { ascending: false })
    .limit(200);

  throwIfError(error);
  return normalizeRows(data);
}

export async function getAllCollectionItems() {
  const client = requireSupabase();
  const { data, error } = await client
    .from("collection_items")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);

  throwIfError(error);
  return normalizeRows(data);
}

export async function createCollection(name, description = "") {
  const client = requireSupabase();
  const { data, error } = await client
    .from("collections")
    .insert({ name: name.trim(), description, type: "custom" })
    .select("*")
    .single();

  throwIfError(error);
  return normalizeRow(data);
}

export async function renameCollection(id, name) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("collections")
    .update({ name: name.trim() })
    .eq("id", id)
    .select("*")
    .single();

  throwIfError(error);
  return normalizeRow(data);
}

export async function deleteCollection(id) {
  const client = requireSupabase();

  // Delete children explicitly for compatibility with databases that may not
  // yet have the ON DELETE CASCADE constraint applied.
  const { error: itemsError } = await client
    .from("collection_items")
    .delete()
    .eq("collection_id", id);
  throwIfError(itemsError);

  const { error } = await client
    .from("collections")
    .delete()
    .eq("id", id);
  throwIfError(error);

  return { id };
}

export async function addToCollection(collectionId, place) {
  const client = requireSupabase();
  const placeId = place.id ?? place.place_id ?? "";
  const { data, error } = await client
    .from("collection_items")
    .insert({
      collection_id: collectionId,
      place_id: placeId ? String(placeId) : "",
      place_name: place.name ?? place.place_name ?? "Untitled place",
      place_image: place.image ?? place.place_image ?? "",
      place_destination: place.destination ?? place.place_destination ?? "",
      place_category: place.category ?? place.place_category ?? "",
      place_address: place.address ?? place.place_address ?? "",
      place_lat: place.latitude ?? place.place_lat ?? null,
      place_lng: place.longitude ?? place.place_lng ?? null,
      external_place: !placeId,
    })
    .select("*")
    .single();

  throwIfError(error);
  return normalizeRow(data);
}

export async function removeFromCollection(itemId) {
  const client = requireSupabase();
  const { error } = await client
    .from("collection_items")
    .delete()
    .eq("id", itemId);

  throwIfError(error);
  return { id: itemId };
}

export async function isPlaceInCollection(collectionId, placeId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("collection_items")
    .select("id")
    .eq("collection_id", collectionId)
    .eq("place_id", String(placeId))
    .limit(1)
    .maybeSingle();

  throwIfError(error);
  return Boolean(data);
}
