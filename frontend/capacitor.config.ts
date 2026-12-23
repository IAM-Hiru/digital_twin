import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.apextwin.bms",
  appName: "Apex TwinBMS",
  webDir: "dist",
  server: {
    androidScheme: "https",
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: "#0B0C0E",
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#0B0C0E",
  },
  plugins: {
    StatusBar: {
      style: "DARK",
      backgroundColor: "#0B0C0E",
    },
    SplashScreen: {
      backgroundColor: "#0B0C0E",
      launchAutoHide: true,
      launchShowDuration: 900,
    },
  },
};

export default config;
