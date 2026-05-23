import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Capacitor config — wrapper Android per MiRicordi.
 *
 * L'app web gira su Cloudflare Workers (SSR + TanStack Start), quindi
 * non c'è un bundle statico esportabile. Il wrapper carica direttamente
 * il sito pubblicato in modalità "hosted webview".
 *
 * Per testare la build di sviluppo, sostituire temporaneamente
 * `server.url` con l'URL preview Lovable.
 */
const config: CapacitorConfig = {
  appId: "com.miricordi.app",
  appName: "MiRicordi",
  webDir: "capacitor-www",
  server: {
    url: "https://miricordi.com",
    androidScheme: "https",
    cleartext: false,
    allowNavigation: [
      "miricordi.com",
      "*.miricordi.com",
      "*.lovable.app",
      "*.supabase.co",
    ],
  },
  android: {
    backgroundColor: "#6D28D9",
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: "#6D28D9",
      androidSplashResourceName: "splash",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#6D28D9",
      overlaysWebView: false,
    },
  },
};

export default config;
