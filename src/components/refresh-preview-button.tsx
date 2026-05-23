import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Floating dev-only button to force-reload the preview,
 * unregistering service workers and clearing caches.
 * Visible only when running on a Lovable preview/sandbox host or in dev mode.
 */
export function RefreshPreviewButton() {
  const [spinning, setSpinning] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isReminderDetail, setIsReminderDetail] = useState(false);

  useEffect(() => {
    const host = window.location.hostname;
    setIsVisible(
      import.meta.env.DEV || host.includes("lovableproject.com") || host.includes("lovable.app"),
    );
    setIsReminderDetail(window.location.pathname.startsWith("/reminder/"));
  }, []);

  if (!isVisible) return null;

  const handleClick = async () => {
    setSpinning(true);
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore
    } finally {
      window.location.reload();
    }
  };

  return (
    <div
      className={`fixed z-[100] right-3 flex items-center gap-2 ${
        isReminderDetail
          ? "top-[calc(env(safe-area-inset-top)+72px)]"
          : "bottom-[calc(env(safe-area-inset-bottom)+76px)]"
      }`}
    >
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 text-amber-950 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide shadow-md ring-1 ring-amber-500/40">
        <span className="size-1.5 rounded-full bg-amber-700 animate-pulse" />
        Preview
      </span>
      <button
        type="button"
        aria-label="Aggiorna preview"
        title="Aggiorna preview (svuota cache)"
        onClick={handleClick}
        className="relative flex items-center gap-1.5 h-10 pl-3 pr-3.5 rounded-full bg-amber-400 text-amber-950 font-bold text-[12px] shadow-lg ring-2 ring-amber-500/60 hover:bg-amber-300 tap-scale"
      >
        <RefreshCw className={`size-4 ${spinning ? "animate-spin" : ""}`} strokeWidth={2.6} />
        <span>Aggiorna</span>
        <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-red-500 ring-2 ring-background" />
      </button>
    </div>
  );
}
