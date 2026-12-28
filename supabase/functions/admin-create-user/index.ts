import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

import { getResetRedirectUrl } from "./redirect-policy.mjs";

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}



Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return json({ error: "Server configuration is missing." }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ error: "Missing authorization." }, 401);
    }

    const accessToken = authHeader.replace("Bearer ", "").trim();

    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });

    const { data: { user }, error: userError } =
      await userClient.auth.getUser(accessToken);

    if (userError || !user) {
      return json({ error: "Invalid authentication." }, 401);
    }

    const { data: actor, error: actorError } = await userClient
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", user.id)
      .single();

    if (actorError || !actor) {
      console.error("PROFILE LOOKUP ERROR");
      return json({ error: "Could not load current user's profile." }, 500);
    }

    if (!actor.is_active) {
      return json({ error: "Your profile is inactive." }, 403);
    }

    if (!["superadmin", "admin"].includes(actor.role)) {
      return json({ error: "You are not authorized to create users." }, 403);
    }

    const body = await req.json() as Record<string, unknown>;
    const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = typeof body.role === "string" ? body.role : "";

    if (!fullName || !email || !role) {
      return json({ error: "full_name, email and role are required." }, 400);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Invalid email address." }, 400);
    }

    if (actor.role === "superadmin" && !["admin", "resident"].includes(role)) {
      return json({ error: "Superadmin can create only admin or resident users." }, 400);
    }

    if (actor.role === "admin" && role !== "resident") {
      return json({ error: "Admin can create only resident users." }, 403);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userPage, error: listUsersError } =
      await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });

    if (listUsersError) {
      console.error("AUTH USER LOOKUP ERROR");
      return json({ error: "Could not check existing Auth users." }, 500);
    }

    const existingUser = userPage.users.find(
      (authUser) => authUser.email?.toLowerCase() === email
    );

    const redirectTo = getResetRedirectUrl(body);
    if (redirectTo === null) return json({ error: "Invalid redirect address" }, 400);

    if (existingUser) {
      const { data: existingProfile, error: existingProfileError } =
        await adminClient
          .from("profiles")
          .select("id, full_name, email, role, is_active")
          .eq("id", existingUser.id)
          .maybeSingle();

      if (existingProfileError) {
        console.error("EXISTING PROFILE LOOKUP ERROR");
        return json({ error: "Could not check the existing user profile." }, 500);
      }

      if (existingProfile) {
        return json({
          error: "A user profile with this email address already exists.",
        }, 409);
      }

      const { error: profileError } = await adminClient
        .from("profiles")
        .insert({
          id: existingUser.id,
          full_name: fullName,
          email,
          role,
          is_active: true,
          created_by: user.id,
        });

      if (profileError) {
        console.error("PROFILE REPAIR ERROR");
        return json({
          error: "Could not create profile.",
        }, 400);
      }

      const { error: resetError } =
        await adminClient.auth.resetPasswordForEmail(email, {
          redirectTo,
        });

      if (resetError) {
        console.error("PASSWORD RESET EMAIL ERROR");
        await adminClient.from("profiles").delete().eq("id", existingUser.id);
        return json({
          error: "Profile was not kept because the password setup email could not be sent.",
        }, 400);
      }

      return json({
        success: true,
        invitation_sent: true,
        profile_repaired: true,
        user: {
          id: existingUser.id,
          full_name: fullName,
          email,
          role,
          is_active: true,
        },
      }, 201);
    }

    const { data: invited, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName },
        redirectTo,
      });

    if (inviteError || !invited.user) {
      console.error("AUTH INVITE ERROR");
      return json({
        error: "Could not create user invitation.",
      }, 400);
    }

    const newUserId = invited.user.id;

    const { error: profileError } = await adminClient
      .from("profiles")
      .insert({
        id: newUserId,
        full_name: fullName,
        email,
        role,
        is_active: true,
        created_by: user.id,
      });

    if (profileError) {
      console.error("PROFILE CREATE ERROR");
      await adminClient.auth.admin.deleteUser(newUserId);
      return json({
        error: "Could not create profile.",
      }, 400);
    }

    return json({
      success: true,
      invitation_sent: true,
      profile_repaired: false,
      user: {
        id: newUserId,
        full_name: fullName,
        email,
        role,
        is_active: true,
      },
    }, 201);
  } catch (error) {
    console.error("UNEXPECTED ERROR");
    return json({ error: "Unexpected server error." }, 500);
  }
});
