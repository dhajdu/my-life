import type { ExpoConfig } from "expo/config";

// My Life on the iPhone (Android later, after the iPhone app is tested).
//
// Your own Expo and Apple details (mobile/README.md, step 1). None is a secret.
// EAS_PROJECT_ID comes from `npx eas-cli@latest init`; leave it empty until then.
const EAS_PROJECT_ID = "";
const EXPO_OWNER: string | undefined = undefined; // your Expo account or organisation
const BUNDLE_ID = "com.example.mylife"; // unique to you, e.g. com.yourname.mylife

const CAMERA = "Scan a food barcode to log it. Nothing is recorded or shared.";

const config: ExpoConfig = {
  name: "My Life",
  slug: "my-life",
  owner: EXPO_OWNER,
  scheme: "mylife",
  version: "1.0.1", // runtimeVersion follows it: raise it with every native change so JS updates never reach an older binary
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  platforms: ["ios", "android"],
  // JavaScript-only fixes ship as EAS Updates to builds of the same app version.
  runtimeVersion: { policy: "appVersion" },
  updates: EAS_PROJECT_ID ? { url: `https://u.expo.dev/${EAS_PROJECT_ID}` } : undefined,
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
    config: { usesNonExemptEncryption: false },
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: { package: BUNDLE_ID, versionCode: 100 },
  plugins: [
    "expo-router",
    "expo-secure-store",
    ["expo-camera", { cameraPermission: CAMERA, barcodeScannerEnabled: true }],
    ["expo-splash-screen", { image: "./assets/splash-icon.png", imageWidth: 160, backgroundColor: "#04102D" }],
  ],
  extra: { eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined },
};

export default config;
