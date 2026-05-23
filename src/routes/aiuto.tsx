import { createFileRoute } from "@tanstack/react-router";
import { HelpCircle, Bell, Users, Camera, MessageSquare, Bug, Info } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import { toast } from "sonner";

export const Route = createFileRoute("/aiuto")({
  component: AiutoPage,
});

const APP_VERSION = "1.0.0";
const LAST_UPDATE = "16 maggio 2026";

function AiutoPage() {
  return (
    <div className="pb-24">
      <PageHeader title="Aiuto e supporto" back backTo="/profilo" />

      <div className="px-5 mt-2 space-y-5">
        {/* Hero */}
        <div className="bg-card rounded-2xl shadow-soft p-5 flex items-start gap-3">
          <div className="size-10 rounded-full bg-primary-soft grid place-items-center shrink-0">
            <HelpCircle className="size-5 text-primary" strokeWidth={2.2} />
          </div>
          <div>
            <div className="text-[15px] font-semibold">Come possiamo aiutarti?</div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Le risposte alle domande più frequenti, e un modo semplice per scriverci.
            </p>
          </div>
        </div>

        {/* FAQ */}
        <div className="bg-card rounded-2xl shadow-soft overflow-hidden">
          <Accordion type="single" collapsible className="px-4">
            <AccordionItem value="q1" className="border-b border-border">
              <AccordionTrigger className="py-4">
                <div className="flex items-center gap-3 text-left">
                  <div className="size-8 rounded-full bg-primary-soft grid place-items-center shrink-0">
                    <Bell className="size-4 text-primary" strokeWidth={2.2} />
                  </div>
                  <span className="text-[14px] font-semibold">Come funzionano i promemoria?</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="pl-11 text-[13px] text-muted-foreground leading-relaxed">
                MiRicordi ti avvisa al momento giusto per non dimenticare appuntamenti,
                documenti, compleanni, viaggi e molto altro. Puoi creare promemoria
                manualmente oppure usando "Scatta e te lo ricordiamo".
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q2" className="border-b border-border">
              <AccordionTrigger className="py-4">
                <div className="flex items-center gap-3 text-left">
                  <div className="size-8 rounded-full bg-cat-family-soft grid place-items-center shrink-0">
                    <Bell className="size-4 text-cat-family" strokeWidth={2.2} />
                  </div>
                  <span className="text-[14px] font-semibold">Come attivo le notifiche?</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="pl-11 space-y-3">
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  Per ricevere i promemoria al momento giusto, attiva le notifiche dalle
                  impostazioni del dispositivo. Puoi modificarle in qualsiasi momento.
                </p>
                <button
                  onClick={() => toast.message("Apri Impostazioni iOS → MiRicordi → Notifiche")}
                  className="text-[13px] font-semibold text-primary tap-scale"
                >
                  Apri impostazioni →
                </button>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q3" className="border-b border-border">
              <AccordionTrigger className="py-4">
                <div className="flex items-center gap-3 text-left">
                  <div className="size-8 rounded-full bg-cat-travel-soft grid place-items-center shrink-0">
                    <Users className="size-4 text-cat-travel" strokeWidth={2.2} />
                  </div>
                  <span className="text-[14px] font-semibold">Come condivido un profilo?</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="pl-11 text-[13px] text-muted-foreground leading-relaxed">
                Puoi condividere il tuo profilo famiglia o coppia per gestire promemoria
                insieme ad altre persone.
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="q4" className="border-b-0">
              <AccordionTrigger className="py-4">
                <div className="flex items-center gap-3 text-left">
                  <div className="size-8 rounded-full bg-[hsl(38_50%_94%)] grid place-items-center shrink-0">
                    <Camera className="size-4 text-[hsl(35_60%_40%)]" strokeWidth={2.2} />
                  </div>
                  <span className="text-[14px] font-semibold">Come funziona "Scatta e te lo ricordiamo"?</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="pl-11 text-[13px] text-muted-foreground leading-relaxed">
                Scatta una foto di documenti, ricevute, garanzie o prenotazioni e
                MiRicordi ti aiuterà a trasformarle in promemoria.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        {/* Contattaci */}
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold px-2 mb-2">
            Contattaci
          </div>
          <div className="bg-card rounded-2xl shadow-soft p-4 space-y-3">
            <p className="text-[13px] text-muted-foreground leading-relaxed">
              Se qualcosa non funziona oppure hai un suggerimento, scrivici direttamente.
            </p>
            <div className="flex flex-col gap-2">
              <a
                href="mailto:hello@miricordi.app?subject=Feedback%20MiRicordi"
                className="w-full inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground text-sm font-semibold py-2.5 rounded-xl tap-scale"
              >
                <MessageSquare className="size-4" />
                Invia feedback
              </a>
              <a
                href="mailto:hello@miricordi.app?subject=Segnalazione%20problema%20MiRicordi"
                className="w-full inline-flex items-center justify-center gap-2 bg-muted text-foreground text-sm font-semibold py-2.5 rounded-xl tap-scale"
              >
                <Bug className="size-4" />
                Segnala un problema
              </a>
            </div>
          </div>
        </div>

        {/* Informazioni app */}
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold px-2 mb-2">
            Informazioni app
          </div>
          <div className="bg-card rounded-2xl shadow-soft divide-y divide-border">
            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="size-9 rounded-full bg-primary-soft grid place-items-center shrink-0">
                <Info className="size-4 text-primary" strokeWidth={2.2} />
              </div>
              <div className="flex-1 text-[14px] font-medium">Versione app</div>
              <div className="text-[13px] text-muted-foreground font-mono">{APP_VERSION}</div>
            </div>
            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="size-9 rounded-full bg-primary-soft grid place-items-center shrink-0">
                <Info className="size-4 text-primary" strokeWidth={2.2} />
              </div>
              <div className="flex-1 text-[14px] font-medium">Ultimo aggiornamento</div>
              <div className="text-[13px] text-muted-foreground">{LAST_UPDATE}</div>
            </div>
          </div>
        </div>

        <div className="text-center py-4 text-[13px] text-muted-foreground">
          Grazie per usare MiRicordi
        </div>
      </div>
    </div>
  );
}
