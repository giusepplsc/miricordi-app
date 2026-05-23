// Beacon endpoint chiamato dal Service Worker quando l'utente
// tappa (action='opened') o chiude (action='dismissed') un nudge engagement.
// Validazione minima: il nudge_id deve esistere come 'sent' per quel device
// nelle ultime 48h, altrimenti rifiutiamo.

import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const Body = z.object({
  deviceId: z.string().min(1).max(128),
  nudgeId: z.string().min(1).max(64).regex(/^[a-z0-9:_-]+$/i),
  action: z.enum(["opened", "dismissed"]),
});

const cors = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export const Route = createFileRoute("/api/public/push/engagement/track")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        let parsed;
        try {
          parsed = Body.parse(await request.json());
        } catch {
          return new Response(JSON.stringify({ ok: false }), { status: 400, headers: cors });
        }

        // Verifica: il nudge deve esistere come 'sent' recente per questo device
        const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
        const { data: sentRows } = await supabaseAdmin
          .from("engagement_log")
          .select("id")
          .eq("device_id", parsed.deviceId)
          .eq("nudge_id", parsed.nudgeId)
          .eq("status", "sent")
          .gte("sent_at", since)
          .limit(1);

        if (!sentRows || sentRows.length === 0) {
          return new Response(JSON.stringify({ ok: false }), { status: 404, headers: cors });
        }

        await supabaseAdmin.from("engagement_log").insert({
          device_id: parsed.deviceId,
          nudge_id: parsed.nudgeId,
          status: parsed.action,
        });

        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: cors });
      },
    },
  },
});
