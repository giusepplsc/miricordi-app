import { useEffect, useLayoutEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { BottomNav } from "@/components/bottom-nav";
import { RefreshPreviewButton } from "@/components/refresh-preview-button";
import { Toaster } from "@/components/ui/sonner";
import { InAppBrowserNotice } from "@/components/in-app-browser-notice";
import { InstallGateModal } from "@/components/install-gate-modal";
import {
  hasPassedInstallGate,
  isStandaloneInstalled,
  markInstallGatePassed,
  getPendingReminder,
  setPendingReminder,
} from "@/lib/install-gate";
import "@/lib/push"; // boot-time push status → dedup local vs cloud notifications


const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
      },
      { title: "MiRicordi — Non dimenticare un attimo." },
      {
        name: "description",
        content:
          "Non dimenticare un attimo. Promemoria intelligenti per famiglia, salute, casa e lavoro. Profili condivisi, notifiche, privacy by design.",
      },
      { name: "author", content: "MiRicordi" },
      { property: "og:title", content: "MiRicordi — Non dimenticare un attimo." },
      {
        property: "og:description",
        content:
          "Non dimenticare un attimo. Promemoria intelligenti per famiglia, salute, casa e lavoro.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://miricordi.com/" },
      { property: "og:site_name", content: "MiRicordi" },
      { property: "og:locale", content: "it_IT" },
      { name: "twitter:card", content: "summary" },
      { name: "color-scheme", content: "light" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "MiRicordi — Non dimenticare un attimo.",
      },
      {
        name: "twitter:description",
        content:
          "Non dimenticare un attimo. Promemoria intelligenti per famiglia, salute, casa e lavoro.",
      },
      { property: "og:image", content: "https://miricordi.com/og-image.png" },
      { property: "og:image:width", content: "1254" },
      { property: "og:image:height", content: "1254" },
      { name: "twitter:image", content: "https://miricordi.com/og-image.png" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "MiRicordi" },
      { name: "theme-color", content: "#6D28D9" },
    ],
    links: [
      { rel: "manifest", href: "/manifest.json?v=2" },
      { rel: "canonical", href: "https://miricordi.com/" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png?v=2" },
      { rel: "apple-touch-icon", sizes: "167x167", href: "/apple-touch-icon-167.png?v=2" },
      { rel: "apple-touch-icon", sizes: "152x152", href: "/apple-touch-icon-152.png?v=2" },
      { rel: "apple-touch-icon-precomposed", href: "/apple-touch-icon.png?v=2" },
      { rel: "icon", type: "image/svg+xml", href: "/logo.svg?v=2" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png?v=2" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icon-192.png?v=2" },
      { rel: "icon", type: "image/png", sizes: "512x512", href: "/icon-512.png?v=2" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap",
      },
      { rel: "stylesheet", href: appCss },
    ],
    scripts: [
      {
        src: "https://www.googletagmanager.com/gtag/js?id=AW-18177605861",
        async: true,
      },
      {
        children:
          "window.dataLayer = window.dataLayer || [];function gtag(){dataLayer.push(arguments);}gtag('js', new Date());gtag('config', 'AW-18177605861');",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" style={{ backgroundColor: "#ffffff", colorScheme: "light" }}>
      <head>
        <HeadContent />
      </head>
      <body style={{ backgroundColor: "#ffffff" }}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { pathname } = useLocation();
  const hideChrome =
    pathname.startsWith("/onboarding") || pathname === "/nuovo" || pathname.startsWith("/nuovo/");

  useEffect(() => {
    Promise.all([
      import("@/lib/notifications"),
      import("@/lib/reminders-store"),
      import("@/lib/push"),
      import("@/lib/activity-tracker"),
      import("@/lib/analytics"),
    ]).then(
      ([{ rescheduleAll }, remindersStore, { registerSW }, { markAppOpen }, { initAnalytics }]) => {
        registerSW();
        rescheduleAll(remindersStore.getAllReminders());
        markAppOpen();
        initAnalytics();
        // Se l'utente è ora in standalone e aveva un promemoria in attesa
        // dal gate "Aggiungi alla Home", lo salviamo automaticamente.
        if (isStandaloneInstalled()) {
          markInstallGatePassed();
          const pending = getPendingReminder();
          if (pending && hasPassedInstallGate()) {
            setPendingReminder(null);
            remindersStore.addReminder(
              pending.args as Parameters<typeof remindersStore.addReminder>[0],
              pending.options as Parameters<typeof remindersStore.addReminder>[1],
            );
          }
        }
      },
    );
  }, []);

  useIsomorphicLayoutEffect(() => {
    const screen = document.querySelector<HTMLElement>(".app-screen");
    if (!screen) return;
    screen.scrollTop = 0;
    screen.scrollLeft = 0;
  }, [pathname]);

  useEffect(() => {
    const screen = document.querySelector<HTMLElement>(".app-screen");
    const shell = document.querySelector<HTMLElement>(".app-shell");
    if (!screen || !shell) return;

    let startX = 0;
    let startY = 0;
    let raf = 0;

    const refreshScrollableState = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(() => {
        // Considera scrollabile in base all'altezza totale (padding incluso):
        // il padding bottom serve proprio a far emergere l'ultimo contenuto
        // sopra la bottom-nav, quindi non va sottratto.
        const scrollable = screen.scrollHeight > screen.clientHeight + 1;
        const nextScrollable = scrollable ? "true" : "false";

        if (screen.dataset.scrollable !== nextScrollable) {
          screen.dataset.scrollable = nextScrollable;
        }
        if (!scrollable) {
          screen.scrollTop = 0;
          screen.scrollLeft = 0;
        }
      });
    };

    const findScroller = (target: EventTarget | null) => {
      let el = target instanceof Element ? target : null;
      while (el && el !== shell) {
        const style = window.getComputedStyle(el);
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          return el as HTMLElement;
        }
        el = el.parentElement;
      }
      return screen;
    };
    const onTouchStart = (event: TouchEvent) => {
      startX = event.touches[0]?.clientX ?? 0;
      startY = event.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (event: TouchEvent) => {
      const x = event.touches[0]?.clientX ?? startX;
      const y = event.touches[0]?.clientY ?? startY;
      const deltaX = x - startX;
      const deltaY = y - startY;
      if (Math.abs(deltaY) <= Math.abs(deltaX)) return;

      const scroller = findScroller(event.target);
      const maxScroll = scroller.scrollHeight - scroller.clientHeight;

      if (maxScroll <= 1) {
        event.preventDefault();
        return;
      }
      if (
        (scroller.scrollTop <= 0 && deltaY > 0) ||
        (scroller.scrollTop >= maxScroll - 1 && deltaY < 0)
      ) {
        event.preventDefault();
      }
    };

    const resizeObserver = new ResizeObserver(refreshScrollableState);
    const mutationObserver = new MutationObserver(refreshScrollableState);
    resizeObserver.observe(screen);
    mutationObserver.observe(screen, { childList: true, subtree: true, attributes: true });
    refreshScrollableState();

    shell.addEventListener("touchstart", onTouchStart, { passive: true });
    shell.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      window.cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      shell.removeEventListener("touchstart", onTouchStart);
      shell.removeEventListener("touchmove", onTouchMove);
    };
  }, [hideChrome]);

  return (
    <QueryClientProvider client={queryClient}>
      <div className="app-shell mx-auto max-w-md bg-background relative" data-vaul-drawer-wrapper>
        <main className="app-screen">
          <Outlet />
        </main>
        {!hideChrome && <BottomNav />}
      </div>
      <RefreshPreviewButton />
      <InAppBrowserNotice />
      <InstallGateModal />
      <Toaster
        position="bottom-center"
        offset={{ bottom: "calc(80px + env(safe-area-inset-bottom))" }}
        mobileOffset={{ bottom: "calc(80px + env(safe-area-inset-bottom))" }}
        duration={3800}
      />
    </QueryClientProvider>
  );
}
