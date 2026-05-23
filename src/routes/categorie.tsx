import { createFileRoute, useNavigate } from "@tanstack/react-router";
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

export const Route = createFileRoute("/categorie")({
  component: CategoriePage,
});

function CategoriePage() {
  const navigate = useNavigate();
  return (
    <div className="pb-32">
      <PageHeader title="Categorie" back />

      <div className="px-5 pt-2 grid grid-cols-2 gap-3">
        {getEnabledCategoryList().map((c, i) => {
          const Icon = c.icon;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => navigate({ to: CATEGORY_ROUTES[c.key] })}
              className="bg-card rounded-2xl p-4 shadow-soft tap-scale flex flex-col gap-3 animate-slide-up text-left cursor-pointer"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <div className={`size-12 rounded-full ${c.soft} grid place-items-center`}>
                <Icon className={`size-5 ${c.color}`} strokeWidth={2} />
              </div>
              <div>
                <div className={`text-[15px] font-semibold ${c.color}`}>{c.label}</div>
                <div className="text-xs text-muted-foreground leading-snug mt-0.5">
                  {c.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>


      <div className="px-5 pt-6 text-center">
        <button className="text-primary text-sm font-semibold tap-scale">
          Personalizza categorie
        </button>
      </div>
    </div>
  );
}
