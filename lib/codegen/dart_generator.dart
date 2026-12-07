import 'dart:convert';

import '../model/block_catalog.dart';
import 'schema_gen.dart';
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

const _dartReserved = {
  'abstract', 'as', 'assert', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default', //
  'do', 'dynamic', 'else', 'enum', 'export', 'extends', 'external', 'false', 'final', 'finally', 'for', 'get', 'if',
  'implements', 'import', 'in', 'is', 'late', 'new', 'null', 'operator', 'return', 'set', 'static', 'super', 'switch',
  'this', 'throw', 'true', 'try', 'var', 'void', 'while', 'with', 'yield', 'hashCode', 'runtimeType', 'toString',
};

/// Dart identifier of a design token: "space-md" → spaceMd, "Primary/500" → primary500, "2xl" → t2xl.
String tokenIdent(String name) {
  final parts = name.split(RegExp(r'[^A-Za-z0-9]+')).where((x) => x.isNotEmpty).toList();
  if (parts.isEmpty) return 'token';
  var id = parts.first[0].toLowerCase() + parts.first.substring(1);
  for (final x in parts.skip(1)) {
    id += x[0].toUpperCase() + x.substring(1);
  }
  if (RegExp(r'^[0-9]').hasMatch(id)) id = 't$id';
  return _dartReserved.contains(id) ? '${id}Token' : id;
}

/// Token names → unique Dart identifiers (in insertion order).
Map<String, String> _tokenIds(Iterable<String> names) {
  final out = <String, String>{};
  final taken = <String>{};
  for (final n in names) {
    var id = tokenIdent(n);
    for (var i = 2; taken.contains(id); i++) {
      id = '${tokenIdent(n)}$i';
    }
    taken.add(id);
    out[n] = id;
  }
  return out;
}

/// A color prop as Dart: a color token → `AppColors.name`, otherwise a `Color(...)` literal.
String _colorRef(dynamic raw) {
  if (raw is String && raw.startsWith('@')) {
    final id = _tokenIds(kColorTokens.keys)[raw.substring(1)];
    if (id != null && parseHexArgb(raw) != null) return 'AppColors.$id';
  }
  return _colorLit(raw);
}

/// A number prop as Dart: a number variable → `AppSpacing.name`, otherwise the literal [v].
String _numRef(dynamic raw, num v) {
  if (raw is String && raw.startsWith('@')) {
    final id = _tokenIds(kNumberTokens.keys)[raw.substring(1)];
    if (id != null) return 'AppSpacing.$id';
  }
  return numLit(v);
}

/// `TextStyle(...)` arguments of a text style definition.
List<String> _textStyleArgs(Map<String, dynamic> st) {
  final w = st['weight'];
  return [
    'fontSize: ${numLit(numProp(st, 'fontSize') ?? 16)}',
    if (w is String && kWeights.contains(w) && w != 'w400') 'fontWeight: FontWeight.$w',
    if (_colorRef(st['color']).isNotEmpty) 'color: ${_colorRef(st['color'])}',
    if (st['italic'] == true) 'fontStyle: FontStyle.italic',
    if (numProp(st, 'letterSpacing') != null) 'letterSpacing: ${numLit(numProp(st, 'letterSpacing')!)}',
    if (numProp(st, 'lineHeight') != null) 'height: ${numLit(numProp(st, 'lineHeight')!)}',
  ];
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
      if (project.dataTypes.isNotEmpty || project.enums.isNotEmpty) GeneratedFile('lib/data_types.dart', dataTypesSource(project)),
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
      if (hasTokens) GeneratedFile('lib/theme/app_tokens.dart', _tokensSource()),
      GeneratedFile('README.md', _readme()),
    ];
    return GenerationResult(files, warnings);
  }

  bool get hasTokens => project.colorTokens.isNotEmpty || project.numberTokens.isNotEmpty || project.textStyles.isNotEmpty;

  /// lib/theme/app_tokens.dart: the design system (color styles, number variables, text styles) as Dart.
  String _tokensSource() {
    final b = StringBuffer()
      ..writeln('// FlutterSketch: design tokens (Design system → Variables, Text styles).')
      ..writeln('// Widgets refer to these names, so changing a value here restyles the whole app.')
      ..writeln("import 'package:flutter/material.dart';")
      ..writeln();
    final colors = project.resolvedColorTokens;
    if (colors.isNotEmpty) {
      final ids = _tokenIds(colors.keys);
      b.writeln('/// Color styles${project.colorTokensDark.isNotEmpty ? ' (${project.dark ? 'dark' : 'light'} mode values)' : ''}.');
      b.writeln('abstract final class AppColors {');
      for (final e in colors.entries) {
        final lit = _colorLit(e.value);
        if (lit.isNotEmpty) b.writeln('  static const Color ${ids[e.key]} = $lit;');
      }
      b.writeln('}');
      b.writeln();
    }
    if (project.numberTokens.isNotEmpty) {
      final ids = _tokenIds(project.numberTokens.keys);
      b.writeln('/// Number variables: spacing, radius and sizes.');
      b.writeln('abstract final class AppSpacing {');
      for (final e in project.numberTokens.entries) {
        b.writeln('  static const double ${ids[e.key]} = ${numLit(e.value)};');
      }
      b.writeln('}');
      b.writeln();
    }
    if (project.textStyles.isNotEmpty) {
      final ids = _tokenIds(project.textStyles.keys);
      b.writeln('/// Text styles.');
      b.writeln('abstract final class AppTextStyles {');
      for (final e in project.textStyles.entries) {
        b.writeln('  static const TextStyle ${ids[e.key]} = TextStyle(${_textStyleArgs(e.value).join(', ')});');
      }
      b.writeln('}');
    }
    return '${b.toString().trimRight()}\n';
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
