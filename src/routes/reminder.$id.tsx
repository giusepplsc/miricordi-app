import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Calendar as CalIcon,
  Clock,
  Bell,
  FileText,
  MoreHorizontal,
  Tag,
  Copy,
  Trash2,
  Pencil,
  Check,
  Image as ImageIcon,
  ArrowUpRight,
} from "lucide-react";
import { CATEGORIES, CATEGORY_LIST, type CategoryKey } from "@/lib/categories";
import { PageHeader } from "@/components/page-header";
import { Drawer, DrawerContent, DrawerOverlay, DrawerPortal } from "@/components/ui/drawer";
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
import {
  useReminders,
  updateReminder,
  removeReminder,
  duplicateReminder,
  completeReminder,
  formatReminderDate,
} from "@/lib/reminders-store";
import { getArchiveItemByReminder, type ArchiveItem } from "@/lib/archive.functions";
import { getDeviceId } from "@/lib/device-id";

export const Route = createFileRoute("/reminder/$id")({
  component: ReminderDetail,
});

type ArchiveRow = ArchiveItem & { signed_url: string | null };

function softHaptic(pattern: number | number[] = 12) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate?.(pattern);
    } catch {
      /* noop */
    }
  }
}

function ReminderDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const stored = useReminders();

  const data = useMemo(() => {
    const s = stored.find((x) => x.id === id);
    if (!s) return null;
    const cat = CATEGORIES[s.category];
    return {
      id: s.id,
      title: s.title,
      category: s.category,
      date: s.date ?? "",
      time: s.time ?? "",
      notify: s.notify ?? "All’orario esatto",
      note: s.note ?? "",
      displayDate: formatReminderDate(s.date, s.time),
      icon: cat.icon,
      color: cat.color,
      soft: cat.soft,
      label: cat.label,
      completedAt: s.completedAt,
    };
  }, [id, stored]);

  const [archive, setArchive] = useState<ArchiveRow | null>(null);
  useEffect(() => {
    let cancelled = false;
    getArchiveItemByReminder({ data: { reminderId: id, deviceId: getDeviceId() } })
      .then((r) => {
        if (!cancelled) setArchive(r as ArchiveRow | null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [completing, setCompleting] = useState(false);

  const [title, setTitle] = useState(data?.title ?? "");
  const [category, setCategory] = useState<CategoryKey>(data?.category ?? "personalizzato");
  const [date, setDate] = useState(data?.date ?? "");
  const [time, setTime] = useState(data?.time ?? "");
  const [notify, setNotify] = useState(data?.notify ?? "All’orario esatto");
  const [note, setNote] = useState(data?.note ?? "");

  if (!data) {
    return (
      <div className="pb-32">
        <PageHeader back />
        <div className="px-6 pt-10 text-center">
          <h2 className="text-[18px] font-semibold">Promemoria non trovato</h2>
          <p className="mt-2 text-sm text-muted-foreground">Questo promemoria non esiste più.</p>
        </div>
      </div>
    );
  }

  const Icon = data.icon;
  const isImage = !!archive?.mime?.startsWith("image/");
  const amountEur = archive?.amount_cents != null ? archive.amount_cents / 100 : null;

  const openEdit = () => {
    setTitle(data.title);
    setCategory(data.category);
    setDate(data.date);
    setTime(data.time);
    setNotify(data.notify);
    setNote(data.note);
    setEditOpen(true);
  };

  const handleSave = () => {
    if (!title.trim()) return;
    updateReminder(data.id, {
      title: title.trim(),
      category,
      date: date || undefined,
      time: time || undefined,
      notify,
      note: note || undefined,
    });
    setEditOpen(false);
    softHaptic(12);
    toast("✨ Promemoria aggiornato", { duration: 1800 });
    setTimeout(() => navigate({ to: "/" }), 220);
  };

  const handleDuplicate = () => {
    const created = duplicateReminder(data.id);
    setEditOpen(false);
    if (created) navigate({ to: "/reminder/$id", params: { id: created.id } });
  };

  const handleDelete = () => {
    removeReminder(data.id);
    setConfirmOpen(false);
    setEditOpen(false);
    navigate({ to: "/" });
  };

  const handleComplete = () => {
    if (completing || data.completedAt) return;
    setCompleting(true);
    softHaptic([8, 30, 14]);
    completeReminder(data.id);
    toast("✓ Tutto a posto", { duration: 1600 });
    setTimeout(() => navigate({ to: "/" }), 360);
  };

  return (
    <div className="min-h-dvh pb-[calc(env(safe-area-inset-bottom)+28px)]">
      <PageHeader
        back
        right={
          <button
            onClick={openEdit}
            className="size-10 grid place-items-center rounded-full tap-scale"
            aria-label="Altro"
          >
            <MoreHorizontal className="size-5" />
          </button>
        }
      />

      {/* HERO: preview documento se presente, altrimenti icona categoria */}
      {archive && isImage && archive.signed_url ? (
        <section className="px-5 pt-1">
          <Link
            to="/archivio/$id"
            params={{ id: archive.id }}
            className="block rounded-2xl overflow-hidden bg-card border border-border shadow-soft tap-scale mx-auto"
            style={{ maxWidth: 160 }}
          >
            <img
              src={archive.signed_url}
              alt={data.title}
              className="w-full h-auto max-h-[140px] object-cover bg-black/5"
            />
          </Link>
        </section>
      ) : (
        <section className="px-5 pt-2 text-center">
          <div className={`size-16 mx-auto rounded-full ${data.soft} grid place-items-center`}>
            <Icon className={`size-7 ${data.color}`} strokeWidth={2} />
          </div>
        </section>
      )}

      {/* Titolo + sottotitolo umano */}
      <section className="px-5 mt-3 text-center">
        <span
          className={`inline-block text-[10.5px] font-bold uppercase tracking-wider ${data.color} ${data.soft} px-2.5 py-0.5 rounded-full`}
        >
          {data.label}
        </span>
        <h1 className="mt-2 text-[18px] font-bold tracking-tight leading-snug">{data.title}</h1>
      </section>

      {/* Info essenziali — solo importo / data / scadenza */}
      <section className="mx-5 mt-3 bg-card rounded-2xl shadow-soft overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-border">
          <div className="px-4 py-2.5">
            <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground">
              Quando
            </div>
            <div className="mt-0.5 text-[14px] font-semibold leading-tight">
              {data.displayDate || "Senza data"}
            </div>
          </div>
          <div className="px-4 py-2.5">
            <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground">
              {amountEur != null ? "Importo" : archive?.expires_at ? "Scadenza" : "Avviso"}
            </div>
            <div className="mt-0.5 text-[14px] font-semibold leading-tight">
              {amountEur != null
                ? `€ ${amountEur.toFixed(2)}`
                : archive?.expires_at
                  ? new Date(archive.expires_at).toLocaleDateString("it-IT")
                  : data.notify}
            </div>
          </div>
        </div>
      </section>

      {/* CTA principale: Segna completato */}
      <div className="px-5 mt-3">
        <button
          onClick={handleComplete}
          disabled={!!data.completedAt || completing}
          className={`w-full flex items-center justify-center gap-2 rounded-2xl py-2.5 text-[15px] font-semibold tap-scale shadow-float transition-opacity ${
            data.completedAt
              ? "bg-muted text-muted-foreground cursor-default"
              : "bg-primary text-primary-foreground"
          }`}
        >
          <Check className="size-5" strokeWidth={2.4} />
          {data.completedAt ? "Già a posto" : "Tutto a posto"}
        </button>

        {/* CTA secondarie */}
        <div className="mt-2.5 bg-card rounded-2xl shadow-soft divide-y divide-border overflow-hidden">
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-left tap-scale text-destructive"
          >
            <Trash2 className="size-5" strokeWidth={2} />
            <span className="flex-1 text-[14.5px] font-medium">Cancella promemoria</span>
          </button>
          {archive ? (
            <Link
              to="/archivio/$id"
              params={{ id: archive.id }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-left tap-scale"
            >
              <ImageIcon className="size-5 text-muted-foreground" strokeWidth={2} />
              <span className="flex-1 text-[14.5px] font-medium">Apri documento in Archivio</span>
              <ArrowUpRight className="size-4 text-muted-foreground" />
            </Link>
          ) : null}
          <button
            type="button"
            onClick={openEdit}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-left tap-scale"
          >
            <Pencil className="size-5 text-muted-foreground" strokeWidth={2} />
            <span className="flex-1 text-[14.5px] font-medium">Modifica promemoria</span>
          </button>
        </div>

        {data.note && (
          <div className="mt-4 bg-card rounded-2xl shadow-soft px-4 py-3">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
              Nota
            </div>
            <div className="text-[14px] leading-relaxed">{data.note}</div>
          </div>
        )}
      </div>

      <Drawer open={editOpen} onOpenChange={setEditOpen}>
        <DrawerPortal>
          <DrawerOverlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
          <DrawerContent className="rounded-t-[28px] border-0 bg-background px-5 pb-8 pt-2 shadow-2xl">
            <div className="mx-auto mt-1.5 mb-3 h-1.5 w-10 rounded-full bg-muted" />

            <div className="flex items-center justify-between mb-4">
              <button
                onClick={() => setEditOpen(false)}
                className="text-[15px] text-muted-foreground tap-scale"
              >
                Annulla
              </button>
              <div className="text-[15px] font-semibold tracking-tight">Modifica</div>
              <button
                onClick={handleSave}
                disabled={!title.trim()}
                className={`text-[15px] font-semibold tap-scale transition-opacity ${
                  title.trim() ? "text-primary" : "text-muted-foreground/50"
                }`}
              >
                Salva
              </button>
            </div>

            <div className="space-y-4 max-h-[70vh] overflow-y-auto pb-2">
              <div className="bg-card rounded-2xl shadow-soft px-4 py-3">
                <div className="text-xs text-muted-foreground mb-1.5 flex items-center gap-2">
                  <Pencil className="size-3.5" /> Titolo
                </div>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Titolo promemoria"
                  className="w-full bg-transparent text-[16px] font-semibold focus:outline-none"
                />
              </div>

              <div className="bg-card rounded-2xl shadow-soft px-5 divide-y divide-border">
                <label className="w-full flex items-center gap-4 py-3.5">
                  <CalIcon className="size-5 text-muted-foreground shrink-0" strokeWidth={2} />
                  <div className="flex-1">
                    <div className="text-xs text-muted-foreground">Data</div>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="bg-transparent text-[15px] font-semibold focus:outline-none w-full"
                    />
                  </div>
                </label>
                <label className="w-full flex items-center gap-4 py-3.5">
                  <Clock className="size-5 text-muted-foreground shrink-0" strokeWidth={2} />
                  <div className="flex-1">
                    <div className="text-xs text-muted-foreground">Orario</div>
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="bg-transparent text-[15px] font-semibold focus:outline-none w-full"
                    />
                  </div>
                </label>
                <label className="w-full flex items-center gap-4 py-3.5">
                  <Bell className="size-5 text-muted-foreground shrink-0" strokeWidth={2} />
                  <div className="flex-1">
                    <div className="text-xs text-muted-foreground">Notifica</div>
                    <select
                      value={notify}
                      onChange={(e) => setNotify(e.target.value)}
                      className="bg-transparent text-[15px] font-semibold focus:outline-none w-full appearance-none"
                    >
                      <option>All’orario esatto</option>
                      <option>10 minuti prima</option>
                      <option>1 ora prima</option>
                      <option>1 giorno prima</option>
                      <option>1 settimana prima</option>
                      <option>30 giorni prima</option>
                    </select>
                  </div>
                </label>
                <label className="w-full flex items-center gap-4 py-3.5">
                  <Tag className="size-5 text-muted-foreground shrink-0" strokeWidth={2} />
                  <div className="flex-1">
                    <div className="text-xs text-muted-foreground">Categoria</div>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as CategoryKey)}
                      className="bg-transparent text-[15px] font-semibold focus:outline-none w-full appearance-none"
                    >
                      {CATEGORY_LIST.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              </div>

              <div className="bg-card rounded-2xl shadow-soft px-4 py-3">
                <div className="text-xs text-muted-foreground mb-1.5 flex items-center gap-2">
                  <FileText className="size-3.5" /> Note
                </div>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Aggiungi una nota…"
                  rows={3}
                  className="w-full bg-transparent text-[15px] focus:outline-none resize-none"
                />
              </div>

              <div className="bg-card rounded-2xl shadow-soft divide-y divide-border overflow-hidden">
                <button
                  type="button"
                  onClick={handleDuplicate}
                  className="w-full flex items-center gap-3 px-5 py-3.5 text-left tap-scale"
                >
                  <Copy className="size-5 text-muted-foreground" strokeWidth={2} />
                  <span className="text-[15px] font-medium">Duplica promemoria</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="w-full flex items-center gap-3 px-5 py-3.5 text-left tap-scale text-destructive"
                >
                  <Trash2 className="size-5" strokeWidth={2} />
                  <span className="text-[15px] font-medium">Cancella promemoria</span>
                </button>
              </div>
            </div>
          </DrawerContent>
        </DrawerPortal>
      </Drawer>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancellare questo promemoria?</AlertDialogTitle>
            <AlertDialogDescription>
              Il documento resterà comunque salvato in Archivio. L'azione non può essere annullata.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annulla</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Cancella
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
