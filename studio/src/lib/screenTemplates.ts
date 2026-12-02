import { t } from "./i18n";
import { createScreen, newId, type ScreenModel, type WidgetNode } from "./model";

export type ScreenTemplateKey = "blank" | "login" | "profile" | "catalog" | "settings" | "detail";

export interface ScreenTemplate {
  key: ScreenTemplateKey;
  icon: string;
  label: string;
  desc: string;
  defaultName: string;
  defaultTitle: string;
}

export const SCREEN_TEMPLATES: ScreenTemplate[] = [
  {
    key: "blank",
    icon: "crop_square",
    label: "Blank",
    desc: "Clean empty screen",
    defaultName: "screen",
    defaultTitle: "New screen",
  },
  {
    key: "login",
    icon: "login",
    label: "Sign in",
    desc: "Email, password & login button",
    defaultName: "login",
    defaultTitle: "Sign in",
  },
  {
    key: "profile",
    icon: "person",
    label: "Profile",
    desc: "Avatar, stats & account menu",
    defaultName: "profile",
    defaultTitle: "Profile",
  },
  {
    key: "catalog",
    icon: "storefront",
    label: "Catalog",
    desc: "Search, categories & product cards",
    defaultName: "catalog",
    defaultTitle: "Catalog",
  },
  {
    key: "settings",
    icon: "settings",
    label: "Settings",
    desc: "Toggles & preference rows",
    defaultName: "settings",
    defaultTitle: "Settings",
  },
  {
    key: "detail",
    icon: "article",
    label: "Detail page",
    desc: "Hero photo, info & action button",
    defaultName: "details",
    defaultTitle: "Details",
  },
];

function node(type: string, name: string, props: Record<string, unknown> = {}, children: WidgetNode[] = []): WidgetNode {
  return { id: newId(), type, name, props, children };
}

/** Builds a valid, ready-to-edit FlutterSketch screen from a template key. */
export function buildScreenFromTemplate(key: ScreenTemplateKey, name: string, title: string): ScreenModel {
  const s = createScreen(name, title);
  if (key === "blank") return s;

  switch (key) {
    case "login":
      s.showAppBar = false;
      s.root.props = { padding: 24, spacing: 14, crossAxis: "stretch", mainAxis: "center" };
      s.root.children = [
        node("spacer", "topSpace", { height: 24 }),
        node("container", "brandBadge", { width: 64, height: 64, color: "#EEF2FF", radius: 18, padding: 12, alignment: "center", stAlign: "center" }, [
          node("icon", "brandIcon", { icon: "lock", size: 32, color: "#4F46E5" }),
        ]),
        node("text", "welcomeTitle", { text: t("Welcome back"), fontSize: 24, weight: "w700", align: "center" }),
        node("text", "welcomeSub", { text: t("Sign in to your account"), fontSize: 14, color: "#6B7280", align: "center" }),
        node("spacer", "formGap", { height: 8 }),
        node("textfield", "emailInput", { label: t("Email"), hint: "name@example.com", prefixIcon: "email", keyboard: "email", radius: 12 }),
        node("textfield", "passwordInput", { label: t("Password"), prefixIcon: "lock", obscure: true, radius: 12 }),
        node("button", "signInBtn", { text: t("Sign in"), height: 50, radius: 12 }),
        node("button", "forgotBtn", { text: t("Forgot password?"), style: "text" }),
      ];
      return s;

    case "profile":
      s.root.props = { padding: 16, spacing: 14, crossAxis: "stretch" };
      s.root.children = [
        node("card", "profileHeaderCard", { elevation: 0, radius: 20, padding: 16 }, [
          node("row", "profileRow", { spacing: 14, crossAxis: "center" }, [
            node("avatar", "userAvatar", { text: "AK", radius: 30 }),
            node("expanded", "profileInfoWrap", { flex: 1 }, [
              node("column", "profileInfo", { spacing: 2, crossAxis: "start" }, [
                node("text", "userName", { text: "Aziza Karimova", fontSize: 18, weight: "w700" }),
                node("text", "userEmail", { text: "aziza@example.com", fontSize: 13, color: "#6B7280" }),
              ]),
            ]),
            node("iconbutton", "editProfileBtn", { icon: "edit", style: "tonal" }),
          ]),
        ]),
        node("grid", "statsGrid", { columns: 3, spacing: 10, sizing: "auto" }, [
          node("card", "statCard1", { elevation: 0, radius: 16, padding: 12 }, [
            node("column", "statCol1", { spacing: 2, crossAxis: "center" }, [
              node("text", "statNum1", { text: "12", fontSize: 20, weight: "w700" }),
              node("text", "statLbl1", { text: t("Orders"), fontSize: 12, color: "#6B7280" }),
            ]),
          ]),
          node("card", "statCard2", { elevation: 0, radius: 16, padding: 12 }, [
            node("column", "statCol2", { spacing: 2, crossAxis: "center" }, [
              node("text", "statNum2", { text: "24", fontSize: 20, weight: "w700" }),
              node("text", "statLbl2", { text: t("Saved"), fontSize: 12, color: "#6B7280" }),
            ]),
          ]),
          node("card", "statCard3", { elevation: 0, radius: 16, padding: 12 }, [
            node("column", "statCol3", { spacing: 2, crossAxis: "center" }, [
              node("text", "statNum3", { text: "4.9", fontSize: 20, weight: "w700" }),
              node("text", "statLbl3", { text: t("Rating"), fontSize: 12, color: "#6B7280" }),
            ]),
          ]),
        ]),
        node("card", "menuCard", { elevation: 0, radius: 20, padding: 4 }, [
          node("column", "menuList", { spacing: 0, crossAxis: "stretch" }, [
            node("listtile", "tileOrders", { text: t("My orders"), subtitle: t("History & tracking"), leading: "shopping_bag", trailing: "chevron_right" }),
            node("listtile", "tileNotif", { text: t("Notifications"), subtitle: t("Enabled"), leading: "notifications", trailing: "chevron_right" }),
            node("listtile", "tileSupport", { text: t("Help & support"), subtitle: t("FAQ and contact"), leading: "help", trailing: "chevron_right" }),
          ]),
        ]),
        node("button", "logoutBtn", { text: t("Sign out"), style: "outlined", icon: "logout", height: 48, radius: 12 }),
      ];
      return s;

    case "catalog":
      s.root.props = { padding: 16, spacing: 14, crossAxis: "stretch" };
      s.root.children = [
        node("textfield", "searchInput", { label: t("Search"), hint: t("Find products…"), prefixIcon: "search", variant: "search", radius: 14 }),
        node("choicechips", "categoryChips", { options: `${t("All")}, ${t("Popular")}, ${t("New")}, ${t("Sale")}`, value: t("All") }),
        node("grid", "productsGrid", { columns: 2, spacing: 12, sizing: "auto" }, [
          node("card", "prodCard1", { elevation: 0, radius: 18, padding: 10 }, [
            node("column", "prodCol1", { spacing: 8, crossAxis: "stretch" }, [
              node("image", "prodImg1", { url: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500", height: 120, radius: 12, fit: "cover" }),
              node("text", "prodName1", { text: t("Smart Watch"), fontSize: 14, weight: "w600" }),
              node("row", "prodFoot1", { mainAxis: "spaceBetween", crossAxis: "center" }, [
                node("text", "prodPrice1", { text: "$129", fontSize: 14, weight: "w700", color: "#4F46E5" }),
                node("iconbutton", "prodAdd1", { icon: "add_shopping_cart", style: "tonal", size: 20 }),
              ]),
            ]),
          ]),
          node("card", "prodCard2", { elevation: 0, radius: 18, padding: 10 }, [
            node("column", "prodCol2", { spacing: 8, crossAxis: "stretch" }, [
              node("image", "prodImg2", { url: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500", height: 120, radius: 12, fit: "cover" }),
              node("text", "prodName2", { text: t("Headphones"), fontSize: 14, weight: "w600" }),
              node("row", "prodFoot2", { mainAxis: "spaceBetween", crossAxis: "center" }, [
                node("text", "prodPrice2", { text: "$89", fontSize: 14, weight: "w700", color: "#4F46E5" }),
                node("iconbutton", "prodAdd2", { icon: "add_shopping_cart", style: "tonal", size: 20 }),
              ]),
            ]),
          ]),
        ]),
      ];
      return s;

    case "settings":
      s.root.props = { padding: 16, spacing: 14, crossAxis: "stretch" };
      s.root.children = [
        node("text", "prefHeading", { text: t("Preferences"), fontSize: 13, weight: "w600", color: "#6B7280" }),
        node("card", "prefCard", { elevation: 0, radius: 18, padding: 12 }, [
          node("column", "prefCol", { spacing: 4, crossAxis: "stretch" }, [
            node("switch", "notifSwitch", { label: t("Notifications"), value: true }),
            node("divider", "prefDiv1", { thickness: 1 }),
            node("switch", "darkSwitch", { label: t("Dark theme"), value: false }),
          ]),
        ]),
        node("text", "accHeading", { text: t("Account"), fontSize: 13, weight: "w600", color: "#6B7280" }),
        node("card", "accCard", { elevation: 0, radius: 18, padding: 4 }, [
          node("column", "accCol", { spacing: 0, crossAxis: "stretch" }, [
            node("listtile", "tileLang", { text: t("Language"), subtitle: "O'zbekcha", leading: "language", trailing: "chevron_right" }),
            node("listtile", "tilePrivacy", { text: t("Privacy"), subtitle: t("Security & data"), leading: "shield", trailing: "chevron_right" }),
            node("listtile", "tileAbout", { text: t("About app"), subtitle: "v1.0.0", leading: "info", trailing: "chevron_right" }),
          ]),
        ]),
      ];
      return s;

    case "detail":
      s.root.props = { padding: 16, spacing: 14, crossAxis: "stretch" };
      s.root.children = [
        node("image", "heroPhoto", { url: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800", height: 220, radius: 18, fit: "cover" }),
        node("row", "titleRow", { mainAxis: "spaceBetween", crossAxis: "center" }, [
          node("expanded", "titleWrap", { flex: 1 }, [
            node("text", "itemTitle", { text: t("Smart Watch Pro"), fontSize: 22, weight: "w700" }),
          ]),
          node("text", "itemPrice", { text: "$129", fontSize: 20, weight: "w700", color: "#4F46E5" }),
        ]),
        node("text", "itemDesc", {
          text: t("Lightweight aluminum body, 7-day battery life, heart-rate sensor and water resistance."),
          fontSize: 14,
          color: "#6B7280",
          lineHeight: 1.45,
        }),
        node("card", "infoCard", { elevation: 0, radius: 16, padding: 12 }, [
          node("column", "infoCol", { spacing: 6, crossAxis: "stretch" }, [
            node("listtile", "deliveryTile", { text: t("Free delivery"), subtitle: t("1–2 business days"), leading: "local_shipping", trailing: "" }),
            node("listtile", "warrantyTile", { text: t("Warranty"), subtitle: t("12 months official"), leading: "verified", trailing: "" }),
          ]),
        ]),
        node("button", "orderBtn", { text: t("Order now"), icon: "shopping_cart", height: 52, radius: 14 }),
      ];
      return s;
  }
}

/** Turns a user-facing screen title into a clean unique Dart/code identifier (e.g. "My Profile" -> "myprofile"). */
export function screenSlug(title: string, taken: Set<string>, fallback = "screen"): string {
  const raw = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/^[0-9]+/, "")
    .slice(0, 24);
  const base = raw && !raw.startsWith("fs") ? raw : fallback;
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}${i}`)) i++;
  return `${base}${i}`;
}
