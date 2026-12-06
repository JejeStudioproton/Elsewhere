import { supabase, isSupabaseConfigured } from '@/lib/supabaseClient';

const TABLES = {
  Preference: 'preferences',
  Trip: 'trips',
  TripDay: 'trip_days',
  Activity: 'activities',
  Place: 'places',
  Collection: 'collections',
  CollectionItem: 'collection_items',
  SavedPlace: 'saved_places',
  Accommodation: 'accommodations',
  Flight: 'flights',
  Reservation: 'reservations',
  Expense: 'expenses',
};

const COLUMN_ALIASES = { created_date: 'created_at', updated_date: 'updated_at' };

function requireClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase no está configurado. Comprueba VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el despliegue.');
  }
  return supabase;
}

function fail(error, table, action) {
  if (!error) return;
  const wrapped = new Error(`Supabase: no se pudo ${action} en ${table}: ${error.message}`);
  wrapped.cause = error;
  wrapped.code = error.code;
  throw wrapped;
}

function normaliseSort(sort) {
  if (!sort) return null;
  const descending = sort.startsWith('-');
  const requested = descending ? sort.slice(1) : sort;
  return { column: COLUMN_ALIASES[requested] || requested, ascending: !descending };
}

function applyFilters(query, filters = {}) {
  let result = query;
  for (const [key, value] of Object.entries(filters || {})) {
    if (value === undefined) continue;
    result = value === null ? result.is(key, null) : result.eq(key, value);
  }
  return result;
}

function entity(table) {
  return {
    async list(sort, limit) {
      const client = requireClient();
      let query = client.from(table).select('*');
      const ordering = normaliseSort(sort);
      if (ordering) query = query.order(ordering.column, { ascending: ordering.ascending });
      if (Number.isFinite(limit)) query = query.limit(limit);
      const { data, error } = await query;
      fail(error, table, 'cargar registros');
      return data || [];
    },
    async filter(filters = {}, sort, limit) {
      const client = requireClient();
      let query = applyFilters(client.from(table).select('*'), filters);
      const ordering = normaliseSort(sort);
      if (ordering) query = query.order(ordering.column, { ascending: ordering.ascending });
      if (Number.isFinite(limit)) query = query.limit(limit);
      const { data, error } = await query;
      fail(error, table, 'filtrar registros');
      return data || [];
    },
    async get(id) {
      const client = requireClient();
      const { data, error } = await client.from(table).select('*').eq('id', id).maybeSingle();
      fail(error, table, 'cargar el registro');
      return data;
    },
    async create(values) {
      const client = requireClient();
      const { data, error } = await client.from(table).insert(values).select('*').single();
      fail(error, table, 'crear el registro');
      return data;
    },
    async createMany(values) {
      if (!Array.isArray(values) || values.length === 0) return [];
      const client = requireClient();
      const { data, error } = await client.from(table).insert(values).select('*');
      fail(error, table, 'crear los registros');
      return data || [];
    },
    async update(id, values) {
      const client = requireClient();
      const payload = { ...values, updated_at: new Date().toISOString() };
      delete payload.id;
      delete payload.created_by_id;
      const { data, error } = await client.from(table).update(payload).eq('id', id).select('*').single();
      fail(error, table, 'actualizar el registro');
      return data;
    },
    async delete(id) {
      const client = requireClient();
      const { data, error } = await client.from(table).delete().eq('id', id).select('*');
      fail(error, table, 'eliminar el registro');
      return data?.[0] ?? null;
    },
    async deleteMany(filters = {}) {
      const client = requireClient();
      const { data, error } = await applyFilters(client.from(table).delete().select('*'), filters);
      fail(error, table, 'eliminar registros');
      return data || [];
    },
  };
}

const entities = Object.fromEntries(
  Object.entries(TABLES).map(([name, table]) => [name, entity(table)])
);

export const base44 = {
  entities,
  auth: {
    async updateMe(values) {
      const client = requireClient();
      const { data, error } = await client.auth.updateUser({ data: values });
      fail(error, 'auth.users', 'actualizar el usuario');
      return data?.user ?? null;
    },
  },
  functions: {
    async invoke(name, body) {
      const client = requireClient();
      const { data, error } = await client.functions.invoke(name, { body });
      if (error) {
        const wrapped = new Error(
          `La función de servidor "${name}" no está disponible o ha fallado. ${error.message || 'Comprueba que esté desplegada en Supabase.'}`
        );
        wrapped.cause = error;
        throw wrapped;
      }
      return { data };
    },
  },
  integrations: {
    Core: {
      async UploadFile({ file }) {
        const client = requireClient();
        const { data: userData } = await client.auth.getUser();
        const safeName = String(file?.name || 'upload').replace(/[^a-zA-Z0-9._-]/g, '-');
        const path = `${userData.user?.id || 'anonymous'}/${Date.now()}-${safeName}`;
        const { data, error } = await client.storage.from('uploads').upload(path, file, {
          cacheControl: '3600',
          upsert: false,
        });
        fail(error, 'storage.uploads', 'subir el archivo');
        const { data: urlData } = client.storage.from('uploads').getPublicUrl(data.path);
        return { file_url: urlData.publicUrl };
      },
    },
  },
};
