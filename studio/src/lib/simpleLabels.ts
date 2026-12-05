import { t } from "@/lib/i18n";

/** Plain element names for Simple mode (type → English key, translated on use). */
export const SIMPLE_TYPE_LABELS: Record<string, string> = {
  text: "Text",
  button: "Button",
  image: "Image",
  card: "Card",
  container: "Box",
  textfield: "Input field",
  listtile: "List item",
  icon: "Icon",
  youtube: "Video",
  switch: "Switch",
  spacer: "Space",
  divider: "Line",
  row: "Side by side",
  listview: "List",
  grid: "Grid",
  checkbox: "Checkbox",
  slider: "Slider",
  dropdown: "Dropdown",
  avatar: "Avatar",
};

/** Labels sent to the canvas (selection tag) — "heading" is a big text. */
export function simpleCanvasLabels(): Record<string, string> {
  return { heading: t("Heading"), ...Object.fromEntries(Object.entries(SIMPLE_TYPE_LABELS).map(([k, v]) => [k, t(v)])) };
}
