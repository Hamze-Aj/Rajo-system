// Supabase Edge Function: admin-users
// Handles admin-only staff account management (create, update role/status, reset password).
// Uses SUPABASE_SERVICE_ROLE_KEY strictly server-side after verifying the caller is an active admin.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type CreatePayload = {
  action: "create";
  email: string;
  password: string;
  full_name: string;
  role: "admin" | "teacher";
  phone?: string | null;
};

type UpdatePayload = {
  action: "update";
  user_id: string;
  role?: "admin" | "teacher";
  is_active?: boolean;
  full_name?: string;
  phone?: string | null;
  email?: string;
};

type ResetPasswordPayload = {
  action: "reset_password";
  user_id: string;
  new_password: string;
};

type Payload = CreatePayload | UpdatePayload | ResetPasswordPayload;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    return jsonResponse({ error: "Server configuration missing" }, 500);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Missing authorization header" }, 401);
  }

  // 1. Verify caller JWT using the anon client scoped to the caller's token
  const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData?.user) {
    return jsonResponse({ error: "Invalid or expired session" }, 401);
  }

  // 2. Service-role client for authoritative admin check & Auth Admin API calls
  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerProfile, error: profErr } = await adminClient
    .from("profiles")
    .select("role, is_active")
    .eq("id", userData.user.id)
    .single();

  if (profErr || !callerProfile || callerProfile.role !== "admin" || !callerProfile.is_active) {
    return jsonResponse({ error: "Administrator privileges required" }, 403);
  }

  let payload: Payload;
  try {
    payload = (await req.json()) as Payload;
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  if (payload.action === "create") {
    const email = payload.email?.trim().toLowerCase();
    const fullName = payload.full_name?.trim();
    const role = payload.role;

    if (!email || !payload.password || payload.password.length < 8 || !fullName) {
      return jsonResponse({ error: "email, full_name, and password (min 8 chars) are required" }, 400);
    }
    if (role !== "admin" && role !== "teacher") {
      return jsonResponse({ error: "role must be 'admin' or 'teacher'" }, 400);
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password: payload.password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createErr || !created.user) {
      return jsonResponse({ error: createErr?.message ?? "Failed to create user" }, 400);
    }

    // Profile row is created by handle_new_user trigger with role='teacher'; now apply requested role & phone
    const { data: profile, error: updateErr } = await adminClient
      .from("profiles")
      .update({
        full_name: fullName,
        role,
        phone: payload.phone ?? null,
        is_active: true,
      })
      .eq("id", created.user.id)
      .select()
      .single();

    if (updateErr) {
      return jsonResponse({ error: updateErr.message }, 500);
    }

    return jsonResponse({ user: { id: created.user.id, email: created.user.email }, profile }, 201);
  }

  if (payload.action === "update") {
    if (!payload.user_id) {
      return jsonResponse({ error: "user_id is required" }, 400);
    }

    if (payload.email) {
      const { error: emailErr } = await adminClient.auth.admin.updateUserById(payload.user_id, {
        email: payload.email.trim().toLowerCase(),
        email_confirm: true,
      });
      if (emailErr) {
        return jsonResponse({ error: emailErr.message }, 400);
      }
    }

    const patch: Record<string, unknown> = {};
    if (payload.role !== undefined) {
      if (payload.role !== "admin" && payload.role !== "teacher") {
        return jsonResponse({ error: "role must be 'admin' or 'teacher'" }, 400);
      }
      patch.role = payload.role;
    }
    if (payload.is_active !== undefined) patch.is_active = payload.is_active;
    if (payload.full_name !== undefined) patch.full_name = payload.full_name.trim();
    if (payload.phone !== undefined) patch.phone = payload.phone;

    const { data: profile, error: updateErr } = await adminClient
      .from("profiles")
      .update(patch)
      .eq("id", payload.user_id)
      .select()
      .single();

    if (updateErr) {
      return jsonResponse({ error: updateErr.message }, 400);
    }

    // If deactivating user, also revoke active refresh tokens
    if (payload.is_active === false) {
      await adminClient.auth.admin.signOut(payload.user_id, "global").catch(() => {});
    }

    return jsonResponse({ profile }, 200);
  }

  if (payload.action === "reset_password") {
    if (!payload.user_id || !payload.new_password || payload.new_password.length < 8) {
      return jsonResponse({ error: "user_id and new_password (min 8 chars) are required" }, 400);
    }

    const { error: resetErr } = await adminClient.auth.admin.updateUserById(payload.user_id, {
      password: payload.new_password,
    });

    if (resetErr) {
      return jsonResponse({ error: resetErr.message }, 400);
    }

    return jsonResponse({ ok: true }, 200);
  }

  return jsonResponse({ error: "Unknown action" }, 400);
});
