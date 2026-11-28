<div align="center">

# FlutSketch — Visual Flutter App Builder

**Build real Flutter apps without writing code.**
Drag & drop the UI, write logic with Sketchware-style blocks, test instantly in a live
Flutter preview, let an AI agent build screens for you — then export clean Dart code or a
ready-to-install APK.

[![License: MIT](https://img.shields.io/badge/License-MIT-6E56F8.svg)](LICENSE)
![Flutter](https://img.shields.io/badge/Flutter-3.44-02569B?logo=flutter)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![Languages](https://img.shields.io/badge/UI-English%20%7C%20O%CA%BBzbekcha-22c55e)

**[▶ Open the studio](https://flutsketch.vercel.app)** · [Features](#features) · [Quick start](#quick-start) · [Architecture](#architecture) · [APK builds](#building-an-apk) · [Translations](#translations) · [Contributing](CONTRIBUTING.md) · [O‘zbekcha](README.uz.md)

</div>

---

FlutSketch is a free, open-source **no-code / low-code Flutter app builder** that runs in the
browser. It is inspired by Sketchware, but the preview is rendered by **real Flutter widgets**,
so what you see is exactly what your exported app does. Projects stay in your browser — no
account needed.

## Features

| | |
|---|---|
| **Visual designer** | 36 Flutter widgets — Column/Row/Stack, ListView & Grid, Card, TextField, TabBar, PageView carousel, Expansion tile, Badge, Chart, Rating, Radio, Slider, Dropdown and more. Drag & drop with precise before/after/inside indicators, a widget tree, context menu, undo/redo |
| **Figma-style styling** | Width/height (auto · fixed · fill), margin & padding per side, gradients, per-corner radius, borders, shadows, opacity, alignment, entrance animations |
| **Logic blocks** | 110+ Sketchware-style Blockly blocks: events, variables (screen & **global**), lists, conditions, text & math, dialogs, date/time pickers, timers, navigation, **SharedPreferences**, **HTTP + JSON**, **Supabase** auth & tables, theme switching |
| **Live preview** | Blocks run instantly through an interpreter — no compilation. Console, errors, real status bar, phone/tablet frames and a multi-device view |
| **SketchAgent (AI)** | Describe an app — or paste a screenshot — and the agent builds screens, styles and blocks through validated tools. Works with Claude, ChatGPT, Gemini, DeepSeek, OpenRouter, Groq or a local Ollama model, using your own key |
| **List templates** | Drop one card into a ListView and it repeats for every item: `{item}`, `{item.title}`, `{index}`, 1–6 columns |
| **Reusable components** | Save any widget as a component and reuse it on any screen |
| **Clean code** | The generated Dart passes `flutter analyze` with **zero warnings** |
| **APK builds** | One click on your computer (local agent), in the cloud (GitHub Actions), or via the exported workflow |
| **Web export** | Download your app as a static website (Netlify, GitHub Pages, Vercel…) |
| **Sharing & history** | Share a project as a link (no server), automatic version history |
| **Mobile editor** | A full Sketchware-like editor on phones: bottom navigation, sheets, long-press drag for blocks |
| **Themes & languages** | Light / dark / system theme. UI in English and Uzbek — adding a language is one file |

## Quick start

Requirements: **Node.js 20+**. **Flutter 3.44+** only if you change the Dart engine (`lib/`) or build APKs.

```bash
git clone https://github.com/uz4studiosuz/FlutSketch.git
cd FlutSketch/studio
npm install
npm run dev          # http://localhost:3000
```

The home page has six ready samples: **Counter**, **To-do list**, **Widget showcase**,
**Design (Figma style)**, **Shop** (list template + global cart) and **New widgets**.

## Architecture

```
┌──────────────────── Next.js studio (studio/) ─────────────────────┐
│ Dashboard · Editor · Blockly · Code view · AI agent · APK dialog   │
│ State (zustand) · undo/redo · localStorage · /api/*                │
│                          │ postMessage (same origin)               │
│          ┌───────────────▼─────────────────┐                       │
│          │ Flutter preview engine (iframe)  │  /preview/            │
│          │ real widgets · hit-testing        │                       │
│          │ block interpreter · Dart codegen  │                       │
│          └──────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────────────┘
```

- **Next.js** — a fast, light UI: project state, tree operations, undo/redo, the AI agent.
- **Flutter (iframe)** — renders the design with real widgets, runs blocks and generates code,
  so the preview and the exported app behave **the same**.
- **Single source of truth** — widget and block catalogs live in Dart (`lib/model/`) and are
  exported to `studio/src/generated/catalog.json` with `npm run catalog`.

Bridge protocol: [`lib/preview/preview_state.dart`](lib/preview/preview_state.dart).

### Project layout

| Folder | Purpose |
|---|---|
| `lib/model` | Project model, widget/block catalogs, tree rules (pure Dart) |
| `lib/render` | Renderer: model → Flutter widgets |
| `lib/runtime` | Block interpreter, HTTP, Supabase, live run |
| `lib/codegen` | Dart code generator |
| `lib/preview` | The iframe app: design mode, drop hit-testing, postMessage bridge |
| `tool/` | Catalog export |
| `studio/src/lib` | TS model, tree ops, store, bridge, i18n, theme, server (APK) |
| `studio/src/components` | Editor, Blockly, code view, dialogs, agent |
| `studio/src/locales` | Translations |
| `builder/` | GitHub Actions workflow for cloud APK builds |

### Adding a widget or a block

1. Catalog: `lib/model/widget_catalog.dart` or `lib/model/block_catalog.dart`
2. Render / run: `lib/render/node_renderer.dart` or `lib/runtime/interpreter.dart`
3. Code: `lib/codegen/dart_generator.dart`
4. `cd studio && npm run catalog && npm run preview:build`
5. Add the English label to `studio/src/locales/catalog.en.ts`

All three parts must share the same semantics — the preview and the export must never differ.

## Building an APK

The **Build APK** button offers three ways:

| Method | When |
|---|---|
| **On computer** | You have Flutter + the Android SDK. On the website, download `flutsketch_agent.dart` and run `dart run flutsketch_agent.dart` — a tiny local agent that only accepts requests from FlutSketch. When the studio runs locally (`npm run dev`) no agent is needed |
| **In the cloud** | GitHub Actions builds it and you get a direct `.apk` link — tap it on the phone to install. Setup: [`builder/README.md`](builder/README.md) |
| **GitHub Actions** | The exported ZIP contains `.github/workflows/build-apk.yml` — push it to your own repo |

> On low-memory machines the Flutter template gives Gradle 8 GB and the daemon dies.
> FlutSketch lowers `-Xmx` automatically.

## Deploying to Vercel

1. Vercel → **New Project** → this repo
2. **Root Directory:** `studio`
3. Deploy — nothing else to configure

The Flutter preview (`studio/public/preview`, ~4 MB) is committed pre-built and CanvasKit loads
from Google's CDN, so Vercel doesn't need Flutter. Projects are stored in the user's browser.

Optional variables for cloud builds: `GITHUB_TOKEN`, `BUILDER_REPO`, `BUILDER_BRANCH`,
`BUILD_ACCESS_KEY` (strongly recommended on a public site), and `NEXT_PUBLIC_SITE_URL` when
self-hosting under another domain.

## Translations

The UI source language is **English**; Uzbek ships built in. Every string goes through
`t("…")`, and a language is a single dictionary file in
[`studio/src/locales`](studio/src/locales/README.md). Missing entries fall back to English, and
`npm run i18n:check` lists what is left to translate. Pull requests with new languages are welcome!

## Tests

```bash
flutter test                                   # preview, interpreter, codegen, drop targets
cd studio && npm run typecheck && npm run lint && npm run i18n:check
```

## Roadmap

- [x] ListView templates, global variables, components
- [x] HTTP/JSON and Supabase blocks
- [x] AI agent (text and screenshots)
- [x] Web export, share links, version history
- [x] Dark mode, English + Uzbek UI
- [ ] Free-form canvas (Figma-like custom widgets)
- [ ] Cloud accounts & real-time collaboration
- [ ] Firebase, maps, camera and notification blocks
- [ ] iOS builds

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Inspired by the idea of Sketchware Pro; none of its code is used.

<sub>Keywords: Flutter app builder, no-code Flutter, low-code, drag and drop app maker, Sketchware alternative, Blockly, visual programming, Dart code generator, online APK builder, AI app builder.</sub>
