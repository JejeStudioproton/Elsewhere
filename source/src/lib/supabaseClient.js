import { createClient } from '@supabase/supabase-js';

// Supabase JS appends /rest/v1 internally. Normalize the project URL without
// regexes so a secret ending in /rest/v1 cannot create /rest/v1/rest/v1.
const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL;
let supabaseUrl = rawSupabaseUrl?.trim();
while (supabaseUrl?.endsWith("/")) {
  supabaseUrl = supabaseUrl.slice(0, -1);
}
if (supabaseUrl?.toLowerCase().endsWith("/rest/v1")) {
  supabaseUrl = supabaseUrl.slice(0, -8);
}
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
