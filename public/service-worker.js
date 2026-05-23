// Service worker for MiRicordi PWA + push notifications.
// v3 — adds engagement nudge tracking (opened/dismissed beacons).

const SW_VERSION = "v3-2026-05-23";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (e) {}
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", () => {});

function sameOriginAppUrl(value) {
  try {
    const url = new URL(value || "/", self.location.origin);
    if (url.origin !== self.location.origin) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch (e) {
    return "/";
  }
}

// Beacon verso /api/public/push/engagement/track quando l'utente
// interagisce con una notifica engagement (data.nudgeId presente).
function trackEngagement(data, action) {
  try {
    if (!data || !data.nudgeId || !data.deviceId) return null;
    const body = JSON.stringify({
      deviceId: data.deviceId,
      nudgeId: data.nudgeId,
      action,
    });
    return fetch("/api/public/push/engagement/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch (e) {
    return null;
  }
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { title: "Promemoria", body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "Promemoria";
  const options = {
    body: payload.body || "",
    tag: payload.tag || undefined,
    icon: payload.icon || "/icon-192.png?v=2",
    badge: payload.badge || "/icon-192.png?v=2",
    lang: "it",
    renotify: Boolean(payload.tag),
    vibrate: payload.vibrate || [120, 60, 120],
    data: {
      url: payload.url || "/",
      nudgeId: payload.nudgeId || null,
      deviceId: payload.deviceId || null,
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = sameOriginAppUrl(data.url);
  event.waitUntil(
    Promise.all([
      trackEngagement(data, "opened"),
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
        for (const c of clients) {
          if ("focus" in c) {
            try { c.navigate(url); } catch (e) {}
            return c.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
    ]),
  );
});

self.addEventListener("notificationclose", (event) => {
  const data = event.notification.data || {};
  const p = trackEngagement(data, "dismissed");
  if (p) event.waitUntil(p);
});
