import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { User, Mail, MapPin, Check } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { toast } from "sonner";
import { getDeviceId } from "@/lib/device-id";
import { getDisplayName, setDisplayName } from "@/lib/user-profile";
import { getUserProfile, saveUserProfile } from "@/lib/user-profile.functions";

export const Route = createFileRoute("/profilo_/modifica")({
  component: ModificaProfiloPage,
});

function ModificaProfiloPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [comune, setComune] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Local fallback first (instant), then merge with cloud
      const localName = getDisplayName();
      if (localName) setName(localName);
      try {
        const p = await getUserProfile({ data: { deviceId: getDeviceId() } });
        if (cancelled) return;
        if (p.displayName) setName(p.displayName);
        if (p.email) setEmail(p.email);
        if (p.comune) setComune(p.comune);
      } catch (e) {
        console.error("[profile] load", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const validate = (): boolean => {
    setEmailError(null);
    if (email.trim()) {
      // Simple permissive email check
      const ok = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.trim());
      if (!ok) {
        setEmailError("Email non valida");
        return false;
      }
    }
    return true;
  };

  const onSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      await saveUserProfile({
        data: {
          deviceId: getDeviceId(),
          displayName: name.trim() || null,
          email: email.trim() || null,
          comune: comune.trim() || null,
        },
      });
      // Keep local copy in sync (used in greetings and avatar)
      setDisplayName(name.trim());
      toast.success("Profilo aggiornato");
      router.navigate({ to: "/profilo" });
    } catch (e) {
      toast.error("Salvataggio fallito: " + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-32">
      <PageHeader title="Modifica profilo" back backTo="/profilo" />

      <div className="px-5 mt-2 space-y-5">
        <p className="text-[13px] text-muted-foreground leading-relaxed px-1">
          Compila solo ciò che vuoi. Queste informazioni ci aiutano a personalizzare
          MiRicordi e restano private.
        </p>

        <div className="bg-card rounded-2xl shadow-soft p-4 space-y-4">
          <Field
            icon={<User className="size-4 text-primary" strokeWidth={2.2} />}
            label="Nome"
            hint="Come ti chiamiamo"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Il tuo nome"
              maxLength={80}
              autoComplete="given-name"
              className="w-full bg-transparent text-[15px] font-medium placeholder:text-muted-foreground/60 focus:outline-none"
            />
          </Field>

          <Divider />

          <Field
            icon={<Mail className="size-4 text-primary" strokeWidth={2.2} />}
            label="Email"
            hint="Opzionale, per il recupero account"
            error={emailError}
          >
            <input
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(null); }}
              placeholder="nome@email.it"
              maxLength={255}
              inputMode="email"
              autoComplete="email"
              className="w-full bg-transparent text-[15px] font-medium placeholder:text-muted-foreground/60 focus:outline-none"
            />
          </Field>

          <Divider />

          <Field
            icon={<MapPin className="size-4 text-primary" strokeWidth={2.2} />}
            label="Comune"
            hint="Per suggerimenti su misura (es. meteo)"
          >
            <input
              type="text"
              value={comune}
              onChange={(e) => setComune(e.target.value)}
              placeholder="Es. Milano"
              maxLength={80}
              autoComplete="address-level2"
              className="w-full bg-transparent text-[15px] font-medium placeholder:text-muted-foreground/60 focus:outline-none"
            />
          </Field>
        </div>

        <button
          onClick={onSave}
          disabled={saving || loading}
          className="w-full inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground text-[15px] font-semibold py-3 rounded-2xl tap-scale disabled:opacity-50"
        >
          <Check className="size-4" />
          {saving ? "Salvataggio…" : "Salva"}
        </button>
      </div>
    </div>
  );
}

function Field({
  icon, label, hint, error, children,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="size-9 rounded-full bg-primary-soft grid place-items-center shrink-0 mt-0.5">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
          {label}
        </div>
        <div className="mt-1">{children}</div>
        {error ? (
          <div className="text-[11px] text-destructive mt-1">{error}</div>
        ) : hint ? (
          <div className="text-[11px] text-muted-foreground mt-1">{hint}</div>
        ) : null}
      </div>
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-border ml-12" />;
}
