import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabasePublishableKey = import.meta.env
  .VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabasePublishableKey &&
    !supabaseUrl.includes("<your-project-ref>"),
);

// Fallback placeholder URL/key allows the app shell and tests to mount cleanly
// when .env.local has not been created yet; auth calls check isSupabaseConfigured.
const resolvedUrl = supabaseUrl || "https://placeholder.supabase.co";
const resolvedKey = supabasePublishableKey || "placeholder-publishable-key";

export const supabase: SupabaseClient<Database> = createClient<Database>(
  resolvedUrl,
  resolvedKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
