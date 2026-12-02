<div align="center">

# FlutterSketch 2.1

**Bloklar bilan Flutter ilovalar yarating — kod yozmasdan..**

Ekranni sudrab yig'ing, mantiqni bloklar bilan yozing, natijani haqiqiy Flutter
preview'da darhol ko'ring va toza Dart kodi yoki tayyor APK oling.

[![License: MIT](https://img.shields.io/badge/License-MIT-6E56F8.svg)](LICENSE)
![Flutter](https://img.shields.io/badge/Flutter-3.44-02569B?logo=flutter)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)

[Imkoniyatlar](#imkoniyatlar) · [Tezkor start](#tezkor-start) · [Arxitektura](#arxitektura) · [APK](#apk-yigish) · [Deploy](#vercelga-joylash) · [Hissa qo'shish](CONTRIBUTING.md)

</div>

> **English:** see [README.md](README.md). Studiya interfeysi ingliz va o'zbek tillarida —
> tilni chap pastdagi (yoki bosh sahifadagi) oy/quyosh tugmasidan almashtiring.

---

## 2.0 da yangi

- **Widget Studio** — Figma kabi o'z widgetingizni chizish (shakllar, matn, ikonka, rasm, qatlamlar), komponent qilib saqlash
- **Action Flow** — bloklar bilan bir qatorda FlutterFlow uslubidagi amallar oqimi (bir xil ma'lumot, istalgan payt almashtirish)
- **Debugger** — jonli o'zgaruvchilar, breakpoint, qadamma-qadam bajarish, "AI bilan tuzatish"
- **6 600+ ikonka** kutubxonasi va **ilova ikonkasi yaratuvchi**
- **Ekranlar xaritasi**, **Figma import**, **QR orqali telefonda sinash**
- **Google Play uchun AAB** (upload kalit bilan imzolash)
- 11 ta qurilma ramkasi, klaviatura simulyatsiyasi, ramkasiz rejim
- VS Code uslubidagi muharrir: buyruqlar paneli (Ctrl K), o'lchami o'zgaruvchi panellar, status bar, alohida "Ilova sozlamalari" sahifasi
- Yangi landing sahifa, FlutterSketch brendi, dark/light tema

## Imkoniyatlar

| | |
|---|---|
| **Vizual dizayn** | 29 ta widget (ListView, Grid, Stack, ListTile, Segment tanlov, Ikonka tugma, Gorizontal scroll, Slider, Dropdown, Chip, Avatar va boshqalar), sudrab tashlash, *oldiga / keyiniga / ichiga* aniq ko'rsatkich chizig'i, widget daraxti, o'ng tugma menyusi, iPhone 15 Pro ramkasi |
| **Mantiq bloklari** | Sketchware uslubidagi ixcham bloklar (Blockly): hodisalar, o'zgaruvchilar, ro'yxatlar (`for each`, `set at`, `join list`), shartlar, matn amallari (`split`, `replace`, `contains`, katta/kichik harf), vaqt va sana, sana/vaqt tanlash va matn kiritish dialoglari, `for i from..to`, `if..then..else` qiymati, `setEnabled`, `setTitle`, **SharedPreferences** (ilova yopilsa ham saqlanadi), buferga nusxa, `setColor`, dialog, ekranlar orasida o'tish |
| **Figma uslubi** | Har bir widget uchun "Uslub" paneli: kenglik (avto / aniq / to'liq), box model (margin va padding har tomon alohida), fon va gradient, har bir burchak radiusi, chegara, soya, shaffoflik, 3×3 joylashuv; sonli maydonlarni sudrab o'zgartirish |
| **SketchAgent** | Chatda yozib ilova qurish: Claude, ChatGPT, Gemini, DeepSeek, OpenRouter, Groq yoki lokal Ollama (o'z API kalitingiz bilan). Agent widgetlar, uslub, o'zgaruvchilar va hodisa bloklarini katalog bo'yicha tekshirilgan asboblar orqali qo'shadi; har bir ish bitta "bekor qilish" bilan qaytadi |
| **Block Maker** | O'z bloklaringiz (`%s`/`%n`/`%b` parametrlar, Dart shabloni) va "Dart code" bloki |
| **Hodisa kodi** | Mantiq muharririda har bir hodisaning Dart kodi bloklar yonida jonli ko'rinadi |
| **Jonli preview** | Bloklar interpretator orqali **kompilyatsiyasiz** darhol ishlaydi — konsol va xatolar bilan |
| **Reaktiv matn** | `Hisob: {count}` — o'zgaruvchi o'zgarsa matn o'zi yangilanadi |
| **Toza kod** | Generatsiya qilingan Dart kodi `flutter analyze` dan **0 ogohlantirish** bilan o'tadi |
| **APK** | Kompyuterdagi Flutter bilan bir tugmada, bulutda (GitHub Actions) yoki eksport qilingan workflow orqali |
| **Telefon** | Sketchware kabi to'liq mobil muharrir: pastki navigatsiya, "+" bilan widget qo'shish, tanlangan widget amallari, pastdan chiquvchi panellar, Sketchware palitrasi (o'ngda kategoriyalar va bloklar), bloklarni uzoq bosib sudrash, to'liq ekranli sinash rejimi |
| **Qulayliklar** | Undo/redo, avtomatik saqlash, JSON import/eksport, ZIP eksport |

## Tezkor start

Talablar: **Node.js 20+**, **Flutter 3.44+** (faqat preview/Dart qismini o'zgartirsangiz yoki APK yig'sangiz).

```bash
git clone https://github.com/uz4studiosuz/FlutSketch.git
cd FlutterSketch/studio
npm install
npm run dev          # http://localhost:3000
```

Bosh sahifada to'rtta tayyor namuna: **Hisoblagich**, **Vazifalar** (ListView + saqlash), **Widgetlar ko'rgazmasi** va **Dizayn** (Figma uslubi).

## Arxitektura

```
┌──────────────────── Next.js studiya (studio/) ────────────────────┐
│ Bosh sahifa · Muharrir · Blockly · Kod ko'rinishi · APK oynasi     │
│ Holat (zustand) · undo/redo · localStorage · /api/build*           │
│                          │ postMessage (bir xil origin)            │
│          ┌───────────────▼────────────────┐                        │
│          │ Flutter preview engine (iframe) │  /preview/             │
│          │ haqiqiy widgetlar · hit-test     │                        │
│          │ blok interpretatori · Dart codegen│                       │
│          └─────────────────────────────────┘                        │
└────────────────────────────────────────────────────────────────────┘
```

- **Next.js** — yengil va tez UI. Loyiha holati, daraxt amallari va undo/redo shu yerda.
- **Flutter (iframe)** — dizaynni haqiqiy Flutter widgetlari bilan chizadi, bloklarni bajaradi va
  kod generatsiya qiladi. Shuning uchun preview va eksport qilingan ilova **bir xil** ishlaydi.
- **Yagona manba** — widget/blok kataloglari Dart'da (`lib/model/`), `npm run catalog` bilan
  `studio/src/generated/catalog.json` ga eksport qilinadi.

Aloqa protokoli: [`lib/preview/preview_state.dart`](lib/preview/preview_state.dart).

### Tuzilma

| Papka | Vazifasi |
|---|---|
| `lib/model` | Loyiha modeli, widget/blok kataloglari, daraxt qoidalari (sof Dart) |
| `lib/render` | Modeldan Flutter widget yasovchi renderer |
| `lib/runtime` | Blok interpretatori, jonli ishga tushirish |
| `lib/codegen` | Dart kod generatori |
| `lib/preview` | iframe ilovasi: dizayn rejimi, drop-hit-test, postMessage ko'prigi |
| `tool/` | Katalog eksporti |
| `studio/src/lib` | TS model, daraxt amallari, store, bridge, server (APK) |
| `studio/src/components` | Muharrir, Blockly, kod ko'rinishi, dialoglar |
| `builder/` | Bulutli APK uchun GitHub Actions workflow |
| `assets/` | Qurilma ramkalari (iPhone 15 Pro) |

### Yangi widget yoki blok qo'shish

1. Katalog: `lib/model/widget_catalog.dart` yoki `lib/model/block_catalog.dart`
2. Chizish/bajarish: `lib/render/node_renderer.dart` yoki `lib/runtime/interpreter.dart`
3. Kod: `lib/codegen/dart_generator.dart`
4. `cd studio && npm run catalog && npm run preview:build`

Uchala qism bir xil semantikaga ega bo'lishi shart — preview va eksport farq qilmasin.

## APK yig'ish

Muharrirdagi **APK yig'ish** tugmasi uch usulni taklif qiladi:

| Usul | Qachon |
|---|---|
| **Kompyuterda** | Kompyuterda Flutter + Android SDK bor. Saytda `flutsketch_agent.dart` ni yuklab, `dart run flutsketch_agent.dart` qiling — faqat FlutterSketch'dan so'rov qabul qiladigan kichik agent. Lokal studiyada (`npm run dev`) agent kerak emas |
| **Bulutda** | GitHub Actions yig'adi, natija to'g'ridan-to'g'ri `.apk` — telefonda bosilsa o'rnatiladi. Sozlash: [`builder/README.md`](builder/README.md) |
| **GitHub Actions** | Eksport qilingan ZIP ichida tayyor `.github/workflows/build-apk.yml` — o'z reponingizga push qiling |

> Xotira kam kompyuterlarda Flutter shabloni Gradle'ga 8 GB beradi va daemon o'chib qoladi.
> Studiya buni avtomatik to'g'rilaydi (`-Xmx` bo'sh xotiraga qarab).

## Vercel'ga joylash

1. Vercel → **New Project** → shu repo
2. **Root Directory:** `studio`
3. Deploy — boshqa sozlash kerak emas

Flutter preview (`studio/public/preview`, ~4 MB) repoga oldindan yig'ilgan holda kiritilgan,
CanvasKit Google CDN'dan yuklanadi — Vercel'da Flutter o'rnatish shart emas.
Loyihalar foydalanuvchi brauzerida (localStorage) saqlanadi.

Bulutli APK uchun ixtiyoriy o'zgaruvchilar: `GITHUB_TOKEN`, `BUILDER_REPO`, `BUILDER_BRANCH`,
`BUILD_ACCESS_KEY`. "Kompyuterda" usuli faqat lokal studiyada ishlaydi (xavfsizlik uchun).

## Testlar

```bash
flutter test                              # preview, interpretator, kod generatori, drop joylari
cd studio && npm run typecheck && npm run lint
```

## Yo'l xaritasi

- [x] Ro'yxat shabloni, global o'zgaruvchilar, komponentlar
- [x] HTTP/JSON va Supabase bloklari
- [x] AI agent (matn va skrinshot)
- [x] Web eksport, havola orqali ulashish, versiyalar tarixi
- [x] Dark mode, ingliz va o'zbek interfeysi
- [ ] Erkin kanvas (Figma kabi custom widgetlar)
- [ ] Bulutdagi akkauntlar va birgalikda ishlash
- [ ] Firebase, xarita, kamera va bildirishnoma bloklari

## Hissa qo'shish

PR va issue'lar mamnuniyat bilan qabul qilinadi — [CONTRIBUTING.md](CONTRIBUTING.md).

## Litsenziya

[MIT](LICENSE). Sketchware Pro g'oyasidan ilhomlangan, lekin uning kodi ishlatilmagan.
