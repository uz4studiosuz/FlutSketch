# FlutSketch

Bloklar bilan Flutter ilovalar yaratish uchun vizual muharrir.
Sketchware g'oyasidan ilhomlangan, Flutter uchun va o'z arxitekturasi bilan.

## Arxitektura (gibrid)

```
┌──────────────── Next.js studiya (studio/) ────────────────┐
│ Bosh sahifa · Muharrir UI · Blockly bloklari · Kod (Shiki) │
│ Loyiha holati (zustand) · undo/redo · localStorage · ZIP   │
│                         │ postMessage                      │
│        ┌────────────────▼────────────────┐                 │
│        │  Flutter preview engine (iframe) │  /preview/      │
│        │  haqiqiy widgetlar · interpretator│                 │
│        │  Dart kod generatori             │                 │
│        └──────────────────────────────────┘                 │
└────────────────────────────────────────────────────────────┘
```

- **Next.js (`studio/`)** — yengil va tez UI: loyihalar, palitra, daraxt,
  xususiyatlar, Blockly asosidagi mantiq muharriri, kod ko'rinishi.
- **Flutter (`lib/`)** — iframe ichidagi preview: dizaynni haqiqiy Flutter
  widgetlari bilan chizadi, bloklarni kompilyatsiyasiz bajaradi va toza Dart
  kodini generatsiya qiladi. Preview va eksport qilingan ilova bir xil ishlaydi.
- **Yagona manba** — widget/blok kataloglari Dart'da (`lib/model/`) va
  `tool/export_catalog.dart` orqali `studio/src/generated/catalog.json` ga
  eksport qilinadi.

Aloqa protokoli: `lib/preview/preview_state.dart` dagi izohda.

## Ishga tushirish

```
cd studio
npm install
npm run catalog        # Dart katalogini JSON ga eksport (Dart o'zgarganda)
npm run preview:build  # Flutter preview -> studio/public/preview (Dart o'zgarganda)
npm run dev            # http://localhost:3000
```

Production: `npm run build && npm start`.

## Vercel'ga joylash

1. Vercel → **New Project** → shu GitHub repo.
2. **Root Directory**: `studio` (Framework: Next.js avtomatik aniqlanadi).
3. Deploy. Boshqa sozlash shart emas.

Flutter preview (`studio/public/preview`, ~4 MB) repoga oldindan yig'ilgan holda
kiritilgan — Vercel'da Flutter o'rnatish kerak emas. CanvasKit Google CDN
(`gstatic.com`) dan yuklanadi. Dart kodi o'zgarganda lokalda
`npm run catalog && npm run preview:build` ni ishga tushirib, natijani commit qiling.

Loyihalar foydalanuvchi brauzerida (localStorage) saqlanadi — server/DB kerak emas.

### Bulutda APK yig'ish (ixtiyoriy)

`builder/README.md` dagi qadamlar: alohida GitHub repo + workflow, so'ng Vercel'da
`GITHUB_TOKEN`, `BUILDER_REPO`, (ixtiyoriy) `BUILD_ACCESS_KEY` o'zgaruvchilari.
Sozlanmasa, studiya "GitHub Actions" va "Kompyuterda" usullarini taklif qiladi —
eksport qilingan ZIP ichida tayyor `.github/workflows/build-apk.yml` bor.

## Tuzilma

| Papka | Vazifasi |
|---|---|
| `lib/model` | Loyiha modeli, widget/blok kataloglari, daraxt qoidalari (sof Dart) |
| `lib/render` | Modeldan Flutter widget yasovchi renderer |
| `lib/runtime` | Blok interpretatori va jonli ishga tushirish |
| `lib/codegen` | Dart kod generatori |
| `lib/preview` | iframe ilovasi: dizayn rejimi, hit-test, postMessage ko'prigi |
| `tool/` | Katalog eksporti |
| `studio/src/lib` | TS model, daraxt amallari, store, bridge |
| `studio/src/components` | Muharrir, Blockly, kod ko'rinishi |

Yangi widget: `widget_catalog.dart` → `node_renderer.dart` → `dart_generator.dart`
→ `npm run catalog && npm run preview:build`.
Yangi blok: `block_catalog.dart` → `interpreter.dart` → `dart_generator.dart` → shu buyruqlar.

## Testlar

```
flutter test           # preview engine, interpretator, kod generatori
cd studio && npm run typecheck && npm run lint
```
