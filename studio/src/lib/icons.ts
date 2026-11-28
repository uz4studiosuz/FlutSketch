// Icon library: every Flutter Material icon (generated from the SDK, see tool/gen_icons.py).
import { catalog } from "./catalog";

/** All accepted names (base, _outlined, _rounded). */
export const ALL_ICONS: string[] = catalog.allIcons ?? catalog.icons;
export const ICON_SET = new Set(ALL_ICONS);
/** Popular icons, shown first. */
export const POPULAR_ICONS = catalog.icons;

export type IconStyle = "filled" | "outlined" | "rounded";

export const styleOf = (name: string): IconStyle =>
  name.endsWith("_outlined") ? "outlined" : name.endsWith("_rounded") ? "rounded" : "filled";

export const baseOf = (name: string) => name.replace(/_(outlined|rounded)$/, "");

const ALIASES: Record<string, string> = {
  camera_alt: "photo_camera",
  favorite_border: "favorite",
  star_border: "star",
  wb_sunny: "sunny",
  access_time: "schedule",
  exit_to_app: "logout",
  delete_outline: "delete",
  insert_drive_file: "draft",
  more_vert: "more_vert",
};

const NUM: Record<string, string> = { zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };

/**
 * How to draw a Flutter icon name with the Material Symbols font used by the studio
 * (ligature + fill). Flutter spells leading digits as words (`ten_k` → `10k`).
 */
export function glyphOf(name: string): { glyph: string; fill: boolean } {
  let b = baseOf(name).replace(/_$/, "");
  b = ALIASES[b] ?? b;
  b = b.replace(/^(zero|one|two|three|four|five|six|seven|eight|nine|ten)_/, (_, w: string) => NUM[w]);
  return { glyph: b, fill: styleOf(name) === "filled" };
}

/** Search: every word must appear in the name. */
export function searchIcons(q: string, style: IconStyle | "all" = "all"): string[] {
  const words = q.toLowerCase().trim().split(/[\s_-]+/).filter(Boolean);
  const pool = !words.length && style === "all" ? [...POPULAR_ICONS, ...ALL_ICONS.filter((n) => !POPULAR_ICONS.includes(n))] : ALL_ICONS;
  return pool.filter((n) => (style === "all" || styleOf(n) === style) && words.every((w) => n.includes(w)));
}
