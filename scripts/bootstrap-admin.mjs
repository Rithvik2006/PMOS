// One-time bootstrap: creates the very first Administrator account.
// Not part of the app — no user can create the first user, so this has to
// run outside the RLS/UI flow, directly against Supabase Auth's admin API.
//
// Usage:
//   node scripts/bootstrap-admin.mjs "admin@aiesec.net" "Full Name" "password123"
//
// Requires .env.local to have NEXT_PUBLIC_SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY set (get the service role key from:
// Supabase Dashboard > Project Settings > API > service_role key).

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const raw = readFileSync(new URL("../.env.local", import.meta.url), "utf-8");
  const env = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
  }
  return env;
}

const [, , email, fullName, password] = process.argv;

if (!email || !fullName || !password) {
  console.error(
    'Usage: node scripts/bootstrap-admin.mjs "admin@aiesec.net" "Full Name" "password123"',
  );
  process.exit(1);
}
if (password.length < 8) {
  console.error("Password must be at least 8 characters.");
  process.exit(1);
}

const env = loadEnvLocal();
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.\n" +
      "Get the service role key from: Supabase Dashboard > Project Settings > API.",
  );
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: created, error: createError } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});

if (createError || !created.user) {
  console.error("Failed to create login credentials:", createError?.message);
  process.exit(1);
}

const { error: insertError } = await admin.from("users").insert({
  id: created.user.id,
  email,
  full_name: fullName,
  role: "administrator",
  department_id: null,
});

if (insertError) {
  console.error("Failed to create administrator profile:", insertError.message);
  console.error(
    `The auth user was created (id: ${created.user.id}) but the profile insert failed — ` +
      "you may need to clean up the auth user manually from the Supabase Dashboard before retrying.",
  );
  process.exit(1);
}

console.log(`Administrator created: ${fullName} <${email}>`);
console.log("They can sign in immediately with the password you set.");
