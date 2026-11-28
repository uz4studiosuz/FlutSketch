# Bulutda APK yig'ish (GitHub Actions)

Studiyadagi **APK yig'ish → Bulutda** tugmasi kodni GitHub reposidagi `build/<id>`
branchga yozadi; Actions APK ni yig'ib, `build-<id>` **Release** ga to'g'ridan-to'g'ri
`.apk` sifatida yuklaydi. Telefonda "APK yuklab olish" bosilsa fayl yuklanadi va
ochilganda Android o'rnatish oynasi chiqadi.

## Eng oson yo'l — FlutterSketch reposining o'zi

Workflow repoda allaqachon bor: [`.github/workflows/flutsketch-apk.yml`](../.github/workflows/flutsketch-apk.yml).
U faqat `build/**` branchlarda ishlaydi — oddiy push'larga ta'sir qilmaydi.

1. GitHub → Settings → Developer settings → **Fine-grained token** yarating,
   faqat shu repo uchun:
   - Contents: **Read and write** (branch, commit va release o'qish)
   - Actions: **Read** (yig'ish holati)
2. Vercel → Project → Settings → **Environment Variables**:

| O'zgaruvchi | Qiymat |
|---|---|
| `GITHUB_TOKEN` | yuqoridagi token |
| `BUILDER_REPO` | `uz4studiosuz/FlutSketch` (yoki o'z repongiz) |
| `BUILDER_BRANCH` | workflow fayli bor branch: `main` (yoki hali birlashtirilmagan bo'lsa `hybrid-nextjs`) |
| `BUILD_ACCESS_KEY` | ixtiyoriy parol — begonalar yig'ish ishga tushira olmasligi uchun |

3. Redeploy. Studiyada "APK yig'ish → Bulutda" ishlaydi (~4–8 daqiqa).

## Alohida builder repo (ixtiyoriy)

Asosiy repoda release'lar to'planishini xohlamasangiz, bo'sh repo yarating, shu
papkadagi `.github/workflows/build.yml` ni uning `main` branchiga qo'ying va
`BUILDER_REPO` ni o'sha repoga qarating.

## Eslatmalar

- 3 kundan eski `build-*` release'lar avtomatik o'chiriladi.
- Public repo — Actions bepul va cheksiz; private — oyiga 2000 daqiqa (GitHub Free).
- Workflow secret ishlatmaydi; `pubspec.yaml` server tomonidan yoziladi (faqat
  `flutter` va kerak bo'lsa `shared_preferences`), `lib/*.dart` dan boshqa fayl qabul qilinmaydi.
- APK debug kalit bilan imzolanadi — sinash uchun. Play Market uchun o'z kalitingiz kerak.
