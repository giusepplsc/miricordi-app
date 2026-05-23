# Wrapper Android (Capacitor) per MiRicordi

Questo progetto è già configurato per generare un wrapper Android nativo
distribuibile sul **Play Store**, usando Capacitor 8.

L'app web (TanStack Start + SSR su Cloudflare Workers) non produce un
bundle statico, quindi il wrapper carica il sito pubblicato in una
WebView nativa (`server.url = https://miricordi.com`). Push, Supabase,
SSR e tutto il backend continuano a funzionare normalmente.

---

## 1. Prerequisiti locali (sulla tua macchina, non su Lovable)

- **Android Studio** (Hedgehog o più recente) → <https://developer.android.com/studio>
- **JDK 21** (incluso in Android Studio)
- **Android SDK 35** + **Build Tools 35.0.0** (installati dall'SDK Manager)
- **Node 20+** e `bun` (o `npm`)

Variabili d'ambiente consigliate:

```bash
export ANDROID_HOME="$HOME/Library/Android/sdk"   # macOS
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
```

---

## 2. Clona il repo e installa le dipendenze

```bash
git clone <repo-url> miricordi
cd miricordi
bun install
```

---

## 3. Genera il progetto Android

Capacitor genera la cartella nativa `android/` localmente (non viene
versionata da Lovable):

```bash
bunx cap add android
bunx cap sync android
```

Da ora in poi, ogni volta che cambi `capacitor.config.ts` o aggiungi
plugin, esegui:

```bash
bunx cap sync android
```

---

## 4. Apri in Android Studio

```bash
bunx cap open android
```

Android Studio sincronizzerà Gradle automaticamente. Alla prima
apertura potrebbero servire qualche minuto.

---

## 5. Personalizzazioni Play Store

Aprire `android/app/build.gradle` e verificare:

```gradle
android {
    namespace "com.miricordi.app"
    defaultConfig {
        applicationId "com.miricordi.app"
        minSdkVersion 23
        targetSdkVersion 35
        versionCode 1          // incrementa ad ogni release
        versionName "1.0.0"    // visibile all'utente
    }
}
```

### Icone e splash

1. In Android Studio: `app` → tasto destro → **New → Image Asset**
2. Scegli `Launcher Icons (Adaptive and Legacy)`
3. Carica `public/icon-1024.png` (foreground) e usa `#6D28D9` come
   background → Next → Finish.
4. Per la splash: sostituire `android/app/src/main/res/drawable/splash.png`
   con un PNG 2732×2732 brandizzato (logo centrato su sfondo viola).

### Nome app

`android/app/src/main/res/values/strings.xml`:

```xml
<string name="app_name">MiRicordi</string>
<string name="title_activity_main">MiRicordi</string>
```

### Permessi

Il wrapper non richiede permessi extra: notifiche push, fotocamera e
storage sono già gestiti via Web API nella WebView. Se in futuro
aggiungi plugin nativi (es. `@capacitor/camera`), Capacitor inietta in
automatico i permessi necessari in `AndroidManifest.xml` dopo
`cap sync`.

---

## 6. Build di debug (test su dispositivo)

Collega un Android in modalità sviluppatore e:

```bash
bunx cap run android
```

Oppure da Android Studio: **Run ▶**.

---

## 7. Build di release per il Play Store

### 7.1 Genera la keystore (una volta sola, conservala al sicuro!)

```bash
keytool -genkey -v -keystore miricordi-release.keystore \
  -alias miricordi -keyalg RSA -keysize 2048 -validity 10000
```

### 7.2 Configura `android/keystore.properties` (NON committare)

```properties
storeFile=../miricordi-release.keystore
storePassword=********
keyAlias=miricordi
keyPassword=********
```

### 7.3 Modifica `android/app/build.gradle`

Aggiungi in alto:

```gradle
def keystoreProperties = new Properties()
def keystorePropertiesFile = rootProject.file("keystore.properties")
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}
```

E dentro `android { ... }`:

```gradle
signingConfigs {
    release {
        keyAlias keystoreProperties['keyAlias']
        keyPassword keystoreProperties['keyPassword']
        storeFile file(keystoreProperties['storeFile'])
        storePassword keystoreProperties['storePassword']
    }
}
buildTypes {
    release {
        signingConfig signingConfigs.release
        minifyEnabled true
        proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
    }
}
```

### 7.4 Genera l'AAB (formato richiesto dal Play Store)

```bash
cd android
./gradlew bundleRelease
```

L'output è in:
`android/app/build/outputs/bundle/release/app-release.aab`

---

## 8. Pubblicazione Play Store

1. Crea un account **Google Play Console** (25 USD una tantum).
2. Crea una nuova app → Italia, Italiano (it-IT).
3. **App content**: privacy policy → `https://miricordi.com/privacy-policy`.
4. **Internal testing** → carica `app-release.aab`.
5. Compila scheda store: titolo, descrizione breve/lunga, screenshot
   (almeno 2 da smartphone), icona 512×512, feature graphic 1024×500.
6. Promuovi a **Production** quando pronto.

---

## 9. Aggiornamenti

Per le modifiche **solo lato web** (UI, logica React, contenuti), non
serve ripubblicare l'app sul Play Store: gli utenti vedono subito la
nuova versione perché la WebView carica `https://miricordi.com`.

Devi ripubblicare l'APK/AAB solo se:

- aggiungi/aggiorni plugin Capacitor nativi
- cambi icone, splash, nome o `applicationId`
- alzi `targetSdkVersion`
- cambi `versionCode` / `versionName`

In quel caso:

```bash
bunx cap sync android
cd android && ./gradlew bundleRelease
```

E carica il nuovo `.aab` in Play Console (ricorda di incrementare
`versionCode`).
