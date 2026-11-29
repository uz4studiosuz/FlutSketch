// Agent recipes ("/" commands): markdown instructions that expand into a full request.
// Built-in ones cover common app patterns; projects can add their own (Agent rules & commands).

import type { Project } from "../model";

export interface Recipe {
  cmd: string;
  title: string;
  /** Markdown sent to the agent; {arg} is what the user typed after the command. */
  md: string;
  builtin?: boolean;
}

export const BUILTIN_RECIPES: Recipe[] = [
  {
    cmd: "fix",
    title: "Tekshirib, xatolarni tuzat",
    md: `## Vazifa: loyihani tekshirish va tuzatish
1. \`check_project\` ni chaqir va natijani o'qi.
2. Har bir XATO ni tuzat (mantiq — \`set_event_script\` bilan).
3. Ogohlantirishlarni ham ko'rib chiq: hech narsa qilmaydigan tugma, o'qilmaydigan maydon.
4. Oxirida yana \`check_project\` — muammo qolmasin. Qisqa hisobot ber. {arg}`,
  },
  {
    cmd: "polish",
    title: "Dizaynni sayqalla",
    md: `## Vazifa: dizaynni professional darajaga olib chiqish {arg}
- Oraliqlar 8 ga karrali (8/12/16/24), ekran chetidan 16–20.
- Bir xil burchak radiusi (12–16) va bitta asosiy rang; ikkinchi darajali matnlar kulrang (#6B7280).
- Sarlavhalar: 22–28 qalin; oddiy matn 14–16. Kartalarda yumshoq soya (stShadow sm) yoki 1px chegara.
- Bo'sh holatlar uchun ikonka + matn (masalan "Hali vazifa yo'q").
- Mantiqni O'ZGARTIRMA, faqat ko'rinish.`,
  },
  {
    cmd: "login",
    title: "Kirish va ro'yxatdan o'tish",
    md: `## Vazifa: kirish tizimi {arg}
Ekranlar: \`login\` (email, parol, "Kirish", "Ro'yxatdan o'tish" havolasi) va \`register\` (ism, email, parol, parolni takrorlash).
Mantiq (set_event_script):
- Bo'sh maydon → snackbar xato; parol < 6 belgi → xato; parollar mos emas → xato.
- Muvaffaqiyatli kirishda \`save_data("user", email)\`, bosh ekranga \`navigate\`.
- Bosh ekran init: \`load_data\` bilan foydalanuvchi bo'lmasa login ga qaytarish. "Chiqish" tugmasi ma'lumotni o'chiradi.`,
  },
  {
    cmd: "crud",
    title: "Ro'yxat: qo'shish / tahrirlash / o'chirish",
    md: `## Vazifa: "{arg}" uchun to'liq CRUD
- \`items\` list o'zgaruvchi (JSON obyektlar: json_set bilan), ro'yxat — listview + karta shabloni ({item.title}, {item.subtitle}).
- Qo'shish: maydonlar + tugma → json_set bilan obyekt → list_add → save_data(json_encode(items)).
- Element bosilganda tafsilot/tahrirlash (index ni saqlab), o'chirishda confirm → list_remove_at.
- Ekran init: load_data → json_get(…, "") bilan tiklash. Bo'sh holat matni (ro'yxat bo'sh bo'lsa ko'rinadi).
- Oxirida check_project.`,
  },
  {
    cmd: "onboarding",
    title: "Tanishtiruv (3 sahifa)",
    md: `## Vazifa: onboarding {arg}
- pageview (3 sahifa: katta ikonka/rasm, sarlavha, qisqa matn), nuqtali ko'rsatkich.
- "Keyingi" tugmasi sahifani almashtiradi, oxirgisida "Boshlash" → bosh ekran; save_data("onboarded", true).
- Ilova ochilganda load_data("onboarded") bo'lsa onboarding o'tkazib yuboriladi.`,
  },
  {
    cmd: "tabs",
    title: "Pastki menyu bilan ilova",
    md: `## Vazifa: pastki navigatsiyali ilova {arg}
- 3–4 ekran (masalan Bosh, Qidiruv, Saqlanganlar, Profil), update_project nav_json bilan pastki menyu.
- Har ekranda mazmunli kontent (bo'sh qoldirma), bir xil uslub.`,
  },
  {
    cmd: "search",
    title: "Qidiruv + kategoriya filtri",
    md: `## Vazifa: qidiruv va filtr {arg}
- textfield (variant "search") + choicechips ("Hammasi, …").
- Mantiq bitta funksiyada (define_function \`applyFilter\`): filtered = [] → for x in items: (cat == "Hammasi" or x.category == cat) and text_contains(x.title, query) → list_add.
- Ekran init da ham applyFilter chaqirilsin — "Hammasi" holatida HAMMA element ko'rinsin.`,
  },
  {
    cmd: "dashboard",
    title: "Statistika paneli",
    md: `## Vazifa: dashboard {arg}
- Yuqorida 2×2 stat kartalar (ikonka, son, izoh), foiz halqasi (ring), haftalik chart, so'nggi faoliyat ro'yxati.
- Ma'lumot init da hisoblanadi (list_sum, list_length), namunaviy ma'lumot qisqa JSON initial bilan.`,
  },
  {
    cmd: "settings",
    title: "Sozlamalar ekrani",
    md: `## Vazifa: sozlamalar {arg}
- Qorong'i rejim switch (set_theme + save_data), bildirishnomalar switch, til dropdown, "Ilova haqida" listtile, "Chiqish".
- Tanlovlar save_data bilan saqlanadi va init da tiklanadi.`,
  },
  {
    cmd: "explain",
    title: "Ilova qanday ishlashini tushuntir",
    md: `Hech narsani o'zgartirma. get_project bilan ekranlarni ko'rib, ilova nima qilishini oddiy tilda 5–8 bandda tushuntir; qaysi tugma nima qilishini ayt. {arg}`,
  },
];

export function recipesOf(p: Project | null | undefined): Recipe[] {
  return [...(p?.agentRecipes ?? []), ...BUILTIN_RECIPES.map((r) => ({ ...r, builtin: true }))];
}

/** "/crud vazifalar" → the recipe's markdown with {arg} filled in; other text is returned as is. */
export function expandCommand(text: string, p: Project | null | undefined): string {
  const m = /^\/([a-z0-9_-]+)\s*([\s\S]*)$/i.exec(text.trim());
  if (!m) return text;
  const r = recipesOf(p).find((x) => x.cmd.toLowerCase() === m[1].toLowerCase());
  if (!r) return text;
  return r.md.replaceAll("{arg}", m[2].trim());
}
