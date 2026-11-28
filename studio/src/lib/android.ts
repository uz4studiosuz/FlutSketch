// Android ilova sozlamalari: ruxsatlar, versiya va ikonka. Ruxsatlar ro'yxati
// server (builder.ts), GitHub workflow va kompyuterdagi agent bilan bir xil.
import type { Project } from "./model";

import { t } from "@/lib/i18n";
export interface PermissionInfo {
  key: string;
  label: string;
  hint: string;
  icon: string;
}

export const PERMISSIONS: PermissionInfo[] = [
  { key: "INTERNET", label: "Internet", hint: t("Images, links, network requests"), icon: "language" },
  { key: "ACCESS_NETWORK_STATE", label: t("Network state"), hint: t("Know whether the internet is available"), icon: "network_check" },
  { key: "CAMERA", label: t("Camera"), hint: t("Take photos and videos"), icon: "photo_camera" },
  { key: "RECORD_AUDIO", label: t("Microphone"), hint: t("Record audio"), icon: "mic" },
  { key: "ACCESS_FINE_LOCATION", label: t("Precise location (GPS)"), hint: t("Maps, delivery"), icon: "my_location" },
  { key: "ACCESS_COARSE_LOCATION", label: t("Approximate location"), hint: t("City-level"), icon: "location_on" },
  { key: "POST_NOTIFICATIONS", label: t("Notifications"), hint: t("Required on Android 13+"), icon: "notifications" },
  { key: "VIBRATE", label: t("Vibrate"), hint: t("Vibration"), icon: "vibration" },
  { key: "READ_MEDIA_IMAGES", label: t("Gallery (images)"), hint: "Android 13+", icon: "photo_library" },
  { key: "READ_MEDIA_VIDEO", label: t("Gallery (videos)"), hint: "Android 13+", icon: "video_library" },
  { key: "READ_EXTERNAL_STORAGE", label: t("Read storage"), hint: t("Android 12 and older"), icon: "folder_open" },
  { key: "WRITE_EXTERNAL_STORAGE", label: t("Write storage"), hint: t("Android 9 and older"), icon: "save" },
  { key: "CALL_PHONE", label: t("Phone calls"), hint: t("Call directly"), icon: "call" },
  { key: "READ_CONTACTS", label: t("Contacts"), hint: t("Read the address book"), icon: "contacts" },
  { key: "SEND_SMS", label: t("Send SMS"), hint: t("Restricted on Google Play"), icon: "sms" },
  { key: "BLUETOOTH_CONNECT", label: "Bluetooth", hint: t("Connect to devices"), icon: "bluetooth" },
  { key: "USE_BIOMETRIC", label: t("Fingerprint / Face"), hint: t("Biometric login"), icon: "fingerprint" },
  { key: "WAKE_LOCK", label: t("Keep the screen on"), hint: t("Prevent sleep"), icon: "light_mode" },
  { key: "RECEIVE_BOOT_COMPLETED", label: t("Start on boot"), hint: t("When the phone restarts"), icon: "restart_alt" },
  { key: "FOREGROUND_SERVICE", label: t("Foreground service"), hint: t("Long-running tasks"), icon: "pending" },
];

export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

/** Ikonka zichliklari: mipmap papkasi -> o'lcham (px). */
export const ICON_SIZES: Record<string, number> = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

export const versionOf = (p: Project) => (/^\d+\.\d+\.\d+$/.test(p.version ?? "") ? p.version! : "1.0.0");
export const buildOf = (p: Project) => Math.min(2100000000, Math.max(1, Math.floor(p.buildNumber ?? 1)));
export const permissionsOf = (p: Project) => (p.permissions ?? ["INTERNET"]).filter((k) => PERMISSION_KEYS.includes(k));

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(t("Could not read the image")));
    img.src = src;
  });
}

/** Rasm faylidan 512×512 PNG (markazdan kvadrat qilib qirqiladi). */
export async function iconFromFile(file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) throw new Error(t("Image is too large (max 8 MB)"));
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    const s = Math.min(img.width, img.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 512, 512);
    return c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Harfdan ikonka: rangli fon, oq bosh harf (Material uslubida). */
export function iconFromLetter(text: string, color: string): string {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, color);
  grad.addColorStop(1, shade(color, -0.25));
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#ffffff";
  g.font = "600 260px Inter, 'Segoe UI', Roboto, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText((text.trim()[0] ?? "A").toUpperCase(), 256, 270);
  return c.toDataURL("image/png");
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.replace("#", "").slice(-6), 16);
  if (Number.isNaN(n)) return hex;
  const f = (v: number) => Math.round(Math.min(255, Math.max(0, v + (k < 0 ? v * k : (255 - v) * k))));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

/** Yig'ish uchun barcha zichliklardagi PNG lar (base64, `data:` siz). */
export async function launcherIcons(dataUrl: string): Promise<Record<string, string>> {
  const img = await loadImage(dataUrl);
  const out: Record<string, string> = {};
  for (const [d, size] of Object.entries(ICON_SIZES)) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, size, size);
    out[d] = c.toDataURL("image/png").split(",")[1];
  }
  return out;
}

export interface AndroidBuildOptions {
  version: string;
  buildNumber: number;
  permissions: string[];
  label: string;
  icons?: Record<string, string>;
}

/** APK yig'ish so'roviga qo'shiladigan Android sozlamalari. */
export async function androidOptions(p: Project): Promise<AndroidBuildOptions> {
  return {
    version: versionOf(p),
    buildNumber: buildOf(p),
    permissions: permissionsOf(p),
    label: p.name.slice(0, 50),
    ...(p.icon ? { icons: await launcherIcons(p.icon) } : {}),
  };
}
