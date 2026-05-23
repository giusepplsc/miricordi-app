import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/page-header";

export const Route = createFileRoute("/termini")({
  component: TerminiPage,
});

function TerminiPage() {
  return (
    <div className="pb-24">
      <PageHeader title="Termini di utilizzo" back backTo="/privacy" />

      <article className="px-5 mt-2 space-y-5 text-[14px] leading-relaxed text-foreground">
        <div className="bg-card rounded-2xl shadow-soft p-5 space-y-3">
          <header>
            <h2 className="text-[17px] font-bold">Benvenuto in MiRicordi</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Aggiornato il 16 maggio 2026
            </p>
          </header>
          <p className="text-muted-foreground">
            Usando MiRicordi accetti queste semplici condizioni. Le abbiamo scritte
            cercando di essere chiari, senza linguaggio legalese inutile.
          </p>
        </div>

        <Section title="Il servizio">
          MiRicordi è un'app pensata per aiutarti a non dimenticare scadenze, documenti e
          impegni quotidiani. Facciamo del nostro meglio per garantire continuità, ma il
          servizio è fornito "così com'è".
        </Section>

        <Section title="Il tuo account">
          Sei responsabile delle informazioni che inserisci e della sicurezza delle tue
          credenziali. Ti chiediamo di usare l'app rispettando la legge e gli altri
          utenti.
        </Section>

        <Section title="I tuoi contenuti">
          I promemoria e i documenti che carichi restano tuoi. Ci concedi solo i permessi
          tecnici necessari per archiviarli e mostrarteli sui tuoi dispositivi.
        </Section>

        <Section title="Modifiche al servizio">
          Possiamo aggiornare l'app o queste condizioni per migliorarla. Ti avviseremo dei
          cambiamenti importanti direttamente in app.
        </Section>

        <Section title="Chiusura account">
          Puoi chiudere il tuo account in qualsiasi momento dalle impostazioni. Possiamo
          sospendere account che violano queste condizioni.
        </Section>

        <Section title="Contatti">
          Per domande sui termini: hello@miricordi.app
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
