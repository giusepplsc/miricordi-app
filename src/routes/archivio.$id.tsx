import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, BellRing, MoreHorizontal, Trash2, Share2, FolderInput, Check, X } from "lucide-react";
import { toast } from "sonner";
import {
  deleteArchiveItem,
  updateArchiveDocType,
} from "@/lib/archive.functions";
import { fetchArchiveItem, type ArchiveRow } from "@/lib/archive-api";
import { getDeviceId } from "@/lib/device-id";
import {
  Drawer,
  DrawerContent,
  DrawerOverlay,
  DrawerPortal,
} from "@/components/ui/drawer";
import {
  MACRO_CATEGORIES,
  defaultDocTypeForMacro,
  macroFromDocType,
  type MacroCategory,
} from "@/lib/archive-categories";

export const Route = createFileRoute("/archivio/$id")({
  component: ArchivioDetail,
});

type Row = ArchiveRow;

function softHaptic(p: number | number[] = 10) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try { navigator.vibrate?.(p); } catch { /* noop */ }
  }
}

function ArchivioDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [actionsOpen, setActionsOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFullscreen(false); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [fullscreen]);

  useEffect(() => {
    fetchArchiveItem(id, getDeviceId())
      .then((r) => setRow(r as Row))
      .catch((e) => setError(e instanceof Error ? e.message : "errore"));
  }, [id]);

  const onDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    softHaptic([8, 24, 12]);
    try {
      await deleteArchiveItem({ data: { id, deviceId: getDeviceId() } });
      toast("✓ Documento eliminato", { duration: 1600 });
      setTimeout(() => navigate({ to: "/archivio" }), 240);
    } catch {
      toast.error("Non sono riuscito a eliminare.");
      setDeleting(false);
    }
  };

  const onShare = async () => {
    setActionsOpen(false);
    if (!row) return;
    const shareData: ShareData = {
      title: row.title,
      text: row.summary ?? row.title,
      url: row.signed_url ?? undefined,
    };
    try {
      const nav: any = typeof navigator !== "undefined" ? navigator : null;
      if (nav?.share) {
        await nav.share(shareData);
      } else if (nav?.clipboard && row.signed_url) {
        await nav.clipboard.writeText(row.signed_url);
        toast("Link copiato");
      }
    } catch {
      /* utente ha annullato */
    }
  };

  const onMove = async (macro: MacroCategory) => {
    if (!row) return;
    const docType = defaultDocTypeForMacro(macro);
    setMoveOpen(false);
    setActionsOpen(false);
    try {
      await updateArchiveDocType({ data: { id, deviceId: getDeviceId(), docType } });
      setRow({ ...row, doc_type: docType as Row["doc_type"] });
      softHaptic(10);
      toast(`Spostato in ${MACRO_CATEGORIES.find((m) => m.key === macro)?.label}`, { duration: 1500 });
    } catch {
      toast.error("Non sono riuscito a spostare.");
    }
  };

  const currentMacro = row ? macroFromDocType(row.doc_type) : null;

  return (
    <div className="min-h-dvh pb-32 bg-background">
      <header className="sticky top-0 z-10 bg-background/85 backdrop-blur-xl px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 flex items-center gap-3">
        <button onClick={() => navigate({ to: "/archivio" })} className="size-9 rounded-full bg-muted/70 grid place-items-center" aria-label="Indietro">
          <ArrowLeft className="size-4" strokeWidth={2.2} />
        </button>
        <h1 className="flex-1 text-[18px] font-bold leading-tight line-clamp-1">{row?.title ?? "Archivio"}</h1>
        {row && (
          <button
            onClick={() => setActionsOpen(true)}
            className="size-9 rounded-full bg-muted/70 grid place-items-center"
            aria-label="Altro"
          >
            <MoreHorizontal className="size-4" strokeWidth={2.2} />
          </button>
        )}
      </header>

      {error && <div className="px-5 mt-6 text-sm text-destructive">{error}</div>}
      {!row && !error && <div className="px-5 mt-6 text-sm text-muted-foreground">Caricamento…</div>}

      {row && (
        <div className="px-5 mt-2 space-y-4">
          {row.signed_url && (
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="block w-full rounded-[24px] overflow-hidden bg-card border border-border tap-scale"
              aria-label="Apri a schermo intero"
            >
              <img src={row.signed_url} alt={row.title} className="w-full h-auto block bg-black/5" />
            </button>
          )}

          {row.summary && (
            <div className="rounded-2xl bg-card border border-border p-4 text-[14px] text-foreground/80">{row.summary}</div>
          )}

          <ul className="rounded-2xl bg-card border border-border divide-y divide-border text-[14px]">
            {currentMacro && (
              <li className="px-4 py-3 flex justify-between">
                <span className="text-muted-foreground">Categoria</span>
                <span className="font-medium">
                  {MACRO_CATEGORIES.find((m) => m.key === currentMacro)?.emoji}{" "}
                  {MACRO_CATEGORIES.find((m) => m.key === currentMacro)?.label}
                </span>
              </li>
            )}
            {row.vendor && <li className="px-4 py-3 flex justify-between"><span className="text-muted-foreground">Fornitore</span><span className="font-medium">{row.vendor}</span></li>}
            {row.purchase_date && <li className="px-4 py-3 flex justify-between"><span className="text-muted-foreground">Acquisto</span><span className="font-medium">{row.purchase_date}</span></li>}
            {row.expires_at && <li className="px-4 py-3 flex justify-between"><span className="text-muted-foreground">Scadenza</span><span className="font-medium">{new Date(row.expires_at).toLocaleString("it-IT")}</span></li>}
            {row.amount_cents != null && <li className="px-4 py-3 flex justify-between"><span className="text-muted-foreground">Importo</span><span className="font-medium">€ {(row.amount_cents / 100).toFixed(2)}</span></li>}
            <li className="px-4 py-3 flex justify-between"><span className="text-muted-foreground">Salvato</span><span className="font-medium">{new Date(row.created_at).toLocaleDateString("it-IT")}</span></li>
          </ul>

          {row.linked_reminder_id ? (
            <Link to="/reminder/$id" params={{ id: row.linked_reminder_id }} className="w-full rounded-2xl bg-primary-soft text-primary px-4 py-3.5 flex items-center gap-3 tap-scale">
              <BellRing className="size-4" />
              <span className="font-semibold text-[14px]">Vedi promemoria collegato</span>
            </Link>
          ) : (
            <Link to="/personalizzato" className="w-full rounded-2xl bg-card border border-border px-4 py-3.5 flex items-center gap-3 tap-scale">
              <BellRing className="size-4 text-muted-foreground" />
              <span className="font-semibold text-[14px]">Crea un promemoria collegato</span>
            </Link>
          )}
        </div>
      )}

      {/* Bottom sheet azioni: Sposta · Condividi · Elimina */}
      <Drawer open={actionsOpen} onOpenChange={setActionsOpen}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
          <DrawerContent className="rounded-t-[28px] border-0 bg-background px-5 pb-8 pt-2 shadow-2xl">
            <div className="mx-auto mt-1.5 mb-4 h-1.5 w-10 rounded-full bg-muted" />
            <div className="bg-card rounded-2xl shadow-soft divide-y divide-border overflow-hidden">
              <button
                type="button"
                onClick={() => { setActionsOpen(false); setMoveOpen(true); }}
                className="w-full flex items-center gap-3 px-5 py-4 text-left tap-scale"
              >
                <FolderInput className="size-5 text-muted-foreground" strokeWidth={2} />
                <span className="text-[15px] font-medium">Sposta categoria</span>
              </button>
              <button
                type="button"
                onClick={onShare}
                className="w-full flex items-center gap-3 px-5 py-4 text-left tap-scale"
              >
                <Share2 className="size-5 text-muted-foreground" strokeWidth={2} />
                <span className="text-[15px] font-medium">Condividi</span>
              </button>
              <button
                type="button"
                onClick={() => { setActionsOpen(false); setConfirmOpen(true); }}
                className="w-full flex items-center gap-3 px-5 py-4 text-left tap-scale text-destructive"
              >
                <Trash2 className="size-5" strokeWidth={2} />
                <span className="text-[15px] font-medium">Elimina documento</span>
              </button>
            </div>
            <button
              onClick={() => setActionsOpen(false)}
              className="mt-3 w-full rounded-2xl bg-muted/70 py-3.5 text-[15px] font-semibold tap-scale"
            >
              Annulla
            </button>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>

      {/* Bottom sheet sposta categoria */}
      <Drawer open={moveOpen} onOpenChange={setMoveOpen}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
          <DrawerContent className="rounded-t-[28px] border-0 bg-background px-5 pb-8 pt-2 shadow-2xl">
            <div className="mx-auto mt-1.5 mb-3 h-1.5 w-10 rounded-full bg-muted" />
            <div className="text-center mb-4">
              <h2 className="text-[17px] font-bold tracking-tight">Sposta in…</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">Scegli una categoria</p>
            </div>
            <div className="bg-card rounded-2xl shadow-soft divide-y divide-border overflow-hidden">
              {MACRO_CATEGORIES.map((m) => {
                const isCurrent = currentMacro === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => onMove(m.key)}
                    className="w-full flex items-center gap-3 px-5 py-3.5 text-left tap-scale"
                  >
                    <span className="text-[18px] leading-none">{m.emoji}</span>
                    <span className="flex-1 text-[15px] font-medium">{m.label}</span>
                    {isCurrent && <Check className="size-4 text-primary" strokeWidth={2.4} />}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setMoveOpen(false)}
              className="mt-3 w-full rounded-2xl bg-muted/70 py-3.5 text-[15px] font-semibold tap-scale"
            >
              Annulla
            </button>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>

      {/* Bottom sheet conferma eliminazione */}
      <Drawer open={confirmOpen} onOpenChange={(o) => !deleting && setConfirmOpen(o)}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
          <DrawerContent className="rounded-t-[28px] border-0 bg-background px-5 pb-8 pt-2 shadow-2xl">
            <div className="mx-auto mt-1.5 mb-4 h-1.5 w-10 rounded-full bg-muted" />
            <div className="text-center px-2">
              <div className="text-[28px] mb-1">🗑️</div>
              <h2 className="text-[18px] font-bold tracking-tight">Eliminare questo documento?</h2>
              <p className="mt-2 text-[14px] text-muted-foreground leading-relaxed">
                Verranno rimossi la foto, i dati analizzati
                {row?.linked_reminder_id ? " e il collegamento al promemoria" : ""}.
              </p>
              {row?.linked_reminder_id && (
                <div className="mt-4 mx-auto inline-flex items-center gap-2 rounded-full bg-primary-soft text-primary px-3 py-1.5 text-[12px] font-semibold">
                  <BellRing className="size-3.5" />
                  Collegato a un promemoria
                </div>
              )}
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                onClick={() => setConfirmOpen(false)}
                disabled={deleting}
                className="rounded-2xl bg-muted/70 py-3.5 text-[15px] font-semibold tap-scale"
              >
                Annulla
              </button>
              <button
                onClick={onDelete}
                disabled={deleting}
                className="rounded-2xl bg-destructive text-destructive-foreground py-3.5 text-[15px] font-semibold tap-scale disabled:opacity-60"
              >
                {deleting ? "Elimino…" : "Elimina"}
              </button>
            </div>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>

      {/* Viewer fullscreen documento */}
      {fullscreen && row?.signed_url && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center animate-fade-in"
          onClick={() => setFullscreen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setFullscreen(false); }}
            aria-label="Chiudi"
            className="absolute top-[calc(env(safe-area-inset-top)+12px)] right-4 size-10 rounded-full bg-white/15 backdrop-blur grid place-items-center text-white tap-scale z-10"
          >
            <X className="size-5" strokeWidth={2.2} />
          </button>
          <div className="w-full h-full overflow-auto overscroll-contain flex items-start justify-center px-2 py-[calc(env(safe-area-inset-top)+64px)]">
            <img
              src={row.signed_url}
              alt={row.title}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-none h-auto object-contain select-none"
              draggable={false}
            />
          </div>
        </div>
      )}
    </div>
  );
}
