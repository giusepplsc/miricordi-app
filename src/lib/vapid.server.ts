// Server-only VAPID key loader. Reads keys from app_config (DB) so they can
// be rotated without redeploys or manual secret edits. Falls back to env vars
// for backwards compatibility.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { VapidKeys } from "@block65/webcrypto-web-push";

let _cache: { publicKey: string; privateKey: string; at: number } | null = null;
const TTL_MS = 60_000;

export async function loadVapid(): Promise<VapidKeys> {
  const now = Date.now();
  if (_cache && now - _cache.at < TTL_MS) {
    return {
      subject: process.env.VAPID_SUBJECT || "mailto:test@example.com",
      publicKey: _cache.publicKey,
      privateKey: _cache.privateKey,
    };
  }
  const { data } = await supabaseAdmin
    .from("app_config")
    .select("key, value")
    .in("key", ["vapid_public_key", "vapid_private_key"]);
  const map = new Map<string, string>((data ?? []).map((r) => [r.key as string, r.value as string]));
  const publicKey: string = map.get("vapid_public_key") ?? process.env.VAPID_PUBLIC_KEY ?? "";
  const privateKey: string = map.get("vapid_private_key") ?? process.env.VAPID_PRIVATE_KEY ?? "";
  if (!publicKey || !privateKey) throw new Error("VAPID keys not configured in app_config");
  _cache = { publicKey, privateKey, at: now };
  return {
    subject: process.env.VAPID_SUBJECT || "mailto:test@example.com",
    publicKey,
    privateKey,
  };
}

export async function loadVapidPublic(): Promise<string> {
  const v = await loadVapid();
  return v.publicKey ?? "";
}
