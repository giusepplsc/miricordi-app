import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import {
  Shield, Bell, User, FileText, ChevronRight, Mail, LogOut, Trash2, AlertTriangle, Lock,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
});

function PrivacyPage() {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="pb-24">
      <PageHeader title="Privacy e sicurezza" back backTo="/profilo" />

      <div className="px-5 mt-2 space-y-5">
        {/* Hero */}
        <div className="bg-card rounded-2xl shadow-soft p-5 flex items-start gap-3">
          <div className="size-10 rounded-full bg-primary-soft grid place-items-center shrink-0">
            <Lock className="size-5 text-primary" strokeWidth={2.2} />
          </div>
          <div>
            <div className="text-[15px] font-semibold">Privacy by design</div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              MiRicordi è pensato per proteggere ciò che è tuo. Niente pubblicità, niente
              tracciamento invasivo.
            </p>
          </div>
        </div>

        {/* Accordion sections */}
        <div className="bg-card rounded-2xl shadow-soft overflow-hidden">
          <Accordion type="single" collapsible className="px-4">
            <AccordionItem value="dati" className="border-b border-border">
              <AccordionTrigger className="py-4">
                <div className="flex items-center gap-3">
                  <div className="size-8 rounded-full bg-cat-family-soft grid place-items-center">
                    <Shield className="size-4 text-cat-family" strokeWidth={2.2} />
                  </div>
                  <span className="text-[14px] font-semibold">I tuoi dati</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-[13px] text-muted-foreground leading-relaxed pl-11">
                I tuoi promemoria e documenti restano privati. MiRicordi non vende né
                condivide i tuoi dati personali. Le informazioni salvate sono accessibili
                solo da te e dalle persone che scegli di autorizzare.
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="notifiche" className="border-b-0">
              <AccordionTrigger className="py-4">
                <div className="flex items-center gap-3">
                  <div className="size-8 rounded-full bg-primary-soft grid place-items-center">
                    <Bell className="size-4 text-primary" strokeWidth={2.2} />
                  </div>
                  <span className="text-[14px] font-semibold">Notifiche</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="pl-11 space-y-3">
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  Le notifiche servono per ricordarti le cose al momento giusto. Puoi
                  attivarle o modificarle in qualsiasi momento dalle impostazioni del
                  dispositivo.
                </p>
                <button
                  onClick={() => {
                    toast.message("Apri Impostazioni iOS → MiRicordi → Notifiche");
                  }}
                  className="text-[13px] font-semibold text-primary tap-scale"
                >
                  Apri impostazioni notifiche →
                </button>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        {/* Account */}
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold px-2 mb-2">
            Account
          </div>
          <ul className="bg-card rounded-2xl shadow-soft divide-y divide-border">
            <li>
              <Link
                to="/profilo/modifica"
                className="w-full flex items-center gap-4 px-4 py-3.5 tap-scale text-left"
              >
                <div className="size-9 rounded-full bg-primary-soft grid place-items-center">
                  <Mail className="size-4 text-primary" strokeWidth={2.2} />
                </div>
                <div className="flex-1 text-[15px] font-medium">Cambia email</div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
            <li>
              <button
                onClick={() => toast.success("Logout effettuato")}
                className="w-full flex items-center gap-4 px-4 py-3.5 tap-scale text-left"
              >
                <div className="size-9 rounded-full bg-muted grid place-items-center">
                  <LogOut className="size-4 text-muted-foreground" strokeWidth={2.2} />
                </div>
                <div className="flex-1 text-[15px] font-medium">Logout</div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            </li>
            <li>
              <button
                onClick={() => setConfirmDelete(true)}
                className="w-full flex items-center gap-4 px-4 py-3.5 tap-scale text-left"
              >
                <div className="size-9 rounded-full bg-destructive/10 grid place-items-center">
                  <Trash2 className="size-4 text-destructive" strokeWidth={2.2} />
                </div>
                <div className="flex-1 text-[15px] font-medium text-destructive">
                  Elimina account
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            </li>
          </ul>
        </div>

        {/* Documenti legali */}
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold px-2 mb-2">
            Documenti legali
          </div>
          <ul className="bg-card rounded-2xl shadow-soft divide-y divide-border">
            <li>
              <Link
                to="/privacy-policy"
                className="w-full flex items-center gap-4 px-4 py-3.5 tap-scale text-left"
              >
                <div className="size-9 rounded-full bg-primary-soft grid place-items-center">
                  <FileText className="size-4 text-primary" strokeWidth={2.2} />
                </div>
                <div className="flex-1 text-[15px] font-medium">Privacy Policy</div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
            <li>
              <Link
                to="/termini"
                className="w-full flex items-center gap-4 px-4 py-3.5 tap-scale text-left"
              >
                <div className="size-9 rounded-full bg-primary-soft grid place-items-center">
                  <FileText className="size-4 text-primary" strokeWidth={2.2} />
                </div>
                <div className="flex-1 text-[15px] font-medium">Termini di utilizzo</div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          </ul>
        </div>
      </div>

      {/* Confirm delete dialog */}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="rounded-2xl max-w-sm">
          <AlertDialogHeader>
            <div className="size-12 rounded-full bg-destructive/10 grid place-items-center mb-2">
              <AlertTriangle className="size-6 text-destructive" strokeWidth={2.2} />
            </div>
            <AlertDialogTitle>Eliminare l'account?</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">
              Eliminando l'account perderai:
              <ul className="mt-2 space-y-1 text-foreground">
                <li>• promemoria</li>
                <li>• documenti</li>
                <li>• cronologia</li>
              </ul>
              <p className="mt-3">Questa azione non può essere annullata.</p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
            <AlertDialogAction
              onClick={() => {
                toast.success("Richiesta di eliminazione ricevuta");
                router.navigate({ to: "/profilo" });
              }}
              className="bg-destructive hover:bg-destructive/90 w-full"
            >
              Elimina account
            </AlertDialogAction>
            <AlertDialogCancel className="w-full mt-0">Annulla</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}