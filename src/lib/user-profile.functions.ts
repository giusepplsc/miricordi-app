import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const DeviceInput = z.object({
  deviceId: z.string().min(1).max(128),
});

const SaveInput = z.object({
  deviceId: z.string().min(1).max(128),
  displayName: z.string().trim().max(80).optional().nullable(),
  email: z.string().trim().email().max(255).optional().or(z.literal("")).nullable(),
  comune: z.string().trim().max(80).optional().nullable(),
});

export const getUserProfile = createServerFn({ method: "POST" })
  .inputValidator((input) => DeviceInput.parse(input))
  .handler(async ({ data }) => {
    const { data: row, error } = await supabaseAdmin
      .from("user_profiles")
      .select("display_name, email, comune")
      .eq("device_id", data.deviceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return {
      displayName: row?.display_name ?? "",
      email: row?.email ?? "",
      comune: row?.comune ?? "",
    };
  });

export const saveUserProfile = createServerFn({ method: "POST" })
  .inputValidator((input) => SaveInput.parse(input))
  .handler(async ({ data }) => {
    const payload = {
      device_id: data.deviceId,
      display_name: data.displayName?.trim() || null,
      email: data.email?.trim() ? data.email.trim() : null,
      comune: data.comune?.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabaseAdmin
      .from("user_profiles")
      .upsert(payload, { onConflict: "device_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
