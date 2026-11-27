import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import '../codegen/dart_generator.dart';
import '../model/project.dart';
import '../model/tree_ops.dart';
import 'bridge.dart';

/// Hit-test uchun har bir widget tugunini belgilaydi.
class NodeMeta {
  const NodeMeta(this.id);
  final String id;
}

/// Studiya (Next.js) bilan aloqa protokoli:
///
/// Studiya -> preview:
///   sync       {project?, screenId, mode: design|run, selectedId, runKey}
///   dragHover  {x, y, newType? | moveId?}
///   dragDrop   {x, y, newType? | moveId?}
///   dragLeave  {}
///   generate   {reqId}
///
/// Preview -> studiya:
///   ready      {}
///   select     {nodeId}
///   dropIntent {targetId, newType? | moveId?}
///   console    {text, error}
///   generated  {reqId, files: [{path, content}], warnings}
class PreviewState extends ChangeNotifier {
  PreviewState(this.bridge) {
    bridge.listen(_onMessage);
  }

  final Bridge bridge;
  Project? project;
  String screenId = '';
  String mode = 'design';
  String? selectedId;
  String? hoverId;
  int runKey = 0;

  ScreenModel? get screen => project?.screenById(screenId) ?? project?.screens.firstOrNull;

  void start() => bridge.send({'type': 'ready'});

  void log(String text, {bool error = false}) =>
      bridge.send({'type': 'console', 'text': text, 'error': error});

  void select(String? id) {
    selectedId = id;
    notifyListeners();
    bridge.send({'type': 'select', 'nodeId': id});
  }

  void dropIntent(String targetId, {String? newType, String? moveId}) {
    bridge.send({
      'type': 'dropIntent',
      'targetId': targetId,
      'newType': ?newType,
      'moveId': ?moveId,
    });
  }

  void _onMessage(Map<String, dynamic> m) {
    switch (m['type']) {
      case 'sync':
        final p = m['project'];
        if (p is Map) project = Project.fromJson(Map<String, dynamic>.from(p));
        screenId = m['screenId'] as String? ?? screenId;
        mode = m['mode'] as String? ?? mode;
        selectedId = m['selectedId'] as String?;
        runKey = (m['runKey'] as num?)?.toInt() ?? runKey;
        notifyListeners();
      case 'dragHover':
        final id = _targetAt(m);
        if (id != hoverId) {
          hoverId = id;
          notifyListeners();
        }
      case 'dragDrop':
        final id = _targetAt(m);
        hoverId = null;
        notifyListeners();
        if (id != null) {
          dropIntent(id, newType: m['newType'] as String?, moveId: m['moveId'] as String?);
        }
      case 'dragLeave':
        if (hoverId != null) {
          hoverId = null;
          notifyListeners();
        }
      case 'generate':
        final p = project;
        if (p == null) return;
        final r = DartGenerator(p).generate();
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

  /// (x, y) nuqtadagi eng ichki widgetdan boshlab, tashlash mumkin bo'lgan
  /// birinchi tugunni topadi.
  String? _targetAt(Map<String, dynamic> m) {
    final s = screen;
    if (s == null || mode != 'design') return null;
    final pos = Offset((m['x'] as num).toDouble(), (m['y'] as num).toDouble());
    final views = RendererBinding.instance.renderViews;
    if (views.isEmpty) return null;
    final result = HitTestResult();
    views.first.hitTest(result, position: pos);
    final newType = m['newType'] as String?;
    final moveId = m['moveId'] as String?;
    for (final e in result.path) {
      final t = e.target;
      if (t is RenderMetaData && t.metaData is NodeMeta) {
        final id = (t.metaData as NodeMeta).id;
        if (canDrop(s, id, newType: newType, moveId: moveId)) return id;
      }
    }
    return null;
  }
}

class PreviewScope extends InheritedNotifier<PreviewState> {
  const PreviewScope({super.key, required PreviewState state, required super.child})
    : super(notifier: state);

  /// Qayta chizishga obuna bo'ladi.
  static PreviewState of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<PreviewScope>()!.notifier!;

  /// Obunasiz o'qish (initState, callbacklar uchun).
  static PreviewState read(BuildContext context) =>
      context.getInheritedWidgetOfExactType<PreviewScope>()!.notifier!;
}
