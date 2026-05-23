import { useState } from "react";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerOverlay, DrawerPortal } from "@/components/ui/drawer";
import { enablePush, pushSupported } from "@/lib/push";
import { isStandalonePWA } from "@/lib/push-onboarding";

export function NotificationPermissionSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const supported = pushSupported();
  const standalone = typeof window !== "undefined" ? isStandalonePWA() : true;
  const installHint = supported && !standalone;

  if (!open) return null;

  const handleActivate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!supported) {
        toast("Aggiungi MiRicordi alla Home", {
          description: "Per ricevere i promemoria, tocca Condividi su Safari e poi “Aggiungi a Home”.",
          duration: 5000,
        });
        onOpenChange(false);
        return;
      }
      const res = await enablePush();
      if (res.ok) {
        toast("✨ Notifiche attive", {
          description: "Ti avviseremo al momento giusto.",
          duration: 2400,
        });
        onOpenChange(false);
      } else {
        // Likely "denied" — iOS won't re-prompt; guide to settings.
        toast("Permesso negato", {
          description: "Apri Impostazioni › Notifiche › MiRicordi per attivarle.",
          duration: 5000,
        });
        onOpenChange(false);
      }
    } catch {
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerPortal>
        <DrawerOverlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
        <DrawerContent
          className="rounded-t-[28px] border-0 bg-background px-0 shadow-2xl"
          style={{ paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}
        >
          <div className="px-6 pt-5 pb-4">
            <div className="flex flex-col items-center text-center">
              <div className="size-14 rounded-2xl bg-primary-soft grid place-items-center mb-3">
                <Bell className="size-6 text-primary" strokeWidth={2.2} />
              </div>
              <div className="text-[17px] font-semibold tracking-tight">
                Le notifiche sono disattivate
              </div>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground max-w-[300px]">
                {installHint
                  ? "Per ricordarti le cose al momento giusto, installa MiRicordi sulla Home e attiva le notifiche."
                  : "Per ricordarti le cose al momento giusto, MiRicordi ha bisogno del permesso notifiche."}
              </p>
            </div>

            <div className="mt-5 space-y-2">
              <button
                onClick={handleActivate}
                disabled={busy}
                className="w-full rounded-2xl py-3.5 text-[15px] font-semibold bg-primary text-primary-foreground tap-scale shadow-float disabled:opacity-60"
              >
                {busy ? "Attivazione…" : "Attiva notifiche"}
              </button>
              <button
                onClick={() => onOpenChange(false)}
                className="w-full rounded-2xl py-3 text-[14.5px] font-medium text-muted-foreground tap-scale"
              >
                Più tardi
              </button>
            </div>
          </div>
        </DrawerContent>
      </DrawerPortal>
    </Drawer>
  );
}
