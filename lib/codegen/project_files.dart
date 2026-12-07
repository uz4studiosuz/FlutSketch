part of 'dart_generator.dart';

extension _ProjectFiles on DartGenerator {
  static const _fsWidgetsSource = r'''
// FlutterSketch: shared helper widgets.
import 'dart:convert';

import 'package:flutter/widgets.dart';

/// Ro'yxat shabloni: 1 ustun — oddiy ustun, ko'p ustun — balandligi tenglashgan qatorlar.
class FsGrid extends StatelessWidget {
  const FsGrid({super.key, required this.columns, required this.gap, required this.children});
  final int columns;
  final double gap;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    if (columns <= 1) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        spacing: gap,
        children: children,
      );
    }
    return Column(
      mainAxisSize: MainAxisSize.min,
      spacing: gap,
      children: [
        for (var r = 0; r < children.length; r += columns)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: gap,
              children: [
                for (var c = 0; c < columns; c++)
                  Expanded(child: r + c < children.length ? children[r + c] : const SizedBox.shrink()),
              ],
            ),
          ),
      ],
    );
  }
}

/// Balandlikni to'ldiradi; cheklanmagan joyda o'z balandligida qoladi.
class FsFillH extends StatelessWidget {
  const FsFillH({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) => SizedBox(height: c.hasBoundedHeight ? double.infinity : null, child: child),
  );
}

/// Rasm manbasi: `asset:` (ilova fayli), `data:` URL yoki internet manzili.
ImageProvider fsImageProvider(String url) {
  if (url.startsWith('asset:')) return AssetImage('assets/${url.substring(6).trim()}');
  if (url.startsWith('data:')) {
    final i = url.indexOf('base64,');
    return MemoryImage(base64Decode(i < 0 ? '' : url.substring(i + 7)));
  }
  return NetworkImage(url);
}

/// Kenglikni to'ldiradi; cheklanmagan joyda (gorizontal scroll) o'z kengligida qoladi.
class FsFill extends StatelessWidget {
  const FsFill({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) => SizedBox(width: c.hasBoundedWidth ? double.infinity : null, child: child),
  );
}
''';

  /// Global o'zgaruvchilar: barcha ekranlar import qiladi.
  String _globalsSource(List<String> warnings) {
    final g = _ScreenGen(project, project.screens.first, warnings);
    final sb = StringBuffer()
      ..writeln("// FlutterSketch: global variables (shared by all screens).")
      ..writeln('// ignore_for_file: prefer_final_fields')
      ..writeln();
    for (final v in project.globals) {
      final pub = published ? project.publishedLists[v.name] : null;
      sb.writeln('${_dartType(v.type)} ${v.name} = ${g._initLit(pub == null ? v : VariableDef(name: v.name, type: v.type, initial: pub))};');
    }
    if (project.dataSources.isNotEmpty) {
      sb
        ..writeln()
        ..writeln('/// Bumped when a live data source has loaded: screens that show it redraw.')
        ..writeln('final fsSources = ValueNotifier<int>(0);')
        ..writeln()
        ..writeln('/// loading | live | cached (offline — the saved answer is shown) | error')
        ..writeln('final fsSourceStatus = <String, String>{};')
        ..writeln()
        ..writeln('/// Loads a live data source (Data → API sources) into its global list.')
        ..writeln('/// The last good answer is saved on the device and shown at once on the next start.')
        ..writeln('Future<void> fsLoadSource(String name) async {')
        ..writeln('  final prefs = await SharedPreferences.getInstance();')
        ..writeln('  switch (name) {');
      for (final d in project.dataSources) {
        final name = d['name'].toString();
        final key = dartStr('fs.src.$name');
        final cache = d['cache'] != false;
        sb.writeln('    case ${dartStr(name)}:');
        if (cache) {
          sb
            ..writeln('      if ($name.isEmpty) {')
            ..writeln('        final saved = prefs.getString($key);')
            ..writeln('        if (saved != null) {')
            ..writeln('          $name = List<dynamic>.from(jsonDecode(saved) as List);')
            ..writeln("          fsSourceStatus[${dartStr(name)}] = 'cached';")
            ..writeln('          fsSources.value++;')
            ..writeln('        }')
            ..writeln('      }');
        }
        sb
          ..writeln('      final body = await fsHttp(${dartStr(sourceMethod(d))}, ${dartStr(d['url'].toString())}, ${dartStr(d['body']?.toString() ?? '')}${_headersArg(d)});')
          ..writeln('      if (fsHttpStatus >= 200 && fsHttpStatus < 300) {')
          ..writeln("        $name = fsJsonRows(body, ${dartStr(d['path']?.toString() ?? '')});")
          ..writeln("        fsSourceStatus[${dartStr(name)}] = 'live';")
          ..write(cache ? '        await prefs.setString($key, jsonEncode($name));\n' : '')
          ..writeln('      } else {')
          ..writeln("        fsSourceStatus[${dartStr(name)}] = $name.isEmpty ? 'error' : 'cached';")
          ..writeln('      }');
      }
      sb
        ..writeln('  }')
        ..writeln('  fsSources.value++;')
        ..writeln('}')
        ..writeln()
        ..writeln('/// All sources, started together when the app opens (and repeated when set to refresh).')
        ..writeln('void fsLoadSources() {')
        ..writeln('  for (final n in const [${project.dataSources.map((d) => dartStr(d['name'].toString())).join(', ')}]) {')
        ..writeln('    fsLoadSource(n);')
        ..writeln('  }');
      for (final d in project.dataSources) {
        final every = (d['refresh'] as num?)?.toInt() ?? 0;
        if (every > 0) sb.writeln("  Timer.periodic(const Duration(minutes: $every), (_) => fsLoadSource(${dartStr(d['name'].toString())}));");
      }
      sb.writeln('}');
      final code = sb.toString().replaceAll(RegExp(r'\n\n\n+'), '\n\n');
      return "import 'dart:async';\nimport 'dart:convert';\n\nimport 'package:flutter/foundation.dart';\nimport 'package:shared_preferences/shared_preferences.dart';\n\nimport 'fs_net.dart';\nimport 'fs_runtime.dart';\n\n$code";
    }
    return sb.toString();
  }

  /// "App theme" / "isDarkTheme" bloklari ishlatilganmi.
  bool get usesTheme => project.screens.any(
    (s) => s.events.values.any((l) => l.expand((b) => b.walk()).any((b) => b.type == 'set_theme' || b.type == 'is_dark')),
  );

  /// Is a widget of this type used anywhere (media widgets need their pub.dev packages).
  bool usesType(String type) => project.screens.any((s) => s.root.walk().any((n) => n.type == type));

  String get _mediaDeps => [
    if (usesType('qr')) '  qr_flutter: ^4.1.0\n',
    if (usesType('lottie')) '  lottie: ^3.7.0\n',
    if (usesType('map')) '  flutter_map: ^8.3.2\n  latlong2: ^0.10.1\n',
    if (usesType('video')) '  video_player: ^2.14.1\n',
    if (usesType('webview') || usesType('youtube')) '  webview_flutter: ^4.10.0\n',
  ].join();

  /// "open url" bloki ishlatilganmi (url_launcher paketi kerak).
  /// "pickImage" block: the image_picker package (camera / gallery).
  bool get usesMedia => project.screens.any(
    (s) => s.events.values.any((l) => l.expand((b) => b.walk()).any((b) => b.type == 'pick_image')),
  );

  /// "scanQr" block: the mobile_scanner package (camera, CAMERA permission).
  bool get usesScanner => project.screens.any(
    (s) => s.events.values.any((l) => l.expand((b) => b.walk()).any((b) => b.type == 'scan_qr')),
  );

  bool get usesShare => project.screens.any(
    (s) => s.events.values.any((l) => l.expand((b) => b.walk()).any((b) => b.type == 'share')),
  );

  bool get usesLauncher => project.screens.any(
    (s) => s.events.values.any((l) => l.expand((b) => b.walk()).any((b) => b.type == 'open_url')),
  );

  /// "HTTP request" bloki ishlatilganmi (http paketi kerak).
  bool get usesHttp => project.screens.any(
    (s) => s.events.values.any(
      (l) => l.expand((b) => b.walk()).any((b) => b.type.startsWith('http_') || b.type.startsWith('sb_')),
    ),
  ) || project.dataSources.isNotEmpty;

  /// Supabase bloklari ishlatilganmi.
  bool get usesSupabase => project.screens.any(
    (s) => s.events.values.any((l) => l.expand((b) => b.walk()).any((b) => b.type.startsWith('sb_'))),
  );

  /// SharedPreferences bloklari ishlatilganmi.
  /// lib/fs_l10n.dart: translations, the saved language and a notifier that rebuilds the app.
  String _l10nSource() {
    final langs = project.languages;
    final tr = project.translations;
    final sb = StringBuffer()
      ..writeln('// Generated by FlutterSketch: app translations (Localization manager).')
      ..writeln("import 'package:flutter/foundation.dart';")
      ..writeln("import 'package:shared_preferences/shared_preferences.dart';")
      ..writeln()
      ..writeln("import 'fs_runtime.dart';")
      ..writeln()
      ..writeln('/// The app rebuilds when the language changes (set_language block).')
      ..writeln("final fsLangNotifier = ValueNotifier<String>('');")
      ..writeln()
      ..writeln('const fsLanguages = <String>[${langs.map(dartStr).join(', ')}];')
      ..writeln()
      ..writeln('Future<void> fsInitL10n() async {')
      ..writeln('  fsDefaultLang = ${dartStr(project.defaultLang)};')
      ..writeln('  fsL10n.addAll(<String, Map<String, String>>{');
    for (final e in tr.entries) {
      final vals = e.value.entries.where((x) => x.value.isNotEmpty && langs.contains(x.key));
      if (vals.isEmpty) continue;
      sb.writeln('    ${dartStr(e.key)}: {${vals.map((x) => '${dartStr(x.key)}: ${dartStr(x.value)}').join(', ')}},');
    }
    sb
      ..writeln('  });')
      ..writeln('  final prefs = await SharedPreferences.getInstance();')
      ..writeln("  final saved = prefs.getString('fs.lang');")
      ..writeln('  fsLang = saved != null && fsLanguages.contains(saved) ? saved : fsDefaultLang;')
      ..writeln('  fsLangNotifier.value = fsLang;')
      ..writeln('  fsOnLangChanged = () {')
      ..writeln('    fsLangNotifier.value = fsLang;')
      ..writeln("    prefs.setString('fs.lang', fsLang);")
      ..writeln('  };')
      ..writeln('}');
    return sb.toString();
  }

  bool get usesStore => project.screens.any(
    (s) => s.events.values.any(
      (l) => l
          .expand((b) => b.walk())
          .any((b) => const {'save_data', 'load_data', 'remove_data'}.contains(b.type)),
    ),
  );

  static final String _runtimeSource =
      fsRuntimeSource.replaceFirst(
        "import 'dart:math' as math;",
        "import 'dart:math' as math;\n\nimport 'package:flutter/painting.dart';",
      ) +
      r'''

/// "#RRGGBB" yoki "#AARRGGBB" -> Color (noto'g'ri bo'lsa null).
Color? fsColor(Object? v) {
  var s = fsStr(v).replaceAll('#', '').trim();
  if (s.length == 6) s = 'FF$s';
  final n = s.length == 8 ? int.tryParse(s, radix: 16) : null;
  return n == null ? null : Color(n);
}
''';

  static const _fsStoreSource = r'''
// FlutterSketch: storage for the "SharedPreferences" blocks.
import 'package:shared_preferences/shared_preferences.dart';

class FsStore {
  static late SharedPreferences _prefs;

  /// main() da runApp dan oldin chaqiriladi.
  static Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
  }

  static String get(String key) => _prefs.getString(key) ?? '';

  static void set(String key, String value) => _prefs.setString(key, value);

  static void remove(String key) => _prefs.remove(key);
}
''';

  String _pubspec() =>
      '''
name: ${project.dartPackage}
description: ${project.name} — built with FlutterSketch.
publish_to: 'none'
version: ${project.pubVersion}

environment:
  sdk: ^3.6.0

dependencies:
  flutter:
    sdk: flutter
${usesStore || usesSupabase || project.localized || project.dataSources.isNotEmpty ? '  shared_preferences: ^2.5.0\n' : ''}$_mediaDeps${usesLauncher ? '  url_launcher: ^6.3.0\n' : ''}${usesShare ? '  share_plus: ^10.1.4\n' : ''}${usesHttp ? '  http: ^1.2.0\n' : ''}${usesMedia ? '  image_picker: ^1.1.2\n' : ''}${usesScanner ? '  mobile_scanner: ^7.5.0\n' : ''}${usesFont ? '  google_fonts: ^6.2.1\n' : ''}
dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^5.0.0

flutter:
  uses-material-design: true
$_assetsSection${_assetFont == null ? '' : '  fonts:\n    - family: $_assetFont\n      fonts:\n        - asset: assets/${project.fontFamily.substring(6).trim()}\n'}''';

  /// `home:` of the app — the first screen, behind the splash screen when it is on.
  String _home(ScreenModel first) {
    final screen = 'const ${screenClass(first)}()';
    if (!project.hasSplash) return screen;
    final sp = project.splash;
    final logo = sp['logo']?.toString() ?? '';
    final fg = _colorLit(sp['textColor']);
    final logoCode = logo.startsWith('asset:')
        ? "Image.asset(${dartStr('assets/${logo.substring(6).trim()}')}, fit: BoxFit.contain)"
        : logo.startsWith('http')
        ? 'Image.network(${dartStr(logo)}, fit: BoxFit.contain)'
        : kIconSet.contains(logo)
        ? 'FittedBox(child: Icon(Icons.$logo${fg.isEmpty ? '' : ', color: $fg'}))'
        : '';
    final args = [
      'color: ${_colorLit(sp['bg']).isEmpty ? 'Colors.white' : _colorLit(sp['bg'])}',
      if (logoCode.isNotEmpty) 'logo: $logoCode',
      if ((sp['text']?.toString() ?? '').isNotEmpty) 'title: ${dartStr(sp['text'].toString())}',
      if (fg.isNotEmpty) 'titleColor: $fg',
      'ms: ${(sp['ms'] as num?)?.toInt() ?? 1500}',
      'next: $screen',
    ];
    return 'FsSplash(${args.join(', ')})';
  }

  String _main() {
    final first = project.screens.firstWhere((s) => !s.isComponent, orElse: () => project.screens.first);
    final l10n = project.localized;
    final init = [
      if (usesStore) '  await FsStore.init();',
      if (usesSupabase) '  await fsSbRestore();',
      if (l10n) '  await fsInitL10n();',
    ];
    final sources = project.dataSources.isNotEmpty;
    final mainFn = sources
        ? '${init.isEmpty ? 'void main() {' : 'Future<void> main() async {\n  WidgetsFlutterBinding.ensureInitialized();\n${init.join('\n')}'}\n  fsLoadSources();\n  runApp(const MyApp());\n}'
        : init.isEmpty
        ? 'void main() {\n  runApp(const MyApp());\n}'
        : 'Future<void> main() async {\n  WidgetsFlutterBinding.ensureInitialized();\n${init.join('\n')}\n  runApp(const MyApp());\n}';
    var app = usesTheme
        ? '''ValueListenableBuilder<bool>(
      valueListenable: fsDarkMode,
      builder: (context, dark, _) => MaterialApp(
        title: ${dartStr(project.name)},
        debugShowCheckedModeBanner: false,
        theme: ${_iosTheme(_themeCall('dark', 4))},
        home: ${_home(first)},
      ),
    )'''
        : '''MaterialApp(
      title: ${dartStr(project.name)},
      debugShowCheckedModeBanner: false,
      theme: ${_iosTheme(_themeCall('${project.dark}', 3))},
      home: ${_home(first)},
    )''';
    if (l10n) {
      // A new language rebuilds the whole app (every text goes through fsTr).
      app = '''ValueListenableBuilder<String>(
      valueListenable: fsLangNotifier,
      builder: (context, lang, _) => KeyedSubtree(
        key: ValueKey(lang),
        child: ${app.replaceAll('\n', '\n    ')},
      ),
    )''';
    }
    return '''
// Generated by FlutterSketch.
import 'package:flutter/material.dart';
${project.isIos ? "import 'package:flutter/cupertino.dart';\n" : ''}${usesFont ? "import 'package:google_fonts/google_fonts.dart';\n" : ''}
import 'fs_app_theme.dart';
${project.hasSplash ? "import 'fs_extra.dart';\n" : ''}${project.dataSources.isNotEmpty ? "import 'fs_globals.dart';\n" : ''}${l10n ? "import 'fs_l10n.dart';\n" : ''}${usesStore ? "import 'fs_store.dart';\n" : ''}${usesSupabase ? "import 'fs_supabase.dart';\n" : ''}${usesTheme ? "import 'fs_theme.dart';\n" : ''}import 'screens/${screenFile(first)}';

$mainFn

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return $app;
  }
}
''';
  }

  bool get usesFont => kFonts.contains(project.fontFamily);

  /// pubspec `assets:` - Flutter lists folders one by one (assets/ does not include assets/icons/).
  String get _assetsSection {
    if (project.assets.isEmpty) return '';
    final dirs = <String>{'assets/'};
    for (final name in project.assets.keys) {
      final parts = name.split('/')..removeLast();
      for (var i = 1; i <= parts.length; i++) {
        dirs.add('assets/${parts.take(i).join('/')}/');
      }
    }
    final list = dirs.toList()..sort();
    return '  assets:\n${list.map((d) => '    - $d\n').join()}';
  }

  /// Family of a font uploaded to the asset manager (exported under assets/ and declared in pubspec).
  String? get _assetFont =>
      project.assets.containsKey(project.fontFamily.replaceFirst('asset:', '').trim()) ? assetFontFamily(project.fontFamily) : null;

  /// iOS look: Cupertino page transitions, bounce scrolling, adaptive switches / dialogs, grouped grey background.
  String _iosTheme(String call) {
    if (!project.isIos) return call;
    final seed = _colorLit(project.primaryColor);
    final seedExpr = seed.isEmpty ? 'Colors.indigo' : 'const $seed';
    final bright = usesTheme ? '(dark ? Brightness.dark : Brightness.light)' : (project.dark ? 'Brightness.dark' : 'Brightness.light');
    final grey = project.theme['surface'] == null
        ? (usesTheme
              ? ', scaffoldBackgroundColor: dark ? const Color(0xFF000000) : const Color(0xFFF2F2F7)'
              : ', scaffoldBackgroundColor: const Color(${project.dark ? '0xFF000000' : '0xFFF2F2F7'})')
        : '';
    return '$call.copyWith(platform: TargetPlatform.iOS, cupertinoOverrideTheme: CupertinoThemeData(brightness: $bright, primaryColor: $seedExpr)$grey)';
  }

  /// `fsAppTheme(...)` chaqiruvi (main.dart).
  String _themeCall(String dark, int ind) {
    final seed = _colorLit(project.primaryColor);
    final pad = '  ' * (ind + 1);
    return 'fsAppTheme(\n'
        '${pad}seed: ${seed.isEmpty ? 'Colors.indigo' : 'const $seed'},\n'
        '${pad}dark: $dark,\n'
        '${project.radius >= 0 ? '${pad}radius: ${project.radius},\n' : ''}'
        '${usesFont ? '${pad}font: (t) => GoogleFonts.getTextTheme(${dartStr(project.fontFamily)}, t),\n' : ''}'
        '${_assetFont != null ? '${pad}font: (t) => t.apply(fontFamily: ${dartStr(_assetFont!)}),\n' : ''}'
        '${_themeExtras(pad)}'
        '${'  ' * ind})';
  }

  /// Theme Manager options that differ from the defaults.
  String _themeExtras(String pad) {
    final t = project.theme;
    final out = StringBuffer();
    for (final k in const ['secondary', 'tertiary', 'surface', 'error']) {
      final c = _colorLit(t[k]);
      if (c.isNotEmpty) out.write('$pad$k: const $c,\n');
    }
    num? n(String k) => t[k] is num ? t[k] as num : null;
    if (n('textScale') != null && n('textScale') != 1) out.write('${pad}textScale: ${numLit(n('textScale')!)},\n');
    if (const ['filled', 'underline'].contains(t['input'])) out.write("${pad}input: '${t['input']}',\n");
    if (t['pillButtons'] == true) out.write('${pad}pillButtons: true,\n');
    if ((n('cardElevation') ?? -1) >= 0) out.write('${pad}cardElevation: ${numLit(n('cardElevation')!)},\n');
    if (t['centerTitle'] == true) out.write('${pad}centerTitle: true,\n');
    if (t['coloredAppBar'] == true) out.write('${pad}coloredAppBar: true,\n');
    if ((n('appBarElevation') ?? -1) >= 0) out.write('${pad}appBarElevation: ${numLit(n('appBarElevation')!)},\n');
    if (const ['compact', 'comfortable'].contains(t['density'])) out.write("${pad}density: '${t['density']}',\n");
    return out.toString();
  }

  String _readme() {
    final org = project.packageId.contains('.')
        ? project.packageId.substring(0, project.packageId.lastIndexOf('.'))
        : 'com.example';
    return '''
# ${project.name}

This project was created with the **FlutterSketch** visual builder.

## Run

Run once in the project folder to create the platform folders (android, ios, web, windows …):

```
flutter create --org $org --project-name ${project.dartPackage} .
flutter pub get
flutter run
```

App version: `${project.pubVersion}` (pubspec.yaml).
${project.permissions.isEmpty ? '' : 'Android permissions (add to `android/app/src/main/AndroidManifest.xml`, before `<application`):\n\n```xml\n${project.permissions.map((e) => '<uses-permission android:name="android.permission.$e"/>').join('\n')}\n```\n'}
Build an APK:

```
flutter build apk --release
```

## Structure

- `lib/main.dart` — app and theme
- `lib/screens/` — one file per screen
- `lib/fs_runtime.dart` — helpers used by the blocks
''';
  }
}

/// `, headers: {...}` for a data source with request headers (nothing when it has none).
String _headersArg(Map<String, dynamic> d) {
  final h = sourceHeaders(d);
  if (h.isEmpty) return '';
  return ', headers: const {${h.entries.map((e) => '${dartStr(e.key)}: ${dartStr(e.value)}').join(', ')}}';
}
