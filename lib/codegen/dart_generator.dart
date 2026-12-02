import 'dart:convert';

import '../model/block_catalog.dart';
import '../model/project.dart';
import '../model/widget_catalog.dart';
import '../model/tree_ops.dart';
import '../render/fs_app_theme_source.dart';
import '../render/fs_extra.dart' show fsTableColumns;
import '../render/fs_extra_source.dart';
import '../render/fs_video_source.dart';
import '../render/fs_youtube_source.dart';
import '../runtime/fs_webview_source.dart';
import '../runtime/media_source.dart';
import '../runtime/scanner_source.dart';
import '../runtime/net_source.dart';
import '../runtime/supabase_source.dart';
import '../runtime/values.dart' show fsRuntimeSource, initialValue;

part 'project_files.dart';
part 'screen_gen.dart';
part 'block_gen.dart';
part 'widget_gen.dart';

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
      GeneratedFile('lib/fs_runtime.dart', _ProjectFiles._runtimeSource),
      if (project.localized) GeneratedFile('lib/fs_l10n.dart', _l10nSource()),
      if (usesStore) const GeneratedFile('lib/fs_store.dart', _ProjectFiles._fsStoreSource),
      if (project.globals.isNotEmpty) GeneratedFile('lib/fs_globals.dart', _globalsSource(warnings)),
      if (usesHttp) GeneratedFile('lib/fs_net.dart', fsNetSource),
      if (usesMedia) const GeneratedFile('lib/fs_media.dart', fsMediaSource),
      if (usesScanner) const GeneratedFile('lib/fs_scanner.dart', fsScannerSource),
      if (usesSupabase || screens.any((f) => f.content.contains("import '../fs_supabase.dart';")))
        GeneratedFile(
          'lib/fs_supabase.dart',
          fsSupabaseSource
              .replaceFirst("String fsSbUrl = '';", 'String fsSbUrl = ${dartStr(project.supabaseUrl.trim())};')
              .replaceFirst("String fsSbKey = '';", 'String fsSbKey = ${dartStr(project.supabaseKey.trim())};'),
        ),
      const GeneratedFile('lib/fs_app_theme.dart', fsAppThemeSource),
      if (usesType('video')) const GeneratedFile('lib/fs_video.dart', fsVideoSource),
      if (usesType('youtube')) const GeneratedFile('lib/fs_youtube.dart', fsYouTubeSource),
      if (usesType('webview')) const GeneratedFile('lib/fs_webview.dart', fsWebViewSource),
      if (project.hasSplash || screens.any((f) => f.content.contains("import '../fs_extra.dart';")))
        const GeneratedFile('lib/fs_extra.dart', fsExtraSource),
      if (usesFill) const GeneratedFile('lib/fs_widgets.dart', _ProjectFiles._fsWidgetsSource),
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
}
