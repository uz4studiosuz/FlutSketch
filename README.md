# FlutSketch

Bloklar bilan Flutter ilovalar yaratish uchun vizual muharrir (Web + Desktop).
Sketchware g'oyasidan ilhomlangan, lekin Flutter uchun va o'z arxitekturasi bilan.

## Ishga tushirish

```
flutter pub get
flutter run -d chrome        # web
flutter run -d windows       # desktop
flutter build web --release  # sayt sifatida joylash uchun
```

## Imkoniyatlar (MVP)

- **Dizayn**: 15 ta widget (Column, Row, Container, Card, Expanded, Text, Button,
  TextField, Image, Icon, Switch, Checkbox, Divider, Progress, SizedBox), drag & drop,
  widget daraxti, xususiyatlar paneli, telefon/planshet ko'rinishi, o'rab olish
  (wrap), nusxa, tartiblash.
- **Mantiq (bloklar)**: Scratch/Sketchware uslubidagi puzzle bloklar — o'zgaruvchilar
  (son, matn, mantiqiy, ro'yxat), shartlar, sikllar, operatorlar, ro'yxatlar,
  SnackBar, dialog, ekranlar orasida o'tish, kutish, konsol.
- **Jonli preview**: bloklar interpretator orqali **kompilyatsiyasiz** darhol ishlaydi
  (konsol va xatolar bilan).
- **Reaktiv matn**: `Hisob: {count}` — o'zgaruvchi o'zgarsa matn avtomatik yangilanadi.
- **Kod generatsiyasi**: toza, `flutter analyze` dan xatosiz o'tadigan Dart kodi;
  ZIP eksport.
- Undo/redo, avtomatik saqlash, loyihani JSON import/eksport, yorug'/qorong'i tema.

## Tuzilma

| Papka | Vazifasi |
|---|---|
| `lib/model` | Loyiha modeli, widget va blok kataloglari, namuna loyiha |
| `lib/editor` | Muharrir: kontroller (undo/redo, drag&drop), kanvas, panellar |
| `lib/blocks` | Blok ko'rinishi va mantiq muharriri |
| `lib/render` | Modeldan Flutter widget yasovchi umumiy renderer |
| `lib/runtime` | Blok interpretatori va jonli preview |
| `lib/codegen` | Dart kod generatori va kod ko'rinishi |
| `lib/export` | ZIP / JSON saqlash (web va desktop) |

Yangi widget qo'shish: `widget_catalog.dart` (spec) → `node_renderer.dart` (chizish)
→ `dart_generator.dart` (kod). Yangi blok: `block_catalog.dart` → `interpreter.dart`
→ `dart_generator.dart`.

## Testlar

```
flutter test
```

Namuna loyiha uchun preview stsenariysi (tugmalar, dialog, navigatsiya) va
kod generatsiyasi tekshiriladi.
