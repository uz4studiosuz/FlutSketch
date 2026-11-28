# Translations

FlutterSketch's UI is written in **English** in the source code. Every user-facing
string goes through `t()` from `@/lib/i18n`:

```tsx
import { t } from "@/lib/i18n";

<Button>{t("Save")}</Button>
t("{n} min ago", { n: 5 })              // placeholders
rich(t("In {file} change {a}."), { file: <code>…</code>, a: <b>x</b> })  // inline markup
```

A language is one file here that maps the English text to the translation.
A missing entry falls back to English, so a partial translation is always safe.

| File | Purpose |
| --- | --- |
| `uz.ts` | Uzbek (O‘zbekcha) |
| `catalog.en.ts` | English names for widgets/blocks (the Dart catalog is authored in Uzbek) |

## Add a language (e.g. Russian)

1. Copy `uz.ts` to `ru.ts` and translate the **values** (keep the keys).
   Also add translations for the English values of `catalog.en.ts`
   (widget and block names) — `tc()` sends them through your dictionary.
2. Register it in `src/lib/i18n/index.ts`:
   ```ts
   import ru from "@/locales/ru";
   export type Lang = "en" | "uz" | "ru";
   export const LANGS = [..., { code: "ru", name: "Русский" }];
   const DICTS = { en: null, uz, ru };
   ```
   For Blockly's built-in messages also import `blockly/msg/ru` in
   `components/logic/LogicEditor.tsx`.
3. Run `npm run i18n:check -- ru` to see what is still untranslated.

## Add a new string

Write it in English inside `t("…")`, then add the translation to each
language file. `npm run i18n:check` lists every missing key.
