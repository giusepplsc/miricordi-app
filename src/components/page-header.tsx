import { useRouter } from "@tanstack/react-router";
import { ChevronLeft, Bell } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  back,
  backTo,
  right,
}: {
  title?: string;
  subtitle?: string;
  back?: boolean;
  backTo?: string;
  right?: ReactNode;
}) {
  const router = useRouter();

  const handleBack = () => {
    router.navigate({ to: backTo ?? "/" });
  };

  return (
    <header className="px-5 pt-3 pb-2 flex items-center justify-between min-h-12">
      <div className="w-10">
        {back && (
          <button
            type="button"
            onClick={handleBack}
            className="size-10 -ml-2 grid place-items-center rounded-full text-foreground tap-scale"
            aria-label="Indietro"
          >
            <ChevronLeft className="size-6" strokeWidth={2.2} />
          </button>
        )}
      </div>
      <div className="text-center flex-1 px-2">
        {title && <h1 className="text-base font-semibold tracking-tight">{title}</h1>}
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
      <div className="w-10 flex justify-end">
        {right ?? (
          <button
            className="size-10 grid place-items-center rounded-full tap-scale"
            aria-label="Notifiche"
          >
            <Bell className="size-5" strokeWidth={2} />
          </button>
        )}
      </div>
    </header>
  );
}
