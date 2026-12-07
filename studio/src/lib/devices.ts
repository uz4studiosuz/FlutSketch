// Preview devices. Frames come from `assets/` (screen hole measured by a script into
// `src/generated/devices.json`); sizes are logical pixels (dp / pt).
import measured from "@/generated/devices.json";

export type DeviceGroup = "phone" | "tablet" | "desktop" | "watch";

export interface DeviceSpec {
  key: string;
  label: string;
  group: DeviceGroup;
  frameW: number;
  frameH: number;
  screenX: number;
  screenY: number;
  w: number;
  h: number;
  radius: number;
  safeTop: number;
  safeBottom: number;
  image?: string;
  /** iPhone with Dynamic Island: draws the iOS status bar and home indicator. */
  ios?: boolean;
  /** Landscape: the portrait frame picture is drawn turned 90°. */
  rotated?: boolean;
}

export const DEVICES: DeviceSpec[] = [
  {
    key: "phone",
    label: "iPhone 15 Pro",
    group: "phone",
    frameW: 1294 / 3,
    frameH: 2656 / 3,
    screenX: 57 / 3,
    screenY: 50 / 3,
    w: 393,
    h: 852,
    radius: 55,
    safeTop: 59,
    safeBottom: 34,
    image: "/frames/iphone-15-pro.svg",
    ios: true,
  },
  ...(measured as DeviceSpec[]).filter((d) => d.group === "phone"),
  { key: "tablet", label: "Tablet 820", group: "tablet", frameW: 868, frameH: 1228, screenX: 24, screenY: 24, w: 820, h: 1180, radius: 18, safeTop: 24, safeBottom: 20 },
  ...(measured as DeviceSpec[]).filter((d) => d.group !== "phone"),
];

export const deviceOf = (key: string) => DEVICES.find((d) => d.key === key) ?? DEVICES[0];

export const GROUP_ICON: Record<DeviceGroup, string> = {
  phone: "smartphone",
  tablet: "tablet_mac",
  desktop: "desktop_windows",
  watch: "watch",
};

/** Soft keyboard height for a screen width (≈ iOS/Gboard proportions). */
export const keyboardHeight = (w: number) => Math.round(Math.min(340, Math.max(200, w * 0.74)));
