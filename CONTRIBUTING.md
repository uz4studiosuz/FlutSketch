# Contributing

Thanks for helping FlutterSketch! These rules keep things fast and consistent.

## Setup

```bash
cd studio && npm install && npm run dev
```

If you change the Dart engine (`lib/`):

```bash
flutter test
cd studio && npm run catalog && npm run preview:build
```

## Rules

- **One semantics.** A new widget or block must behave the same in the renderer, the
  interpreter and the code generator. Add a test under `test/` for new blocks.
- **Clean generated code.** Exported projects must pass `flutter analyze` without warnings.
- **Design.** Use the color tokens in `studio/src/app/globals.css` (they cover light and dark
  mode) instead of hard-coded colors.
- **Text.** UI strings are written in English inside `t("…")` and translated in
  `studio/src/locales/` — see [the translation guide](studio/src/locales/README.md).
  New widget/block labels also need an English entry in `locales/catalog.en.ts`.
- **Security.** Server routes must never use user-supplied paths or commands unchecked
  (see `studio/src/lib/server/`).

## Before opening a PR

```bash
flutter analyze && flutter test
cd studio && npm run typecheck && npm run lint && npm run i18n:check && npm run build
```

If Dart changed, commit `studio/public/preview` and `studio/src/generated/catalog.json` too.

## Translations

New languages are very welcome: copy `studio/src/locales/uz.ts`, translate the values and
register the language — the guide above has the three steps.

## Reporting bugs

Include the steps, expected vs. actual result, your browser and (if possible) the project's
JSON export.
