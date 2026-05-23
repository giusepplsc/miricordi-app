import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const bodySchema = z.object({ id: z.string().uuid(), deviceId: z.string().min(1).max(128) });

function fileUrl(requestUrl: string, id: string, deviceId: string, updatedAt: string | null) {
  const url = new URL("/api/public/archive/file", requestUrl);
  url.searchParams.set("id", id);
  url.searchParams.set("deviceId", deviceId);
  if (updatedAt) url.searchParams.set("v", updatedAt);
  return `${url.pathname}${url.search}`;
}

export const Route = createFileRoute("/api/public/archive/get")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = bodySchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

        const { data: it, error } = await supabaseAdmin
          .from("archive_items")
          .select("*")
          .eq("id", parsed.data.id)
          .eq("device_id", parsed.data.deviceId)
          .single();

        if (error || !it) return Response.json(null, { status: 404 });

        return Response.json({
          id: String(it.id),
          device_id: String(it.device_id),
          storage_path: String(it.storage_path),
          mime: String(it.mime),
          doc_type: it.doc_type,
          title: String(it.title),
          vendor: it.vendor ?? null,
          purchase_date: it.purchase_date ?? null,
          expires_at: it.expires_at ?? null,
          amount_cents: it.amount_cents ?? null,
          summary: it.summary ?? null,
          linked_reminder_id: it.linked_reminder_id ?? null,
          archive_visible: it.archive_visible ?? true,
          created_at: String(it.created_at),
          updated_at: String(it.updated_at),
          signed_url: fileUrl(request.url, String(it.id), String(it.device_id), it.updated_at ?? null),
        });
      },
    },
  },
});