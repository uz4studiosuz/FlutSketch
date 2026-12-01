import 'dart:convert';

import '../model/block_catalog.dart';
import '../model/project.dart';
import '../model/widget_catalog.dart';
import '../model/tree_ops.dart';
import '../render/fs_app_theme_source.dart';
import '../render/fs_extra.dart' show fsTableColumns;
import '../render/fs_extra_source.dart';
import '../render/fs_video_source.dart';
import '../runtime/fs_webview_source.dart';
import '../runtime/media_source.dart';
import '../runtime/scanner_source.dart';
import '../runtime/net_source.dart';
import '../runtime/supabase_source.dart';
import '../runtime/values.dart' show fsRuntimeSource, initialValue;

class GeneratedFile {
  const GeneratedFile(this.path, this.content);
  final String path;
  final String content;
}

class GenerationResult {
  GenerationResult(this.files, this.warnings);
  final List<GeneratedFile> files;
  final List<String> warnings;
}

/// Dart satr literali.
String dartStr(String s) => "'${_esc(s)}'";

String _esc(String s) => s
    .replaceAll(r'\', r'\\')
    .replaceAll("'", r"\'")
    .replaceAll(r'$', r'\$')
    .replaceAll('\n', r'\n')
    .replaceAll('\r', r'\r')
    .replaceAll('\t', r'\t');

String numLit(num v) {
  if (v.isNaN || v.isInfinite) return '0';
  if (v is int) return '$v';
  if (v == v.truncateToDouble() && v.abs() < 1e15) return '${v.toInt()}';
  return '$v';
}

String snake(String s) =>
    s.replaceAllMapped(RegExp(r'(?<=[a-z0-9])([A-Z])'), (m) => '_${m[1]}').toLowerCase();

const _flutterNames = {
  'Align', 'AppBar', 'Badge', 'Banner', 'Card', 'Center', 'Checkbox', 'Chip', 'Column', 'Container', 'DataTable', //
  'Dialog', 'Divider', 'Drawer', 'Expanded', 'Flex', 'Flow', 'Form', 'Hero', 'Icon', 'Image', 'ListTile', 'Material',
  'Navigator', 'Opacity', 'Overlay', 'Padding', 'Placeholder', 'Positioned', 'Radio', 'Row', 'Scaffold', 'SearchBar',
  'SizedBox', 'Slider', 'Spacer', 'Stack', 'Stepper', 'Switch', 'Tab', 'Table', 'Text', 'Theme', 'Title', 'Tooltip',
  'Transform', 'Visibility', 'Wrap', 'Main', 'MyApp', 'Button', 'Rating', 'Chart',
};

String screenClass(ScreenModel s) {
  if (!s.isComponent) return '${pascal(s.name)}Screen';
  final c = pascal(s.name);
  return _flutterNames.contains(c) ? '${c}Component' : c;
}

String screenFile(ScreenModel s) => '${snake(s.name)}_${s.isComponent ? 'component' : 'screen'}.dart';

String _colorLit(dynamic hex) {
  final c = parseHexArgb(hex);
  if (c == null) return '';
  return 'Color(0x${c.toRadixString(16).padLeft(8, '0').toUpperCase()})';
}

class DartGenerator {
  /// [published]: CMS collections use their published version (APK / export), not the draft.
  DartGenerator(this.project, {this.published = false});

  final bool published;
  final Project project;

  GenerationResult generate() {
    final warnings = <String>[];
    final screens = [
      for (final s in project.screens)
        GeneratedFile('lib/screens/${screenFile(s)}', _ScreenGen(project, s, warnings).generate()),
    ];
    final usesFill = screens.any((f) => f.content.contains('../fs_widgets.dart'));
    final files = <GeneratedFile>[
      GeneratedFile('pubspec.yaml', _pubspec()),
      GeneratedFile('analysis_options.yaml', 'include: package:flutter_lints/flutter.yaml\n'),
      GeneratedFile('lib/main.dart', _main()),
      ...screens,
      GeneratedFile('lib/fs_runtime.dart', _runtimeSource),
      if (project.localized) GeneratedFile('lib/fs_l10n.dart', _l10nSource()),
      if (usesStore) const GeneratedFile('lib/fs_store.dart', _fsStoreSource),
      if (project.globals.isNotEmpty) GeneratedFile('lib/fs_globals.dart', _globalsSource(warnings)),
      if (usesHttp) GeneratedFile('lib/fs_net.dart', fsNetSource),
      if (usesMedia) const GeneratedFile('lib/fs_media.dart', fsMediaSource),
      if (usesScanner) const GeneratedFile('lib/fs_scanner.dart', fsScannerSource),
      if (screens.any((f) => f.content.contains("import '../fs_supabase.dart';")))
        GeneratedFile(
          'lib/fs_supabase.dart',
          fsSupabaseSource
              .replaceFirst("String fsSbUrl = '';", 'String fsSbUrl = ${dartStr(project.supabaseUrl.trim())};')
              .replaceFirst("String fsSbKey = '';", 'String fsSbKey = ${dartStr(project.supabaseKey.trim())};'),
        ),
      const GeneratedFile('lib/fs_app_theme.dart', fsAppThemeSource),
      if (usesType('video')) const GeneratedFile('lib/fs_video.dart', fsVideoSource),
      if (usesType('webview')) const GeneratedFile('lib/fs_webview.dart', fsWebViewSource),
      if (project.hasSplash || screens.any((f) => f.content.contains("import '../fs_extra.dart';")))
        const GeneratedFile('lib/fs_extra.dart', fsExtraSource),
      if (usesFill) const GeneratedFile('lib/fs_widgets.dart', _fsWidgetsSource),
      if (usesTheme)
        GeneratedFile(
          'lib/fs_theme.dart',
          "// FlutterSketch: app theme (\"App theme\" block).\n"
              "import 'package:flutter/foundation.dart';\n\n"
              "/// true — qorong'i tema. MaterialApp shu qiymatga qarab qayta chiziladi.\n"
              'final ValueNotifier<bool> fsDarkMode = ValueNotifier<bool>(${project.dark});\n',
        ),
      GeneratedFile('README.md', _readme()),
    ];
    return GenerationResult(files, warnings);
  }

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
          ..writeln("      final body = await fsHttp('GET', ${dartStr(d['url'].toString())}, '');")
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

  /// One widget's Dart code (the "</> Code" editor). [props] replaces the node's props first.
  GenerationResult widgetCode(String screenId, String nodeId, {Map<String, dynamic>? props}) {
    final warnings = <String>[];
    var proj = project;
    if (props != null) proj = Project.fromJson(jsonDecode(jsonEncode(project.toJson())) as Map<String, dynamic>);
    final s = proj.screenById(screenId);
    final n = s?.findNode(nodeId);
    if (s == null || n == null) return GenerationResult(const [], const ['Widget topilmadi']);
    if (props != null) {
      n.props
        ..clear()
        ..addAll(props);
    }
    final g = _ScreenGen(proj, s, warnings)..analyze();
    final code = g._w(n, s.parentOf(nodeId), 0);
    return GenerationResult([GeneratedFile('${screenFile(s)}#${n.name}', code)], warnings.toSet().toList());
  }

  /// Bitta hodisaning Dart kodi (Mantiq muharriridagi "Kod" paneli uchun).
  GenerationResult eventCode(String screenId, String eventKey) {
    final warnings = <String>[];
    final s = project.screenById(screenId);
    if (s == null) return GenerationResult(const [], const ['Ekran topilmadi']);
    final g = _ScreenGen(project, s, warnings)..analyze();
    final stack = s.events[eventKey] ?? const <Block>[];
    String name;
    if (eventKey == screenInitEvent) {
      name = '_onInit';
    } else if (eventKey == screenFabEvent) {
      name = '_onFab';
    } else {
      final parts = eventKey.split(':');
      final n = s.findNode(parts.first);
      name = n == null ? '_onEvent' : g._handler(n, parts.last);
    }
    final code = stack.isEmpty
        ? "  // Bu hodisada hali blok yo'q — chapdagi toolboxdan blok qo'shing."
        : g._method(name, stack);
    return GenerationResult([GeneratedFile('${screenFile(s)}#$name', code)], warnings.toSet().toList());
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
    if (usesType('webview')) '  webview_flutter: ^4.14.1\n',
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

  bool get usesLauncher => project.screens.any(
    (s) => s.events.values.any((l) => l.expand((b) => b.walk()).any((b) => b.type == 'open_url')),
  );

  /// "HTTP request" bloki ishlatilganmi (http paketi kerak).
  bool get usesHttp => project.screens.any(
    (s) => s.events.values.any(
      (l) => l.expand((b) => b.walk()).any((b) => b.type.startsWith('http_') || b.type.startsWith('sb_')),
    ),
  ) || project.dataSources.isNotEmpty;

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
${usesStore || project.localized || project.dataSources.isNotEmpty ? '  shared_preferences: ^2.5.0\n' : ''}$_mediaDeps${usesLauncher ? '  url_launcher: ^6.3.0\n' : ''}${usesHttp ? '  http: ^1.2.0\n' : ''}${usesMedia ? '  image_picker: ^1.1.2\n' : ''}${usesScanner ? '  mobile_scanner: ^7.5.0\n' : ''}${usesFont ? '  google_fonts: ^6.2.1\n' : ''}
dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^5.0.0

flutter:
  uses-material-design: true
${project.assets.isEmpty ? '' : '  assets:\n    - assets/\n'}${_assetFont == null ? '' : '  fonts:\n    - family: $_assetFont\n      fonts:\n        - asset: assets/${project.fontFamily.substring(6).trim()}\n'}''';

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
${usesFont ? "import 'package:google_fonts/google_fonts.dart';\n" : ''}
import 'fs_app_theme.dart';
${project.hasSplash ? "import 'fs_extra.dart';\n" : ''}${project.dataSources.isNotEmpty ? "import 'fs_globals.dart';\n" : ''}${l10n ? "import 'fs_l10n.dart';\n" : ''}${usesStore ? "import 'fs_store.dart';\n" : ''}${usesTheme ? "import 'fs_theme.dart';\n" : ''}import 'screens/${screenFile(first)}';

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

  /// Family of a font uploaded to the asset manager (exported under assets/ and declared in pubspec).
  String? get _assetFont =>
      project.assets.containsKey(project.fontFamily.replaceFirst('asset:', '').trim()) ? assetFontFamily(project.fontFamily) : null;

  /// iOS look: Cupertino page transitions, bounce scrolling, adaptive switches / dialogs, grouped grey background.
  String _iosTheme(String call) {
    if (!project.isIos) return call;
    final grey = project.theme['surface'] == null ? ', scaffoldBackgroundColor: const Color(0xFFF2F2F7)' : '';
    return '$call.copyWith(platform: TargetPlatform.iOS$grey)';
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

class _E {
  const _E(this.code, this.type);
  final String code;

  /// num | text | bool | list | any
  final String type;
}

String _varType(String t) => switch (t) {
  'number' => 'num',
  'text' => 'text',
  'bool' => 'bool',
  'list' => 'list',
  _ => 'any',
};

String _dartType(String t) => switch (t) {
  'number' => 'num',
  'bool' => 'bool',
  'list' => 'List<dynamic>',
  _ => 'String',
};

class _ScreenGen {
  _ScreenGen(this.p, this.s, this.warnings);

  final Project p;
  final ScreenModel s;
  final List<String> warnings;

  final textOverride = <String>{};
  final visibleOverride = <String>{};
  final navTargets = <String>{};
  final colorOverride = <String>{};
  final enabledOverride = <String>{};

  /// setValue bloki bilan boshqariladigan Progress widgetlari.
  final progressState = <String>{};
  bool usesTimers = false;
  bool usesTitle = false;
  bool usesBg = false;

  /// form_valid / form_clear blocks: error texts under validated text fields.
  bool usesForm = false;
  final customImports = <String>{};

  /// ListView id -> {'item', 'position'} (list_tapped bloklari ishlatgan qismlar).
  final tapRefs = <String, Set<String>>{};
  int _tmp = 0;
  int _loopDepth = 0;

  /// Ro'yxat shablonini generatsiya qilish paytida: `item` va `index` mavjud.
  bool _inItem = false;

  String get cls => screenClass(s);

  void _warn(String m) => warnings.add('${s.name}: $m');

  bool _hasEvent(WidgetNode n, String e) => s.events['${n.id}:$e']?.isNotEmpty ?? false;
  String _handler(WidgetNode n, String e) => '_on${pascal(n.name)}${pascal(e)}';

  String generate() {
    analyze();
    return _build();
  }

  /// Qaysi widgetlar holatga ega bo'lishini aniqlaymiz (maydonlar va importlar uchun).
  void analyze() {
    for (final i in [...p.navFor(s), ...p.drawerFor(s)]) {
      navTargets.add(i.screen);
    }
    for (final n in s.root.walk()) {
      final link = p.screenById(n.props['stLink']?.toString() ?? '');
      if (link != null && !link.isComponent) navTargets.add(link.id);
      if (n.type != 'component') continue;
      final c = p.screenById(instanceTarget(n)) ?? p.screenById(n.props['ref']?.toString() ?? '');
      if (c != null && c.isComponent) navTargets.add(c.id);
    }
    for (final stack in s.events.values) {
      for (final b in stack.expand((e) => e.walk())) {
        final id = b.fields['widget'];
        final n = id is String ? s.findNode(id) : null;
        if (b.type == 'set_text' && n != null && n.type != 'textfield') textOverride.add(n.id);
        if (b.type == 'set_visible' && n != null) visibleOverride.add(n.id);
        if (b.type == 'set_color' && n != null) colorOverride.add(n.id);
        if (b.type == 'set_image' && n != null && n.type == 'image') textOverride.add(n.id);
        if (b.type.startsWith('timer_')) usesTimers = true;
        if (b.type == 'set_enabled' && n != null) enabledOverride.add(n.id);
        if (b.type == 'set_title') usesTitle = true;
        if (b.type == 'set_bg_color') usesBg = true;
        if (b.type == 'form_valid' || b.type == 'form_clear') usesForm = true;
        final custom = p.customBlock(b.type);
        // `package:` imports only for flutter and the project's added pub.dev packages.
        if (custom != null) {
          customImports.addAll(
            custom.importLines.where((l) {
              final m = RegExp(r"package:([a-z0-9_]+)/").firstMatch(l);
              return m == null || m[1] == 'flutter' || p.packages.containsKey(m[1]);
            }),
          );
        }
        if (b.type == 'set_value' && n != null && n.type == 'progress') progressState.add(n.id);
        if (b.type == 'list_tapped' && n != null) {
          tapRefs.putIfAbsent(n.id, () => {}).add(b.fields['what'] == 'position' ? 'position' : 'item');
        }
        if (b.type == 'navigate') {
          final t = p.screenById(b.fields['screen']?.toString() ?? '');
          if (t != null) navTargets.add(t.id);
        }
      }
    }
  }

  String _build() {
    final fields = <String>[];
    final params = s.isComponent ? componentParams(s) : const <VariableDef>[];
    for (final v in s.variables) {
      if (params.contains(v)) {
        fields.add('late ${_dartType(v.type)} ${v.name} = widget.${v.name};');
      } else {
        fields.add('${_dartType(v.type)} ${v.name} = ${_initLit(v)};');
      }
    }
    if (usesTimers) fields.add('final List<Timer> _timers = [];');
    if (usesTitle) fields.add('String _title = ${dartStr(s.title)};');
    if (usesBg) fields.add('Color? _bgColor;');
    if (usesForm) fields.add('final Map<String, String?> _fsErrors = {};');
    final nodes = s.root.walk().toList();
    final controllers = <String>[];
    for (final n in nodes) {
      if (n.type == 'textfield') {
        controllers.add(n.name);
        final init = n.props['initial']?.toString() ?? '';
        fields.add('final TextEditingController ${n.name} = TextEditingController(text: ${dartStr(init)});');
      }
      if (_toggle(n)) {
        fields.add('bool ${n.name} = ${n.props['value'] == true};');
      }
      if (n.type == 'slider') {
        fields.add('double ${n.name} = ${numLit(initialWidgetValue(n) as num)};');
      }
      if (n.type == 'pageview') fields.add('int ${n.name} = 1;');
      if (n.type == 'stepper') fields.add('int ${n.name} = ${initialWidgetValue(n)};');
      if (n.type == 'ring') fields.add('num ${n.name} = ${numLit(initialWidgetValue(n) as num)};');
      if (n.type == 'pinfield') fields.add("String ${n.name} = '';");
      if (n.type == 'dismissible') fields.add('bool _${n.name}Gone = false;');
      if (n.type == 'datefield' || n.type == 'calendar') {
        final v = initialWidgetValue(n) as String?;
        fields.add('String? ${n.name}${v == null ? '' : ' = ${dartStr(v)}'};');
      }
      if (n.type == 'rating') fields.add('num ${n.name} = ${numLit(initialWidgetValue(n) as num)};');
      if (kChoiceWidgets.contains(n.type)) {
        final v = initialWidgetValue(n) as String?;
        fields.add('String? ${n.name}${v == null ? '' : ' = ${dartStr(v)}'};');
      }
      if (progressState.contains(n.id)) {
        final v = initialWidgetValue(n) as num?;
        fields.add('double? _${n.name}Value${v == null ? '' : ' = ${numLit(v)}'};');
      }
      if (enabledOverride.contains(n.id)) fields.add('bool _${n.name}Enabled = true;');
      if (colorOverride.contains(n.id)) fields.add('Color? _${n.name}Color;');
      final refs = tapRefs[n.id];
      if (refs != null && n.type == 'listview') {
        if (refs.contains('position')) fields.add('int _${n.name}Index = 0;');
        if (refs.contains('item')) fields.add('Object? _${n.name}Item;');
      }
      if (textOverride.contains(n.id)) fields.add('String? _${n.name}Text;');
      if (visibleOverride.contains(n.id)) {
        fields.add('bool _${n.name}Visible = ${n.props['visible'] != false};');
      }
    }

    // Hodisa metodlari
    final methods = <String>[];
    final init = s.events[screenInitEvent];
    if (init != null && init.isNotEmpty) methods.add(_method('_onInit', init));
    final fab = s.events[screenFabEvent];
    if (s.fabIcon.isNotEmpty && fab != null && fab.isNotEmpty) methods.add(_method('_onFab', fab));
    if (usesForm) {
      methods.add(
        '  /// Checks text fields (rule, min length, message); shows the errors.\n'
        '  bool _fsFormValid(List<(String, TextEditingController, String, Object?, String)> fields) {\n'
        '    var ok = true;\n'
        '    setState(() {\n'
        '      for (final f in fields) {\n'
        '        final e = fsValidate(f.\$3, f.\$2.text, f.\$4, f.\$5);\n'
        '        _fsErrors[f.\$1] = e;\n'
        '        if (e != null) ok = false;\n'
        '      }\n'
        '    });\n'
        '    return ok;\n'
        '  }',
      );
    }
    for (final n in nodes) {
      for (final e in specOf(n.type).events) {
        final stack = s.events['${n.id}:${e.key}'];
        if (stack != null && stack.isNotEmpty) methods.add(_method(_handler(n, e.key), stack));
      }
      if (_toggle(n)) {
        final call = _hasEvent(n, 'changed') ? '\n    ${_handler(n, 'changed')}();' : '';
        methods.add(
          '  void _set${pascal(n.name)}(bool v) {\n'
          '    setState(() => ${n.name} = v);$call\n'
          '  }',
        );
      }
    }

    final body = s.isComponent ? _w(s.root, null, 2) : _scaffold();
    final hasInit = init != null && init.isNotEmpty;

    final sb = StringBuffer();
    sb.writeln('// Generated by FlutterSketch.');
    if (usesTimers) {
      sb.writeln("import 'dart:async';");
      sb.writeln();
    }
    sb.writeln("import 'package:flutter/material.dart';");
    final classBody = StringBuffer();

    classBody.writeln('class $cls extends StatefulWidget {');
    if (params.isEmpty) {
      classBody.writeln('  const $cls({super.key});');
    } else {
      classBody.writeln('  const $cls({super.key, ${params.map((v) => 'this.${v.name} = ${_initLit(v)}').join(', ')}});');
      classBody.writeln();
      for (final v in params) {
        classBody.writeln('  final ${_dartType(v.type)} ${v.name};');
      }
    }
    classBody.writeln();
    classBody.writeln('  @override');
    classBody.writeln('  State<$cls> createState() => _${cls}State();');
    classBody.writeln('}');
    classBody.writeln();
    classBody.writeln('class _${cls}State extends State<$cls> {');
    for (final f in fields) {
      classBody.writeln('  $f');
    }
    // Screens that show a live data source redraw when it has loaded.
    final probe = methods.join() + body;
    final watchSources = p.dataSources.any((d) => RegExp(r'\b' + RegExp.escape(d['name'].toString()) + r'\b').hasMatch(probe));
    if (hasInit || watchSources) {
      if (fields.isNotEmpty) classBody.writeln();
      classBody.writeln('  @override');
      classBody.writeln('  void initState() {');
      classBody.writeln('    super.initState();');
      if (watchSources) classBody.writeln('    fsSources.addListener(_fsOnSources);');
      if (hasInit) classBody.writeln('    WidgetsBinding.instance.addPostFrameCallback((_) => _onInit());');
      classBody.writeln('  }');
    }
    if (watchSources) {
      classBody.writeln();
      classBody.writeln('  void _fsOnSources() {');
      classBody.writeln('    if (mounted) setState(() {});');
      classBody.writeln('  }');
    }
    if (controllers.isNotEmpty || usesTimers || watchSources) {
      classBody.writeln();
      classBody.writeln('  @override');
      classBody.writeln('  void dispose() {');
      if (watchSources) classBody.writeln('    fsSources.removeListener(_fsOnSources);');
      if (usesTimers) {
        classBody.writeln('    for (final t in _timers) {');
        classBody.writeln('      t.cancel();');
        classBody.writeln('    }');
      }
      for (final c in controllers) {
        classBody.writeln('    $c.dispose();');
      }
      classBody.writeln('    super.dispose();');
      classBody.writeln('  }');
    }
    for (final m in methods) {
      classBody.writeln();
      classBody.writeln(m);
    }
    classBody.writeln();
    classBody.writeln('  @override');
    classBody.writeln('  Widget build(BuildContext context) {');
    classBody.writeln('    return $body;');
    classBody.writeln('  }');
    classBody.writeln('}');

    final code = classBody.toString();
    final imports = <String>[];
    if (RegExp(r'\bfs[A-Z]').hasMatch(code)) imports.add("import '../fs_runtime.dart';");
    if (code.contains('FsStore.')) imports.add("import '../fs_store.dart';");
    if (code.contains('FsFill(') || code.contains('FsFillH(') || code.contains('fsImageProvider(') || code.contains('FsGrid(')) {
      imports.add("import '../fs_widgets.dart';");
    }
    if (code.contains('fsDarkMode')) imports.add("import '../fs_theme.dart';");
    if (code.contains('Cupertino')) imports.insert(0, "import 'package:flutter/cupertino.dart';");
    if (p.globals.any((g) => RegExp(r'\b' + RegExp.escape(g.name) + r'\b').hasMatch(code))) imports.add("import '../fs_globals.dart';");
    if (code.contains('fsHttp')) imports.add("import '../fs_net.dart';");
    if (code.contains('fsPickImage(')) imports.add("import '../fs_media.dart';");
    if (code.contains('fsScanQr(')) imports.add("import '../fs_scanner.dart';");
    if (RegExp(r'\bfsSb[A-Z]').hasMatch(code)) imports.add("import '../fs_supabase.dart';");
    if (code.contains('FsVideo(')) imports.add("import '../fs_video.dart';");
    if (code.contains('FsWebView(')) imports.add("import '../fs_webview.dart';");
    if (RegExp(r'\b(FsTabs|FsPager|FsChart|FsHeatmap|FsRating|FsRichText|FsSkeleton|FsTable|FsDateField|FsChoiceChips|FsRing|FsPinField|FsCalendar|FsBubble|FsAnimIn|fsRoute)\(').hasMatch(code)) imports.add("import '../fs_extra.dart';");
    if (code.contains('Clipboard') || code.contains('HapticFeedback') || code.contains('SystemUiOverlayStyle')) {
      sb.writeln("import 'package:flutter/services.dart';");
    }
    if (code.contains('launchUrl(')) sb.writeln("import 'package:url_launcher/url_launcher.dart';");
    if (code.contains('ImageFilter.')) sb.writeln("import 'dart:ui' show ImageFilter;");
    if (code.contains('QrImageView(')) sb.writeln("import 'package:qr_flutter/qr_flutter.dart';");
    if (code.contains('Lottie.network(')) {
      sb.writeln("import 'package:lottie/lottie.dart'${code.contains('FlutterMap(') ? ' hide Marker' : ''};");
    }
    if (code.contains('FlutterMap(')) {
      sb.writeln("import 'package:flutter_map/flutter_map.dart';");
      sb.writeln("import 'package:latlong2/latlong.dart';");
    }
    for (final i in customImports) {
      if (i.contains('package:flutter/material.dart')) continue;
      if (i.contains('package:flutter/services.dart') &&
          (code.contains('Clipboard') || code.contains('HapticFeedback') || code.contains('SystemUiOverlayStyle'))) {
        continue;
      }
      sb.writeln(i);
    }
    sb.writeln();
    for (final id in navTargets) {
      final t = p.screenById(id)!;
      if (t.id != s.id) imports.add("import '${screenFile(t)}';");
    }
    imports.sort();
    for (final i in imports) {
      sb.writeln(i);
    }
    if (imports.isNotEmpty) sb.writeln();
    sb.write(code);
    return sb.toString();
  }

  bool _toggle(WidgetNode n) => n.type == 'switch' || n.type == 'checkbox' || n.type == 'chip';

  String _ddLiteral(WidgetNode n) => 'const <String>[${dropdownOptions(n).map(dartStr).join(', ')}]';

  String _initLit(VariableDef v) {
    final val = initialValue(v.type, v.initial);
    switch (v.type) {
      case 'number':
        return numLit(val as num);
      case 'bool':
        return '$val';
      case 'list':
        final items = (val as List).map((e) => e is num ? numLit(e) : dartStr('$e'));
        return '<dynamic>[${items.join(', ')}]';
      default:
        return dartStr('$val');
    }
  }

  // ------------------------------------------------------------ bloklar

  String _method(String name, List<Block> stack) {
    final lines = <String>[];
    _loopDepth = 0;
    _stmts(stack, lines, 3);
    return '  Future<void> $name() async {\n'
        '    try {\n'
        '${lines.join('\n')}\n'
        '    } finally {\n'
        '      if (mounted) setState(() {});\n'
        '    }\n'
        '  }';
  }

  /// `(a > b)` -> `a > b` (if/while shartlari uchun).
  String _cond(Block b, String name) {
    final c = _as(_in(b, name, 'bool'), 'bool');
    if (!c.startsWith('(') || !c.endsWith(')')) return c;
    var depth = 0;
    for (var i = 0; i < c.length; i++) {
      if (c[i] == '(') depth++;
      if (c[i] == ')') depth--;
      if (depth == 0 && i < c.length - 1) return c;
    }
    return c.substring(1, c.length - 1);
  }

  String _as(_E e, String to) {
    if (to == 'any' || e.type == to) return e.code;
    return switch (to) {
      'num' => 'fsNum(${e.code})',
      'text' => 'fsStr(${e.code})',
      'bool' => 'fsBool(${e.code})',
      'list' => 'fsList(${e.code})',
      _ => e.code,
    };
  }

  _E _in(Block b, String name, String kind) {
    final child = b.inputs[name];
    if (child != null) return _expr(child);
    final lit = b.fields[name]?.toString() ?? '';
    switch (kind) {
      case 'num':
        return _E(numLit(num.tryParse(lit.trim()) ?? 0), 'num');
      case 'bool':
        return const _E('false', 'bool');
      case 'text':
        return _E(dartStr(lit), 'text');
      default:
        final n = num.tryParse(lit.trim());
        return n != null ? _E(numLit(n), 'num') : _E(dartStr(lit), 'text');
    }
  }

  VariableDef? _var(Block b) {
    final name = b.fields['var']?.toString();
    final v = name == null ? null : p.varFor(s, name);
    if (v == null) _warn('"${blockSpecOf(b.type)?.type}" blokida o\'zgaruvchi tanlanmagan');
    return v;
  }

  static const _formValueTypes = ['slider', 'stepper', 'ring', 'rating', 'pinfield', 'datefield', 'calendar'];

  /// Widgets of a form block: inside the chosen widget, or the whole screen.
  Iterable<WidgetNode> _formNodes(Block b) {
    final id = b.fields['widget']?.toString();
    return ((id == null ? null : s.findNode(id)) ?? s.root).walk();
  }

  WidgetNode? _widget(Block b) {
    final id = b.fields['widget']?.toString();
    final n = id == null ? null : s.findNode(id);
    if (n == null) _warn('"${b.type}" blokida widget tanlanmagan');
    return n;
  }

  /// Block Maker shabloni: `%1`, `%2` ... parametr qiymatlari bilan almashtiriladi.
  String _customCode(Block b, CustomBlockDef d) {
    final kinds = d.params;
    var code = d.code;
    for (var i = kinds.length; i >= 1; i--) {
      final k = kinds[i - 1];
      final String value;
      if (k == 'v') {
        final name = b.fields['p$i']?.toString() ?? '';
        value = s.variables.any((v) => v.name == name) || p.globals.any((v) => v.name == name) ? name : 'null';
      } else if (k == 'w') {
        final n = s.findNode(b.fields['p$i']?.toString() ?? '');
        value = n?.name ?? 'null';
      } else if (k == 'c') {
        value = 'fsColor(${_as(_in(b, 'p$i', 'text'), 'text')})';
      } else {
        final kind = switch (k) {
          'n' => 'num',
          'b' => 'bool',
          _ => 'text',
        };
        value = _as(_in(b, 'p$i', kind), kind);
      }
      code = code.replaceAll('%$i', value);
    }
    return code;
  }

  _E _expr(Block b) {
    final custom = p.customBlock(b.type);
    if (custom != null) {
      final code = _customCode(b, custom).trim();
      final t = custom.shape == 'boolean' ? 'bool' : (const ['text', 'num', 'bool'].contains(custom.output) ? custom.output : 'any');
      return code.isEmpty ? const _E("''", 'text') : _E('($code)', t);
    }
    switch (b.type) {
      case 'dart_expr':
        final code = b.fields['code']?.toString().trim() ?? '';
        return code.isEmpty ? const _E("''", 'text') : _E('($code)', 'any');
      case 'get_var':
        final v = _var(b);
        return v == null ? const _E("''", 'text') : _E(v.name, _varType(v.type));
      case 'get_text':
        final n = _widget(b);
        return n == null || n.type != 'textfield' ? const _E("''", 'text') : _E('${n.name}.text', 'text');
      case 'get_switch':
        final n = _widget(b);
        return n == null ? const _E('false', 'bool') : _E(n.name, 'bool');
      case 'form_valid':
        final checks = [
          for (final n in _formNodes(b))
            if (n.type == 'textfield' && (n.props['validate'] ?? 'none') != 'none')
              "(${dartStr(n.name)}, ${n.name}, ${dartStr(n.props['validate'].toString())}, "
                  "${numLit(numProp(n.props, 'minLen') ?? 6)}, ${dartStr(n.props['errorText']?.toString() ?? '')})",
        ];
        return checks.isEmpty ? const _E('true', 'bool') : _E('_fsFormValid([${checks.join(', ')}])', 'bool');
      case 'current_language':
        return const _E('fsLang', 'text');
      case 'source_status':
        final v = _var(b);
        return v == null ? const _E("'loading'", 'text') : _E("(fsSourceStatus[${dartStr(v.name)}] ?? 'loading')", 'text');
      case 'form_data':
        final entries = [
          for (final n in _formNodes(b))
            if (n.type == 'textfield')
              '${dartStr(n.name)}: ${n.name}.text'
            else if (_toggle(n) || _formValueTypes.contains(n.type) || kChoiceWidgets.contains(n.type))
              '${dartStr(n.name)}: ${n.name}',
        ];
        return _E('fsJsonOf({${entries.join(', ')}})', 'text');
      case 'list_get':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E("''", 'text');
        return _E('fsListGet(${v.name}, ${_in(b, 'index', 'num').code})', 'any');
      case 'list_length':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('0', 'num');
        return _E('${v.name}.length', 'num');
      case 'list_contains':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('false', 'bool');
        return _E('fsContains(${v.name}, ${_in(b, 'value', 'any').code})', 'bool');
      case 'math':
        final op = b.fields['op']?.toString() ?? '+';
        final a = _as(_in(b, 'a', 'num'), 'num');
        final c = _as(_in(b, 'b', 'num'), 'num');
        if (op == '^') return _E('fsPow($a, $c)', 'num');
        return _E('($a ${['+', '-', '*', '/', '%'].contains(op) ? op : '+'} $c)', 'num');
      case 'compare':
        final op = b.fields['op']?.toString() ?? '==';
        final a = _in(b, 'a', 'any');
        final c = _in(b, 'b', 'any');
        // list.length == 0 → isEmpty (cleaner code, no prefer_is_empty lint).
        final lenOf = RegExp(r'^([A-Za-z_]\w*)\.length$').firstMatch(a.code);
        if (lenOf != null && c.code == '0' && (op == '==' || op == '!=' || op == '>')) {
          return _E('${lenOf[1]}.${op == '==' ? 'isEmpty' : 'isNotEmpty'}', 'bool');
        }
        if (op == '==' || op == '!=') {
          final eq = (a.type == c.type && a.type != 'any' && a.type != 'list')
              ? '${a.code} == ${c.code}'
              : 'fsEq(${a.code}, ${c.code})';
          if (op == '==') return _E('($eq)', 'bool');
          return _E(eq.startsWith('fsEq') ? '(!$eq)' : '(${a.code} != ${c.code})', 'bool');
        }
        final rel = ['<', '>', '<=', '>='].contains(op) ? op : '<';
        return _E('(${_as(a, 'num')} $rel ${_as(c, 'num')})', 'bool');
      case 'logic':
        final op = b.fields['op'] == '||' ? '||' : '&&';
        return _E('(${_as(_in(b, 'a', 'bool'), 'bool')} $op ${_as(_in(b, 'b', 'bool'), 'bool')})', 'bool');
      case 'not':
        final inner = _as(_in(b, 'a', 'bool'), 'bool');
        if (inner.endsWith('.isEmpty')) return _E('${inner.substring(0, inner.length - 8)}.isNotEmpty', 'bool');
        if (inner.endsWith('.isNotEmpty')) return _E('${inner.substring(0, inner.length - 11)}.isEmpty', 'bool');
        return _E('(!$inner)', 'bool');
      case 'is_dark':
        return const _E('fsDarkMode.value', 'bool');
      case 'http_status':
        return const _E('fsHttpStatus', 'num');
      case 'sb_user':
        return const _E('fsSbEmail', 'text');
      case 'sb_logged_in':
        return const _E('fsSbToken.isNotEmpty', 'bool');
      case 'sb_error':
        return const _E('fsSbError', 'text');
      case 'http_ok':
        return const _E('(fsHttpStatus >= 200 && fsHttpStatus < 300)', 'bool');
      case 'json_get':
        return _E('fsJsonGet(${_in(b, 'json', 'any').code}, ${_in(b, 'path', 'text').code})', 'any');
      case 'json_encode':
        return _E('fsJsonEncode(${_in(b, 'value', 'any').code})', 'text');
      case 'date_add':
        return _E('fsDateAdd(${_as(_in(b, 'date', 'text'), 'text')}, ${_as(_in(b, 'days', 'num'), 'num')})', 'text');
      case 'date_diff':
        return _E('fsDateDiff(${_as(_in(b, 'a', 'text'), 'text')}, ${_as(_in(b, 'b', 'text'), 'text')})', 'num');
      case 'date_format':
        return _E('fsDateFormat(${_as(_in(b, 'date', 'text'), 'text')}, ${dartStr(b.fields['pattern']?.toString() ?? 'yyyy-MM-dd')})', 'text');
      case 'json_rows':
        return _E('fsJsonRows(${_in(b, 'json', 'any').code}, ${_as(_in(b, 'path', 'text'), 'text')})', 'list');
      case 'json_set':
        return _E('fsJsonSet(${_as(_in(b, 'json', 'text'), 'text')}, ${_as(_in(b, 'key', 'text'), 'text')}, ${_in(b, 'value', 'any').code})', 'text');
      case 'bool_lit':
        return _E(b.fields['value'] == 'true' ? 'true' : 'false', 'bool');
      case 'join':
        return _E(
          '[${_as(_in(b, 'a', 'text'), 'text')}, ${_as(_in(b, 'b', 'text'), 'text')}].join()',
          'text',
        );
      case 'length':
        final a = _in(b, 'a', 'text');
        return _E(a.type == 'text' ? '${a.code}.length' : 'fsLen(${a.code})', 'num');
      case 'to_number':
        return _E('fsNum(${_in(b, 'a', 'text').code})', 'num');
      case 'random':
        return _E('fsRandom(${_in(b, 'a', 'num').code}, ${_in(b, 'b', 'num').code})', 'num');
      case 'math_func':
        final fn = b.fields['fn']?.toString() ?? 'round';
        return _E('fsMath(${dartStr(fn)}, ${_in(b, 'a', 'num').code})', 'num');
      case 'get_value':
        final n = _widget(b);
        if (n?.type == 'slider') return _E(n!.name, 'num');
        if (kChoiceWidgets.contains(n?.type) || n?.type == 'datefield' || n?.type == 'calendar') return _E("(${n!.name} ?? '')", 'text');
        if (n?.type == 'pageview' || n?.type == 'rating' || n?.type == 'stepper' || n?.type == 'ring') return _E(n!.name, 'num');
        if (n?.type == 'pinfield') return _E(n!.name, 'text');
        if (n?.type == 'progress') {
          if (progressState.contains(n!.id)) return _E('(_${n.name}Value ?? 0)', 'num');
          return _E(numLit(initialWidgetValue(n) as num? ?? 0), 'num');
        }
        return const _E("''", 'text');
      case 'list_tapped':
        final n = _widget(b);
        if (n == null || n.type != 'listview') return const _E("''", 'text');
        return b.fields['what'] == 'position' ? _E('_${n.name}Index', 'num') : _E('_${n.name}Item', 'any');
      case 'list_join':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E("''", 'text');
        return _E('${v.name}.map(fsStr).join(${_as(_in(b, 'sep', 'text'), 'text')})', 'text');
      case 'text_func':
        final fn = b.fields['fn']?.toString() ?? 'upper';
        return _E('fsTextFunc(${dartStr(fn)}, ${_in(b, 'a', 'text').code})', 'text');
      case 'text_contains':
        return _E(
          '${_as(_in(b, 'a', 'text'), 'text')}.contains(${_as(_in(b, 'b', 'text'), 'text')})',
          'bool',
        );
      case 'text_replace':
        final a = _as(_in(b, 'a', 'text'), 'text');
        final from = _as(_in(b, 'from', 'text'), 'text');
        final to = _as(_in(b, 'to', 'text'), 'text');
        return _E('$a.replaceAll($from, $to)', 'text');
      case 'text_split':
        return _E('fsSplit(${_in(b, 'a', 'text').code}, ${_in(b, 'sep', 'text').code})', 'list');
      case 'round_to':
        return _E('fsRoundTo(${_in(b, 'a', 'num').code}, ${_in(b, 'places', 'num').code})', 'num');
      case 'to_fixed':
        return _E('fsToFixed(${_in(b, 'a', 'num').code}, ${_in(b, 'places', 'num').code})', 'text');
      case 'now':
        final kind = b.fields['kind']?.toString() ?? 'time';
        return kind == 'millis'
            ? const _E("(fsNow('millis') as int)", 'num')
            : _E('(fsNow(${dartStr(kind)}) as String)', 'text');
      case 'load_data':
        return _E('FsStore.get(${_as(_in(b, 'key', 'text'), 'text')})', 'text');
      case 'math_minmax':
        final fn = b.fields['fn'] == 'max' ? 'max' : 'min';
        return _E("fsMinMax('$fn', ${_in(b, 'a', 'num').code}, ${_in(b, 'b', 'num').code})", 'num');
      case 'math_check':
        final what = b.fields['what']?.toString() ?? 'even';
        return _E('fsCheck(${_in(b, 'a', 'num').code}, ${dartStr(what)})', 'bool');
      case 'text_index_of':
        return _E('fsIndexOf(${_in(b, 'a', 'text').code}, ${_in(b, 'b', 'text').code})', 'num');
      case 'text_sub':
        return _E(
          'fsSubstring(${_in(b, 'a', 'text').code}, ${_in(b, 'from', 'num').code}, ${_in(b, 'to', 'num').code})',
          'text',
        );
      case 'text_starts':
        final fn = b.fields['fn'] == 'ends' ? 'endsWith' : 'startsWith';
        return _E('${_as(_in(b, 'a', 'text'), 'text')}.$fn(${_as(_in(b, 'b', 'text'), 'text')})', 'bool');
      case 'text_is_empty':
        return _E('${_as(_in(b, 'a', 'text'), 'text')}.isEmpty', 'bool');
      case 'list_index_of':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('0', 'num');
        return _E('fsListIndexOf(${v.name}, ${_in(b, 'value', 'any').code})', 'num');
      case 'list_random':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E("''", 'text');
        return _E('fsListRandom(${v.name})', 'any');
      case 'list_sum':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('0', 'num');
        return _E('fsListSum(${v.name})', 'num');
      case 'list_is_empty':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('true', 'bool');
        return _E('${v.name}.isEmpty', 'bool');
      case 'list_first_last':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E("''", 'text');
        final which = b.fields['which'] == 'last' ? 'last' : 'first';
        return _E("fsFirstLast(${v.name}, '$which')", 'any');
      case 'list_minmax':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('0', 'num');
        final fn = b.fields['fn'] == 'max' ? 'max' : 'min';
        return _E("fsListMinMax(${v.name}, '$fn')", 'num');
      case 'ternary':
        final a = _in(b, 'a', 'any');
        final c = _in(b, 'b', 'any');
        final t = a.type == c.type ? a.type : 'any';
        return _E('(${_cond(b, 'cond')} ? ${a.code} : ${c.code})', t);
      case 'math_const':
        final c = b.fields['c']?.toString() ?? 'pi';
        return _E("fsConst(${dartStr(const ['pi', 'e', 'rand'].contains(c) ? c : 'pi')})", 'num');
      case 'color_rgb':
        return _E(
          'fsRgb(${_in(b, 'r', 'num').code}, ${_in(b, 'g', 'num').code}, ${_in(b, 'b', 'num').code})',
          'text',
        );
      case 'text_repeat':
        return _E('fsRepeat(${_in(b, 'a', 'text').code}, ${_in(b, 'n', 'num').code})', 'text');
      case 'text_char_at':
        return _E('fsCharAt(${_in(b, 'a', 'text').code}, ${_in(b, 'n', 'num').code})', 'text');
    }
    _warn('Noma\'lum qiymat bloki: ${b.type}');
    return const _E("''", 'text');
  }

  void _stmts(List<Block> list, List<String> out, int ind) {
    if (list.isEmpty) {
      out.add('${'  ' * ind}// bo\'sh');
      return;
    }
    for (final b in list) {
      _stmt(b, out, ind);
    }
  }

  void _stmt(Block b, List<String> out, int ind) {
    final pad = '  ' * ind;
    void w(String line) => out.add('$pad$line');

    void raw(String code) {
      for (final l in code.split('\n')) {
        if (l.trim().isNotEmpty) w(l.trimRight());
      }
    }

    final custom = p.customBlock(b.type);
    if (custom != null) {
      var code = _customCode(b, custom);
      if (custom.shape == 'cblock') {
        for (final name in const ['do', 'else']) {
          final inner = <String>[];
          _stmts(b.stacks[name] ?? [], inner, 0);
          code = code.replaceAll('%$name', inner.join('\n'));
        }
      }
      raw(code);
      return;
    }

    switch (b.type) {
      case 'dart_code':
        final code = b.fields['code']?.toString() ?? '';
        if (code.trim().isEmpty) return;
        w('// Custom Dart kod');
        raw(code);
      case 'refresh_source':
        final v = _var(b);
        if (v != null && p.dataSources.any((d) => d['name'] == v.name)) w('await fsLoadSource(${dartStr(v.name)});');
      case 'set_language':
        w('fsSetLang(${_as(_in(b, 'lang', 'text'), 'text')});');
      case 'form_clear':
        for (final n in _formNodes(b)) {
          if (n.type == 'textfield') w('${n.name}.clear();');
        }
        w('setState(() => _fsErrors.clear());');
      case 'set_text':
        final n = _widget(b);
        if (n == null) return;
        final v = _as(_in(b, 'value', 'text'), 'text');
        if (n.type == 'textfield') {
          w('${n.name}.text = $v;');
        } else {
          w('_${n.name}Text = $v;');
        }
      case 'set_visible':
        final n = _widget(b);
        if (n == null) return;
        w('_${n.name}Visible = ${_as(_in(b, 'value', 'bool'), 'bool')};');
      case 'set_switch':
        final n = _widget(b);
        if (n == null || !_toggle(n)) return;
        w('${n.name} = ${_as(_in(b, 'value', 'bool'), 'bool')};');
      case 'set_var':
        final v = _var(b);
        if (v == null) return;
        w('${v.name} = ${_as(_in(b, 'value', 'any'), _varType(v.type))};');
      case 'change_var':
        final v = _var(b);
        if (v == null || v.type != 'number') return;
        w('${v.name} += ${_as(_in(b, 'value', 'num'), 'num')};');
      case 'list_add':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('${v.name}.add(${_in(b, 'value', 'any').code});');
      case 'list_remove_at':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListRemoveAt(${v.name}, ${_in(b, 'index', 'num').code});');
      case 'list_clear':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('${v.name}.clear();');
      case 'if':
        w('if (${_cond(b, 'cond')}) {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
      case 'if_else':
        w('if (${_cond(b, 'cond')}) {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('} else {');
        _stmts(b.stacks['else'] ?? [], out, ind + 1);
        w('}');
      case 'repeat':
        _loopDepth++;
        final i = 'fsI$_loopDepth';
        w('for (var $i = 0; $i < ${_as(_in(b, 'times', 'num'), 'num')}; $i++) {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
        _loopDepth--;
      case 'while':
        w('while (${_cond(b, 'cond')}) {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
      case 'delay':
        w('if (mounted) setState(() {});');
        w(
          'await Future<void>.delayed(Duration(milliseconds: ${_as(_in(b, 'ms', 'num'), 'num')}.toInt().clamp(0, 600000)));',
        );
        w('if (!mounted) return;');
      case 'stop':
        w('return;');
      case 'snackbar':
        w(
          'ScaffoldMessenger.of(context)\n$pad  ..hideCurrentSnackBar()\n$pad  ..showSnackBar(SnackBar(content: Text(${_as(_in(b, 'text', 'text'), 'text')})));',
        );
      case 'dialog':
        final k = ++_tmp;
        w('final dialogTitle$k = ${_as(_in(b, 'title', 'text'), 'text')};');
        w('final dialogText$k = ${_as(_in(b, 'text', 'text'), 'text')};');
        w('if (mounted) setState(() {});');
        w('await showDialog<void>(');
        w('  context: context,');
        w('  builder: (dialogContext) => AlertDialog.adaptive(');
        w('    title: Text(dialogTitle$k),');
        w('    content: Text(dialogText$k),');
        w('    actions: [');
        w("      TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('OK')),");
        w('    ],');
        w('  ),');
        w(');');
        w('if (!mounted) return;');
      case 'navigate':
        final t = p.screenById(b.fields['screen']?.toString() ?? '');
        if (t == null) {
          _warn('"ekranga o\'t" blokida ekran tanlanmagan');
          return;
        }
        final tr = p.transition;
        w(tr == 'material'
            ? 'Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ${screenClass(t)}()));'
            : "Navigator.of(context).push(fsRoute(const ${screenClass(t)}(), '$tr'));");
      case 'go_back':
        w('Navigator.of(context).maybePop();');
      case 'print':
        w('debugPrint(${_as(_in(b, 'value', 'any'), 'text')});');
      case 'set_value':
        final n = _widget(b);
        if (n == null) return;
        if (n.type == 'slider') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.toDouble();');
        } else if (n.type == 'progress') {
          w('_${n.name}Value = ${_as(_in(b, 'value', 'any'), 'num')}.clamp(0, 100).toDouble();');
        } else if (n.type == 'pageview') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.toInt().clamp(1, ${n.children.isEmpty ? 1 : n.children.length});');
        } else if (n.type == 'rating') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.clamp(0, ${(numProp(n.props, 'max') ?? 5).toInt().clamp(1, 10)});');
        } else if (n.type == 'stepper') {
          final steps = dropdownOptions(n).length;
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.toInt().clamp(1, ${steps < 1 ? 1 : steps});');
        } else if (n.type == 'ring') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.clamp(0, 100);');
        } else if (n.type == 'pinfield') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'text')};');
        } else if (n.type == 'datefield' || n.type == 'calendar') {
          final k = ++_tmp;
          w('final dateValue$k = ${_as(_in(b, 'value', 'any'), 'text')}.trim();');
          w('${n.name} = DateTime.tryParse(dateValue$k) == null ? null : dateValue$k;');
        } else if (kChoiceWidgets.contains(n.type)) {
          final k = ++_tmp;
          w('final dropdownValue$k = ${_as(_in(b, 'value', 'any'), 'text')};');
          w('${n.name} = ${_ddLiteral(n)}.contains(dropdownValue$k) ? dropdownValue$k : null;');
        }
      case 'set_color':
        final n = _widget(b);
        if (n == null) return;
        w('_${n.name}Color = fsColor(${_as(_in(b, 'value', 'text'), 'text')});');
      case 'list_sort_by':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w("fsListSortBy(${v.name}, ${_as(_in(b, 'key', 'text'), 'text')}, ${b.fields['order'] == 'desc'});");
      case 'list_set':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListSet(${v.name}, ${_in(b, 'index', 'num').code}, ${_in(b, 'value', 'any').code});');
      case 'for_each':
        final list = _var(b);
        final target = p.varFor(s, b.fields['item']?.toString() ?? '');
        if (list == null || list.type != 'list' || target == null) {
          _warn('"for each" blokida o\'zgaruvchi tanlanmagan');
          return;
        }
        _loopDepth++;
        final e = 'fsE$_loopDepth';
        w('for (final $e in List<dynamic>.of(${list.name})) {');
        w('  ${target.name} = ${_as(_E(e, 'any'), _varType(target.type))};');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
        _loopDepth--;
      case 'list_insert':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListInsert(${v.name}, ${_in(b, 'index', 'num').code}, ${_in(b, 'value', 'any').code});');
      case 'list_sort':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListSort(${v.name}, ${b.fields['order'] == 'desc'});');
      case 'list_reverse':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListReverse(${v.name});');
      case 'list_shuffle':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('${v.name}.shuffle();');
      case 'toggle_var':
        final v = _var(b);
        if (v == null || v.type != 'bool') return;
        w('${v.name} = !${v.name};');
      case 'set_image':
        final n = _widget(b);
        if (n == null || n.type != 'image') return;
        w('_${n.name}Text = ${_as(_in(b, 'value', 'text'), 'text')};');
      case 'timer_after':
      case 'timer_every':
        final ms = '${_as(_in(b, 'ms', 'num'), 'num')}.toInt().clamp(1, 86400000)';
        final periodic = b.type == 'timer_every';
        w(
          periodic
              ? '_timers.add(Timer.periodic(Duration(milliseconds: $ms), (_) async {'
              : '_timers.add(Timer(Duration(milliseconds: $ms), () async {',
        );
        w('  if (!mounted) return;');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('  if (mounted) setState(() {});');
        w('}));');
      case 'timer_cancel':
        w('for (final t in _timers) {');
        w('  t.cancel();');
        w('}');
        w('_timers.clear();');
      case 'confirm':
        final k = ++_tmp;
        w('final confirmTitle$k = ${_as(_in(b, 'title', 'text'), 'text')};');
        w('final confirmText$k = ${_as(_in(b, 'text', 'text'), 'text')};');
        w('if (mounted) setState(() {});');
        w('final confirmed$k = await showDialog<bool>(');
        w('  context: context,');
        w('  builder: (dialogContext) => AlertDialog.adaptive(');
        w('    title: Text(confirmTitle$k),');
        w('    content: Text(confirmText$k),');
        w('    actions: [');
        w(
          "      TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Yo\\'q')),",
        );
        w(
          "      FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Ha')),",
        );
        w('    ],');
        w('  ),');
        w(');');
        w('if (!mounted) return;');
        w('if (confirmed$k == true) {');
        _stmts(b.stacks['yes'] ?? [], out, ind + 1);
        w('} else {');
        _stmts(b.stacks['no'] ?? [], out, ind + 1);
        w('}');
      case 'open_url':
        final k = ++_tmp;
        w('final url$k = Uri.tryParse(${_as(_in(b, 'url', 'text'), 'text')}.trim());');
        w('if (url$k != null) await launchUrl(url$k, mode: LaunchMode.externalApplication);');
        w('if (!mounted) return;');
      case 'vibrate':
        w('HapticFeedback.mediumImpact();');
      case 'save_data':
        w('FsStore.set(${_as(_in(b, 'key', 'text'), 'text')}, fsStoreText(${_in(b, 'value', 'any').code}));');
      case 'remove_data':
        w('FsStore.remove(${_as(_in(b, 'key', 'text'), 'text')});');
      case 'copy_clipboard':
        w('await Clipboard.setData(ClipboardData(text: ${_as(_in(b, 'text', 'text'), 'text')}));');
        w('if (!mounted) return;');
      case 'set_enabled':
        final n = _widget(b);
        if (n == null || !kEnableWidgets.contains(n.type)) return;
        w('_${n.name}Enabled = ${_as(_in(b, 'value', 'bool'), 'bool')};');
      case 'set_title':
        w('_title = ${_as(_in(b, 'value', 'text'), 'text')};');
      case 'hide_keyboard':
        w('FocusManager.instance.primaryFocus?.unfocus();');
      case 'sb_sign_up':
      case 'sb_sign_in':
        final v = _var(b);
        if (v == null) return;
        final fn = b.type == 'sb_sign_up' ? 'fsSbSignUp' : 'fsSbSignIn';
        w('${v.name} = await $fn(${_as(_in(b, 'email', 'text'), 'text')}, ${_as(_in(b, 'password', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_sign_out':
        w('await fsSbSignOut();');
        w('if (!mounted) return;');
      case 'sb_select':
        final v = _var(b);
        if (v == null) return;
        w('${v.name} = await fsSbSelect(${_as(_in(b, 'table', 'text'), 'text')}, ${_as(_in(b, 'query', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_insert':
        w('await fsSbInsert(${_as(_in(b, 'table', 'text'), 'text')}, ${_as(_in(b, 'json', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_update':
        w('await fsSbUpdate(${_as(_in(b, 'table', 'text'), 'text')}, ${_as(_in(b, 'json', 'text'), 'text')}, ${_as(_in(b, 'filter', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_delete':
        w('await fsSbDelete(${_as(_in(b, 'table', 'text'), 'text')}, ${_as(_in(b, 'filter', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'scan_qr':
        final v = _var(b);
        if (v == null) return;
        w('final ${v.name}Scan = await fsScanQr(context);');
        w('if (!mounted) return;');
        w("${v.name} = ${v.name}Scan ?? '';");
      case 'pick_image':
        final v = _var(b);
        if (v == null) return;
        w('final ${v.name}Pick = await fsPickImage(${b.fields['source'] != 'gallery'});');
        w('if (!mounted) return;');
        w("${v.name} = ${v.name}Pick ?? '';");
      case 'http_request':
        final v = _var(b);
        if (v == null) return;
        final method = const ['GET', 'POST', 'PUT', 'DELETE'].contains(b.fields['method']) ? b.fields['method'] as String : 'GET';
        final call = "await fsHttp('$method', ${_as(_in(b, 'url', 'text'), 'text')}, ${_as(_in(b, 'body', 'text'), 'text')})";
        w('${v.name} = ${_as(_E(call, 'text'), _varType(v.type))};');
        w('if (!mounted) return;');
      case 'set_theme':
        final mode = b.fields['mode']?.toString() ?? 'toggle';
        w(mode == 'toggle' ? 'fsDarkMode.value = !fsDarkMode.value;' : 'fsDarkMode.value = ${mode == 'dark'};');
      case 'set_bg_color':
        w('_bgColor = fsColor(${_as(_in(b, 'value', 'text'), 'text')});');
      case 'bottom_sheet':
        final k = ++_tmp;
        w('final sheetTitle$k = ${_as(_in(b, 'title', 'text'), 'text')};');
        w('final sheetText$k = ${_as(_in(b, 'text', 'text'), 'text')};');
        w('if (mounted) setState(() {});');
        w('await showModalBottomSheet<void>(');
        w('  context: context,');
        w('  showDragHandle: true,');
        w('  builder: (sheetContext) => Padding(');
        w('    padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),');
        w('    child: Column(');
        w('      mainAxisSize: MainAxisSize.min,');
        w('      crossAxisAlignment: CrossAxisAlignment.stretch,');
        w('      spacing: 12,');
        w('      children: [');
        w('        Text(sheetTitle$k, style: Theme.of(sheetContext).textTheme.titleLarge),');
        w('        Text(sheetText$k),');
        w("        FilledButton(onPressed: () => Navigator.pop(sheetContext), child: const Text('OK')),");
        w('      ],');
        w('    ),');
        w('  ),');
        w(');');
        w('if (!mounted) return;');
      case 'list_remove_value':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListRemoveValue(${v.name}, ${_in(b, 'value', 'any').code});');
      case 'for_range':
        final v = _var(b);
        if (v == null || v.type != 'number') return;
        final k = ++_tmp;
        _loopDepth++;
        final i = 'fsI$_loopDepth';
        w('final rangeFrom$k = ${_as(_in(b, 'from', 'num'), 'num')}.toInt();');
        w('final rangeTo$k = ${_as(_in(b, 'to', 'num'), 'num')}.toInt();');
        w('final rangeStep$k = rangeFrom$k <= rangeTo$k ? 1 : -1;');
        w('for (var $i = rangeFrom$k; rangeStep$k > 0 ? $i <= rangeTo$k : $i >= rangeTo$k; $i += rangeStep$k) {');
        w('  ${v.name} = $i;');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
        _loopDepth--;
      case 'input_dialog':
        final v = _var(b);
        if (v == null) return;
        final k = ++_tmp;
        w('final inputTitle$k = ${_as(_in(b, 'title', 'text'), 'text')};');
        w('final inputHint$k = ${_as(_in(b, 'hint', 'text'), 'text')};');
        w('final inputController$k = TextEditingController();');
        w('if (mounted) setState(() {});');
        w('final inputResult$k = await showDialog<String>(');
        w('  context: context,');
        w('  builder: (dialogContext) => AlertDialog.adaptive(');
        w('    title: Text(inputTitle$k),');
        w('    content: TextField(');
        w('      controller: inputController$k,');
        w('      autofocus: true,');
        w('      decoration: InputDecoration(hintText: inputHint$k),');
        w('      onSubmitted: (v) => Navigator.pop(dialogContext, v),');
        w('    ),');
        w('    actions: [');
        w("      TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Bekor')),");
        w('      FilledButton(');
        w('        onPressed: () => Navigator.pop(dialogContext, inputController$k.text),');
        w("        child: const Text('OK'),");
        w('      ),');
        w('    ],');
        w('  ),');
        w(');');
        w('inputController$k.dispose();');
        w('if (!mounted) return;');
        w('${v.name} = ${_as(_E("(inputResult$k ?? '')", 'text'), _varType(v.type))};');
      case 'date_picker':
        final v = _var(b);
        if (v == null) return;
        final k = ++_tmp;
        w('if (mounted) setState(() {});');
        w('final pickedDate$k = await showDatePicker(');
        w('  context: context,');
        w('  initialDate: DateTime.now(),');
        w('  firstDate: DateTime(1900),');
        w('  lastDate: DateTime(2100),');
        w(');');
        w('if (!mounted) return;');
        w('if (pickedDate$k != null) ${v.name} = ${_as(_E('fsDate(pickedDate$k)', 'text'), _varType(v.type))};');
      case 'time_picker':
        final v = _var(b);
        if (v == null) return;
        final k = ++_tmp;
        w('if (mounted) setState(() {});');
        w('final pickedTime$k = await showTimePicker(context: context, initialTime: TimeOfDay.now());');
        w('if (!mounted) return;');
        w(
          'if (pickedTime$k != null) ${v.name} = ${_as(_E('fsTime(pickedTime$k.hour, pickedTime$k.minute)', 'text'), _varType(v.type))};',
        );
      default:
        _warn('Noma\'lum blok: ${b.type}');
    }
  }

  // ------------------------------------------------------------ widgetlar

  String _call(String name, List<String> args, int ind) {
    if (args.isEmpty) return '$name()';
    final pad = '  ' * (ind + 1);
    return '$name(\n${args.map((a) => '$pad$a,').join('\n')}\n${'  ' * ind})';
  }

  /// Ekran almashtirish (pastki navigatsiya / drawer): tab kabi, animatsiyasiz.
  String _switchScreen(List<NavItem> items, int ind, {bool closeDrawer = false}) {
    final pad = '  ' * (ind + 2);
    final cases = [
      for (var i = 0; i < items.length; i++)
        if (items[i].screen != s.id) '$pad  $i => const ${screenClass(p.screenById(items[i].screen)!)}(),',
    ].join('\n');
    return '(i) {\n'
        '${closeDrawer ? '${'  ' * (ind + 3)}Navigator.of(context).pop();\n' : ''}'
        '${'  ' * (ind + 3)}final Widget? page = switch (i) {\n'
        '$cases\n'
        '${'  ' * (ind + 4)}_ => null,\n'
        '${'  ' * (ind + 3)}};\n'
        '${'  ' * (ind + 3)}if (page == null) return;\n'
        '${'  ' * (ind + 3)}Navigator.of(context).pushReplacement(\n'
        '${'  ' * (ind + 4)}PageRouteBuilder<void>(\n'
        '${'  ' * (ind + 5)}pageBuilder: (context, a, b) => page,\n'
        '${'  ' * (ind + 5)}transitionDuration: Duration.zero,\n'
        '${'  ' * (ind + 5)}reverseTransitionDuration: Duration.zero,\n'
        '${'  ' * (ind + 4)}),\n'
        '${'  ' * (ind + 3)});\n'
        '${'  ' * (ind + 2)}}';
  }

  /// Status bar ikonkalari: true — oq, false — qora, null — tizim standarti.
  bool? get _statusLight {
    if (s.statusBar == 'light') return true;
    if (s.statusBar == 'dark') return false;
    final edge = s.edgeToEdge && s.showAppBar;
    if (s.showAppBar && !edge) return null;
    if (s.bgImage.isNotEmpty) return true;
    final c = parseHexArgb(s.bgColor);
    if (c == null) return p.dark;
    final r = ((c >> 16) & 0xFF) / 255, g = ((c >> 8) & 0xFF) / 255, b = (c & 0xFF) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.55;
  }

  String _scaffold() {
    const ind = 2;
    final args = <String>[];
    final bg = _colorLit(s.bgColor);
    final hasImage = s.bgImage.isNotEmpty;
    final edge = s.edgeToEdge && s.showAppBar;
    final light = _statusLight;
    final overlay = light == null
        ? null
        : 'SystemUiOverlayStyle.${light ? 'light' : 'dark'}.copyWith(statusBarColor: Colors.transparent)';
    if (hasImage) {
      args.add('backgroundColor: Colors.transparent');
    } else if (usesBg) {
      args.add(bg.isEmpty ? 'backgroundColor: _bgColor' : 'backgroundColor: _bgColor ?? const $bg');
    } else if (bg.isNotEmpty) {
      args.add('backgroundColor: const $bg');
    }
    if (edge) args.add('extendBodyBehindAppBar: true');
    if (s.showAppBar && p.isIos && p.drawerFor(s).isEmpty) {
      args.add('appBar: CupertinoNavigationBar(middle: Text(${usesTitle ? '_title' : _lit(s.title)})${edge ? ', backgroundColor: Colors.transparent, border: null' : ''})');
    } else if (s.showAppBar) {
      final title = 'title: Text(${usesTitle ? '_title' : _lit(s.title)})';
      args.add(
        edge || overlay != null
            ? 'appBar: AppBar(\n'
                  '${'  ' * (ind + 2)}$title,\n'
                  '${edge ? '${'  ' * (ind + 2)}backgroundColor: Colors.transparent,\n${'  ' * (ind + 2)}elevation: 0,\n${'  ' * (ind + 2)}scrolledUnderElevation: 0,\n' : ''}'
                  '${overlay != null ? '${'  ' * (ind + 2)}systemOverlayStyle: $overlay,\n' : ''}'
                  '${'  ' * (ind + 1)})'
            : 'appBar: AppBar($title)',
      );
    }
    final drawer = p.drawerFor(s);
    if (drawer.isNotEmpty) {
      final pad = '  ' * (ind + 3);
      final title = p.drawerTitle.isEmpty ? p.name : p.drawerTitle;
      final items = drawer
          .map((i) {
            final ic = _iconLit(i.icon).isEmpty ? 'Icons.circle' : _iconLit(i.icon);
            return '${pad}NavigationDrawerDestination(icon: const Icon($ic), label: Text(${dartStr(i.label)})),';
          })
          .join('\n');
      args.add(
        'drawer: NavigationDrawer(\n'
        '${'  ' * (ind + 2)}selectedIndex: ${drawer.indexWhere((i) => i.screen == s.id).clamp(0, drawer.length - 1)},\n'
        '${'  ' * (ind + 2)}onDestinationSelected: ${_switchScreen(drawer, ind, closeDrawer: true)},\n'
        '${'  ' * (ind + 2)}children: [\n'
        '${pad}Padding(\n'
        '$pad  padding: const EdgeInsets.fromLTRB(28, 20, 16, 12),\n'
        '$pad  child: Text(${dartStr(title)}, style: Theme.of(context).textTheme.titleLarge),\n'
        '$pad),\n'
        '$items\n'
        '${'  ' * (ind + 2)}],\n'
        '${'  ' * (ind + 1)})',
      );
    }
    final root = _w(s.root, null, ind + 3);
    final body = s.scrollable
        ? 'SafeArea(\n${'  ' * (ind + 2)}child: SingleChildScrollView(\n${'  ' * (ind + 3)}child: $root,\n${'  ' * (ind + 2)}),\n${'  ' * (ind + 1)})'
        : 'SafeArea(\n${'  ' * (ind + 2)}child: ${_w(s.root, null, ind + 2)},\n${'  ' * (ind + 1)})';
    args.add('body: $body');
    final fabIcon = _iconLit(s.fabIcon);
    if (fabIcon.isNotEmpty) {
      final on = (s.events[screenFabEvent]?.isNotEmpty ?? false) ? '_onFab' : '() {}';
      args.add(
        s.fabLabel.isEmpty
            ? 'floatingActionButton: FloatingActionButton(onPressed: $on, child: const Icon($fabIcon))'
            : 'floatingActionButton: FloatingActionButton.extended(onPressed: $on, icon: const Icon($fabIcon), label: Text(${dartStr(s.fabLabel)}))',
      );
    }
    final nav = p.navFor(s);
    if (nav.isNotEmpty) {
      final idx = nav.indexWhere((i) => i.screen == s.id);
      final pad = '  ' * (ind + 2);
      final dest = nav
          .map((i) {
            final ic = _iconLit(i.icon).isEmpty ? 'Icons.circle' : _iconLit(i.icon);
            return '${pad}NavigationDestination(icon: const Icon($ic), label: ${dartStr(i.label)}),';
          })
          .join('\n');
      if (p.isIos) {
        final items = nav
            .map((i) => '${pad}BottomNavigationBarItem(icon: Icon(${_iconLit(i.icon).isEmpty ? 'Icons.circle' : _iconLit(i.icon)}), label: ${dartStr(i.label)}),')
            .join('\n');
        args.add(
          'bottomNavigationBar: CupertinoTabBar(\n'
          '${'  ' * (ind + 2)}currentIndex: ${idx < 0 ? 0 : idx},\n'
          '${'  ' * (ind + 2)}onTap: ${_switchScreen(nav, ind)},\n'
          '${'  ' * (ind + 2)}items: const [\n'
          '${items.replaceAll('Icon(', 'Icon(')}\n'
          '${'  ' * (ind + 2)}],\n'
          '${'  ' * (ind + 1)})',
        );
      } else {
      args.add(
        'bottomNavigationBar: NavigationBar(\n'
        '${'  ' * (ind + 2)}selectedIndex: ${idx < 0 ? 0 : idx},\n'
        '${'  ' * (ind + 2)}onDestinationSelected: ${_switchScreen(nav, ind)},\n'
        '${'  ' * (ind + 2)}destinations: const [\n'
        '${dest.replaceAll('const Icon', 'Icon')}\n'
        '${'  ' * (ind + 2)}],\n'
        '${'  ' * (ind + 1)})',
      );
      }
    }
    var out = _call('Scaffold', args, ind);
    if (overlay != null && !s.showAppBar) {
      out = _call('AnnotatedRegion<SystemUiOverlayStyle>', ['value: $overlay', 'child: ${_shift(out)}'], ind);
    }
    if (hasImage) {
      final dim = s.bgDim.clamp(0, 90);
      final filter = dim > 0
          ? ',\n${'  ' * (ind + 4)}colorFilter: ColorFilter.mode(Colors.black.withValues(alpha: ${numLit(dim / 100)}), BlendMode.darken)'
          : '';
      out = _call('DecoratedBox', [
        'decoration: BoxDecoration(\n'
            '${'  ' * (ind + 2)}${bg.isEmpty ? 'color: Theme.of(context).scaffoldBackgroundColor' : 'color: const $bg'},\n'
            '${'  ' * (ind + 2)}image: DecorationImage(\n'
            '${'  ' * (ind + 3)}image: fsImageProvider(${dartStr(s.bgImage)}),\n'
            '${'  ' * (ind + 3)}fit: BoxFit.cover$filter,\n'
            '${'  ' * (ind + 2)}),\n'
            '${'  ' * (ind + 1)})',
        'child: ${_shift(out)}',
      ], ind);
    }
    return out;
  }

  late final Map<String, Map<String, String>> _tr = p.localized ? p.translations : const {};

  /// A text that has translations: goes through fsTr in the app.
  bool _translated(String t) => _tr.containsKey(t) && t.isNotEmpty;

  /// A string literal, translated when the project has a translation for it.
  String _lit(String t) => _translated(t) ? 'fsTr(${dartStr(t)})' : dartStr(t);

  String _template(String t) {
    if (_translated(t) && !(_inItem && RegExp(r'\{(item|index)').hasMatch(t))) {
      final names = {
        for (final m in RegExp(r'\{([a-zA-Z][a-zA-Z0-9_]*)\}').allMatches(t))
          if (p.varFor(s, m[1]!) != null) m[1]!,
      };
      if (names.isEmpty) return 'fsTr(${dartStr(t)})';
      return "fsTpl(fsTr(${dartStr(t)}), {${names.map((n) => "'$n': $n").join(', ')}})";
    }
    final re = RegExp(_inItem ? r'\{(item(?:\.[A-Za-z0-9_.]+)?|[a-zA-Z][a-zA-Z0-9_]*)\}' : r'\{([a-zA-Z][a-zA-Z0-9_]*)\}');
    // Matn butunlay bitta o'zgaruvchi bo'lsa — interpolatsiyasiz.
    final whole = RegExp(r'^\{([a-zA-Z][a-zA-Z0-9_]*)\}$').firstMatch(t);
    if (whole != null && p.varFor(s, whole[1]!) != null) {
      return p.varFor(s, whole[1]!)!.type == 'list' ? "'\${${whole[1]}.length}'" : 'fsStr(${whole[1]})';
    }
    if (_inItem) {
      final it = RegExp(r'^\{(item(?:\.[A-Za-z0-9_.]+)?|index)\}$').firstMatch(t);
      if (it != null) {
        final k = it[1]!;
        return k == 'index' ? "'\${index + 1}'" : k == 'item' ? 'fsStr(item)' : "fsStr(fsJsonGet(item, '${k.substring(5)}'))";
      }
    }
    final sb = StringBuffer("'");
    var last = 0;
    for (final m in re.allMatches(t)) {
      sb.write(_esc(t.substring(last, m.start)));
      final name = m[1]!;
      if (_inItem && (name == 'index' || name == 'item')) {
        sb.write(name == 'index' ? '\${index + 1}' : '\${fsStr(item)}');
      } else if (_inItem && name.startsWith('item.')) {
        sb.write("\${fsStr(fsJsonGet(item, '${name.substring(5)}'))}");
      } else if (p.varFor(s, name) != null) {
        sb.write(p.varFor(s, name)!.type == 'list' ? '\${$name.length}' : '\${fsStr($name)}');
      } else {
        sb.write(_esc(m[0]!));
      }
      last = m.end;
    }
    sb.write(_esc(t.substring(last)));
    sb.write("'");
    return sb.toString();
  }

  String _textOf(WidgetNode n) {
    final tpl = _template(n.props['text']?.toString() ?? '');
    return textOverride.contains(n.id) ? '_${n.name}Text ?? $tpl' : tpl;
  }

  String? _n(WidgetNode n, String k) {
    final v = numProp(n.props, k);
    return v == null ? null : numLit(v);
  }

  String _w(WidgetNode n, WidgetNode? parent, int ind) {
    if (hasResponsive(n)) {
      // One variant per breakpoint, picked by the screen width at run time.
      final pad = '  ' * (ind + 2);
      final phone = _wFixed(atWidth(n, 0), parent, ind + 2);
      final tablet = n.props['@tablet'] is Map ? _wFixed(atWidth(n, 600), parent, ind + 2) : null;
      final desktop = n.props['@desktop'] is Map ? _wFixed(atWidth(n, 1024), parent, ind + 2) : null;
      final pick = [
        if (desktop != null) 'fsW >= 1024\n$pad    ? $desktop\n$pad    :',
        if (tablet != null) 'fsW >= 600\n$pad    ? $tablet\n$pad    :',
        phone,
      ].join(' ');
      return 'Builder(\n'
          '${'  ' * (ind + 1)}builder: (context) {\n'
          '${pad}final fsW = MediaQuery.sizeOf(context).width;\n'
          '${pad}return $pick;\n'
          '${'  ' * (ind + 1)}},\n'
          '${'  ' * ind})';
    }
    return _wFixed(n, parent, ind);
  }

  String _wFixed(WidgetNode n, WidgetNode? parent, int ind) {
    final spec = specOf(n.type);
    var code = _core(n, ind);

    final st = n.id == s.root.id && !s.isComponent ? null : FsStyle.of(n);
    final fillRow = st != null && st.fill && parent?.type == 'row';
    if (st != null) {
      if (n.type == 'listtile' && st.hasDecoration) {
        code = _call('Material', ['type: MaterialType.transparency', 'child: ${_shift(code)}'], ind);
      }
      code = _style(st, code, ind);
      if (st.anim.isNotEmpty) {
        code = _call('FsAnimIn', [
          'kind: ${dartStr(st.anim)}',
          'ms: ${st.animMs}',
          if (st.animDelay > 0) 'delay: ${st.animDelay}',
          'child: ${_shift(code)}',
        ], ind);
      }
      if (st.fill && !fillRow && !underIntrinsic(s, n)) code = _call('FsFill', ['child: ${_shift(code)}'], ind);
    }
    final fillCol = st != null && st.fillH && parent?.type == 'column' && expandedAllowed(s, parent);
    if (st != null && st.fillH && !fillCol && parent?.type != 'row' && !underIntrinsic(s, n)) {
      code = _call('FsFillH', ['child: ${_shift(code)}'], ind);
    }

    if (spec.props.any((p) => p.key == 'visible')) {
      if (visibleOverride.contains(n.id)) {
        code = _call('Visibility', ['visible: _${n.name}Visible', 'child: ${_shift(code)}'], ind);
      } else if (n.props['visible'] == false) {
        code = _call('Visibility', ['visible: false', 'child: ${_shift(code)}'], ind);
      }
    }
    final hide = hiddenOn(n);
    if (hide.isNotEmpty) {
      final conds = [
        if (hide.contains('mobile')) 'w < 600',
        if (hide.contains('tablet')) '(w >= 600 && w < 1024)',
        if (hide.contains('desktop')) 'w >= 1024',
      ].join(' || ');
      final pad1 = '  ' * (ind + 1);
      code = 'Builder(\n${pad1}builder: (context) {\n$pad1  final w = MediaQuery.sizeOf(context).width;\n'
          '$pad1  return $conds ? const SizedBox.shrink() : ${_shift(_shift(code))};\n$pad1},\n${'  ' * ind})';
    }
    final link = p.screenById(n.props['stLink']?.toString() ?? '');
    if (link != null && !link.isComponent) {
      final go = p.transition == 'material'
          ? 'Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ${screenClass(link)}()))'
          : "Navigator.of(context).push(fsRoute(const ${screenClass(link)}(), '${p.transition}'))";
      code = _call('GestureDetector', ['onTap: () => $go', 'child: ${_shift(code)}'], ind);
    }
    if (n.type != 'listtile' && spec.events.any((e) => e.key == 'tap') && _hasEvent(n, 'tap')) {
      code = _call('GestureDetector', ['onTap: ${_handler(n, 'tap')}', 'child: ${_shift(code)}'], ind);
    }
    if (n.type == 'expanded' && expandedAllowed(s, parent)) {
      final flex = (numProp(n.props, 'flex') ?? 1).toInt().clamp(1, 99);
      code = _call('Expanded', [if (flex != 1) 'flex: $flex', 'child: ${_shift(code)}'], ind);
    } else if (fillRow || fillCol) {
      code = _call('Expanded', ['child: ${_shift(code)}'], ind);
    } else if (flexibleInRow(n, parent)) {
      code = _call('Flexible', ['child: ${_shift(code)}'], ind);
    }
    return code;
  }

  /// O'raladigan (allaqachon generatsiya qilingan) kodni bir pog'ona ichkariga suradi.
  String _shift(String code) => code.replaceAll('\n', '\n  ');

  /// `EdgeInsets` literali (eng qisqa shakl).
  String _insets(double t, double r, double b, double l) {
    if (t == r && r == b && b == l) return 'EdgeInsets.all(${numLit(t)})';
    if (t == b && l == r) {
      return 'EdgeInsets.symmetric(${[if (l > 0) 'horizontal: ${numLit(l)}', if (t > 0) 'vertical: ${numLit(t)}'].join(', ')})';
    }
    return 'EdgeInsets.fromLTRB(${numLit(l)}, ${numLit(t)}, ${numLit(r)}, ${numLit(b)})';
  }

  String _radiusLit(FsStyle st) {
    if (st.uniformRadius) return 'BorderRadius.all(Radius.circular(${numLit(st.radTL)}))';
    final parts = <String>[
      if (st.radTL > 0) 'topLeft: Radius.circular(${numLit(st.radTL)})',
      if (st.radTR > 0) 'topRight: Radius.circular(${numLit(st.radTR)})',
      if (st.radBR > 0) 'bottomRight: Radius.circular(${numLit(st.radBR)})',
      if (st.radBL > 0) 'bottomLeft: Radius.circular(${numLit(st.radBL)})',
    ];
    return 'BorderRadius.only(${parts.join(', ')})';
  }

  /// Figma uslubidagi umumiy bezak -> Container / Opacity.
  String _style(FsStyle st, String code, int ind) {
    if (st.needsContainer) {
      final args = <String>[];
      if (st.width != null) args.add('width: ${numLit(st.width!)}');
      if (st.height != null) args.add('height: ${numLit(st.height!)}');
      if (st.align != null) args.add('alignment: Alignment.${st.align}');
      if (st.hasPadding) args.add('padding: const ${_insets(st.padT, st.padR, st.padB, st.padL)}');
      if (st.hasMargin) args.add('margin: const ${_insets(st.marT, st.marR, st.marB, st.marL)}');
      if (st.hasDecoration) {
        final deco = <String>[];
        final bg = st.bg;
        final bg2 = st.bg2;
        if (bg != null && bg2 == null) deco.add('color: ${_colorLit('#${bg.toRadixString(16).padLeft(8, '0')}')}');
        if (bg != null && bg2 != null) {
          final ends = gradientEnds(st.gradient);
          deco.add(
            'gradient: LinearGradient(begin: Alignment.${ends.$1}, end: Alignment.${ends.$2}, '
            'colors: [${_colorLit('#${bg.toRadixString(16).padLeft(8, '0')}')}, '
            '${_colorLit('#${bg2.toRadixString(16).padLeft(8, '0')}')}])',
          );
        }
        if (st.hasRadius) deco.add('borderRadius: ${_radiusLit(st)}');
        if (st.borderW > 0) {
          deco.add(
            'border: Border.fromBorderSide(BorderSide(color: ${_colorLit('#${st.borderColor.toRadixString(16).padLeft(8, '0')}')}, width: ${numLit(st.borderW)}))',
          );
        }
        final sh = st.shadow;
        if (sh != null) {
          deco.add(
            'boxShadow: [BoxShadow(color: ${_colorLit('#${sh.$3.toRadixString(16).padLeft(8, '0')}')}, blurRadius: ${numLit(sh.$1)}, offset: Offset(0, ${numLit(sh.$2)}))]',
          );
        }
        args.add('decoration: const BoxDecoration(${deco.join(', ')})');
        if (st.hasRadius) args.add('clipBehavior: Clip.antiAlias');
      }
      args.add('child: ${_shift(code)}');
      code = _call('Container', args, ind);
    }
    if (st.blur > 0) {
      code = _call('ClipRRect', [
        'borderRadius: ${st.hasRadius ? _radiusLit(st) : 'BorderRadius.zero'}',
        'child: ${_shift(_call('BackdropFilter', ['filter: ImageFilter.blur(sigmaX: ${numLit(st.blur)}, sigmaY: ${numLit(st.blur)})', 'child: ${_shift(code)}'], ind))}',
      ], ind);
    }
    if (st.opacity < 100) code = _call('Opacity', ['opacity: ${numLit(st.opacity / 100)}', 'child: ${_shift(code)}'], ind);
    return code;
  }

  String _iconLit(dynamic name) => name is String && kIconSet.contains(name) ? 'Icons.$name' : '';

  /// Nofaol bo'lishi mumkin bo'lgan widget uchun hodisa ifodasi.
  String _onPress(WidgetNode n, String event) {
    final h = _hasEvent(n, event) ? _handler(n, event) : '() {}';
    return enabledOverride.contains(n.id) ? '_${n.name}Enabled ? $h : null' : h;
  }

  String _kids(WidgetNode n, int inner) {
    final cpad = '  ' * (inner + 2);
    final kids = n.children.map((c) => '$cpad${_w(c, n, inner + 2)},').join('\n');
    return n.children.isEmpty ? 'children: const []' : 'children: [\n$kids\n${'  ' * (inner + 1)}]';
  }

  String? _single(WidgetNode n, int ind) => n.children.isEmpty ? null : _w(n.children.first, n, ind);

  String _core(WidgetNode n, int ind) {
    final p = withTextStyle(n);
    final lit = _colorLit(p['color']);
    // setColor bloki ishlatilgan bo'lsa rang o'zgaruvchidan keladi — `const` bo'lmaydi.
    final dyn = colorOverride.contains(n.id);
    final color = dyn ? (lit.isEmpty ? '_${n.name}Color' : '(_${n.name}Color ?? $lit)') : lit;
    final k = dyn ? '' : 'const ';
    final pad1 = '  ' * (ind + 1);
    switch (n.type) {
      case 'column':
      case 'row':
        final args = <String>[];
        final main = p['mainAxis']?.toString() ?? 'start';
        if (main != 'start') args.add('mainAxisAlignment: MainAxisAlignment.$main');
        final cross = p['crossAxis']?.toString() ?? 'center';
        if (cross != 'center') args.add('crossAxisAlignment: CrossAxisAlignment.$cross');
        final spacing = numProp(p, 'spacing') ?? 0;
        if (spacing > 0) args.add('spacing: ${numLit(spacing)}');
        final padding = numProp(p, 'padding') ?? 0;
        final rowStretch = n.type == 'row' && cross == 'stretch';
        // Ichki chuqurlik: Padding / IntrinsicHeight qo'shilsa indentatsiya ortadi.
        var inner = ind + (padding > 0 ? 1 : 0) + (rowStretch ? 1 : 0);
        final cpad = '  ' * (inner + 2);
        final kids = n.children.map((c) => '$cpad${_w(c, n, inner + 2)},').join('\n');
        args.add(n.children.isEmpty ? 'children: const []' : 'children: [\n$kids\n${'  ' * (inner + 1)}]');
        var code = _call(n.type == 'column' ? 'Column' : 'Row', args, inner);
        if (rowStretch) {
          inner--;
          code = _call('IntrinsicHeight', ['child: $code'], inner);
        }
        if (padding > 0) {
          code = _call('Padding', ['padding: const EdgeInsets.all(${numLit(padding)})', 'child: $code'], ind);
        }
        return code;

      case 'container':
        final args = <String>[];
        if (_n(n, 'width') != null) args.add('width: ${_n(n, 'width')}');
        if (_n(n, 'height') != null) args.add('height: ${_n(n, 'height')}');
        final pad = numProp(p, 'padding') ?? 0;
        if (pad > 0) args.add('padding: const EdgeInsets.all(${numLit(pad)})');
        final margin = numProp(p, 'margin') ?? 0;
        if (margin > 0) args.add('margin: const EdgeInsets.all(${numLit(margin)})');
        final al = p['alignment']?.toString() ?? 'none';
        if (al != 'none') args.add('alignment: Alignment.$al');
        final r = numProp(p, 'radius') ?? 0;
        final circle = p['shape'] == 'circle';
        final deco = <String>[
          if (color.isNotEmpty) 'color: $color',
          if (circle) 'shape: BoxShape.circle',
          if (!circle && r > 0) 'borderRadius: BorderRadius.all(Radius.circular(${numLit(r)}))',
        ];
        if (deco.isNotEmpty) args.add('decoration: ${k}BoxDecoration(${deco.join(', ')})');
        final ch = _single(n, ind + 1);
        if (ch != null) args.add('child: $ch');
        // Only a size (e.g. a styled shape on a free canvas) — SizedBox is the idiomatic widget.
        if (args.every((a) => a.startsWith('width:') || a.startsWith('height:') || a.startsWith('child:'))) {
          return _call('SizedBox', args, ind);
        }
        return _call('Container', args, ind);

      case 'card':
        final args = <String>[];
        final styledBg = p['stBg'] is String && (p['stBg'] as String).isNotEmpty;
        args.add('elevation: ${styledBg ? '0' : _n(n, 'elevation') ?? '1'}');
        if (styledBg) {
          args.add('color: Colors.transparent');
          args.add('margin: EdgeInsets.zero');
        } else if (color.isNotEmpty) {
          args.add('color: $color');
        }
        final cr = _n(n, 'radius');
        if (cr != null) {
          args.add('shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular($cr)))');
        }
        final pad = numLit(numProp(p, 'padding') ?? 0);
        final ch = _single(n, ind + 2);
        args.add(
          ch == null
              ? 'child: const Padding(padding: EdgeInsets.all($pad))'
              : 'child: ${_call('Padding', ['padding: const EdgeInsets.all($pad)', 'child: $ch'], ind + 1)}',
        );
        return _call('Card', args, ind);

      case 'expanded':
        return _single(n, ind + 1) ?? 'const SizedBox.shrink()';

      case 'spacer':
        final args = <String>[
          if (_n(n, 'width') != null) 'width: ${_n(n, 'width')}',
          if (_n(n, 'height') != null) 'height: ${_n(n, 'height')}',
        ];
        return 'const SizedBox(${args.join(', ')})';

      case 'divider':
        final args = <String>[
          'thickness: ${_n(n, 'thickness') ?? '1'}',
          if (color.isNotEmpty) 'color: $color',
        ];
        return 'const Divider(${args.join(', ')})';

      case 'text':
        final args = <String>[_textOf(n)];
        final align = p['align']?.toString() ?? 'start';
        if (align != 'start') args.add('textAlign: TextAlign.$align');
        final maxLines = numProp(p, 'maxLines')?.toInt();
        if (maxLines != null && maxLines > 0) {
          args.add('maxLines: $maxLines');
          args.add('overflow: TextOverflow.ellipsis');
        }
        final weight = fontWeightOf(p);
        final deco = p['decoration']?.toString() ?? 'none';
        final style = <String>[
          'fontSize: ${_n(n, 'fontSize') ?? '16'}',
          if (color.isNotEmpty) 'color: $color',
          if (weight != 'w400') 'fontWeight: FontWeight.$weight',
          if (p['italic'] == true) 'fontStyle: FontStyle.italic',
          if (deco == 'underline' || deco == 'lineThrough') 'decoration: TextDecoration.$deco',
          if (_n(n, 'letterSpacing') != null) 'letterSpacing: ${_n(n, 'letterSpacing')}',
          if (_n(n, 'lineHeight') != null) 'height: ${_n(n, 'lineHeight')}',
        ];
        args.add('style: ${k}TextStyle(${style.join(', ')})');
        return _call('Text', args, ind);

      case 'button':
        final style = p['style']?.toString() ?? 'filled';
        final cls = switch (style) {
          'elevated' => 'ElevatedButton',
          'outlined' => 'OutlinedButton',
          'text' => 'TextButton',
          _ => 'FilledButton',
        };
        final solid = style == 'filled' || style == 'elevated';
        final args = <String>['onPressed: ${_onPress(n, 'pressed')}'];
        final textColor = _colorLit(p['textColor']);
        final fg = textColor.isNotEmpty ? textColor : (color.isEmpty ? '' : (solid ? 'Colors.white' : color));
        final r = _n(n, 'radius');
        final h = _n(n, 'height');
        final fs = _n(n, 'fontSize');
        final so = <String>[
          if (solid && color.isNotEmpty) 'backgroundColor: $color',
          if (fg.isNotEmpty) 'foregroundColor: $fg',
          if (r != null) 'shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular($r)))',
          if (r != null) 'padding: const EdgeInsets.symmetric(horizontal: 8)',
          if (h != null) 'minimumSize: const Size(64, $h)',
          if (fs != null) 'textStyle: const TextStyle(fontSize: $fs)',
          if (style == 'outlined' && color.isNotEmpty)
            dyn && lit.isEmpty
                ? 'side: _${n.name}Color == null ? null : BorderSide(color: _${n.name}Color!)'
                : 'side: BorderSide(color: $color)',
        ];
        if (this.p.isIos) {
          final icon0 = _iconLit(p['icon']);
          final ts = [if (fg.isNotEmpty) 'color: $fg', if (fs != null) 'fontSize: $fs'];
          final label = 'Text(${_textOf(n)}, maxLines: 1, softWrap: false${ts.isEmpty ? '' : ', style: TextStyle(${ts.join(', ')})'})';
          final child = icon0.isEmpty
              ? label
              : 'Row(mainAxisSize: MainAxisSize.min, children: [Icon($icon0, size: 20${fg.isEmpty ? '' : ', color: $fg'}), const SizedBox(width: 6), $label])';
          final rad = r == null ? <String>[] : ['borderRadius: const BorderRadius.all(Radius.circular($r))'];
          final b = solid
              ? (color.isEmpty
                    ? _call('CupertinoButton.filled', ['onPressed: ${_onPress(n, 'pressed')}', ...rad, 'child: $child'], ind)
                    : _call('CupertinoButton', ['onPressed: ${_onPress(n, 'pressed')}', 'color: $color', ...rad, 'child: $child'], ind))
              : _call(style == 'outlined' ? 'CupertinoButton.tinted' : 'CupertinoButton', ['onPressed: ${_onPress(n, 'pressed')}', ...rad, 'child: $child'], ind);
          return h == null ? b : _call('SizedBox', ['height: $h', 'child: $b'], ind);
        }
        if (so.isNotEmpty) args.add('style: $cls.styleFrom(${so.join(', ')})');
        final icon = _iconLit(p['icon']);
        if (icon.isNotEmpty) {
          args.add('icon: const Icon($icon)');
          args.add('label: Text(${_textOf(n)}, maxLines: 1, softWrap: false)');
          return _call('$cls.icon', args, ind);
        }
        args.add('child: Text(${_textOf(n)}, maxLines: 1, softWrap: false)');
        return _call(cls, args, ind);

      case 'textfield':
        final label = p['label']?.toString() ?? '';
        final hint = p['hint']?.toString() ?? '';
        final kb = p['keyboard']?.toString() ?? 'text';
        final obscure = p['obscure'] == true;
        final lines = obscure ? 1 : (numProp(p, 'lines')?.toInt() ?? 1).clamp(1, 20);
        final maxLength = numProp(p, 'maxLength')?.toInt();
        if (this.p.isIos) {
          final variant0 = p['variant']?.toString() ?? 'outlined';
          final ph = hint.isNotEmpty ? hint : label;
          final common = <String>[
            'controller: ${n.name}',
            if (enabledOverride.contains(n.id)) 'enabled: _${n.name}Enabled',
            if (ph.isNotEmpty) 'placeholder: ${_lit(ph)}',
            if (_hasEvent(n, 'changed')) 'onChanged: (_) => ${_handler(n, 'changed')}()',
            if (_hasEvent(n, 'submitted')) 'onSubmitted: (_) => ${_handler(n, 'submitted')}()',
          ];
          if (variant0 == 'search') return _call('CupertinoSearchTextField', common, ind);
          final validated = usesForm && (p['validate'] ?? 'none') != 'none';
          final fill0 = _colorLit(p['fillColor']);
          final pre = _iconLit(p['prefixIcon']);
          final field = _call('CupertinoTextField', [
            ...common,
            if (obscure) 'obscureText: true',
            if (lines > 1) 'maxLines: $lines',
            if (lines > 1) 'minLines: $lines',
            if (lines > 1) 'keyboardType: TextInputType.multiline' else if (kb != 'text') 'keyboardType: TextInputType.${kb == 'email' ? 'emailAddress' : kb}',
            if (maxLength != null && maxLength > 0) 'maxLength: $maxLength',
            'padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12)',
            if (pre.isNotEmpty) 'prefix: const Padding(padding: EdgeInsets.only(left: 10), child: Icon($pre, size: 20, color: CupertinoColors.systemGrey))',
            'decoration: BoxDecoration(color: ${fill0.isEmpty ? 'CupertinoColors.tertiarySystemFill' : fill0}, borderRadius: const BorderRadius.all(Radius.circular(${numLit(numProp(p, 'radius') ?? 10)})))',
          ], ind + 2);
          final showLabel = label.isNotEmpty && hint.isNotEmpty;
          if (!showLabel && !validated) return field;
          final pad = '  ' * (ind + 2);
          return _call('Column', [
            'crossAxisAlignment: CrossAxisAlignment.start',
            'mainAxisSize: MainAxisSize.min',
            'children: [\n'
                '${showLabel ? "${pad}Padding(padding: const EdgeInsets.only(left: 4, bottom: 6), child: Text(${_lit(label)}, style: const TextStyle(fontSize: 13, color: CupertinoColors.systemGrey))),\n" : ''}'
                '$pad$field,\n'
                '${validated ? "${pad}if (_fsErrors[${dartStr(n.name)}] != null) Padding(padding: const EdgeInsets.only(left: 4, top: 4), child: Text(_fsErrors[${dartStr(n.name)}]!, style: const TextStyle(fontSize: 12, color: CupertinoColors.systemRed))),\n" : ''}'
                '${'  ' * (ind + 1)}]',
          ], ind);
        }
        final args = <String>['controller: ${n.name}'];
        if (enabledOverride.contains(n.id)) args.add('enabled: _${n.name}Enabled');
        if (obscure) args.add('obscureText: true');
        if (lines > 1) {
          args.add('maxLines: $lines');
          args.add('minLines: $lines');
          args.add('keyboardType: TextInputType.multiline');
        } else if (kb != 'text') {
          args.add('keyboardType: TextInputType.${kb == 'email' ? 'emailAddress' : kb}');
        }
        if (maxLength != null && maxLength > 0) args.add('maxLength: $maxLength');
        final variant = p['variant']?.toString() ?? 'outlined';
        final r = numLit(numProp(p, 'radius') ?? 4);
        final fill = _colorLit(p['fillColor']);
        final prefix = _iconLit(p['prefixIcon']);
        if (variant == 'search') {
          final sHint = hint.isNotEmpty ? hint : label;
          return _call('SearchBar', [
            'controller: ${n.name}',
            if (enabledOverride.contains(n.id)) 'enabled: _${n.name}Enabled',
            if (sHint.isNotEmpty) 'hintText: ${dartStr(sHint)}',
            'leading: const Icon(${prefix.isEmpty ? 'Icons.search' : prefix})',
            'elevation: const WidgetStatePropertyAll(0)',
            if (fill.isNotEmpty) 'backgroundColor: const WidgetStatePropertyAll($fill)',
            if (_hasEvent(n, 'changed')) 'onChanged: (_) => ${_handler(n, 'changed')}()',
            if (_hasEvent(n, 'submitted')) 'onSubmitted: (_) => ${_handler(n, 'submitted')}()',
          ], ind);
        }
        final deco = <String>[
          if (label.isNotEmpty) 'labelText: ${_lit(label)}',
          if (hint.isNotEmpty) 'hintText: ${_lit(hint)}',
          if (prefix.isNotEmpty) 'prefixIcon: Icon($prefix)',
          if (variant == 'filled' || fill.isNotEmpty) 'filled: true',
          if (fill.isNotEmpty) 'fillColor: $fill',
          switch (variant) {
            'underline' => 'border: UnderlineInputBorder()',
            'filled' => 'border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular($r)), borderSide: BorderSide.none)',
            _ => 'border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular($r)))',
          },
        ];
        if ((usesForm && (p['validate'] ?? 'none') != 'none') || _translated(label) || _translated(hint)) {
          final err = usesForm && (p['validate'] ?? 'none') != 'none' ? ["errorText: _fsErrors[${dartStr(n.name)}]"] : <String>[];
          args.add('decoration: InputDecoration(${[...deco, ...err].join(', ')})');
        } else {
          args.add('decoration: const InputDecoration(${deco.join(', ')})');
        }
        final clearErr = usesForm && (p['validate'] ?? 'none') != 'none';
        if (clearErr) {
          // Typing clears the field's form error.
          final key = dartStr(n.name);
          args.add(
            'onChanged: (_) {\n'
            '${'  ' * (ind + 2)}if (_fsErrors[$key] != null) setState(() => _fsErrors[$key] = null);\n'
            '${_hasEvent(n, 'changed') ? '${'  ' * (ind + 2)}${_handler(n, 'changed')}();\n' : ''}'
            '${'  ' * (ind + 1)}}',
          );
        } else if (_hasEvent(n, 'changed')) {
          args.add('onChanged: (_) => ${_handler(n, 'changed')}()');
        }
        if (_hasEvent(n, 'submitted')) args.add('onSubmitted: (_) => ${_handler(n, 'submitted')}()');
        return _call('TextField', args, ind);

      case 'image':
        final url = p['url']?.toString() ?? '';
        final w = _n(n, 'width');
        final h = _n(n, 'height');
        final broken =
            'Container(${[if (w != null) 'width: $w', 'height: ${h ?? '120'}', 'color: Colors.grey.withValues(alpha: 0.2)', 'alignment: Alignment.center', "child: const Icon(Icons.broken_image_outlined, color: Colors.grey)"].join(', ')})';
        // setImageUrl bloki yoki {o'zgaruvchi} — manzil dasturda aniqlanadi.
        final dynamicUrl = textOverride.contains(n.id) || RegExp(r'\{[a-zA-Z]').hasMatch(url);
        final urlExpr = textOverride.contains(n.id) ? '_${n.name}Text ?? ${_template(url)}' : _template(url);
        String img;
        if (url.isEmpty && !dynamicUrl) {
          img = broken;
        } else {
          img = _call(url.startsWith('asset:') || dynamicUrl ? 'Image' : 'Image.network', [
            url.startsWith('asset:') || dynamicUrl ? 'image: fsImageProvider($urlExpr)' : urlExpr,
            if (w != null) 'width: $w',
            if (h != null) 'height: $h',
            'fit: BoxFit.${p['fit'] ?? 'cover'}',
            'errorBuilder: (context, error, stackTrace) => $broken',
          ], ind + 1);
        }
        final r = numProp(p, 'radius') ?? 0;
        return _call('ClipRRect', ['borderRadius: BorderRadius.circular(${numLit(r)})', 'child: $img'], ind);

      case 'icon':
        final name = kIconSet.contains(p['icon']) ? p['icon'] : 'star';
        final args = <String>[
          'Icons.$name',
          'size: ${_n(n, 'size') ?? '24'}',
          if (color.isNotEmpty) 'color: $color',
        ];
        return '${k}Icon(${args.join(', ')})';

      case 'switch':
      case 'checkbox':
        final setter = '_set${pascal(n.name)}';
        final en = enabledOverride.contains(n.id) ? '_${n.name}Enabled' : null;
        final onSwitch = en == null ? setter : '$en ? $setter : null';
        final onCheck = en == null ? '(v) => $setter(v ?? false)' : '$en ? (v) => $setter(v ?? false) : null';
        final ctl = n.type == 'switch'
            ? 'Switch.adaptive(value: ${n.name}, onChanged: $onSwitch)'
            : 'Checkbox.adaptive(value: ${n.name}, onChanged: $onCheck)';
        return _call('GestureDetector', [
          en == null ? 'onTap: () => $setter(!${n.name})' : 'onTap: $en ? () => $setter(!${n.name}) : null',
          'child: Row(\n$pad1  mainAxisSize: MainAxisSize.min,\n$pad1  children: [\n'
              '$pad1    $ctl,\n'
              '$pad1    const SizedBox(width: 8),\n'
              '$pad1    Text(${dartStr(p['label']?.toString() ?? '')}),\n'
              '$pad1  ],\n$pad1)',
        ], ind);

      case 'progress':
        final initial = initialWidgetValue(n) as num?;
        final stateful = progressState.contains(n.id);
        final value = stateful
            ? 'value: _${n.name}Value == null ? null : _${n.name}Value! / 100'
            : (initial == null ? '' : 'value: ${numLit(initial / 100)}');
        final pa = [if (color.isNotEmpty) 'color: $color', if (value.isNotEmpty) value].join(', ');
        final kk = stateful || dyn ? '' : 'const ';
        return p['style'] == 'linear'
            ? '${kk}LinearProgressIndicator($pa)'
            : '${kk}Center(child: CircularProgressIndicator.adaptive(${pa.replaceFirst(RegExp(r'^color: ([^,]+)'), r'valueColor: AlwaysStoppedAnimation($1)')}))';

      case 'center':
        final ch = _single(n, ind + 1);
        return ch == null ? 'const Center()' : _call('Center', ['child: $ch'], ind);

      case 'wrap':
        final args = <String>[];
        final spacing = numProp(p, 'spacing') ?? 0;
        if (spacing > 0) args.add('spacing: ${numLit(spacing)}');
        final run = numProp(p, 'runSpacing') ?? 0;
        if (run > 0) args.add('runSpacing: ${numLit(run)}');
        final al = p['alignment']?.toString() ?? 'start';
        if (al != 'start') args.add('alignment: WrapAlignment.$al');
        final padding = numProp(p, 'padding') ?? 0;
        final inner = ind + (padding > 0 ? 1 : 0);
        final cpad = '  ' * (inner + 2);
        final kids = n.children.map((c) => '$cpad${_w(c, n, inner + 2)},').join('\n');
        args.add(n.children.isEmpty ? 'children: const []' : 'children: [\n$kids\n${'  ' * (inner + 1)}]');
        var code = _call('Wrap', args, inner);
        if (padding > 0) {
          code = _call('Padding', ['padding: const EdgeInsets.all(${numLit(padding)})', 'child: $code'], ind);
        }
        return code;

      case 'listview':
        final src = this.p.varFor(s, p['source']?.toString() ?? '');
        if (src == null || src.type != 'list') {
          _warn('"${n.name}" ListView uchun ro\'yxat o\'zgaruvchisi tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final h = _n(n, 'height');
        final refs = tapRefs[n.id] ?? const <String>{};
        final hasTap = _hasEvent(n, 'itemTap');
        final hasLong = _hasEvent(n, 'itemLongPress');
        if (n.children.isNotEmpty) {
          if (_inItem) {
            _warn('"${n.name}": ro\'yxat shabloni ichida yana shablonli ro\'yxat qo\'llanmaydi');
            return 'const SizedBox.shrink()';
          }
          final cols = (numProp(p, 'columns') ?? 1).toInt().clamp(1, 6);
          final gap = numProp(p, 'gap') ?? 8;
          _inItem = true;
          var item = _w(n.children.first, n, ind + 5);
          _inItem = false;
          final pad = '  ' * (ind + 5);
          final down = [
            if (refs.contains('position')) '_${n.name}Index = index + 1;',
            if (refs.contains('item')) '_${n.name}Item = item;',
          ];
          if (hasTap || hasLong) {
            item = 'InkWell(\n'
                '${hasTap ? '$pad  onTap: ${_handler(n, 'itemTap')},\n' : ''}'
                '${hasLong ? '$pad  onLongPress: ${_handler(n, 'itemLongPress')},\n' : ''}'
                '$pad  child: ${_shift(item)},\n$pad)';
          }
          if (down.isNotEmpty) {
            item = 'Listener(\n$pad  onPointerDown: (_) {\n${down.map((l) => '$pad    $l').join('\n')}\n$pad  },\n$pad  child: ${_shift(item)},\n$pad)';
          }
          var code = _call('FsGrid', [
            'columns: $cols',
            'gap: ${numLit(gap)}',
            'children: [\n'
                '${'  ' * (ind + 2)}for (var index = 0; index < ${src.name}.length; index++)\n'
                '${'  ' * (ind + 3)}Builder(\n'
                '${'  ' * (ind + 4)}builder: (context) {\n'
                '${'  ' * (ind + 5)}final Object? item = ${src.name}[index];\n'
                '${'  ' * (ind + 5)}return ${item.replaceAll('\n', '\n  ')};\n'
                '${'  ' * (ind + 4)}},\n'
                '${'  ' * (ind + 3)}),\n'
                '${'  ' * (ind + 1)}]',
          ], ind);
          if (h != null) code = _call('SizedBox', ['height: $h', 'child: SingleChildScrollView(child: $code)'], ind);
          return code;
        }
        final tile = <String>[
          if (p['showIcon'] == true)
            'leading: const Icon(Icons.${kIconSet.contains(p['icon']) ? p['icon'] : 'check'})',
          'title: Text(fsStr(${src.name}[index]))',
        ];
        if (hasTap || refs.isNotEmpty) {
          final body = <String>[
            if (refs.contains('position')) '_${n.name}Index = index + 1;',
            if (refs.contains('item')) '_${n.name}Item = ${src.name}[index];',
            if (hasTap) '${_handler(n, 'itemTap')}();',
          ];
          tile.add(
            'onTap: () {\n${body.map((l) => '${'  ' * (ind + 4)}$l').join('\n')}\n${'  ' * (ind + 3)}}',
          );
        }
        if (hasLong) {
          final body = <String>[
            if (refs.contains('position')) '_${n.name}Index = index + 1;',
            if (refs.contains('item')) '_${n.name}Item = ${src.name}[index];',
            '${_handler(n, 'itemLongPress')}();',
          ];
          tile.add('onLongPress: () {\n${body.map((l) => '${'  ' * (ind + 4)}$l').join('\n')}\n${'  ' * (ind + 3)}}');
        }
        var code = _call('ListView.separated', [
          'shrinkWrap: true',
          if (h == null) 'physics: const NeverScrollableScrollPhysics()',
          'itemCount: ${src.name}.length',
          'separatorBuilder: (context, index) => ${p['dividers'] == false ? 'const SizedBox.shrink()' : 'const Divider(height: 1)'}',
          'itemBuilder: (context, index) => ${_call('ListTile', tile, ind + 2)}',
        ], ind + (h == null ? 0 : 1));
        if (h != null) code = _call('SizedBox', ['height: $h', 'child: $code'], ind);
        return code;

      case 'dropdown':
        final hint = p['hint']?.toString() ?? '';
        final opts = _ddLiteral(n);
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        return _call('DropdownButton<String>', [
          'isExpanded: true',
          'value: $opts.contains(${n.name}) ? ${n.name} : null',
          if (hint.isNotEmpty) 'hint: Text(${dartStr(hint)})',
          'items: [for (final o in $opts) DropdownMenuItem(value: o, child: Text(o))]',
          'onChanged: $change',
        ], ind);

      case 'tabs':
        final opts = _ddLiteral(n);
        if (dropdownOptions(n).isEmpty) return 'const SizedBox.shrink()';
        final onTab = _hasEvent(n, 'changed')
            ? '(i) {\n$pad1  setState(() => ${n.name} = $opts[i]);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(i) => setState(() => ${n.name} = $opts[i])';
        return _call('FsTabs', [
          'labels: $opts',
          'index: $opts.indexOf(${n.name} ?? \'\').clamp(0, ${dropdownOptions(n).length - 1})',
          'onChanged: $onTab',
          _kids(n, ind),
        ], ind);

      case 'pageview':
        final onPage = _hasEvent(n, 'changed')
            ? '(i) {\n$pad1  setState(() => ${n.name} = i + 1);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(i) => setState(() => ${n.name} = i + 1)';
        return _call('FsPager', [
          'page: ${n.name} - 1',
          'height: ${_n(n, 'height') ?? '200'}',
          'dots: ${p['dots'] != false}',
          'onChanged: $onPage',
          _kids(n, ind),
        ], ind);

      case 'expansion':
        final lead = _iconLit(p['leading']);
        return _call('Material', [
          'type: MaterialType.transparency',
          'child: ${_call('ExpansionTile', [
            if (p['expanded'] == true) 'initiallyExpanded: true',
            if (lead.isNotEmpty) color.isEmpty ? 'leading: const Icon($lead)' : 'leading: Icon($lead, color: $color)',
            'title: Text(${_textOf(n)})',
            'childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12)',
            'expandedCrossAxisAlignment: CrossAxisAlignment.stretch',
            _kids(n, ind + 1),
          ], ind + 1)}',
        ], ind);

      case 'badge':
        final label = _template(p['text']?.toString() ?? '');
        final ch = _single(n, ind + 2) ?? 'const Icon(Icons.notifications)';
        final k2 = ++_tmp;
        return _call('Builder', [
          'builder: (context) {\n'
              '$pad1  final badgeText$k2 = $label;\n'
              '$pad1  return ${_call('Align', [
                'alignment: Alignment.centerLeft',
                'widthFactor: 1',
                'child: ${_call('Badge', [
                  "isLabelVisible: badgeText$k2.isNotEmpty && badgeText$k2 != '0'",
                  'label: Text(badgeText$k2)',
                  if (color.isNotEmpty) 'backgroundColor: $color',
                  'child: $ch',
                ], ind + 2)}',
              ], ind + 1)};\n'
              '$pad1}',
        ], ind);

      case 'chart':
        final src = this.p.varFor(s, p['source']?.toString() ?? '');
        if (src == null || src.type != 'list') {
          _warn('"${n.name}" grafik uchun ro\'yxat o\'zgaruvchisi tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final vk = p['valueKey']?.toString().trim() ?? '';
        final lk = p['labelKey']?.toString().trim() ?? '';
        return _call('FsChart', [
          'values: [for (final it in ${src.name}) fsNum(${vk.isEmpty ? 'it' : 'fsJsonGet(it, ${dartStr(vk)})'})]',
          lk.isEmpty ? 'labels: const []' : 'labels: [for (final it in ${src.name}) fsStr(fsJsonGet(it, ${dartStr(lk)}))]',
          'line: ${p['kind'] == 'line'}',
          'height: ${_n(n, 'height') ?? '180'}',
          if (color.isNotEmpty) 'color: $color',
        ], ind);

      case 'calendar':
        final mk = this.p.varFor(s, p['marked']?.toString() ?? '');
        final cchange = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        return _call('FsCalendar', [
          'value: ${n.name}',
          if (mk != null && mk.type == 'list') 'marked: ${mk.name}',
          if (color.isNotEmpty) 'color: $color',
          'onChanged: $cchange',
        ], ind);

      case 'bubble':
        return _call('FsBubble', [
          'text: ${_template(p['text']?.toString() ?? '')}',
          if (p['mine'] == true) 'mine: true',
          if ((p['time']?.toString() ?? '').isNotEmpty) 'time: ${_template(p['time'].toString())}',
          if (color.isNotEmpty) 'color: $color',
        ], ind);

      case 'stepper':
        final steps = dropdownOptions(n);
        if (steps.isEmpty) return 'const SizedBox.shrink()';
        final changed = _hasEvent(n, 'changed') ? '\n$pad1  ${_handler(n, 'changed')}();' : '';
        final finish = _hasEvent(n, 'finished') ? ' else {\n$pad1    ${_handler(n, 'finished')}();\n$pad1  }' : '';
        final stepList = <String>[];
        for (var i = 0; i < steps.length; i++) {
          final content = i < n.children.length ? _w(n.children[i], n, ind + 3) : 'const SizedBox.shrink()';
          stepList.add(
            'Step(title: Text(${dartStr(steps[i])}), isActive: ${n.name} > $i, '
            'state: ${n.name} > ${i + 1} ? StepState.complete : StepState.indexed, content: $content)',
          );
        }
        return _call('Stepper', [
          if (p['horizontal'] == true) 'type: StepperType.horizontal',
          'physics: const NeverScrollableScrollPhysics()',
          'currentStep: ${n.name} - 1',
          'onStepTapped: (i) {\n$pad1  setState(() => ${n.name} = i + 1);$changed\n$pad1}',
          'onStepCancel: ${n.name} > 1 ? () {\n$pad1  setState(() => ${n.name}--);$changed\n$pad1} : null',
          'onStepContinue: () {\n$pad1  if (${n.name} < ${steps.length}) {\n$pad1    setState(() => ${n.name}++);${changed.replaceAll('\n', '\n  ')}\n$pad1  }$finish\n$pad1}',
          'steps: [\n${stepList.map((e) => '$pad1  $e,').join('\n')}\n$pad1]',
        ], ind);

      case 'dismissible':
        final dchild = _single(n, ind + 1) ?? 'const SizedBox.shrink()';
        final dicon = _iconLit(p['icon']).isEmpty ? 'Icons.delete_outline' : _iconLit(p['icon']);
        final dbg = color.isEmpty ? 'Colors.red' : color;
        final dcall = _hasEvent(n, 'dismissed') ? '\n$pad1  ${_handler(n, 'dismissed')}();' : '';
        return '_${n.name}Gone ? const SizedBox.shrink() : ${_call('Dismissible', [
          "key: const ValueKey('${n.name}')",
          'direction: DismissDirection.endToStart',
          'background: Container(alignment: Alignment.centerRight, padding: const EdgeInsets.only(right: 20), decoration: BoxDecoration(color: $dbg, borderRadius: BorderRadius.circular(12)), child: const Icon($dicon, color: Colors.white))',
          'onDismissed: (_) {\n$pad1  setState(() => _${n.name}Gone = true);$dcall\n$pad1}',
          'child: $dchild',
        ], ind)}';

      case 'pinfield':
        final pchange = _hasEvent(n, 'changed') ? '\n$pad1  ${_handler(n, 'changed')}();' : '';
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('FsPinField', [
            'length: ${(numProp(p, 'length') ?? 4).toInt().clamp(1, 8)}',
            if (p['obscure'] == true) 'obscure: true',
            if (color.isNotEmpty) 'color: $color',
            if (enabledOverride.contains(n.id)) 'enabled: _${n.name}Enabled',
            'onChanged: (v) {\n$pad1  setState(() => ${n.name} = v);$pchange\n$pad1}',
            if (_hasEvent(n, 'completed')) 'onCompleted: (_) => ${_handler(n, 'completed')}()',
          ], ind + 1)}',
        ], ind);

      case 'ring':
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('FsRing', [
            'value: ${n.name}',
            'size: ${_n(n, 'size') ?? '120'}',
            'thickness: ${_n(n, 'thickness') ?? '12'}',
            if (p['label'] == false) 'label: false',
            if (color.isNotEmpty) 'color: $color',
          ], ind + 1)}',
        ], ind);

      case 'qr':
        final qc = color.isEmpty ? 'Colors.black' : color;
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('QrImageView', [
            'data: ${_template(p['data']?.toString() ?? ' ')}',
            'size: ${_n(n, 'size') ?? '180'}',
            'padding: EdgeInsets.zero',
            'eyeStyle: QrEyeStyle(eyeShape: QrEyeShape.square, color: $qc)',
            'dataModuleStyle: QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: $qc)',
          ], ind + 1)}',
        ], ind);

      case 'lottie':
        final lsz = _n(n, 'size') ?? '200';
        return _call('Lottie.network', [
          _template(p['url']?.toString() ?? ''),
          'width: $lsz',
          'height: $lsz',
          if (p['repeat'] == false) 'repeat: false',
        ], ind);

      case 'map':
        final lat = numLit(numProp(p, 'lat') ?? 41.3111);
        final lng = numLit(numProp(p, 'lng') ?? 69.2797);
        final marker = p['marker'] != false
            ? ', MarkerLayer(markers: [Marker(point: LatLng($lat, $lng), width: 40, height: 40, alignment: Alignment.topCenter, child: const Icon(Icons.location_pin, color: Colors.red, size: 40))])'
            : '';
        return _call('ClipRRect', [
          'borderRadius: BorderRadius.circular(${_n(n, 'radius') ?? '16'})',
          'child: SizedBox(height: ${_n(n, 'height') ?? '240'}, child: FlutterMap('
              'options: MapOptions(initialCenter: LatLng($lat, $lng), initialZoom: ${_n(n, 'zoom') ?? '13'}), '
              "children: [TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: ${dartStr(this.p.packageId)})$marker]))",
        ], ind);

      case 'video':
        return _call('FsVideo', [
          'url: ${_template(p['url']?.toString() ?? '')}',
          'height: ${_n(n, 'height') ?? '220'}',
          if (p['autoplay'] == true) 'autoplay: true',
          if (p['loop'] == true) 'loop: true',
          if (_n(n, 'radius') != null) 'radius: ${_n(n, 'radius')}',
        ], ind);

      case 'webview':
        return _call('FsWebView', [
          'url: ${_template(p['url']?.toString() ?? 'https://flutter.dev')}',
          'height: ${_n(n, 'height') ?? '400'}',
        ], ind);

      case 'component':
        final comp = this.p.screenById(instanceTarget(n)) ?? this.p.screenById(p['ref']?.toString() ?? '');
        if (comp == null || !comp.isComponent) {
          _warn('"${n.name}": komponent tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final cargs = <String>[];
        for (final v in componentParams(comp)) {
          final o = instanceParam(n, v.name);
          if (o == null) continue;
          // A {variable} / {item.field} value is computed at run time.
          final dynamic0 = o.contains('{');
          cargs.add('${v.name}: ${switch (v.type) {
            'number' => dynamic0 ? 'fsNum(${_template(o)})' : numLit(num.tryParse(o.trim()) ?? 0),
            'bool' => dynamic0 ? 'fsBool(${_template(o)})' : '${o.trim() == 'true'}',
            _ => _template(o),
          }}');
        }
        final isConst = cargs.every((a) => !a.contains(r'$') && !a.contains('('));
        return '${isConst ? 'const ' : ''}${screenClass(comp)}(${cargs.join(', ')})';

      case 'code':
        var src = (p['code']?.toString() ?? '').trim();
        while (src.endsWith(',') || src.endsWith(';')) {
          src = src.substring(0, src.length - 1).trimRight();
        }
        if (src.isEmpty) return 'const SizedBox.shrink()';
        final cpad = '  ' * ind;
        return src.split('\n').asMap().entries.map((e) => e.key == 0 ? e.value : '$cpad${e.value}').join('\n');

      case 'richtext':
        return _call('FsRichText', [
          _template(p['text']?.toString() ?? ''),
          if ((p['align']?.toString() ?? 'start') != 'start') 'align: TextAlign.${p['align']}',
          'style: TextStyle(fontSize: ${_n(n, 'fontSize') ?? '16'}${color.isEmpty ? '' : ', color: $color'})',
        ], ind);

      case 'choicechips':
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        return _call('FsChoiceChips', [
          'options: ${_ddLiteral(n)}',
          'value: ${n.name}',
          if (color.isNotEmpty) 'color: $color',
          'onChanged: $change',
        ], ind);

      case 'datefield':
        final dchange = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        final dlabel = p['label']?.toString() ?? '';
        return _call('FsDateField', [
          'value: ${n.name}',
          if (dlabel.isNotEmpty) 'label: ${dartStr(dlabel)}',
          if (enabledOverride.contains(n.id)) 'enabled: _${n.name}Enabled',
          'onChanged: $dchange',
        ], ind);

      case 'skeleton':
        return _call('FsSkeleton', [
          'lines: ${(numProp(p, 'lines') ?? 3).toInt().clamp(1, 20)}',
          'height: ${_n(n, 'height') ?? '14'}',
          if (_n(n, 'width') != null) 'width: ${_n(n, 'width')}',
          'radius: ${_n(n, 'radius') ?? '8'}',
        ], ind);

      case 'tooltip':
        return _call('Tooltip', [
          'message: ${_template(p['message']?.toString() ?? '')}',
          if (_single(n, ind + 1) != null) 'child: ${_single(n, ind + 1)}',
        ], ind);

      case 'table':
        final tsrc = this.p.varFor(s, p['source']?.toString() ?? '');
        if (tsrc == null || tsrc.type != 'list') {
          _warn('"${n.name}" jadval uchun ro\'yxat o\'zgaruvchisi tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final tcols = fsTableColumns(p['columns']?.toString() ?? '');
        return _call('FsTable', [
          'columns: const [${tcols.map((c) => dartStr(c.$1)).join(', ')}]',
          'rows: [for (final it in ${tsrc.name}) [${tcols.map((c) => c.$2.isEmpty ? 'fsStr(it)' : 'fsStr(fsJsonGet(it, ${dartStr(c.$2)}))').join(', ')}]]',
          if (p['striped'] == false) 'striped: false',
          if (color.isNotEmpty) 'color: $color',
        ], ind);

      case 'carousel':
        return _call('SizedBox', [
          'height: ${_n(n, 'height') ?? '200'}',
          'child: ${_shift(_call('CarouselView', [
            'itemExtent: ${_n(n, 'itemWidth') ?? '280'}',
            'shrinkExtent: 120',
            'shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(${_n(n, 'radius') ?? '20'}))',
            _kids(n, ind),
          ], ind))}',
        ], ind);

      case 'heatmap':
        final hsrc = this.p.varFor(s, p['source']?.toString() ?? '');
        if (hsrc == null || hsrc.type != 'list') {
          _warn('"${n.name}" heatmap uchun ro\'yxat o\'zgaruvchisi tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final hk = p['valueKey']?.toString().trim() ?? '';
        final hl = p['labelKey']?.toString().trim() ?? '';
        return _call('FsHeatmap', [
          'values: [for (final it in ${hsrc.name}) fsNum(${hk.isEmpty ? 'it' : 'fsJsonGet(it, ${dartStr(hk)})'})]',
          hl.isEmpty ? 'labels: const []' : 'labels: [for (final it in ${hsrc.name}) fsStr(fsJsonGet(it, ${dartStr(hl)}))]',
          'cell: ${_n(n, 'cell') ?? '12'}',
          'gap: ${_n(n, 'gap') ?? '3'}',
          if (p['legend'] == false) 'legend: false',
          if (color.isNotEmpty) 'color: $color',
        ], ind);

      case 'rating':
        final max = (numProp(p, 'max') ?? 5).toInt().clamp(1, 10);
        final onRate = p['editable'] == false
            ? null
            : _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('FsRating', [
            'value: ${n.name}',
            'max: $max',
            'size: ${_n(n, 'size') ?? '28'}',
            if (color.isNotEmpty) 'color: $color',
            if (onRate != null) 'onChanged: $onRate',
          ], ind + 1)}',
        ], ind);

      case 'radio':
        final opts = _ddLiteral(n);
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        return _call('RadioGroup<String>', [
          'groupValue: ${n.name}',
          'onChanged: $change',
          'child: Column(\n'
              '$pad1  mainAxisSize: MainAxisSize.min,\n'
              '$pad1  children: [\n'
              '$pad1    for (final o in $opts) RadioListTile<String>(value: o, title: Text(o), contentPadding: EdgeInsets.zero, dense: true),\n'
              '$pad1  ],\n'
              '$pad1)',
        ], ind);

      case 'chip':
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: FilterChip(label: Text(${dartStr(p['label']?.toString() ?? '')}), selected: ${n.name}, onSelected: _set${pascal(n.name)})',
        ], ind);

      case 'slider':
        final min = numProp(p, 'min') ?? 0;
        final max = numProp(p, 'max') ?? 100;
        final hi = max <= min ? min + 1 : max;
        final div = numProp(p, 'divisions')?.toInt();
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        final v = '${n.name}.clamp(${numLit(min)}, ${numLit(hi)}).toDouble()';
        return _call('Slider.adaptive', [
          'value: $v',
          'min: ${numLit(min)}',
          'max: ${numLit(hi)}',
          if (div != null && div > 0) 'divisions: $div',
          if (p['showLabel'] != false)
            'label: fsStr($v.roundToDouble() == $v ? $v.toInt() : $v.toStringAsFixed(1))',
          enabledOverride.contains(n.id) ? 'onChanged: _${n.name}Enabled ? $change : null' : 'onChanged: $change',
        ], ind);

      case 'avatar':
        final url = p['url']?.toString() ?? '';
        final args = <String>[
          'radius: ${_n(n, 'radius') ?? '28'}',
          if (color.isNotEmpty) 'backgroundColor: $color',
          if (url.isNotEmpty)
            url.startsWith('asset:') || _inItem || url.contains('{')
                ? 'backgroundImage: fsImageProvider(${_template(url)})'
                : 'backgroundImage: const NetworkImage(${dartStr(url)})',
          if (url.isEmpty)
            'child: Padding(padding: EdgeInsets.all(${((numProp(p, 'radius') ?? 28) * 0.3).toStringAsFixed(1)}), '
                'child: FittedBox(fit: BoxFit.scaleDown, child: Text(${_template(p['text']?.toString() ?? '')}, maxLines: 1, softWrap: false)))',
        ];
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('CircleAvatar', args, ind + 1)}',
        ], ind);

      case 'stack':
        final al = kAlignments.contains(p['alignment']) ? p['alignment'] : 'center';
        return _call('Stack', [if (al != 'topLeft') 'alignment: Alignment.$al', _kids(n, ind)], ind);

      case 'canvas':
        final w = numProp(p, 'width') ?? 320;
        final h = numProp(p, 'height') ?? 200;
        final r = numProp(p, 'radius') ?? 0;
        final bg = _colorLit(p['color']);
        final pad = '  ' * (ind + 2);
        final kids = n.children
            .map((c) {
              final x = numProp(c.props, 'stX') ?? 0;
              final y = numProp(c.props, 'stY') ?? 0;
              final deg = numProp(c.props, 'stRot') ?? 0;
              var child = _w(c, n, ind + 3);
              if (deg != 0) {
                final rad = double.parse((deg * 3.141592653589793 / 180).toStringAsFixed(4));
                child = 'Transform.rotate(angle: ${numLit(rad)}, child: $child)';
              }
              return '${pad}Positioned(left: ${numLit(x)}, top: ${numLit(y)}, child: $child),';
            })
            .join('\n');
        final deco = [
          if (bg.isNotEmpty) 'color: $bg',
          if (r > 0) 'borderRadius: BorderRadius.circular(${numLit(r)})',
        ];
        return _call('Container', [
          'width: ${numLit(w)}',
          'height: ${numLit(h)}',
          if (p['clip'] != false) 'clipBehavior: Clip.antiAlias',
          if (deco.isNotEmpty) 'decoration: BoxDecoration(${deco.join(', ')})',
          'child: Stack(clipBehavior: Clip.none, children: [\n$kids\n${'  ' * (ind + 1)}])',
        ], ind);

      case 'align':
        final al = kAlignments.contains(p['alignment']) ? p['alignment'] : 'center';
        final ch = _single(n, ind + 1);
        return _call('Align', ['alignment: Alignment.$al', if (ch != null) 'child: $ch'], ind);

      case 'hscroll':
        final pad = numProp(p, 'padding') ?? 0;
        final spacing = numProp(p, 'spacing') ?? 0;
        final cross = p['crossAxis']?.toString() ?? 'center';
        final row = _call('Row', [
          if (cross != 'center') 'crossAxisAlignment: CrossAxisAlignment.$cross',
          if (spacing > 0) 'spacing: ${numLit(spacing)}',
          _kids(n, ind + 1),
        ], ind + 1);
        return _call('SingleChildScrollView', [
          'scrollDirection: Axis.horizontal',
          if (pad > 0) 'padding: const EdgeInsets.all(${numLit(pad)})',
          'child: $row',
        ], ind);

      case 'grid':
        final spacing = numProp(p, 'spacing') ?? 0;
        final aspect = numProp(p, 'aspect') ?? 1;
        final pad = numProp(p, 'padding') ?? 0;
        final cellH = _n(n, 'cellHeight');
        final sizing = gridSizing(p);
        if (sizing == 'auto') {
          final cols = (numProp(p, 'columns') ?? 2).toInt().clamp(1, 12);
          final inner = ind + (pad > 0 ? 1 : 0);
          final rows = <String>[];
          for (var i = 0; i < n.children.length; i += cols) {
            final cells = <String>[];
            for (var j = i; j < i + cols; j++) {
              cells.add(
                j < n.children.length
                    ? _call('Expanded', ['child: ${_w(n.children[j], n, inner + 6)}'], inner + 5)
                    : 'const Expanded(child: SizedBox.shrink())',
              );
            }
            final pad6 = '  ' * (inner + 5);
            final row = _call('Row', [
              'crossAxisAlignment: CrossAxisAlignment.stretch',
              if (spacing > 0) 'spacing: ${numLit(spacing)}',
              'children: [\n${cells.map((c) => '$pad6$c,').join('\n')}\n${'  ' * (inner + 4)}]',
            ], inner + 3);
            rows.add('${'  ' * (inner + 2)}${_call('IntrinsicHeight', ['child: $row'], inner + 2)},');
          }
          var code = _call('Column', [
            'crossAxisAlignment: CrossAxisAlignment.stretch',
            if (spacing > 0) 'spacing: ${numLit(spacing)}',
            rows.isEmpty ? 'children: const []' : 'children: [\n${rows.join('\n')}\n${'  ' * (inner + 1)}]',
          ], inner);
          if (pad > 0) code = _call('Padding', ['padding: const EdgeInsets.all(${numLit(pad)})', 'child: $code'], ind);
          return code;
        }
        if (sizing == 'fixed' && cellH != null && (numProp(p, 'cellHeight') ?? 0) > 0) {
          final cols = (numProp(p, 'columns') ?? 2).toInt().clamp(1, 12);
          return _call('GridView', [
            'gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: $cols, mainAxisSpacing: ${numLit(spacing)}, crossAxisSpacing: ${numLit(spacing)}, mainAxisExtent: $cellH)',
            if (pad > 0) 'padding: const EdgeInsets.all(${numLit(pad)})' else 'padding: EdgeInsets.zero',
            'shrinkWrap: true',
            'physics: const NeverScrollableScrollPhysics()',
            _kids(n, ind),
          ], ind);
        }
        return _call('GridView.count', [
          'crossAxisCount: ${(numProp(p, 'columns') ?? 2).toInt().clamp(1, 12)}',
          if (spacing > 0) 'mainAxisSpacing: ${numLit(spacing)}',
          if (spacing > 0) 'crossAxisSpacing: ${numLit(spacing)}',
          if (aspect > 0 && aspect != 1) 'childAspectRatio: ${numLit(aspect)}',
          if (pad > 0) 'padding: const EdgeInsets.all(${numLit(pad)})' else 'padding: EdgeInsets.zero',
          'shrinkWrap: true',
          'physics: const NeverScrollableScrollPhysics()',
          _kids(n, ind),
        ], ind);

      case 'listtile':
        final lead = _iconLit(p['leading']);
        final trail = _iconLit(p['trailing']);
        final sub = p['subtitle']?.toString() ?? '';
        final subExpr = _template(sub);
        final title = textOverride.contains(n.id) ? '_${n.name}Text ?? ${_template(p['text']?.toString() ?? '')}' : _template(p['text']?.toString() ?? '');
        if (this.p.isIos) {
          return _call('CupertinoListTile', [
            if (lead.isNotEmpty) color.isEmpty ? 'leading: const Icon($lead)' : 'leading: Icon($lead, color: $color)',
            'title: Text($title)',
            if (sub.isNotEmpty) 'subtitle: Text($subExpr)',
            if (trail.isNotEmpty) 'trailing: const Icon($trail, color: CupertinoColors.systemGrey)' else if (_hasEvent(n, 'tap')) 'trailing: const CupertinoListTileChevron()',
            if (_hasEvent(n, 'tap')) 'onTap: ${_handler(n, 'tap')}',
          ], ind);
        }
        return _call('ListTile', [
          if (lead.isNotEmpty) color.isEmpty ? 'leading: const Icon($lead)' : 'leading: Icon($lead, color: $color)',
          'title: Text($title)',
          if (sub.isNotEmpty) 'subtitle: Text($subExpr)',
          if (trail.isNotEmpty) 'trailing: const Icon($trail)',
          if (_hasEvent(n, 'tap')) 'onTap: ${_handler(n, 'tap')}',
        ], ind);

      case 'iconbutton':
        final icon = _iconLit(p['icon']).isEmpty ? 'Icons.favorite' : _iconLit(p['icon']);
        final size = _n(n, 'size');
        final style = p['style']?.toString() ?? 'standard';
        final ctor = switch (style) {
          'filled' => 'IconButton.filled',
          'tonal' => 'IconButton.filledTonal',
          'outlined' => 'IconButton.outlined',
          _ => 'IconButton',
        };
        return _call(ctor, [
          'onPressed: ${_onPress(n, 'pressed')}',
          if (size != null) 'iconSize: $size',
          if (color.isNotEmpty && style == 'filled') 'style: IconButton.styleFrom(backgroundColor: $color)',
          if (color.isNotEmpty && style != 'filled') 'color: $color',
          'icon: const Icon($icon)',
        ], ind);

      case 'segmented':
        final opts = _ddLiteral(n);
        if (dropdownOptions(n).isEmpty) return 'const SizedBox.shrink()';
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v.isEmpty ? null : v.first);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v.isEmpty ? null : v.first)';
        if (this.p.isIos) {
          final change0 = _hasEvent(n, 'changed')
              ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
              : '(v) => setState(() => ${n.name} = v)';
          return _call('CupertinoSlidingSegmentedControl<String>', [
            'groupValue: ${n.name}',
            'children: {for (final o in $opts) o: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), child: Text(o))}',
            'onValueChanged: $change0',
          ], ind);
        }
        return _call('SegmentedButton<String>', [
          'emptySelectionAllowed: true',
          'showSelectedIcon: false',
          'segments: [for (final o in $opts) ButtonSegment(value: o, label: Text(o))]',
          'selected: ${n.name} == null ? <String>{} : {${n.name}!}',
          'onSelectionChanged: $change',
        ], ind);
    }
    return 'const SizedBox.shrink()';
  }
}
