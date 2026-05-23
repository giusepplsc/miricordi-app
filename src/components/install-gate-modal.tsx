import { useEffect, useState } from "react";
import { Share, Plus, MoreVertical, Bell, X, Check } from "lucide-react";
import {
  detectPlatform,
  isStandaloneInstalled,
  markInstallGatePassed,
  onInstallGateOpen,
  getPendingReminder,
  setPendingReminder,
  type Platform,
} from "@/lib/install-gate";

export function InstallGateModal() {
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("other");
  const [checking, setChecking] = useState(false);
  const [notYet, setNotYet] = useState(false);

  useEffect(() => {
    setPlatform(detectPlatform());
    const off = onInstallGateOpen(() => {
      setNotYet(false);
      setOpen(true);
    });
    return off;
  }, []);

  if (!open) return null;

  const isAndroid = platform === "android";

  const confirm = async () => {
    setChecking(true);
    // Piccola attesa per dare tempo al matchMedia di aggiornarsi
    await new Promise((r) => setTimeout(r, 200));
    if (isStandaloneInstalled()) {
      markInstallGatePassed();
      const pending = getPendingReminder();
      setPendingReminder(null);
      setOpen(false);
      setChecking(false);
      if (pending) {
        // Importa runtime per evitare ciclo con install-gate
        const { addReminder } = await import("@/lib/reminders-store");
        addReminder(
          pending.args as Parameters<typeof addReminder>[0],
          pending.options as Parameters<typeof addReminder>[1],
        );
      }
      return;
    }
    setChecking(false);
    setNotYet(true);
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center px-5 pb-6 sm:pb-0 animate-fade-in"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 1.5rem)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-gate-title"
    >
      <div className="absolute inset-0 bg-black/45 backdrop-blur-md" />
      <div className="relative w-full max-w-sm bg-card rounded-3xl p-6 pt-7 shadow-2xl border border-border/40 animate-scale-in">
        <div className="size-12 rounded-2xl bg-primary-soft grid place-items-center mb-4 mx-auto">
          <Bell className="size-6 text-primary" strokeWidth={2.2} />
        </div>

        <h2
          id="install-gate-title"
          className="text-[20px] font-semibold leading-tight tracking-tight text-center"
        >
          Aggiungi MiRicordi alla Home
        </h2>

        <p className="mt-2.5 text-[14px] text-muted-foreground leading-relaxed text-center">
          Per ricevere promemoria e notifiche correttamente, aggiungi MiRicordi alla Home.
        </p>
        <p className="mt-1.5 text-[12.5px] text-muted-foreground/80 leading-relaxed text-center">
          Richiede meno di 10 secondi e lo fai una sola volta.
        </p>

        <ol className="mt-5 space-y-2">
          <li className="flex items-center gap-3 bg-muted/50 rounded-xl px-3 py-2.5">
            <div className="size-7 rounded-full bg-primary/10 grid place-items-center shrink-0 text-[12px] font-semibold text-primary">
              1
            </div>
            {isAndroid ? (
              <>
                <MoreVertical className="size-5 text-primary shrink-0" strokeWidth={2.2} />
                <div className="text-[13px] font-medium leading-tight">
                  Tocca <span className="font-semibold">⋮</span> nel browser
                </div>
              </>
            ) : (
              <>
                <Share className="size-5 text-primary shrink-0" strokeWidth={2.2} />
                <div className="text-[13px] font-medium leading-tight">
                  Tocca <span className="font-semibold">Condividi</span> su Safari
                </div>
              </>
            )}
          </li>
          <li className="flex items-center gap-3 bg-muted/50 rounded-xl px-3 py-2.5">
            <div className="size-7 rounded-full bg-primary/10 grid place-items-center shrink-0 text-[12px] font-semibold text-primary">
              2
            </div>
            <Plus className="size-5 text-primary shrink-0" strokeWidth={2.4} />
            <div className="text-[13px] font-medium leading-tight">
              Premi{" "}
              <span className="font-semibold">
                {isAndroid ? "“Aggiungi a schermata Home”" : "“Aggiungi a Home”"}
              </span>
            </div>
          </li>
        </ol>

        {notYet && (
          <div className="mt-4 flex items-start gap-2 text-[12.5px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-snug">
            <X className="size-4 shrink-0 mt-0.5" strokeWidth={2.4} />
            <span>
              Non risulta ancora aggiunta. Completa i 2 passaggi, poi apri MiRicordi dall'icona
              sulla Home.
            </span>
          </div>
        )}

        <button
          onClick={confirm}
          disabled={checking}
          className="mt-5 w-full bg-primary text-primary-foreground text-[15px] font-semibold py-3 rounded-2xl tap-scale shadow-soft disabled:opacity-70 flex items-center justify-center gap-2"
        >
          {checking ? "Verifico…" : (
            <>
              <Check className="size-4" strokeWidth={2.6} />
              Ho aggiunto MiRicordi
            </>
          )}
        </button>
      </div>
    </div>
  );
}
