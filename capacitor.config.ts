import type { CapacitorConfig } from "@capacitor/cli";

// Appli Android de KyaCode : le parcours embarqué (dist-embarque, `npm run build:embarque`), servi par Capacitor sous
// https://localhost (origine autorisée par le CORS du serveur, lib/cors.ts). Pont natif : embarque/pontCapacitor.ts.
const config: CapacitorConfig = {
  appId: "com.kyacode.app",
  appName: "KyaCode",
  webDir: "dist-embarque",
  android: { allowMixedContent: false },
  plugins: {
    LocalNotifications: { smallIcon: "ic_stat_kya", iconColor: "#014F86" },
  },
};

export default config;
