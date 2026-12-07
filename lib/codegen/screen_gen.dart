part of 'dart_generator.dart';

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
    if (RegExp(r'\bApp(Colors|Spacing|TextStyles)\.').hasMatch(code)) imports.add("import '../theme/app_tokens.dart';");
    if (code.contains('Cupertino')) imports.insert(0, "import 'package:flutter/cupertino.dart';");
    if (p.globals.any((g) => RegExp(r'\b' + RegExp.escape(g.name) + r'\b').hasMatch(code))) imports.add("import '../fs_globals.dart';");
    if (code.contains('fsHttp')) imports.add("import '../fs_net.dart';");
    if (code.contains('fsPickImage(')) imports.add("import '../fs_media.dart';");
    if (code.contains('fsScanQr(')) imports.add("import '../fs_scanner.dart';");
    if (RegExp(r'\bfsSb[A-Z]').hasMatch(code)) imports.add("import '../fs_supabase.dart';");
    if (code.contains('FsVideo(')) imports.add("import '../fs_video.dart';");
    if (code.contains('FsYouTube(')) imports.add("import '../fs_youtube.dart';");
    if (code.contains('FsWebView(')) imports.add("import '../fs_webview.dart';");
    if (RegExp(r'\b(FsTabs|FsCupertinoDropdown|FsPager|FsChart|FsHeatmap|FsRating|FsRichText|FsSkeleton|FsTable|FsDateField|FsChoiceChips|FsRing|FsPinField|FsCalendar|FsBubble|FsAnimIn|fsRoute)\(').hasMatch(code)) imports.add("import '../fs_extra.dart';");
    if (code.contains('Clipboard') || code.contains('HapticFeedback') || code.contains('SystemUiOverlayStyle')) {
      sb.writeln("import 'package:flutter/services.dart';");
    }
    if (code.contains('launchUrl(')) sb.writeln("import 'package:url_launcher/url_launcher.dart';");
    if (code.contains('Share.share(')) sb.writeln("import 'package:share_plus/share_plus.dart';");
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
    final bg = _colorRef(s.bgColor);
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
    if (s.showAppBar && p.isIos) {
      final hasDrawer = p.drawerFor(s).isNotEmpty;
      final lead = hasDrawer
          ? ', leading: Builder(builder: (c) => CupertinoButton(padding: EdgeInsets.zero, onPressed: () => Scaffold.of(c).openDrawer(), child: const Icon(CupertinoIcons.bars, size: 22)))'
          : '';
      args.add('appBar: CupertinoNavigationBar(middle: Text(${usesTitle ? '_title' : _lit(s.title)})$lead${edge ? ', backgroundColor: Colors.transparent, border: null' : ''})');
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
      if (p.isIos) {
        final child = s.fabLabel.isEmpty
            ? 'const Icon($fabIcon, color: Colors.white, size: 24)'
            : 'Row(mainAxisSize: MainAxisSize.min, children: [const Icon($fabIcon, color: Colors.white, size: 20), const SizedBox(width: 8), Text(${dartStr(s.fabLabel)}, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600))])';
        final pad = s.fabLabel.isEmpty ? 'const EdgeInsets.all(15)' : 'const EdgeInsets.symmetric(horizontal: 18, vertical: 13)';
        args.add(
          'floatingActionButton: Container(decoration: BoxDecoration(color: Theme.of(context).colorScheme.primary, borderRadius: BorderRadius.circular(28), boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 14, offset: Offset(0, 6))]), child: CupertinoButton(padding: $pad, minimumSize: const Size(52, 52), borderRadius: BorderRadius.circular(28), onPressed: $on, child: $child))',
        );
      } else {
        args.add(
          s.fabLabel.isEmpty
              ? 'floatingActionButton: FloatingActionButton(onPressed: $on, child: const Icon($fabIcon))'
              : 'floatingActionButton: FloatingActionButton.extended(onPressed: $on, icon: const Icon($fabIcon), label: Text(${dartStr(s.fabLabel)}))',
        );
      }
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
}
