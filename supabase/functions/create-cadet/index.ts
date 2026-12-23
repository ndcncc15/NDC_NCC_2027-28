import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = request.headers.get("Authorization");
  if (!supabaseUrl || !serviceRoleKey || !anonKey || !authorization) {
    return jsonResponse({ error: "Authentication or server configuration is missing." }, 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return jsonResponse({ error: "Sign in to continue." }, 401);

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerProfile, error: roleError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (roleError) {
    console.error("CTO role lookup failed", roleError);
    return jsonResponse({ error: "Could not verify CTO permissions." }, 500);
  }
  if (callerProfile?.role !== "cto") return jsonResponse({ error: "Only the NCC CTO can create cadet accounts." }, 403);

  let input: { fullName?: string; email?: string; password?: string; cadetId?: string };
  try {
    input = await request.json();
  } catch {
    return jsonResponse({ error: "Provide valid account details." }, 400);
  }

  const fullName = input.fullName?.trim();
  const email = input.email?.trim().toLowerCase();
  const password = input.password;
  const cadetId = input.cadetId?.trim();
  if (!fullName || fullName.length > 120 || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || !password || password.length < 12 || password.length > 128
    || !cadetId || cadetId.length > 40) {
    return jsonResponse({ error: "Enter a name, valid email, cadet ID, and password (12–128 characters)." }, 400);
  }

  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, cadet_id: cadetId },
  });
  if (error || !data.user) {
    console.error("Cadet account creation failed", error);
    return jsonResponse({ error: error?.message ?? "Could not create the cadet account." }, 400);
  }
  return jsonResponse({ message: "Cadet account created.", cadetId: data.user.id }, 201);
});
