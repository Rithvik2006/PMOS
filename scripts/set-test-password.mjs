// Test-only helper: sets a password directly on an existing auth user via
// the service role, bypassing the invite-email flow. Used to verify login
// end-to-end without inbox access during development. Not part of the app.
//
// Usage: node scripts/set-test-password.mjs <user-id> <new-password>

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

const [, , userId, password] = process.argv;
if (!userId || !password) {
  console.error("Usage: node scripts/set-test-password.mjs <user-id> <new-password>");
  process.exit(1);
}

const env = loadEnvLocal();
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { error } = await admin.auth.admin.updateUserById(userId, { password, email_confirm: true });
if (error) {
  console.error("Failed:", error.message);
  process.exit(1);
}
console.log("Password set.");
