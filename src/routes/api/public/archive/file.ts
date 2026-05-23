import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const querySchema = z.object({
  id: z.string().uuid(),
  deviceId: z.string().min(1).max(128),
});

export const Route = createFileRoute("/api/public/archive/file")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const parsed = querySchema.safeParse({
          id: url.searchParams.get("id"),
          deviceId: url.searchParams.get("deviceId"),
        });
        if (!parsed.success) return new Response("Invalid request", { status: 400 });

        const { data: item, error } = await supabaseAdmin
          .from("archive_items")
          .select("storage_path, mime")
          .eq("id", parsed.data.id)
          .eq("device_id", parsed.data.deviceId)
          .single();

        if (error || !item) return new Response("Not found", { status: 404 });

        const downloaded = await supabaseAdmin.storage.from("archive").download(item.storage_path);
        if (downloaded.error || !downloaded.data) return new Response("File not found", { status: 404 });

        return new Response(downloaded.data, {
          headers: {
            "Content-Type": item.mime || "application/octet-stream",
            "Cache-Control": "private, max-age=300",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});