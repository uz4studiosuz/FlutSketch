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
  onetwothree: "123",
  threesixty: "360",
  threed_rotation: "3d_rotation",
  eighteen_up_rating: "18_up_rating",
};

const NUM_PREFIX: [RegExp, string][] = [
  [/^twenty_four_/, "24"],
  [/^twenty_three_/, "23"],
  [/^twenty_two_/, "22"],
  [/^twenty_one_/, "21"],
  [/^twenty_/, "20"],
  [/^nineteen_/, "19"],
  [/^eighteen_/, "18"],
  [/^seventeen_/, "17"],
  [/^sixteen_/, "16"],
  [/^fifteen_/, "15"],
  [/^fourteen_/, "14"],
  [/^thirteen_/, "13"],
  [/^twelve_/, "12"],
  [/^eleven_/, "11"],
  [/^ten_/, "10"],
  [/^sixty_/, "60"],
  [/^thirty_/, "30"],
  [/^nine_/, "9"],
  [/^eight_/, "8"],
  [/^seven_/, "7"],
  [/^six_/, "6"],
  [/^five_/, "5"],
  [/^four_/, "4"],
  [/^three_/, "3"],
  [/^two_/, "2"],
  [/^one_/, "1"],
  [/^zero_/, "0"],
];

/**
 * How to draw a Flutter icon name with the Material Symbols font used by the studio
 * (ligature + fill). Flutter spells leading digits as words (`eleven_mp` → `11mp`, `threesixty` → `360`).
 */
export function glyphOf(name: string): { glyph: string; fill: boolean } {
  let b = baseOf(name).replace(/_$/, "");
  b = ALIASES[b] ?? b;
  for (const [re, digit] of NUM_PREFIX) {
    if (re.test(b)) {
      b = b.replace(re, digit);
      break;
    }
  }
  return { glyph: b, fill: styleOf(name) === "filled" };
}

/** Search: every word must appear in the name. Popular icons always come first when search is empty. */
export function searchIcons(q: string, style: IconStyle | "all" = "all"): string[] {
  const words = q.toLowerCase().trim().split(/[\s_-]+/).filter(Boolean);
  const popularSet = new Set(POPULAR_ICONS);
  const pool = !words.length
    ? [...POPULAR_ICONS, ...ALL_ICONS.filter((n) => !popularSet.has(n))]
    : ALL_ICONS;
  return pool.filter((n) => (style === "all" || styleOf(n) === style) && words.every((w) => n.includes(w)));
}
