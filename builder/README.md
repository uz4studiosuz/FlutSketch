# FlutSketch APK builder (GitHub Actions)

Studiyadagi **APK yig'ish → Bulutda** tugmasi uchun alohida GitHub repo.

## Sozlash (bir marta)

1. GitHub'da yangi repo yarating, masalan `flutsketch-builder` (private bo'lishi mumkin).
2. Shu papkadagi `.github/workflows/build.yml` ni o'sha repoga `main` branchga qo'ying.
3. Fine-grained Personal Access Token yarating — **faqat shu repo** uchun:
   - Contents: **Read and write**
   - Actions: **Read**
4. Vercel (yoki `.env.local`) da o'zgaruvchilarni qo'shing:

| O'zgaruvchi | Qiymat |
|---|---|
| `GITHUB_TOKEN` | yuqoridagi token |
| `BUILDER_REPO` | `owner/flutsketch-builder` |
| `BUILDER_BRANCH` | `main` (ixtiyoriy) |
| `BUILD_ACCESS_KEY` | ixtiyoriy parol — begonalar yig'ish ishga tushira olmasligi uchun |

Shundan keyin studiyada "APK yig'ish" → "Bulutda yig'ish" ishlaydi: kod
`build/<id>` branchga yoziladi, Actions ~4–8 daqiqada APK yig'adi, studiya
yuklab olish tugmasini ko'rsatadi. Artifact 3 kun saqlanadi.

Bepul limit: public repo — cheksiz, private — oyiga 2000 daqiqa (GitHub Free).
