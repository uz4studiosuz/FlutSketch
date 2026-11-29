import 'dart:async';
import 'dart:collection';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../model/block_catalog.dart';
import '../model/project.dart';
import '../model/widget_catalog.dart';
import '../preview/preview_state.dart';
import '../render/flutter_bits.dart' show parseHexColor;
import '../render/fs_extra.dart' show fsRoute;
import '../render/node_renderer.dart';
import 'interpreter.dart';
import 'values.dart';

/// Preview ichida ishlaydigan ilova: alohida MaterialApp (o'z Navigatori,
/// SnackBar va dialoglari bilan) — chiqarilgan ilova kabi.
/// "App theme" bloki bilan tanlangan tema (null — loyiha sozlamasi). Qayta ishga tushirilganda tozalanadi.
final ValueNotifier<bool?> runtimeDark = ValueNotifier(null);
int _themeRunKey = -1;

/// Global o'zgaruvchilar qiymatlari (barcha ekranlar uchun bitta). Qayta ishga tushirilganda tozalanadi.
final Map<String, Object?> runtimeGlobals = {};

/// Ekran o'zgaruvchilari: mahalliy nomlar ekranda, globallar [runtimeGlobals] da saqlanadi.
class FsVars extends MapBase<String, Object?> {
  FsVars(this._project, this._screen);
  final Project Function() _project;
  final ScreenModel Function() _screen;
  final Map<String, Object?> local = {};

  VariableDef? _global(Object? k) {
    if (k is! String || local.containsKey(k) || _screen().variable(k) != null) return null;
    for (final g in _project().globals) {
      if (g.name == k) return g;
    }
    return null;
  }

  @override
  Object? operator [](Object? key) {
    final g = _global(key);
    if (g == null) return local[key];
    return runtimeGlobals.putIfAbsent(g.name, () => initialValue(g.type, g.initial));
  }

  @override
  void operator []=(String key, Object? value) {
    if (_global(key) != null) {
      runtimeGlobals[key] = value;
    } else {
      local[key] = value;
    }
  }

  @override
  bool containsKey(Object? key) => local.containsKey(key) || _global(key) != null;

  @override
  Iterable<String> get keys => {...local.keys, ..._project().globals.map((g) => g.name)};

  @override
  Object? remove(Object? key) => local.remove(key);

  @override
  void clear() => local.clear();
}

class RunPreviewApp extends StatelessWidget {
  const RunPreviewApp({super.key, required this.state});
  final PreviewState state;

  @override
  Widget build(BuildContext context) {
    final project = state.project!;
    if (_themeRunKey != state.runKey) {
      _themeRunKey = state.runKey;
      runtimeDark.value = null;
      runtimeGlobals.clear();
    }
    return ValueListenableBuilder<bool?>(
      valueListenable: runtimeDark,
      builder: (context, dark, _) => MaterialApp(
        key: ValueKey('run-${state.runKey}-${state.screenId}'),
        debugShowCheckedModeBanner: false,
        theme: projectTheme(project, dark: dark),
        builder: applyDeviceInsets,
        home: RuntimeScreen(screenId: state.screenId),
      ),
    );
  }
}

class RuntimeScreen extends StatefulWidget {
  const RuntimeScreen({super.key, required this.screenId});
  final String screenId;

  @override
  State<RuntimeScreen> createState() => _RuntimeScreenState();
}

class _RuntimeScreenState extends State<RuntimeScreen> implements RuntimeScope, RenderHost {
  @override
  late final FsVars vars = FsVars(() => project, () => screen);
  @override
  final Map<String, String> textOverride = {};
  @override
  final Map<String, bool> visibleOverride = {};
  @override
  final Map<String, bool> toggles = {};
  @override
  final Map<String, Object?> values = {};
  @override
  final Map<String, (int, Object?)> lastTap = {};
  @override
  final Map<String, Color?> colorOverride = {};
  @override
  final List<Timer> timers = [];
  @override
  final Map<String, bool> enabledOverride = {};
  @override
  String? titleOverride;
  final Map<String, TextEditingController> _controllers = {};

  @override
  Project get project => PreviewScope.read(context).project!;

  @override
  ScreenModel get screen => project.screenById(widget.screenId) ?? project.screens.first;

  @override
  void initState() {
    super.initState();
    for (final v in screen.variables) {
      vars[v.name] = initialValue(v.type, v.initial);
    }
    WidgetsBinding.instance.addPostFrameCallback((_) => _run(screenInitEvent));
  }

  @override
  void dispose() {
    for (final t in timers) {
      t.cancel();
    }
    for (final c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _run(String key) async {
    final stack = screen.events[key];
    if (stack == null || stack.isEmpty) return;
    try {
      await Interpreter(this).runStack(stack);
    } on StopSignal {
      // to'xtat bloki
    } catch (e) {
      log('Xato: $e', error: true);
    }
    if (mounted) setState(() {});
    _postVars();
  }

  // ---------------- RuntimeScope

  @override
  TextEditingController controllerById(String nodeId) => _controllers.putIfAbsent(nodeId, () {
    final n = screen.findNode(nodeId);
    return TextEditingController(text: n?.props['initial']?.toString() ?? '');
  });

  @override
  void runDetached(List<Block> stack) {
    if (!mounted || stack.isEmpty) return;
    () async {
      try {
        await Interpreter(this).runStack(stack);
      } on StopSignal {
        // to'xtat bloki
      } catch (e) {
        log('Xato: $e', error: true);
      }
      if (mounted) setState(() {});
    }();
  }

  @override
  void vibrate() {
    HapticFeedback.mediumImpact();
    PreviewScope.read(context).haptic('drop');
  }

  @override
  void refresh() {
    if (mounted) setState(() {});
    _postVars();
  }

  @override
  Future<void> beforeStatement(Block b) async {
    if (!mounted) return;
    final p = PreviewScope.read(context);
    if (!p.debugging) return;
    await p.beforeStatement(screen.id, b.id, _varSnapshot);
    _postVars();
  }

  Map<String, Object?> _varSnapshot() => {for (final k in vars.keys) k: vars[k]};

  bool _varsQueued = false;

  /// Live variable watch for the studio (coalesced to one message per frame).
  void _postVars() {
    if (_varsQueued || !mounted) return;
    _varsQueued = true;
    scheduleMicrotask(() {
      _varsQueued = false;
      if (mounted) PreviewScope.read(context).sendVars(screen.id, _varSnapshot());
    });
  }

  @override
  void log(String text, {bool error = false}) => PreviewScope.read(context).log(text, error: error);

  @override
  void navigate(String screenId) {
    Navigator.of(context).push(fsRoute(RuntimeScreen(screenId: screenId), project.transition));
  }

  // ---------------- RenderHost

  @override
  bool get design => false;

  Object? _lookup(String name) => vars.containsKey(name) ? vars[name] : missingVar;

  @override
  String textOf(WidgetNode n, String template) => textOverride[n.id] ?? interpolate(template, _lookup);

  @override
  bool visibleOf(WidgetNode n) => visibleOverride[n.id] ?? (n.props['visible'] != false);

  @override
  TextEditingController controllerOf(WidgetNode n) => controllerById(n.id);

  @override
  bool toggleOf(WidgetNode n) => toggles[n.id] ?? (n.props['value'] == true);

  @override
  void setToggle(WidgetNode n, bool v) => setState(() => toggles[n.id] = v);

  @override
  bool hasEvent(WidgetNode n, String event) => screen.events['${n.id}:$event']?.isNotEmpty ?? false;

  @override
  void fire(WidgetNode n, String event) => _run('${n.id}:$event');

  @override
  Widget decorate(WidgetNode n, Widget w, WidgetNode? parent) => w;

  @override
  Object? valueOf(WidgetNode n) => values.containsKey(n.id) ? values[n.id] : initialWidgetValue(n);

  @override
  void setValue(WidgetNode n, Object? v) => setState(() => values[n.id] = v);

  @override
  List<dynamic> listOf(WidgetNode n) {
    final v = vars[n.props['source']?.toString() ?? ''];
    return v is List ? v : const [];
  }

  @override
  void setListItem(WidgetNode list, int position, Object? item) => lastTap[list.id] = (position, item);

  @override
  void listTap(WidgetNode n, int position, Object? item) {
    lastTap[n.id] = (position, item);
    fire(n, 'itemTap');
  }

  @override
  Color? colorOf(WidgetNode n, Color? base) =>
      colorOverride.containsKey(n.id) ? colorOverride[n.id] ?? base : base;

  @override
  bool enabledOf(WidgetNode n) => enabledOverride[n.id] ?? true;

  @override
  String? bgOverride;

  @override
  Color? bgOf(ScreenModel s) => parseHexColor(bgOverride ?? s.bgColor);

  @override
  String titleOf(ScreenModel s) => titleOverride ?? s.title;

  @override
  void screenEvent(String key) => _run(key);

  @override
  ScreenModel? screenById(String id) => project.screenById(id);

  @override
  void openScreen(String screenId) {
    if (project.screenById(screenId) != null) navigate(screenId);
  }

  @override
  Offset canvasOffset(WidgetNode child) => Offset.zero;

  @override
  Widget? canvasOverlay(WidgetNode canvas) => null;

  @override
  void navTo(String screenId) {
    // Pastki navigatsiya: tab kabi — animatsiyasiz, orqaga qaytish stekisiz.
    Navigator.of(context).pushReplacement(
      PageRouteBuilder<void>(
        pageBuilder: (context, a, b) => RuntimeScreen(screenId: screenId),
        transitionDuration: Duration.zero,
        reverseTransitionDuration: Duration.zero,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    // Loyiha o'zgarsa qayta chizamiz (jonli tahrir).
    PreviewScope.of(context);
    if (project.screenById(widget.screenId) == null) {
      return const Scaffold(body: Center(child: Text('Ekran topilmadi')));
    }
    return buildScreenScaffold(screen, this, project);
  }
}
