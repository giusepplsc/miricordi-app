import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Bell, Shield, Users, Palette, HelpCircle, ChevronRight, LogOut, BellRing, Cloud, Activity, CheckCircle2, AlertTriangle, RefreshCw, Send, FileImage } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { toast } from "sonner";
import { enablePush, disablePush, sendTestRealPush, usePushStatus, pushSupported, getSubscription } from "@/lib/push";
import { getPushDiagnostics, scheduleTestReminder } from "@/lib/push.functions";
import { getDeviceId } from "@/lib/device-id";
import { getDisplayName } from "@/lib/user-profile";

function fireTestNotification() {
  const title = "Test notifica MiRicordi";
  const opts: NotificationOptions = {
    body: "Se vedi questo, le notifiche funzionano! 🎉",
    tag: "test-notification",
    icon: "/icon-192.png?v=2",
    badge: "/icon-192.png?v=2",
  };
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg && "showNotification" in reg) {
          reg.showNotification(title, opts).catch(() => {
            try { new Notification(title, opts); } catch (e) { console.error("[notif] new Notification fail", e); }
          });
        } else {
          new Notification(title, opts);
        }
      });
    } else {
      new Notification(title, opts);
    }
  } catch (e) {
    console.error("[notif] show error", e);
    toast.error("Errore mostrando la notifica");
  }
}

function handleTestNotification() {
  // IMPORTANT: must run SYNCHRONOUSLY inside the click handler to preserve
  // the user-gesture context required by iOS Safari for requestPermission().
  const hasNotif = typeof window !== "undefined" && "Notification" in window;
  console.log("[notif] Notification exists:", hasNotif);
  toast.message(`Notification API: ${hasNotif ? "sì" : "no"}`);

  if (!hasNotif) {
    toast.error("Per ricevere i promemoria, aggiungi MiRicordi alla Home: tocca Condividi su Safari e poi “Aggiungi a Home”.");
    return;
  }

  let inIframe = false;
  try { inIframe = window.self !== window.top; } catch { inIframe = true; }
  console.log("[notif] in iframe:", inIframe);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // iOS Safari
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  console.log("[notif] standalone PWA:", isStandalone);
  toast.message(`PWA installata: ${isStandalone ? "sì" : "no"} · iframe: ${inIframe ? "sì" : "no"}`);

  if (inIframe) {
    toast.error("Sei nella preview Lovable (iframe). Apri l'app pubblicata o la PWA installata.");
    return;
  }

  const current = Notification.permission;
  console.log("[notif] permission before:", current);
  toast.message(`Permesso attuale: ${current}`);

  const schedule = () => {
    toast.success("Notifica programmata tra 10 secondi");
    setTimeout(fireTestNotification, 10_000);
  };

  if (current === "granted") {
    schedule();
    return;
  }
  if (current === "denied") {
    toast.error("Permesso negato. Abilita le notifiche dalle Impostazioni iOS dell'app.");
    return;
  }

  // Call requestPermission DIRECTLY in the click handler (no await before it).
  let p: Promise<NotificationPermission> | undefined;
  try {
    const r = Notification.requestPermission();
    // Some old Safari versions use callback-style and return undefined.
    p = r instanceof Promise ? r : new Promise<NotificationPermission>((resolve) => {
      try { Notification.requestPermission(resolve as (p: NotificationPermission) => void); }
      catch { resolve(Notification.permission); }
    });
  } catch (e) {
    console.error("[notif] requestPermission threw", e);
    toast.error("Errore richiesta permesso: " + (e as Error).message);
    return;
  }

  p.then((result) => {
    console.log("[notif] permission result:", result);
    toast.message(`Esito permesso: ${result}`);
    if (result === "granted") schedule();
    else toast.error("Permesso non concesso (" + result + ")");
  }).catch((e) => {
    console.error("[notif] requestPermission rejected", e);
    toast.error("Richiesta rifiutata: " + (e as Error)?.message);
  });
}

export const Route = createFileRoute("/profilo")({
  component: ProfiloPage,
});

function PushSection() {
  const status = usePushStatus();

  const onToggle = async () => {
    if (!pushSupported()) {
      toast.error("Aggiungi MiRicordi alla Home: tocca Condividi su Safari e poi “Aggiungi a Home”.");
      return;
    }
    if (status.subscribed) {
      const r = await disablePush();
      if (r.ok) toast.success("Notifiche push disattivate");
    } else {
      const r = await enablePush();
      if (r.ok) toast.success("Notifiche push attive — funzionano anche con app chiusa");
      else toast.error(r.reason ?? "Attivazione fallita");
    }
  };

  const onTest = async () => {
    toast.message("Invio push reale dal server…");
    try {
      const r = await sendTestRealPush();
      if (r.ok) toast.success(`Push inviata a ${r.sent} dispositivo/i`);
      else toast.error(r.message ?? `Errore: ${(r.errors ?? []).join(", ").slice(0, 200) || "nessun dispositivo"}`);
    } catch (e) {
      toast.error("Errore: " + (e as Error).message);
    }
  };

  const stateLabel = !status.supported
    ? "Non supportato"
    : status.subscribed
      ? "Attive (cloud)"
      : status.permission === "granted"
        ? "Permesso ok, non iscritto"
        : `Permesso: ${status.permission}`;

  return (
    <div className="bg-card rounded-2xl shadow-soft p-4 space-y-3">
      <div className="flex items-center gap-3">
        <div className="size-9 rounded-full bg-primary-soft grid place-items-center shrink-0">
          <Cloud className="size-4 text-primary" strokeWidth={2.2} />
        </div>
        <div className="flex-1">
          <div className="text-[15px] font-semibold">Notifiche push (cloud)</div>
          <div className="text-xs text-muted-foreground">{stateLabel}</div>
        </div>
        <button
          onClick={onToggle}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold tap-scale ${
            status.subscribed ? "bg-muted text-foreground" : "bg-primary text-primary-foreground"
          }`}
        >
          {status.subscribed ? "Disattiva" : "Attiva"}
        </button>
      </div>
      {status.subscribed && (
        <button
          onClick={onTest}
          className="w-full text-sm font-semibold py-2 rounded-xl border border-input tap-scale"
        >
          Invia test push reale
        </button>
      )}
    </div>
  );
}

type Diag = {
  standalone: boolean;
  inIframe: boolean;
  swSupported: boolean;
  swActive: boolean;
  swScope: string | null;
  pushManager: boolean;
  permission: string;
  hasLocalSub: boolean;
  localEndpoint: string | null;
  deviceId: string;
  tz: string;
  serverSubs: number;
  serverReminders: number;
  nextFireAt: string | null;
  log: Array<{ created_at: string; status: string; error: string | null; reminder_id: string | null }>;
};

function DiagnosticsPanel() {
  const [diag, setDiag] = useState<Diag | null>(null);
  const [loading, setLoading] = useState(false);
  const [scheduling, setScheduling] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const inIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
      const standalone = window.matchMedia?.("(display-mode: standalone)").matches
        || (navigator as unknown as { standalone?: boolean }).standalone === true;
      const swSupported = "serviceWorker" in navigator;
      const reg = swSupported ? await navigator.serviceWorker.getRegistration() : null;
      const swActive = !!reg?.active;
      const swScope = reg?.scope ?? null;
      const pushManager = typeof window !== "undefined" && "PushManager" in window;
      const permission = "Notification" in window ? Notification.permission : "unsupported";
      const sub = swSupported ? await getSubscription() : null;
      const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } })();
      const deviceId = getDeviceId();

      const server = await getPushDiagnostics({ data: { deviceId } });
      const next = server.reminders.find((r) => r.next_fire_at) ?? null;

      const result: Diag = {
        standalone, inIframe, swSupported, swActive, swScope, pushManager, permission,
        hasLocalSub: !!sub, localEndpoint: sub?.endpoint ?? null,
        deviceId, tz,
        serverSubs: server.subscriptions.length,
        serverReminders: server.reminders.length,
        nextFireAt: next?.next_fire_at ?? null,
        log: server.log,
      };
      console.log("[diag]", result);
      setDiag(result);
    } catch (e) {
      console.error("[diag] error", e);
      toast.error("Errore diagnostica: " + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  const onScheduleTest = async () => {
    setScheduling(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const r = await scheduleTestReminder({ data: { deviceId: getDeviceId(), minutesFromNow: 2, tz } });
      toast.success(`Promemoria test creato. Push tra ~2 min (${new Date(r.fireAt).toLocaleTimeString()}).`);
      refresh();
    } catch (e) {
      toast.error("Schedulazione fallita: " + (e as Error).message);
    } finally {
      setScheduling(false);
    }
  };

  const Row = ({ label, value, ok }: { label: string; value: React.ReactNode; ok?: boolean }) => (
    <div className="flex items-center justify-between text-xs py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-mono ${ok === true ? "text-cat-family" : ok === false ? "text-destructive" : ""}`}>
        {value}
      </span>
    </div>
  );

  return (
    <div className="bg-card rounded-2xl shadow-soft p-4 space-y-3">
      <div className="flex items-center gap-3">
        <div className="size-9 rounded-full bg-primary-soft grid place-items-center shrink-0">
          <Activity className="size-4 text-primary" strokeWidth={2.2} />
        </div>
        <div className="flex-1">
          <div className="text-[15px] font-semibold">Diagnostica push</div>
          <div className="text-xs text-muted-foreground">Stato end-to-end PWA → server → APNs</div>
        </div>
        <button
          onClick={refresh}
          disabled={loading}
          className="px-3 py-1.5 rounded-full text-xs font-semibold bg-muted tap-scale"
        >
          {loading ? "…" : "Aggiorna"}
        </button>
      </div>

      {diag && (
        <div className="border-t border-border pt-2 space-y-0.5">
          <Row label="PWA standalone" value={diag.standalone ? "sì" : "no"} ok={diag.standalone} />
          <Row label="In iframe" value={diag.inIframe ? "sì" : "no"} ok={!diag.inIframe} />
          <Row label="Service Worker attivo" value={diag.swActive ? "sì" : "no"} ok={diag.swActive} />
          <Row label="SW scope" value={diag.swScope ?? "—"} />
          <Row label="PushManager" value={diag.pushManager ? "sì" : "no"} ok={diag.pushManager} />
          <Row label="Permesso notifiche" value={diag.permission} ok={diag.permission === "granted"} />
          <Row label="Subscription locale" value={diag.hasLocalSub ? "sì" : "no"} ok={diag.hasLocalSub} />
          <Row label="Subscription su server" value={diag.serverSubs} ok={diag.serverSubs > 0} />
          <Row label="Reminder cloud" value={diag.serverReminders} ok={diag.serverReminders > 0} />
          <Row label="Prossimo invio" value={diag.nextFireAt ? new Date(diag.nextFireAt).toLocaleString() : "—"} />
          <Row label="Timezone" value={diag.tz} />
          <Row label="Device ID" value={diag.deviceId.slice(0, 12) + "…"} />
        </div>
      )}

      {diag && diag.log.length > 0 && (
        <div className="border-t border-border pt-2">
          <div className="text-xs font-semibold mb-1">Ultimi invii</div>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {diag.log.map((l, i) => (
              <div key={i} className="text-[10px] font-mono">
                <span className="text-muted-foreground">{new Date(l.created_at).toLocaleTimeString()}</span>{" "}
                <span className={l.status.startsWith("sent") ? "text-cat-family" : "text-destructive"}>{l.status}</span>
                {l.error ? <span className="text-muted-foreground"> · {l.error.slice(0, 60)}</span> : null}
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={onScheduleTest}
        disabled={scheduling || !diag?.serverSubs}
        className="w-full text-sm font-semibold py-2 rounded-xl bg-primary text-primary-foreground tap-scale disabled:opacity-50"
      >
        {scheduling ? "Creazione…" : "🧪 Schedula push reale tra 2 minuti"}
      </button>
      {diag && diag.serverSubs === 0 && (
        <div className="text-[11px] text-destructive text-center">
          ⚠️ Nessuna subscription sul server. Tocca "Attiva" sopra per registrarti.
        </div>
      )}
    </div>
  );
}

function formatRelative(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "ora";
  if (mins < 60) return `${mins} min fa`;
  const today = new Date(); today.setHours(0,0,0,0);
  const that = new Date(d); that.setHours(0,0,0,0);
  const dayDiff = Math.round((today.getTime() - that.getTime()) / 86400000);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (dayDiff === 0) return `oggi alle ${time}`;
  if (dayDiff === 1) return `ieri alle ${time}`;
  return d.toLocaleDateString([], { day: "2-digit", month: "short" }) + ` alle ${time}`;
}

function NotificationStatusCard() {
  const status = usePushStatus();
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [serverSubs, setServerSubs] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<null | "enable" | "test">(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const deviceId = getDeviceId();
      const server = await getPushDiagnostics({ data: { deviceId } });
      const sub = server.subscriptions[0];
      setLastSync(sub?.updated_at ?? null);
      setServerSubs(server.subscriptions.length);
      const sent = server.log.find((l) => l.status?.startsWith("sent"));
      setLastSent(sent?.created_at ?? null);
    } catch (e) {
      console.error("[notif-status]", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const isActive = status.subscribed && serverSubs > 0;
  const denied = status.permission === "denied";

  const onEnable = async () => {
    if (!pushSupported()) {
      toast.error("Aggiungi MiRicordi alla Home: tocca Condividi su Safari e poi “Aggiungi a Home”.");
      return;
    }
    setBusy("enable");
    try {
      if (status.subscribed) {
        const r = await disablePush();
        if (r.ok) toast.success("Notifiche disattivate");
      } else {
        const r = await enablePush();
        if (r.ok) toast.success("Notifiche attive 🔔");
        else toast.error(r.reason ?? "Attivazione fallita");
      }
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const onTest = async () => {
    setBusy("test");
    try {
      const r = await sendTestRealPush();
      if (r.ok) {
        toast.success("Notifica inviata 🔔");
        setTimeout(refresh, 1500);
      } else {
        toast.error(r.message ?? "Invio fallito");
      }
    } catch (e) {
      toast.error("Errore: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="bg-card rounded-2xl shadow-soft overflow-hidden">
      {/* Header con stato principale */}
      <div className="p-4 flex items-center gap-3">
        <div
          className={`size-11 rounded-full grid place-items-center shrink-0 transition-colors ${
            isActive ? "bg-cat-family-soft" : denied ? "bg-destructive/10" : "bg-muted"
          }`}
        >
          {isActive ? (
            <CheckCircle2 className="size-5 text-cat-family" strokeWidth={2.2} />
          ) : (
            <Bell className={`size-5 ${denied ? "text-destructive" : "text-muted-foreground"}`} strokeWidth={2.2} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-semibold leading-tight">
            {isActive ? "Notifiche attive" : denied ? "Notifiche bloccate" : "Notifiche non attive"}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {isActive
              ? "Ti avviseremo anche con app chiusa"
              : denied
                ? "Permesso negato dal sistema"
                : "Attivale per ricevere i tuoi promemoria"}
          </div>
        </div>
        <button
          onClick={refresh}
          disabled={loading}
          aria-label="Aggiorna stato"
          className="size-8 rounded-full grid place-items-center text-muted-foreground tap-scale"
        >
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Dettagli stato */}
      {isActive && (
        <div className="px-4 pb-3 space-y-2">
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/50">
            <Cloud className="size-4 text-cat-family shrink-0" strokeWidth={2.2} />
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium">Dispositivo sincronizzato</div>
              <div className="text-[11px] text-muted-foreground">
                Ultima sync {formatRelative(lastSync)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/50">
            <BellRing className="size-4 text-primary shrink-0" strokeWidth={2.2} />
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium">Ultima notifica</div>
              <div className="text-[11px] text-muted-foreground">
                {lastSent ? `Inviata ${formatRelative(lastSent)}` : "Nessuna notifica recente"}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Warning */}
      {!isActive && (
        <div className="mx-4 mb-3 px-3 py-2.5 rounded-xl bg-primary-soft flex items-start gap-2.5">
          <Bell className="size-4 text-primary shrink-0 mt-0.5" strokeWidth={2.2} />
          <div className="text-[12px] text-foreground/80 leading-snug">
            {denied
              ? "Per ricevere i promemoria, attiva le notifiche in Impostazioni › Notifiche › MiRicordi."
              : "Attiva i promemoria qui sotto per riceverli al momento giusto."}
          </div>
        </div>
      )}

      {/* Azioni */}
      <div className="px-4 pb-4 flex gap-2">
        {!isActive ? (
          <button
            onClick={onEnable}
            disabled={busy === "enable" || denied}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground text-sm font-semibold py-2.5 rounded-xl tap-scale disabled:opacity-50"
          >
            <Bell className="size-4" />
            {busy === "enable" ? "Attivazione…" : "Attiva notifiche"}
          </button>
        ) : (
          <>
            <button
              onClick={onTest}
              disabled={busy === "test"}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground text-sm font-semibold py-2.5 rounded-xl tap-scale disabled:opacity-50"
            >
              <Send className="size-4" />
              {busy === "test" ? "Invio…" : "Invia notifica di prova"}
            </button>
            <button
              onClick={onEnable}
              disabled={busy === "enable"}
              className="px-3 text-sm font-semibold py-2.5 rounded-xl bg-muted text-foreground tap-scale disabled:opacity-50"
            >
              Disattiva
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const groups = [
  [
    { icon: Shield, label: "Privacy e sicurezza", value: "Privacy by design" },
  ],
  [
    { icon: HelpCircle, label: "Aiuto e supporto", value: "" },
  ],
];

function ProfiloPage() {
  const [name, setName] = useState<string>("");
  useEffect(() => { setName(getDisplayName()); }, []);

  const hasName = name.length > 0;
  const initial = hasName ? name.charAt(0).toUpperCase() : "?";
  const displayTitle = hasName ? name : "Il tuo profilo";

  return (
    <div className="pb-32">
      <PageHeader title="Profilo" />

      <section className="px-5 flex items-center gap-4 mt-2">
        <div className="size-16 rounded-full bg-cat-travel-soft text-cat-travel grid place-items-center text-2xl font-bold">
          {initial}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[18px] font-bold truncate">{displayTitle}</div>
          {!hasName && (
            <Link
              to="/profilo/modifica"
              className="text-sm text-primary font-semibold tap-scale"
            >
              Modifica profilo →
            </Link>
          )}
          {hasName && (
            <Link
              to="/profilo/modifica"
              className="text-xs text-muted-foreground tap-scale"
            >
              Modifica profilo
            </Link>
          )}
        </div>
      </section>

      <div className="px-5 mt-6 space-y-4">
        <Link
          to="/archivio"
          className="w-full flex items-center gap-4 px-4 py-3.5 bg-card rounded-2xl shadow-soft tap-scale text-left"
        >
          <div className="size-10 rounded-full bg-[hsl(38_50%_94%)] grid place-items-center shrink-0">
            <FileImage className="size-4 text-[hsl(35_60%_40%)]" strokeWidth={2.2} />
          </div>
          <div className="flex-1">
            <div className="text-[15px] font-semibold">Archivio</div>
            <div className="text-xs text-muted-foreground">Le cose importanti che non vuoi perdere.</div>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>

        {groups.map((g, i) => (
          <ul key={i} className="bg-card rounded-2xl shadow-soft divide-y divide-border">
            {g.map((row) => {
              const Icon = row.icon;
              const linkTo =
                row.label === "Privacy e sicurezza"
                  ? "/privacy"
                  : row.label === "Aiuto e supporto"
                    ? "/aiuto"
                    : null;
              const inner = (
                <>
                  <div className="size-9 rounded-full bg-primary-soft grid place-items-center shrink-0">
                    <Icon className="size-4 text-primary" strokeWidth={2.2} />
                  </div>
                  <div className="flex-1">
                    <div className="text-[15px] font-semibold">{row.label}</div>
                    {row.value && (
                      <div className="text-xs text-muted-foreground">{row.value}</div>
                    )}
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </>
              );
              return (
                <li key={row.label}>
                  {linkTo ? (
                    <Link
                      to={linkTo}
                      className="w-full flex items-center gap-4 px-4 py-3.5 tap-scale text-left"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <button className="w-full flex items-center gap-4 px-4 py-3.5 tap-scale text-left">
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ))}

        <NotificationStatusCard />

        <button
          onClick={handleTestNotification}
          className="w-full flex items-center justify-center gap-2 text-sm text-muted-foreground font-medium py-2.5 tap-scale"
        >
          <BellRing className="size-4" />
          Test notifica locale (10s)
        </button>

        <button className="w-full flex items-center justify-center gap-2 text-cat-family font-semibold py-4 tap-scale">
          <LogOut className="size-4" />
          Esci
        </button>
      </div>
    </div>
  );
}
