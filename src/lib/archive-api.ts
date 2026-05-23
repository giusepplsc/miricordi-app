import type { ArchiveItem } from "@/lib/archive.functions";

export type ArchiveRow = ArchiveItem & { signed_url: string | null };

async function postArchiveApi<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Archive API ${res.status}`);
  return res.json() as Promise<T>;
}

export function fetchArchiveItems(deviceId: string): Promise<ArchiveRow[]> {
  return postArchiveApi<ArchiveRow[]>("/api/public/archive/list", { deviceId });
}

export function fetchArchiveItem(id: string, deviceId: string): Promise<ArchiveRow | null> {
  return postArchiveApi<ArchiveRow | null>("/api/public/archive/get", { id, deviceId });
}