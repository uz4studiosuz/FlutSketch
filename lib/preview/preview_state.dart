import 'dart:async';
import 'dart:convert';
import 'dart:ui' show ImageByteFormat;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../codegen/dart_generator.dart';
import '../model/project.dart';
import '../model/tree_ops.dart';
import '../model/widget_catalog.dart';
import '../render/node_renderer.dart' show fsPreviewDark, statusBarLight;
import '../runtime/store.dart';
import 'bridge.dart';

/// Hit-test uchun har bir widget tugunini belgilaydi.
class NodeMeta {
  const NodeMeta(this.id, [this.screenId]);
  final String id;

  /// Set on the designer board, where several screens are drawn at once.
  final String? screenId;
}

/// Studiya (Next.js) bilan aloqa protokoli:
///
/// Studiya -> preview:
///   sync       {project?, screenId, mode: design|run, selectedId, runKey, safeTop, safeBottom}
///   dragHover  {x, y, newType? | moveId?}
///   dragDrop   {x, y, newType? | moveId?}
///   dragLeave  {}
///   generate   {reqId}
///
/// Preview -> studiya:
///   ready      {}
///   select     {nodeId}
///   contextMenu {nodeId, x, y}
///   dropIntent {targetId, position: before|after|inside, newType? | moveId?}
///   console    {text, error}
///   statusInk  {light} — status bar ikonkalari oq (true) yoki qora
///   generated  {reqId, files: [{path, content}], warnings}
/// Drag paytida qayerga tushishi: tugun va joy (oldi/keyini/ichi).
class DropTarget {
  const DropTarget(this.id, this.pos, [this.screenId]);
  final String id;
  final DropPos pos;
  final String? screenId;

  @override
  bool operator ==(Object other) => other is DropTarget && other.id == id && other.pos == pos;

  @override
  int get hashCode => Object.hash(id, pos);
}

class PreviewState extends ChangeNotifier {
  PreviewState(this.bridge) {
    bridge.listen(_onMessage);
    statusBarLight.addListener(_sendStatus);
  }

  void _sendStatus() => bridge.send({'type': 'statusInk', 'light': statusBarLight.value});

  final Bridge bridge;
  Project? project;
  String screenId = '';
  String mode = 'design';
  String? selectedId;

  /// Extra selected widgets (Shift + click) for multi-selection actions.
  Set<String> multi = {};
  DropTarget? hover;

  /// Free-canvas drag: live offsets and snap guides (canvas id -> guides in canvas coordinates).
  final Map<String, Offset> canvasDrag = {};
  (String, List<double>, List<double>)? guides;
  int runKey = 0;

  /// Qurilma xavfsiz zonasi (iPhone: status bar va home indicator).
  /// Sensorli ekran: kanvasda widget uzoq bosib sudraladi.
  bool touch = false;

  /// Simple mode: "+" buttons around the selection and plain element names.
  bool simple = false;

  /// Design canvas: fill runtime-built lists with matching collection rows (false — empty state).
  bool sampleData = true;

  /// Plain element names in Simple mode (type → name; "heading" for big text).
  Map<String, String> simpleLabels = const {};

  double safeTop = 0;
  double safeBottom = 0;

  ScreenModel? get screen => project?.screenById(screenId) ?? project?.screens.firstOrNull;

  /// Web eksport: studiyasiz, to'g'ridan-to'g'ri ilova sifatida ishlaydi.
  bool standalone = false;

  Future<void> start() async {
    final app = await bridge.standaloneApp();
    if (app != null) {
      try {
        final p = Project.fromJson(Map<String, dynamic>.from(jsonDecode(app) as Map));
        if (p.screens.isNotEmpty) {
          standalone = true;
          project = p;
          PreviewStore.useProject(p.id);
          screenId = p.screens.first.id;
          mode = 'run';
          notifyListeners();
          return;
        }
      } catch (_) {
        // Buzilgan app.json — oddiy preview kabi davom etamiz.
      }
    }
    _started = true;
    bridge.send({'type': 'ready'});
  }

  /// Set once start() has announced 'ready'; a later 'ping' re-announces it
  /// (the studio may have attached after the first 'ready' was posted).
  bool _started = false;

  void log(String text, {bool error = false}) =>
      bridge.send({'type': 'console', 'text': text, 'error': error});

  /// Wraps the whole preview — used to render store screenshots.
  static final captureKey = GlobalKey();

  Future<void> _capture(Map<String, dynamic> m, {GlobalKey? key}) async {
    try {
      await WidgetsBinding.instance.endOfFrame;
      final boundary = (key ?? captureKey).currentContext?.findRenderObject() as RenderRepaintBoundary?;
      if (boundary == null) throw 'not ready';
      final ratio = (m['ratio'] as num?)?.toDouble() ?? 3;
      final image = await boundary.toImage(pixelRatio: ratio);
      final data = await image.toByteData(format: ImageByteFormat.png);
      bridge.send({'type': 'captured', 'reqId': m['reqId'], 'png': base64Encode(data!.buffer.asUint8List())});
    } catch (e) {
      bridge.send({'type': 'captured', 'reqId': m['reqId'], 'error': '$e'});
    }
  }

  // ---------------------------------------------------------------- debugger
  /// Studio debugger: highlight running blocks, breakpoints, step mode.
  bool debugging = false;
  bool stepMode = false;
  Set<String> breakpoints = {};
  Completer<String>? _pause;

  Future<void> beforeStatement(String screenId, String blockId, Map<String, Object?> Function() vars) async {
    bridge.send({'type': 'trace', 'screenId': screenId, 'blockId': blockId});
    if (!stepMode && !breakpoints.contains(blockId)) return;
    sendVars(screenId, vars());
    bridge.send({'type': 'paused', 'screenId': screenId, 'blockId': blockId});
    final c = _pause = Completer<String>();
    final how = await c.future;
    _pause = null;
    stepMode = how == 'step';
    bridge.send({'type': 'resumed'});
  }

  void sendVars(String screenId, Map<String, Object?> vars) {
    if (standalone) return;
    bridge.send({
      'type': 'vars',
      'screenId': screenId,
      'vars': {for (final e in vars.entries) e.key: _show(e.value)},
    });
  }

  static Object? _show(Object? v) => v is num || v is bool || v is String || v == null ? v : v.toString();

  void select(String? id, {String? inScreen, bool add = false}) {
    if (add && id != null) {
      // Shift + click: toggle the widget in the multi-selection.
      if (!multi.remove(id)) multi.add(id);
      notifyListeners();
      bridge.send({'type': 'select', 'nodeId': id, 'screenId': ?inScreen, 'add': true});
      return;
    }
    selectedId = id;
    multi = {};
    if (inScreen != null) screenId = inScreen;
    notifyListeners();
    bridge.send({'type': 'select', 'nodeId': id, 'screenId': ?inScreen});
  }

  /// A free-canvas child was dragged to (x, y).
  void canvasMoved(List<(String, Offset)> moves) => bridge.send({
    'type': 'canvasMove',
    'moves': [
      for (final (id, o) in moves) {'id': id, 'x': o.dx.round(), 'y': o.dy.round()},
    ],
  });

  /// Measures free-canvas children (registered by the design view) for align commands.
  final Map<String, GlobalKey> canvasKeys = {};
  void Function(String how, List<String> ids)? onAlign;

  void dropIntent(DropTarget t, {String? newType, String? moveId}) {
    bridge.send({
      'type': 'dropIntent',
      'targetId': t.id,
      'position': t.pos.name,
      'newType': ?newType,
      'moveId': ?moveId,
      'screenId': ?t.screenId,
    });
  }

  /// O'ng tugma: studiya menyu ochadi (koordinatalar iframe ichida).
  void contextMenu(String nodeId, Offset global, {String? inScreen}) {
    selectedId = nodeId;
    if (inScreen != null) screenId = inScreen;
    notifyListeners();
    bridge.send({'type': 'contextMenu', 'nodeId': nodeId, 'x': global.dx, 'y': global.dy, 'screenId': ?inScreen});
  }

  /// Double-tap on a text widget or AppBar opens a floating inline editor in the studio.
  void inlineEdit(String nodeId, String prop, String value, Rect rect, {String? inScreen}) {
    selectedId = nodeId;
    multi = {};
    if (inScreen != null) screenId = inScreen;
    notifyListeners();
    bridge.send({
      'type': 'inlineEdit',
      'nodeId': nodeId,
      'prop': prop,
      'value': value,
      'screenId': ?inScreen,
      'rect': {'x': rect.left, 'y': rect.top, 'w': rect.width, 'h': rect.height},
    });
  }

  // ---------------------------------------------------------------- designer board
  bool get board => mode == 'board';

  /// Board canvas colors follow the studio theme.
  bool boardDark = false;

  /// Board: show prototype link arrows.
  bool boardLinks = true;

  /// Board: show only the currently edited component (and its variants) without other screens.
  bool boardSolo = false;

  /// Board frames (RepaintBoundary) for PNG export of a single frame.
  final Map<String, GlobalKey> frameKeys = {};

  /// Widgets with a prototype link (measured on the board to draw arrows).
  final Map<String, GlobalKey> linkKeys = {};

  /// Board view commands from the studio (zoom in/out/fit, focus a frame).
  final boardCommand = ValueNotifier<(String, String?, int)>(('', null, 0));

  void frameMoved(String id, Offset pos) =>
      bridge.send({'type': 'frameMoved', 'screenId': id, 'x': pos.dx.round(), 'y': pos.dy.round()});

  void frameSelected(String id) {
    screenId = id;
    selectedId = null;
    notifyListeners();
    bridge.send({'type': 'select', 'nodeId': null, 'screenId': id});
  }

  void boardZoom(double z) => bridge.send({'type': 'boardZoom', 'zoom': (z * 100).round()});

  void _setHover(DropTarget? t) {
    if (t == hover) return;
    hover = t;
    notifyListeners();
  }

  /// Kanvas ichidagi drag (mavjud widgetni ko'chirish).
  void internalDragUpdate(Offset global, String moveId) => _setHover(targetAt(global, moveId: moveId));

  void internalDragEnd(String moveId) {
    final t = hover;
    _setHover(null);
    haptic(t == null ? 'cancel' : 'drop');
    if (t != null) dropIntent(t, moveId: moveId);
  }

  /// Studiyada tebranish va 'tiq' ovozi (pick | drop | snap | tap | cancel).
  void haptic(String kind) => bridge.send({'type': 'haptic', 'kind': kind});

  void _onMessage(Map<String, dynamic> m) {
    switch (m['type']) {
      case 'ping':
        if (_started && !standalone) bridge.send({'type': 'ready'});
        return;
      case 'sync':
        final p = m['project'];
        if (p is Map) {
          project = Project.fromJson(Map<String, dynamic>.from(p));
          PreviewStore.useProject(project!.id);
        }
        screenId = m['screenId'] as String? ?? screenId;
        mode = m['mode'] as String? ?? mode;
        selectedId = m['selectedId'] as String?;
        multi = {...?(m['multi'] as List?)?.cast<String>()};
        runKey = (m['runKey'] as num?)?.toInt() ?? runKey;
        safeTop = (m['safeTop'] as num?)?.toDouble() ?? safeTop;
        safeBottom = (m['safeBottom'] as num?)?.toDouble() ?? safeBottom;
        touch = m['touch'] as bool? ?? touch;
        simple = m['simple'] as bool? ?? false;
        sampleData = m['sampleData'] as bool? ?? true;
        fsPreviewDark = m['previewDark'] as bool?;
        if (m['labels'] is Map) simpleLabels = {for (final e in (m['labels'] as Map).entries) '${e.key}': '${e.value}'};
        boardDark = m['boardDark'] as bool? ?? boardDark;
        boardLinks = m['boardLinks'] as bool? ?? boardLinks;
        boardSolo = m['boardSolo'] as bool? ?? false;
        notifyListeners();
      case 'repaint':
        notifyListeners();
        WidgetsBinding.instance.ensureVisualUpdate();
      case 'align':
        onAlign?.call(m['how'] as String? ?? 'left', [...?(m['ids'] as List?)?.cast<String>()]);
      case 'board':
        final v = boardCommand.value;
        boardCommand.value = (m['action'] as String? ?? '', m['screenId'] as String?, v.$3 + 1);
      case 'capture':
        _capture(m);
      case 'captureFrame':
        _capture(m, key: frameKeys[m['screenId']] ?? GlobalKey());
      case 'debug':
        debugging = m['enabled'] == true;
        stepMode = m['step'] == true;
        breakpoints = {...?(m['breakpoints'] as List?)?.cast<String>()};
        if (!debugging) _pause?.complete('continue');
      case 'debugContinue':
        _pause?.complete(m['how'] as String? ?? 'continue');
      case 'dragHover':
        _setHover(_fromMessage(m));
      case 'dragDrop':
        final t = _fromMessage(m);
        _setHover(null);
        if (t != null) dropIntent(t, newType: m['newType'] as String?, moveId: m['moveId'] as String?);
      case 'dragLeave':
        _setHover(null);
      case 'generateWidget':
        final p = project;
        if (p == null) return;
        final props = m['props'];
        final r = DartGenerator(p).widgetCode(
          m['screenId'] as String? ?? screenId,
          m['nodeId'] as String? ?? '',
          props: props is Map ? Map<String, dynamic>.from(props) : null,
        );
        bridge.send({
          'type': 'generatedWidget',
          'reqId': m['reqId'],
          'code': r.files.isEmpty ? '' : r.files.first.content,
          'warnings': r.warnings,
        });
      case 'generateEvent':
        final p = project;
        if (p == null) return;
        final r = DartGenerator(
          p,
        ).eventCode(m['screenId'] as String? ?? screenId, m['eventKey'] as String? ?? '');
        bridge.send({
          'type': 'generatedEvent',
          'reqId': m['reqId'],
          'code': r.files.isEmpty ? '' : r.files.first.content,
          'warnings': r.warnings,
        });
      case 'generate':
        final p = project;
        if (p == null) return;
        final r = DartGenerator(p, published: true).generate();
        bridge.send({
          'type': 'generated',
          'reqId': m['reqId'],
          'files': [
            for (final f in r.files) {'path': f.path, 'content': f.content},
          ],
          'warnings': r.warnings.toSet().toList(),
        });
    }
  }

  DropTarget? _fromMessage(Map<String, dynamic> m) => targetAt(
    Offset((m['x'] as num).toDouble(), (m['y'] as num).toDouble()),
    newType: m['newType'] as String?,
    moveId: m['moveId'] as String?,
  );

  /// The pointer is in a container but over none of its children (spacing, padding):
  /// before the first child whose middle is past the pointer, else after the last one.
  DropTarget? _gapTarget(RenderObject box, WidgetNode node, Offset global, String? screenId, bool Function(String, DropPos) ok) {
    if (node.children.isEmpty) return null;
    final ids = {for (final c in node.children) c.id};
    final rects = <String, Rect>{};
    void visit(RenderObject r) {
      if (r is RenderMetaData && r.metaData is NodeMeta && ids.contains((r.metaData as NodeMeta).id) && r.hasSize) {
        rects.putIfAbsent((r.metaData as NodeMeta).id, () => MatrixUtils.transformRect(r.getTransformTo(null), Offset.zero & r.size));
        return;
      }
      r.visitChildren(visit);
    }

    box.visitChildren(visit);
    // The dragged widget itself is not a neighbour.
    final shown = node.children.where((c) => rects.containsKey(c.id) && (ok(c.id, DropPos.before) || ok(c.id, DropPos.after))).toList();
    if (shown.isEmpty) return null;
    final horizontal = isHorizontalParent(node.type);
    if (isGridParent(node.type)) {
      // Rows of cells: the nearest cell, then its left / right half.
      final near = shown.reduce((a, b) => (rects[a.id]!.center - global).distance <= (rects[b.id]!.center - global).distance ? a : b);
      final pos = global.dx < rects[near.id]!.center.dx ? DropPos.before : DropPos.after;
      return ok(near.id, pos) ? DropTarget(near.id, pos, screenId) : null;
    }
    final p = horizontal ? global.dx : global.dy;
    for (final c in shown) {
      final r = rects[c.id]!;
      if (p < (horizontal ? r.center.dx : r.center.dy)) return ok(c.id, DropPos.before) ? DropTarget(c.id, DropPos.before, screenId) : null;
    }
    final last = shown.last.id;
    return ok(last, DropPos.after) ? DropTarget(last, DropPos.after, screenId) : null;
  }

  /// Nuqta ostidagi eng ichki widgetdan boshlab mos tashlash joyini topadi.
  /// Konteynerning o'rta qismi — ichiga; chetlari — oldiga/keyiniga
  /// (Row ichida chap/o'ng, boshqa joyda tepa/past).
  DropTarget? targetAt(Offset global, {String? newType, String? moveId}) {
    if (screen == null || (mode != 'design' && mode != 'board')) return null;
    final views = RendererBinding.instance.renderViews;
    if (views.isEmpty) return null;
    final result = HitTestResult();
    views.first.hitTest(result, position: global);

    for (final e in result.path) {
      final t = e.target;
      if (t is! RenderMetaData || t.metaData is! NodeMeta || !t.hasSize) continue;
      final meta = t.metaData as NodeMeta;
      final id = meta.id;
      final s = meta.screenId == null ? screen! : project?.screenById(meta.screenId!);
      if (s == null) continue;
      // A widget can only move inside its own screen.
      if (moveId != null && s.findNode(moveId) == null) continue;
      bool ok(String id, DropPos p) => canDrop(s, id, newType: newType, moveId: moveId, pos: p);
      final node = s.findNode(id);
      if (node == null) continue;
      if (id == s.root.id) {
        // Between two children (in the spacing): insert there, not at the end.
        final gap = _gapTarget(t, node, global, meta.screenId, ok);
        if (gap != null) return gap;
        if (ok(id, DropPos.inside)) return DropTarget(id, DropPos.inside, meta.screenId);
        continue;
      }
      final local = t.globalToLocal(global);
      final horizontal = isHorizontalParent(s.parentOf(id)?.type);
      final extent = horizontal ? t.size.width : t.size.height;
      final frac = extent <= 0 ? 0.5 : (horizontal ? local.dx : local.dy) / extent;
      final container = specOf(node.type).isContainer;
      if (container && (node.children.isEmpty || (frac > 0.25 && frac < 0.75)) && ok(id, DropPos.inside)) {
        // In a container's gap or padding: the nearest position among its children.
        return _gapTarget(t, node, global, meta.screenId, ok) ?? DropTarget(id, DropPos.inside, meta.screenId);
      }
      final p = frac < 0.5 ? DropPos.before : DropPos.after;
      if (ok(id, p)) return DropTarget(id, p, meta.screenId);
    }
    return null;
  }
}

class PreviewScope extends InheritedNotifier<PreviewState> {
  const PreviewScope({super.key, required PreviewState state, required super.child}) : super(notifier: state);

  /// Qayta chizishga obuna bo'ladi.
  static PreviewState of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<PreviewScope>()!.notifier!;

  /// Obunasiz o'qish (initState, callbacklar uchun).
  static PreviewState read(BuildContext context) =>
      context.getInheritedWidgetOfExactType<PreviewScope>()!.notifier!;
}

/// MaterialApp.builder uchun: qurilma xavfsiz zonasini MediaQuery ga beradi,
/// shunda AppBar status bar ostiga, kontent home indicator dan yuqoriga tushadi.
Widget applyDeviceInsets(BuildContext context, Widget? child) {
  final state = PreviewScope.read(context);
  // Mustaqil web ilova: haqiqiy qurilma insetlari.
  if (state.standalone) return child ?? const SizedBox.shrink();
  final pad = EdgeInsets.only(top: state.safeTop, bottom: state.safeBottom);
  return MediaQuery(
    data: MediaQuery.of(context).copyWith(padding: pad, viewPadding: pad),
    child: child ?? const SizedBox.shrink(),
  );
}
