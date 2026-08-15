// Test-only helper: creates a confirmed auth user WITHOUT sending an email
// (admin.createUser instead of inviteUserByEmail), to work around Supabase's
// free-tier email rate limit while testing. Mirrors createUser()'s DB
// side effects (users row + auto team for senior_manager). Not part of the app.
//
// Usage: node scripts/create-test-user.mjs <email> "<full name>" <role> [department_id] [reports_to_id]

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

const [, , email, fullName, role, departmentId, reportsToId] = process.argv;
if (!email || !fullName || !role) {
  console.error('Usage: node scripts/create-test-user.mjs <email> "<full name>" <role> [department_id] [reports_to_id]');
  process.exit(1);
}

const env = loadEnvLocal();
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: created, error: createError } = await admin.auth.admin.createUser({
  email,
  password: "TestPass123!",
  email_confirm: true,
});
if (createError || !created.user) {
  console.error("Failed to create auth user:", createError?.message);
  process.exit(1);
}

const { error: insertError } = await admin.from("users").insert({
  id: created.user.id,
  email,
  full_name: fullName,
  role,
  department_id: departmentId || null,
});
if (insertError) {
  console.error("Failed to create profile:", insertError.message);
  process.exit(1);
}

if (role === "senior_manager") {
  const { error: teamError } = await admin.from("teams").insert({
    team_leader_id: created.user.id,
    department_id: departmentId,
  });
  if (teamError) {
    console.error("Failed to create team:", teamError.message);
    process.exit(1);
  }
  if (reportsToId) {
    const { error: hierarchyError } = await admin.from("hierarchy").insert({
      user_id: created.user.id,
      reports_to_id: reportsToId,
      department_id: departmentId,
    });
    if (hierarchyError) {
      console.error("Failed to create hierarchy row:", hierarchyError.message);
      process.exit(1);
    }
  }
}

console.log(`Created ${role}: ${fullName} <${email}> (password: TestPass123!)`);
console.log(`id: ${created.user.id}`);
