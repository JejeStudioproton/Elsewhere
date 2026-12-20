import { createClient } from '@supabase/supabase-js';

// Supabase JS appends /rest/v1 internally. Normalize the public project URL in case
// a GitHub Actions secret was entered with /rest/v1 already included.
const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseUrl = rawSupabaseUrl?.trim().replace(/\\/+$/, "").replace(/\\/rest\\/v1$/i, "");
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
