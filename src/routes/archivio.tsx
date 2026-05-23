import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Camera, Search, FileImage, ChevronDown, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { deleteArchiveItem } from "@/lib/archive.functions";
import { fetchArchiveItems, type ArchiveRow } from "@/lib/archive-api";
import { getDeviceId } from "@/lib/device-id";
import {
  MACRO_CATEGORIES,
  macroFromDocType,
  type MacroCategory,
} from "@/lib/archive-categories";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/archivio")({
  component: ArchivioPage,
});

type Row = ArchiveRow;

const TYPE_LABEL: Record<string, string> = {
  parking_ticket: "Parcheggio",
  warranty: "Garanzia",
  receipt: "Ricevuta",
  pharmacy_receipt: "Farmacia",
  booking: "Prenotazione",
  document: "Documento",
  other: "Altro",
};

function ArchivioPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Record<MacroCategory, boolean>>({
    documenti: true,
    garanzie: false,
    auto_viaggi: false,
    salute: false,
    acquisti: false,
    altro: false,
  });
  const [pendingDelete, setPendingDelete] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewerRow, setViewerRow] = useState<Row | null>(null);

  useEffect(() => {
    fetchArchiveItems(getDeviceId())
      .then((r) => setRows(r as Row[]))
      .catch(() => setRows([]));
  }, []);

  useEffect(() => {
    if (!viewerRow) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewerRow(null);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [viewerRow]);

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    const id = pendingDelete.id;
    try {
      await deleteArchiveItem({ data: { id, deviceId: getDeviceId() } });
      setRows((prev) => (prev ? prev.filter((r) => r.id !== id) : prev));
      toast.success("Documento eliminato");
      setPendingDelete(null);
    } catch {
      toast.error("Non sono riuscito a eliminare il documento");
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    if (!rows) return [];
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) =>
      [r.title, r.vendor, TYPE_LABEL[r.doc_type], r.summary]
        .filter(Boolean)
        .some((x) => (x as string).toLowerCase().includes(s)),
    );
  }, [rows, q]);

  const grouped = useMemo(() => {
    const map = new Map<MacroCategory, Row[]>();
    for (const m of MACRO_CATEGORIES) map.set(m.key, []);
    for (const r of filtered) {
      const k = macroFromDocType(r.doc_type);
      map.get(k)!.push(r);
    }
    return map;
  }, [filtered]);

  const totalCount = rows?.length ?? 0;
  const isSearching = q.trim().length > 0;

  return (
    <div className="min-h-dvh pb-32 bg-background">
      <header className="sticky top-0 z-10 bg-background/85 backdrop-blur-xl px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 flex items-center gap-3">
        <button
          onClick={() => navigate({ to: "/" })}
          className="size-9 rounded-full bg-muted/70 grid place-items-center"
          aria-label="Indietro"
        >
          <ArrowLeft className="size-4" strokeWidth={2.2} />
        </button>
        <div className="flex-1">
          <h1 className="text-[20px] font-bold leading-tight">Archivio</h1>
          <p className="text-[13px] text-muted-foreground">
            Le cose importanti che non vuoi perdere.
          </p>
        </div>
        <Link
          to="/scatta"
          className="size-9 rounded-full bg-primary text-primary-foreground grid place-items-center"
          aria-label="Scatta"
        >
          <Camera className="size-4" strokeWidth={2.4} />
        </Link>
      </header>

      <div className="px-5 mt-2">
        <div className="flex items-center gap-2 bg-card border border-border rounded-2xl px-4 py-2.5">
          <Search className="size-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cerca tra documenti, ricevute…"
            className="flex-1 bg-transparent outline-none text-[14px]"
          />
        </div>
      </div>

      {rows === null && (
        <div className="px-5 mt-8 text-center text-sm text-muted-foreground">Caricamento…</div>
      )}

      {rows !== null && totalCount === 0 && (
        <div className="px-5 mt-10 text-center">
          <div className="mx-auto size-16 rounded-full bg-muted/60 grid place-items-center">
            <FileImage className="size-7 text-muted-foreground" />
          </div>
          <div className="mt-4 text-[16px] font-semibold">L'Archivio è ancora vuoto</div>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Scatta una foto a una garanzia, ricevuta o ticket: ce ne ricorderemo noi.
          </p>
          <Link
            to="/scatta"
            className="inline-flex items-center gap-2 mt-5 px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-[14px] font-semibold"
          >
            <Camera className="size-4" /> Scatta ora
          </Link>
        </div>
      )}

      {rows !== null && totalCount > 0 && (
        <div className="px-5 mt-4 space-y-3">
          {MACRO_CATEGORIES.map((macro) => {
            const items = grouped.get(macro.key) ?? [];
            if (items.length === 0 && !isSearching) return null;
            const isOpen = isSearching ? items.length > 0 : open[macro.key];
            return (
              <section
                key={macro.key}
                className="rounded-[20px] bg-card border border-border overflow-hidden"
              >
                <button
                  onClick={() =>
                    !isSearching &&
                    setOpen((prev) => ({ ...prev, [macro.key]: !prev[macro.key] }))
                  }
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left tap-scale"
                  aria-expanded={isOpen}
                >
                  <span className="text-[20px] leading-none">{macro.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-semibold leading-tight">{macro.label}</div>
                    <div className="text-[12px] text-muted-foreground mt-0.5">
                      {items.length === 0
                        ? "Nessun elemento"
                        : items.length === 1
                          ? "1 elemento"
                          : `${items.length} elementi`}
                    </div>
                  </div>
                  {!isSearching && (
                    <ChevronDown
                      className={`size-4 text-muted-foreground transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      strokeWidth={2.2}
                    />
                  )}
                </button>

                {isOpen && items.length > 0 && (
                  <ul className="divide-y divide-border/60 border-t border-border/60">
                    {items.map((r) => (
                      <li key={r.id}>
                        <div className="flex items-center bg-card">
                          <button
                            type="button"
                            onClick={() => setViewerRow(r)}
                            className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left tap-scale"
                            aria-label={`Apri ${r.title}`}
                          >
                            <div className="size-12 rounded-xl overflow-hidden bg-muted/50 shrink-0 grid place-items-center">
                              {r.signed_url ? (
                                <img
                                  src={r.signed_url}
                                  alt=""
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                              ) : (
                                <FileImage className="size-5 text-muted-foreground" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-[14px] font-semibold leading-tight line-clamp-1">
                                {r.title}
                              </div>
                              <div className="text-[12px] text-muted-foreground mt-0.5 line-clamp-1">
                                {r.expires_at
                                  ? `Scade ${new Date(r.expires_at).toLocaleDateString("it-IT")}`
                                  : (TYPE_LABEL[r.doc_type] ?? "Documento")}
                                {r.vendor ? ` · ${r.vendor}` : ""}
                              </div>
                            </div>
                            <ChevronDown
                              className="size-4 -rotate-90 text-muted-foreground shrink-0"
                              strokeWidth={2.2}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(r)}
                            className="mr-2 size-10 shrink-0 rounded-full text-muted-foreground grid place-items-center tap-scale"
                            aria-label={`Elimina ${r.title}`}
                          >
                            <Trash2 className="size-4" strokeWidth={2.1} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {isOpen && items.length === 0 && isSearching && (
                  <div className="px-4 py-3 text-[12px] text-muted-foreground border-t border-border/60">
                    Nessun risultato.
                  </div>
                )}
              </section>
            );
          })}

          {isSearching && filtered.length === 0 && (
            <div className="text-center py-8 text-[13px] text-muted-foreground">
              Nessun risultato per "{q}".
            </div>
          )}
        </div>
      )}

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => {
          if (!o && !deleting) setPendingDelete(null);
        }}
      >
        <AlertDialogContent className="max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[17px] font-semibold tracking-tight">
              Eliminare questo documento?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[13.5px] leading-snug">
              {pendingDelete?.title
                ? `"${pendingDelete.title}" verrà rimosso dall'Archivio. L'operazione non è reversibile.`
                : "Il documento verrà rimosso dall'Archivio. L'operazione non è reversibile."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2 sm:gap-2">
            <AlertDialogCancel
              disabled={deleting}
              className="flex-1 rounded-2xl mt-0"
            >
              Annulla
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              className="flex-1 rounded-2xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Elimino…" : "Elimina"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {viewerRow?.signed_url && (
        <div
          className="fixed inset-0 z-[120] bg-foreground/95 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={viewerRow.title}
        >
          <button
            type="button"
            onClick={() => setViewerRow(null)}
            className="fixed top-[calc(env(safe-area-inset-top)+12px)] right-4 z-[121] size-11 rounded-full bg-background/15 text-background backdrop-blur grid place-items-center tap-scale"
            aria-label="Chiudi documento"
          >
            <X className="size-5" strokeWidth={2.3} />
          </button>
          <div className="h-dvh w-dvw overflow-auto overscroll-contain px-2 py-[calc(env(safe-area-inset-top)+64px)]">
            <img
              src={viewerRow.signed_url}
              alt={viewerRow.title}
              className="mx-auto w-full max-w-none h-auto select-none"
              draggable={false}
            />
          </div>
        </div>
      )}
    </div>
  );
}
