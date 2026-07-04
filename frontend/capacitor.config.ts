import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.sabid.ems",
  appName: "EMS",
  webDir: "dist",
  server: {
    androidScheme: "https",
    // While developing against a local backend from a real device, uncomment:
    // cleartext: true,
  },
  ios: { contentInset: "automatic" },
};

export default config;
