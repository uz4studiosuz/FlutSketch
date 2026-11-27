# Hissa qo'shish

FlutSketch'ga yordam berganingiz uchun rahmat! Quyidagi qoidalar ishni tez va sifatli qiladi.

## Muhit

```bash
cd studio && npm install && npm run dev
```

Dart qismini (`lib/`) o'zgartirsangiz:

```bash
flutter test
cd studio && npm run catalog && npm run preview:build
```

## Qoidalar

- **Bitta semantika.** Widget yoki blok qo'shsangiz — renderer, interpretator va kod generatori
  bir xil ishlashi kerak. Yangi blok uchun `test/` ga test qo'shing.
- **Generatsiya qilingan kod toza.** Eksport qilingan loyiha `flutter analyze` dan ogohlantirishsiz o'tsin.
- **Dizayn.** 60/30/10 rang qoidasi: `globals.css` dagi tokenlardan foydalaning, yangi rang qo'shmang.
- **Matnlar.** Interfeys o'zbek tilida (lotin). Kod va izohlar ham o'zbekcha bo'lishi mumkin.
- **Xavfsizlik.** Server route'lari foydalanuvchi kiritgan yo'l yoki buyruqni tekshiruvsiz ishlatmasin
  (`studio/src/lib/server/` dagi namunaga qarang).

## PR oldidan

```bash
flutter analyze && flutter test
cd studio && npm run typecheck && npm run lint && npm run build
```

Dart o'zgargan bo'lsa, `studio/public/preview` va `studio/src/generated/catalog.json` ni ham commit qiling.

## Xatolar haqida xabar

Issue ochganda: qadamlar, kutilgan va haqiqiy natija, brauzer va (bo'lsa) loyiha JSON eksportini qo'shing.
