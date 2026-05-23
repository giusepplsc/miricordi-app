import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/page-header";

export const Route = createFileRoute("/privacy-policy")({
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <div className="pb-24">
      <PageHeader title="Privacy Policy" back backTo="/privacy" />

      <article className="px-5 mt-2 space-y-5 text-[14px] leading-relaxed text-foreground">
        <div className="bg-card rounded-2xl shadow-soft p-5 space-y-4">
          <header>
            <h2 className="text-[17px] font-bold">La nostra promessa</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Aggiornata il 16 maggio 2026
            </p>
          </header>
          <p className="text-muted-foreground">
            MiRicordi nasce per aiutarti a ricordare le cose che contano. Per farlo abbiamo
            bisogno di gestire alcune informazioni — sempre con cura, sempre con il tuo
            consenso.
          </p>
        </div>

        <Section title="Quali dati raccogliamo">
          Solo ciò che serve a far funzionare l'app: i promemoria che crei, eventuali
          documenti che decidi di caricare, l'identificativo del dispositivo per inviarti
          le notifiche, e — se ti registri — la tua email.
        </Section>

        <Section title="Come li usiamo">
          I dati servono esclusivamente per ricordarti le tue cose al momento giusto e per
          sincronizzare i contenuti tra i tuoi dispositivi. Non vendiamo né cediamo i tuoi
          dati a terzi per scopi pubblicitari.
        </Section>

        <Section title="Chi può vederli">
          Solo tu. E le persone che scegli di invitare nei profili condivisi (es. famiglia
          o coppia). Il nostro team accede ai dati solo se necessario per assistenza
          tecnica, sempre nel rispetto della normativa.
        </Section>

        <Section title="I tuoi diritti">
          Puoi accedere, modificare o eliminare i tuoi dati in qualsiasi momento dalle
          impostazioni dell'account. Puoi anche scriverci per esercitare i diritti
          previsti dal GDPR.
        </Section>

        <Section title="Contatti">
          Per qualsiasi domanda sulla privacy: privacy@miricordi.app
        </Section>
      </article>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-card rounded-2xl shadow-soft p-5 space-y-2">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <p className="text-[14px] text-muted-foreground leading-relaxed">{children}</p>
    </section>
  );
}
