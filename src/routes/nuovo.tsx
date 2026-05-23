import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { getEnabledCategoryList, type CategoryKey } from "@/lib/categories";

type CategoryRoute =
  | "/famiglia" | "/bambini" | "/auto" | "/salute" | "/casa"
  | "/relazioni" | "/viaggi" | "/lavoro" | "/documenti" | "/personalizzato";

const CATEGORY_ROUTES: Record<CategoryKey, CategoryRoute> = {
  famiglia: "/famiglia",
  bambini: "/bambini",
  auto: "/auto",
  salute: "/salute",
  casa: "/casa",
  relazioni: "/relazioni",
  viaggi: "/viaggi",
  lavoro: "/lavoro",
  documenti: "/documenti",
  personalizzato: "/personalizzato",
};

const searchSchema = z.object({
  title: z.string().optional(),
  cat: z.string().optional(),
});

export const Route = createFileRoute("/nuovo")({
  validateSearch: (s) => searchSchema.parse(s),
  component: NuovoPage,
});

function NuovoPage() {
  const navigate = useNavigate();

  return (
    <div className="pb-10">
      <PageHeader title="Nuovo promemoria" back right={<span />} />

      <div className="px-5">
        <p
          className="text-center"
          style={{ fontSize: "14px", color: "#8A8A99", marginTop: "4px", marginBottom: "6px" }}
        >
          Ricorda meno. Vivi meglio.
        </p>
        <p className="text-center text-[13px] text-muted-foreground mb-4">
          Scegli una categoria
        </p>
      </div>

      <div className="px-5 space-y-7">
        <div className="flex flex-col gap-2.5">
          {getEnabledCategoryList()
            .filter((c) =>
              (["auto", "salute", "viaggi", "documenti", "relazioni"] as CategoryKey[]).includes(c.key),
            )
            .map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => navigate({ to: CATEGORY_ROUTES[c.key] })}
                className="w-full text-left rounded-[24px] pl-4 pr-3 py-3.5 flex items-center gap-4 bg-card shadow-[0_1px_8px_-3px_rgb(0_0_0_/_0.04)] transition-transform duration-300 active:scale-[0.985] cursor-pointer"
              >
                <div
                  className={`size-12 rounded-2xl ${c.soft} grid place-items-center shrink-0`}
                >
                  <Icon className={`size-5 ${c.color}`} strokeWidth={2.2} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-semibold tracking-tight text-foreground">
                    {c.label}
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-muted-foreground leading-snug truncate">
                    {c.description}
                  </div>
                </div>
                <ChevronRight
                  className="size-5 text-muted-foreground/50 shrink-0"
                  strokeWidth={2.2}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
