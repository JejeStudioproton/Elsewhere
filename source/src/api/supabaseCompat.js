import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";

const ENTITY_TABLES = {
  Accommodation: "accommodations",
  Activity: "activities",
  Collection: "collections",
  CollectionItem: "collection_items",
  Expense: "expenses",
  Flight: "flights",
  Place: "places",
  Preference: "preferences",
  Reservation: "reservations",
  SavedPlace: "saved_places",
  Trip: "trips",
  TripDay: "trip_days",
  User: "profiles",
};

const FIELD_ALIASES = {
  created_date: "created_at",
  updated_date: "updated_at",
};

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error("Elsewhere no está configurado con Supabase. Comprueba VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en GitHub Actions.");
  }
}

function toDatabaseRecord(record = {}) {
  const result = {};
  for (const [key, value] of Object.entries(record)) {
    const field = FIELD_ALIASES[key] || key;
    if (field === "id" && value == null) continue;
    result[field] = value;
  }
  return result;
}

function fromDatabaseRecord(record) {
  if (!record) return record;
  return {
    ...record,
    ...(record.created_at ? { created_date: record.created_at } : {}),
    ...(record.updated_at ? { updated_date: record.updated_at } : {}),
  };
}

function applyFilters(query, filters = {}) {
  for (const [key, value] of Object.entries(toDatabaseRecord(filters))) {
    if (value === null) query = query.is(key, null);
    else if (Array.isArray(value)) query = query.in(key, value);
    else query = query.eq(key, value);
  }
  return query;
}

function applySort(query, sort) {
  if (!sort) return query;
  const descending = sort.startsWith("-");
  const column = FIELD_ALIASES[descending ? sort.slice(1) : sort] || (descending ? sort.slice(1) : sort);
  return query.order(column, { ascending: !descending, nullsFirst: false });
}

function throwIfError(error) {
  if (error) {
    const wrapped = new Error(error.message || "Error al consultar la base de datos.");
    wrapped.code = error.code;
    wrapped.details = error.details;
    wrapped.hint = error.hint;
    throw wrapped;
  }
}

function entityClient(entityName) {
  const table = ENTITY_TABLES[entityName];
  if (!table) throw new Error(`Entidad no soportada en Supabase: ${entityName}`);

  return {
    async list(sort = "-created_date", limit = 100) {
      requireSupabase();
      let query = supabase.from(table).select("*");
      query = applySort(query, sort).limit(Math.min(Math.max(Number(limit) || 100, 1), 1000));
      const { data, error } = await query;
      throwIfError(error);
      return (data || []).map(fromDatabaseRecord);
    },

    async filter(filters = {}, sort = "-created_date", limit = 100) {
      requireSupabase();
      let query = applyFilters(supabase.from(table).select("*"), filters);
      query = applySort(query, sort).limit(Math.min(Math.max(Number(limit) || 100, 1), 1000));
      const { data, error } = await query;
      throwIfError(error);
      return (data || []).map(fromDatabaseRecord);
    },

    async get(id) {
      requireSupabase();
      const { data, error } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
      throwIfError(error);
      return fromDatabaseRecord(data);
    },

    async create(record) {
      requireSupabase();
      const { data, error } = await supabase.from(table).insert(toDatabaseRecord(record)).select("*").single();
      throwIfError(error);
      return fromDatabaseRecord(data);
    },

    async bulkCreate(records = []) {
      requireSupabase();
      if (!Array.isArray(records) || records.length === 0) return [];
      const { data, error } = await supabase.from(table).insert(records.map(toDatabaseRecord)).select("*");
      throwIfError(error);
      return (data || []).map(fromDatabaseRecord);
    },

    async bulkUpdate(records = []) {
      requireSupabase();
      if (!Array.isArray(records) || records.length === 0) return [];
      const updated = [];
      for (const record of records) {
        if (!record?.id) throw new Error(`Cada actualización de ${entityName} debe incluir id.`);
        const { id, ...changes } = record;
        const { data, error } = await supabase.from(table).update(toDatabaseRecord(changes)).eq("id", id).select("*").maybeSingle();
        throwIfError(error);
        if (data) updated.push(fromDatabaseRecord(data));
      }
      return updated;
    },

    async update(id, changes) {
      requireSupabase();
      const { data, error } = await supabase.from(table).update(toDatabaseRecord(changes)).eq("id", id).select("*").single();
      throwIfError(error);
      return fromDatabaseRecord(data);
    },

    async delete(id) {
      requireSupabase();
      const { data, error } = await supabase.from(table).delete().eq("id", id).select("*").maybeSingle();
      throwIfError(error);
      return fromDatabaseRecord(data);
    },

    async deleteMany(filters = {}) {
      requireSupabase();
      if (!filters || Object.keys(filters).length === 0) {
        throw new Error(`Se bloqueó el borrado masivo de ${entityName}: falta un filtro explícito.`);
      }
      let query = applyFilters(supabase.from(table).delete(), filters);
      const { data, error } = await query.select("*");
      throwIfError(error);
      return (data || []).map(fromDatabaseRecord);
    },
  };
}

export const base44 = {
  auth: {
    async updateMe(profile = {}) {
      requireSupabase();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      throwIfError(userError);
      if (!userData.user) throw new Error("Debes iniciar sesión para actualizar tu perfil.");
      const fullName = profile.full_name ?? profile.name;
      const metadata = { ...profile };
      delete metadata.id;
      const { data, error } = await supabase.auth.updateUser({ data: metadata });
      throwIfError(error);
      if (fullName !== undefined) {
        const { error: profileError } = await supabase.from("profiles").update({
          email: userData.user.email,
          full_name: fullName,
          updated_at: new Date().toISOString(),
        }).eq("id", userData.user.id);
        throwIfError(profileError);
      }
      return data.user;
    },
  },

  integrations: {
    Core: {
      async UploadFile({ file }) {
        requireSupabase();
        if (!(file instanceof File)) throw new Error("El archivo seleccionado no es válido.");
        const { data: userData, error: userError } = await supabase.auth.getUser();
        throwIfError(userError);
        if (!userData.user) throw new Error("Debes iniciar sesión para subir una foto.");
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "profile-image";
        const path = `${userData.user.id}/${crypto.randomUUID()}-${safeName}`;
        const { error } = await supabase.storage.from("avatars").upload(path, file, {
          contentType: file.type || "application/octet-stream",
          upsert: false,
        });
        throwIfError(error);
        const { data } = supabase.storage.from("avatars").getPublicUrl(path);
        return { file_url: data.publicUrl };
      },
    },
  },

  entities: new Proxy({}, {
    get(_target, entityName) {
      if (typeof entityName !== "string") return undefined;
      return entityClient(entityName);
    },
  }),

  // These operations require deployed Supabase Edge Functions. They deliberately
  // never fall back to Base44, so a missing function is surfaced rather than
  // silently keeping a dependency on the old backend.
  functions: {
    async invoke(functionName, payload = {}) {
      requireSupabase();
      const { data, error } = await supabase.functions.invoke(functionName, { body: payload });
      if (error) {
        // Supabase wraps non-2xx Edge Function responses in FunctionsHttpError.
        // Read the JSON response body so the UI can show the actual server error
        // instead of only "Edge Function returned a non-2xx status code".
        let message = error.message || "Error al ejecutar la función.";
        const response = error.context;
        if (response && typeof response.clone === "function") {
          try {
            const payload = await response.clone().json();
            if (typeof payload?.error === "string" && payload.error.trim()) message = payload.error;
            else if (typeof payload?.message === "string" && payload.message.trim()) message = payload.message;
            if (payload?.code) message += ` (código: ${payload.code})`;
          } catch {
            // Keep the SDK error message if the response isn't JSON.
          }
        }
        const wrapped = new Error(message);
        wrapped.code = error.code;
        throw wrapped;
      }
      return { data };
    },
  },
};
