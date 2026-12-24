import type { Session, User } from "@supabase/supabase-js";
import { create } from "zustand";
import { fetchProfileById } from "@/lib/api";
import { toFriendlyError } from "@/lib/errors";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { Profile } from "@/types/database.types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  deactivatedNotice: string | null;
  initialized: boolean;
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: (notice?: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  clearNotice: () => void;
}

const DEACTIVATED_MESSAGE =
  "Your account has been deactivated. Please contact a RAJO Madrasah administrator.";

let unsubscribeAuth: (() => void) | null = null;

async function hydrateFromSession(
  session: Session | null,
  set: (partial: Partial<AuthState>) => void,
): Promise<void> {
  if (!session?.user) {
    set({
      status: "unauthenticated",
      session: null,
      user: null,
      profile: null,
    });
    return;
  }

  try {
    const profile = await fetchProfileById(session.user.id);
    if (!profile || !profile.is_active) {
      await supabase.auth.signOut();
      set({
        status: "unauthenticated",
        session: null,
        user: null,
        profile: null,
        deactivatedNotice: DEACTIVATED_MESSAGE,
      });
      return;
    }

    set({
      status: "authenticated",
      session,
      user: session.user,
      profile,
      deactivatedNotice: null,
    });
  } catch {
    await supabase.auth.signOut();
    set({
      status: "unauthenticated",
      session: null,
      user: null,
      profile: null,
      deactivatedNotice:
        "We could not load your staff profile. Please try signing in again.",
    });
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: "loading",
  session: null,
  user: null,
  profile: null,
  deactivatedNotice: null,
  initialized: false,

  init: async () => {
    if (get().initialized) return;
    set({ initialized: true, status: "loading" });

    // Strictly dev-only mock session for local visual checks when Docker/Supabase CLI
    // is unavailable. Vite statically replaces import.meta.env.DEV with false in
    // production builds and tree-shakes this entire branch out of dist/.
    if (import.meta.env.DEV) {
      const mockRole = import.meta.env.VITE_DEV_MOCK_ROLE as string | undefined;
      if (mockRole === "teacher" || mockRole === "admin") {
        const now = new Date().toISOString();
        const mockProfile: Profile = {
          id: mockRole === "admin" ? "dev-mock-admin" : "dev-mock-teacher",
          full_name:
            mockRole === "admin"
              ? "Ustadh Xamse (Admin)"
              : "Ustadh Cali (Teacher)",
          role: mockRole,
          is_active: true,
          phone: "+252 61 000 0000",
          created_at: now,
          updated_at: now,
        };
        set({
          status: "authenticated",
          session: null,
          user: {
            id: mockProfile.id,
            email:
              mockRole === "admin"
                ? "admin@rajomadrasah.local"
                : "teacher@rajomadrasah.local",
          } as User,
          profile: mockProfile,
          deactivatedNotice: null,
        });
        return;
      }
    }

    if (!isSupabaseConfigured) {
      set({
        status: "unauthenticated",
        session: null,
        user: null,
        profile: null,
      });
      return;
    }

    const { data } = await supabase.auth.getSession();
    await hydrateFromSession(data.session, set);

    if (!unsubscribeAuth) {
      const { data: listener } = supabase.auth.onAuthStateChange(
        (_event, nextSession) => {
          void hydrateFromSession(nextSession, set);
        },
      );
      unsubscribeAuth = () => listener.subscription.unsubscribe();
    }
  },

  signIn: async (email, password) => {
    set({ deactivatedNotice: null });

    if (!isSupabaseConfigured) {
      return {
        error:
          "Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local.",
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      return { error: toFriendlyError(error) };
    }

    await hydrateFromSession(data.session, set);

    const state = get();
    if (state.status !== "authenticated") {
      return {
        error: state.deactivatedNotice ?? DEACTIVATED_MESSAGE,
      };
    }

    return { error: null };
  },

  signOut: async (notice) => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    set({
      status: "unauthenticated",
      session: null,
      user: null,
      profile: null,
      deactivatedNotice: notice ?? null,
    });
  },

  requestPasswordReset: async (email) => {
    if (!isSupabaseConfigured) {
      return {
        error:
          "Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local.",
      };
    }

    const redirectTo = `${window.location.origin}/login`;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });
    if (error) {
      return { error: toFriendlyError(error) };
    }
    return { error: null };
  },

  clearNotice: () => set({ deactivatedNotice: null }),
}));
