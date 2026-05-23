import { createFileRoute } from "@tanstack/react-router";
import { Plus, Crown } from "lucide-react";
import { PageHeader } from "@/components/page-header";

export const Route = createFileRoute("/persone")({
  component: PersonePage,
});

const people = [
  { name: "Alessandra", role: "Tu", initials: "A", color: "bg-cat-travel-soft text-cat-travel", admin: true },
  { name: "Marco", role: "Marito", initials: "M", color: "bg-cat-home-soft text-cat-home" },
  { name: "Sofia", role: "Figlia", initials: "S", color: "bg-cat-family-soft text-cat-family" },
  { name: "Mamma", role: "Famiglia", initials: "MA", color: "bg-cat-events-soft text-cat-events" },
  { name: "Luca", role: "Figlio", initials: "L", color: "bg-cat-health-soft text-cat-health" },
];

function PersonePage() {
  return (
    <div className="pb-32">
      <PageHeader title="Persone" subtitle="Profili condivisi" />

      <ul className="px-5 pt-2 space-y-3">
        {people.map((p) => (
          <li key={p.name} className="flex items-center gap-4 bg-card rounded-2xl p-3 shadow-soft">
            <div className={`size-12 rounded-full ${p.color} grid place-items-center font-bold text-[15px] shrink-0`}>
              {p.initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] font-semibold flex items-center gap-2">
                {p.name}
                {p.admin && <Crown className="size-3.5 text-cat-work" />}
              </div>
              <div className="text-xs text-muted-foreground">{p.role}</div>
            </div>
          </li>
        ))}
      </ul>

      <div className="px-5 mt-4">
        <button className="w-full flex items-center justify-center gap-2 bg-primary-soft text-primary rounded-2xl py-4 font-semibold tap-scale">
          <Plus className="size-5" />
          Invita una persona
        </button>
      </div>
    </div>
  );
}
