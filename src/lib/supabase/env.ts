export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** False until the Supabase keys are set in .env.local (or the host's env). */
export const isSupabaseConfigured = supabaseUrl.length > 0 && supabaseKey.length > 0;
