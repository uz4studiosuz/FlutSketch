// FlutterFlow-style action menu: the same blocks, grouped the way app builders think
// (Navigation, Backend, State…). Some entries are presets of one block (Call → open url "tel:").
import { catalog, customSpecs } from "./catalog";
import { t } from "./i18n";
import type { Block } from "./model";

export interface ActionEntry {
  /** Unique id inside the menu. */
  id: string;
  /** The block it creates. */
  type: string;
  label: string;
  icon: string;
  /** Field values filled in on top of the block's defaults. */
  preset?: Record<string, string>;
}

export interface ActionCategory {
  key: string;
  label: string;
  icon: string;
  items: ActionEntry[];
}

const e = (type: string, label: string, icon: string, preset?: Record<string, string>, id = type): ActionEntry => ({ id, type, label, icon, preset });

export function actionCategories(): ActionCategory[] {
  const custom = customSpecs().filter((b) => b.shape === "statement" || b.shape === "cblock");
  const cats: ActionCategory[] = [
    {
      key: "navigation",
      label: t("Navigation"),
      icon: "explore",
      items: [e("navigate", t("Navigate to"), "open_in_new"), e("go_back", t("Navigate back"), "arrow_back")],
    },
    {
      key: "backend",
      label: t("Backend / Database"),
      icon: "database",
      items: [
        e("http_request", t("API call"), "api"),
        e("refresh_source", t("Refresh data source"), "sync"),
        e("save_data", t("Save on device"), "save"),
        e("remove_data", t("Remove from device"), "delete_sweep"),
        e("sb_sign_up", t("Create account"), "person_add"),
        e("sb_sign_in", t("Log in"), "login"),
        e("sb_sign_out", t("Log out"), "logout"),
        e("sb_restore", t("Restore session"), "restore"),
        e("sb_select", t("Query rows"), "table_rows"),
        e("sb_insert", t("Insert row"), "add_row_below"),
        e("sb_update", t("Update row"), "edit_note"),
        e("sb_delete", t("Delete row"), "delete"),
        e("sb_upload", t("Upload file"), "cloud_upload"),
      ],
    },
    {
      key: "state",
      label: t("State management"),
      icon: "data_object",
      items: [
        e("set_var", t("Update variable"), "edit"),
        e("change_var", t("Increase / decrease"), "exposure"),
        e("toggle_var", t("Toggle true / false"), "toggle_on"),
        e("list_add", t("Add to list"), "playlist_add"),
        e("list_insert", t("Insert into list"), "low_priority"),
        e("list_set", t("Change list item"), "edit_note"),
        e("list_remove_at", t("Remove list item"), "playlist_remove"),
        e("list_remove_value", t("Remove value from list"), "remove_circle_outline"),
        e("list_clear", t("Clear list"), "clear_all"),
        e("list_sort", t("Sort list"), "sort"),
        e("list_sort_by", t("Sort list by field"), "sort_by_alpha"),
        e("list_reverse", t("Reverse list"), "swap_vert"),
        e("list_shuffle", t("Shuffle list"), "shuffle"),
      ],
    },
    {
      key: "ui",
      label: t("Widget / UI interactions"),
      icon: "touch_app",
      items: [
        e("set_text", t("Change text"), "text_fields"),
        e("set_visible", t("Show / hide widget"), "visibility"),
        e("set_enabled", t("Enable / disable"), "block"),
        e("set_value", t("Set field value"), "input"),
        e("set_switch", t("Set switch / checkbox"), "check_box"),
        e("set_image", t("Change image"), "image"),
        e("set_color", t("Change colour"), "palette"),
        e("set_bg_color", t("Screen background"), "format_color_fill"),
        e("set_title", t("Change page title"), "title"),
        e("form_clear", t("Reset form fields"), "restart_alt"),
        e("hide_keyboard", t("Hide keyboard"), "keyboard_hide"),
        e("set_theme", t("Light / dark theme"), "dark_mode"),
      ],
    },
    {
      key: "alerts",
      label: t("Alerts / Notifications"),
      icon: "notifications",
      items: [
        e("snackbar", t("Show snack bar"), "chat_bubble_outline"),
        e("dialog", t("Alert dialog"), "web_asset"),
        e("confirm", t("Confirm dialog (yes / no)"), "help_outline"),
        e("input_dialog", t("Input dialog"), "edit_square"),
        e("bottom_sheet", t("Bottom sheet"), "call_to_action"),
      ],
    },
    {
      key: "utilities",
      label: t("Utilities"),
      icon: "build",
      items: [
        e("open_url", t("Launch URL"), "link"),
        e("open_url", t("Call phone number"), "call", { url: "tel:+998901234567" }, "call_phone"),
        e("open_url", t("Send email"), "mail", { url: "mailto:hello@example.com" }, "send_email"),
        e("open_url", t("Send SMS"), "sms", { url: "sms:+998901234567" }, "send_sms"),
        e("copy_clipboard", t("Copy to clipboard"), "content_copy"),
        e("delay", t("Wait (delay)"), "hourglass_empty"),
        e("vibrate", t("Haptic feedback"), "vibration"),
        e("date_picker", t("Pick a date"), "calendar_month"),
        e("time_picker", t("Pick a time"), "schedule"),
        e("pick_image", t("Pick a photo"), "add_photo_alternate"),
        e("scan_qr", t("Scan QR / barcode"), "qr_code_scanner"),
        e("set_language", t("Change app language"), "translate"),
        e("timer_after", t("Run later (timer)"), "timer"),
        e("timer_every", t("Repeat every (timer)"), "update"),
        e("timer_cancel", t("Stop timers"), "timer_off"),
        e("print", t("Log to console"), "terminal"),
      ],
    },
    { key: "share", label: t("Share"), icon: "share", items: [e("share", t("Share text or link"), "share")] },
    {
      key: "logic",
      label: t("Logic & loops"),
      icon: "account_tree",
      items: [
        e("if_else", t("Conditional (if / else)"), "call_split"),
        e("if", t("Only if"), "alt_route"),
        e("repeat", t("Repeat N times"), "repeat"),
        e("for_each", t("For each item in a list"), "format_list_numbered"),
        e("for_range", t("Count from … to …"), "pin"),
        e("while", t("Repeat while"), "loop"),
        e("try_catch", t("Try / Catch"), "shield"),
        e("stop", t("Stop here"), "block"),
      ],
    },
    {
      key: "custom",
      label: t("Custom actions"),
      icon: "code",
      items: [e("dart_code", t("Dart code"), "code"), ...custom.map((b) => e(b.type, b.parts.find((x) => x.kind === "label")?.text ?? b.type, "extension"))],
    },
  ];
  // Only offer what this build's catalog really has.
  const have = new Set([...catalog.blocks.map((b) => b.type), ...custom.map((b) => b.type)]);
  return cats.map((c) => ({ ...c, items: c.items.filter((i) => have.has(i.type)) })).filter((c) => c.items.length > 0);
}

/** The menu entry that describes an existing block (presets win over the plain block). */
export function entryOf(b: Block): ActionEntry | null {
  const all = actionCategories().flatMap((c) => c.items);
  const url = String(b.fields.url ?? "");
  if (b.type === "open_url" && !b.inputs.url) {
    const pre = all.find((i) => i.preset?.url && url.startsWith(i.preset.url.split(":")[0] + ":"));
    if (pre) return pre;
  }
  return all.find((i) => i.type === b.type && !i.preset) ?? all.find((i) => i.type === b.type) ?? null;
}

/** The trigger names FlutterFlow users know. */
export function triggerLabel(key: string, fallback: string): string {
  const m: Record<string, string> = {
    tap: t("On Tap"),
    pressed: t("On Tap"),
    doubleTap: t("On Double Tap"),
    longPress: t("On Long Press"),
    itemTap: t("On Item Tap"),
    changed: t("On Change"),
    submitted: t("On Submit"),
    init: t("On Page Load"),
  };
  return m[key] ?? fallback;
}
