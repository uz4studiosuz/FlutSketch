import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../model/project.dart';
import '../model/tree_ops.dart';
import '../model/widget_catalog.dart';
import '../render/flutter_bits.dart';
import '../render/node_renderer.dart';
import '../runtime/values.dart';
import 'preview_state.dart';

/// Dizayn rejimi: tanlash, ramka, ichki drag & drop. O'zgarishlarni o'zi
/// qilmaydi — studiyaga "niyat" yuboradi, studiya loyihani yangilaydi.
class DesignView extends StatefulWidget {
  const DesignView({super.key, this.screenId, this.mirror = false});

  /// A read-only copy of a frame at another size (board responsive check).
  final bool mirror;

  /// Board frames draw a given screen; null — the studio's current screen.
  final String? screenId;

  @override
  State<DesignView> createState() => _DesignViewState();
}

class _DesignViewState extends State<DesignView> implements RenderHost {
  final Map<String, TextEditingController> _controllers = {};
  late PreviewState _state;

  ScreenModel get screen => (widget.screenId == null ? null : _state.project!.screenById(widget.screenId!)) ?? _state.screen!;

  @override
  void dispose() {
    for (final c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  bool get design => true;

  @override
  String? errorOf(WidgetNode n) => null;

  @override
  void listLongPress(WidgetNode n, int position, Object? item) {}

  @override
  String textOf(WidgetNode n, String template) => interpolate(template, (name) {
    final v = _state.project!.varFor(screen, name);
    return v == null ? missingVar : initialValue(v.type, v.initial);
  });

  @override
  bool visibleOf(WidgetNode n) => true;

  @override
  TextEditingController controllerOf(WidgetNode n) {
    final text = n.props['initial']?.toString() ?? '';
    final c = _controllers.putIfAbsent(n.id, () => TextEditingController(text: text));
    if (c.text != text) c.text = text;
    return c;
  }

  @override
  bool toggleOf(WidgetNode n) => n.props['value'] == true;

  @override
  void setToggle(WidgetNode n, bool v) {}

  @override
  bool hasEvent(WidgetNode n, String event) => false;

  @override
  void fire(WidgetNode n, String event) {}

  @override
  Object? valueOf(WidgetNode n) => initialWidgetValue(n);

  @override
  void setValue(WidgetNode n, Object? v) {}

  /// Dizaynda: o'zgaruvchining boshlang'ich qiymati yoki namuna elementlar.
  @override
  List<dynamic> listOf(WidgetNode n) {
    final v = _state.project!.varFor(screen, n.props['source']?.toString() ?? '');
    final init = v == null ? null : initialValue(v.type, v.initial);
    if (n.type == 'chart' && (init is! List || init.isEmpty)) return const [4, 7, 3, 8, 5];
    // Heatmap sample: 16 weeks of varied completion so the design shows all 5 levels.
    if (n.type == 'heatmap' && (init is! List || init.isEmpty)) return [for (var i = 0; i < 112; i++) (i * 37 + i * i * 13) % 101];
    return init is List && init.isNotEmpty ? init : const ['Element 1', 'Element 2', 'Element 3'];
  }

  @override
  void listTap(WidgetNode n, int position, Object? item) {}

  @override
  void setListItem(WidgetNode list, int position, Object? item) {}

  @override
  Color? colorOf(WidgetNode n, Color? base) => base;

  @override
  Color? bgOf(ScreenModel s) => parseHexColor(s.bgColor);

  @override
  bool enabledOf(WidgetNode n) => true;

  @override
  String titleOf(ScreenModel s) => s.title;

  @override
  void screenEvent(String key) {}

  @override
  void navTo(String screenId) {}

  @override
  ScreenModel? screenById(String id) => _state.project!.screenById(id);

  /// Studiya aksent rangi (tanlash va tashlash ko'rsatkichi).
  static const _accent = Color(0xFF6E56F8);

  @override
  Widget decorate(WidgetNode n, Widget w, WidgetNode? parent) {
    if (widget.mirror) return w;
    final isRoot = n.id == screen.root.id;
    final selected = _state.selectedId == n.id || _state.multi.contains(n.id);
    final hover = _state.hover?.id == n.id ? _state.hover : null;
    final horizontal = isHorizontalParent(parent?.type);
    final Widget content = specOf(n.type).isContainer ? w : IgnorePointer(child: w);

    final inside = hover?.pos == DropPos.inside;
    Widget inner = DecoratedBox(
      position: DecorationPosition.foreground,
      decoration: BoxDecoration(
        color: inside ? _accent.withValues(alpha: 0.08) : null,
        borderRadius: BorderRadius.circular(2),
        border: Border.all(color: inside || selected ? _accent : Colors.transparent, width: inside ? 2 : 1.5),
      ),
      child: content,
    );

    final line = hover != null && hover.pos != DropPos.inside;
    // Always a Stack: adding it only while a drop line / selection shows would rebuild the subtree,
    // and a child being dragged out of this widget would lose its drag (stuck line, no drop).
    {
      inner = Stack(
        fit: StackFit.passthrough,
        clipBehavior: Clip.none,
        children: [
          inner,
          if (line) _insertLine(hover.pos == DropPos.before, horizontal),
          if (selected && !isRoot)
            Positioned(
              left: 0,
              top: -18,
              child: IgnorePointer(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(color: _accent, borderRadius: BorderRadius.circular(4)),
                  child: Text(n.name, style: const TextStyle(color: Colors.white, fontSize: 11)),
                ),
              ),
            ),
        ],
      );
    }

    inner = GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => _state.select(
        n.id,
        inScreen: widget.screenId,
        add: HardwareKeyboard.instance.isShiftPressed && !isRoot,
      ),
      onSecondaryTapUp: (d) => _state.contextMenu(n.id, d.globalPosition, inScreen: widget.screenId),
      child: inner,
    );
    // Children of a free canvas move by dragging (with snapping), not through the tree.
    if (parent?.type == 'canvas' && !_state.touch) {
      final key = _state.canvasKeys.putIfAbsent(n.id, GlobalKey.new);
      return MetaData(
        metaData: NodeMeta(n.id, widget.screenId),
        behavior: HitTestBehavior.translucent,
        child: KeyedSubtree(
          key: key,
          child: MouseRegion(
            cursor: SystemMouseCursors.move,
            child: GestureDetector(
              onPanStart: (_) {
                _state.select(n.id, inScreen: widget.screenId);
                _dragStart = Offset((numProp(n.props, 'stX') ?? 0).toDouble(), (numProp(n.props, 'stY') ?? 0).toDouble());
                _dragDelta = Offset.zero;
              },
              onPanUpdate: (d) {
                _dragDelta += d.delta;
                final snapped = _snap(n, parent!, _dragStart + _dragDelta);
                _state.canvasDrag[n.id] = snapped - _dragStart;
                setState(() {});
              },
              onPanEnd: (_) {
                final o = _state.canvasDrag.remove(n.id) ?? Offset.zero;
                _state.guides = null;
                setState(() {});
                if (o != Offset.zero) _state.canvasMoved([(n.id, _dragStart + o)]);
              },
              child: inner,
            ),
          ),
        ),
      );
    }
    if (!isRoot) {
      final feedback = Material(
        elevation: 6,
        borderRadius: BorderRadius.circular(8),
        color: _accent,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          child: Text(n.name, style: const TextStyle(color: Colors.white, fontSize: 12)),
        ),
      );
      // Telefonda: uzoq bosib sudrash (oddiy surish — sahifani scroll qiladi).
      inner = _state.touch
          ? LongPressDraggable<String>(
              data: n.id,
              delay: const Duration(milliseconds: 380),
              hapticFeedbackOnStart: false,
              dragAnchorStrategy: (d, c, p) => const Offset(20, 64),
              onDragStarted: () {
                _state.select(n.id, inScreen: widget.screenId);
                _state.haptic('pick');
              },
              onDragUpdate: (d) => _state.internalDragUpdate(d.globalPosition, n.id),
              onDragEnd: (_) => _state.internalDragEnd(n.id),
              feedback: feedback,
              childWhenDragging: Opacity(opacity: 0.35, child: inner),
              child: inner,
            )
          : Draggable<String>(
              data: n.id,
              dragAnchorStrategy: pointerDragAnchorStrategy,
              onDragUpdate: (d) => _state.internalDragUpdate(d.globalPosition, n.id),
              onDragEnd: (_) => _state.internalDragEnd(n.id),
              feedback: feedback,
              childWhenDragging: Opacity(opacity: 0.35, child: inner),
              child: inner,
            );
    }
    if (widget.screenId != null && (n.props['stLink']?.toString() ?? '').isNotEmpty) {
      inner = KeyedSubtree(key: _state.linkKeys.putIfAbsent(n.id, GlobalKey.new), child: inner);
    }
    return MetaData(metaData: NodeMeta(n.id, widget.screenId), behavior: HitTestBehavior.translucent, child: inner);
  }

  Offset _dragStart = Offset.zero;
  Offset _dragDelta = Offset.zero;

  @override
  void openScreen(String screenId) {}

  @override
  Offset canvasOffset(WidgetNode child) => _state.canvasDrag[child.id] ?? Offset.zero;

  Size _sizeOf(String id) => (_state.canvasKeys[id]?.currentContext?.findRenderObject() as RenderBox?)?.size ?? Size.zero;

  Offset _posOf(WidgetNode c) => Offset((numProp(c.props, 'stX') ?? 0).toDouble(), (numProp(c.props, 'stY') ?? 0).toDouble());

  /// Snaps a dragged child's top-left to the canvas and sibling edges / centers (6 px), else to a 4 px grid.
  Offset _snap(WidgetNode n, WidgetNode canvas, Offset raw) {
    const t = 6.0;
    final size = _sizeOf(n.id);
    final cw = (numProp(canvas.props, 'width') ?? 320).toDouble();
    final ch = (numProp(canvas.props, 'height') ?? 200).toDouble();
    final xs = <double>[0, cw / 2, cw];
    final ys = <double>[0, ch / 2, ch];
    for (final c in canvas.children) {
      if (c.id == n.id) continue;
      final p = _posOf(c);
      final s = _sizeOf(c.id);
      xs.addAll([p.dx, p.dx + s.width / 2, p.dx + s.width]);
      ys.addAll([p.dy, p.dy + s.height / 2, p.dy + s.height]);
    }
    double? best(List<double> lines, List<double> mine, List<double> hit) {
      double? off;
      var dist = t;
      for (final l in lines) {
        for (final m in mine) {
          if ((l - m).abs() < dist) {
            dist = (l - m).abs();
            off = l - m;
            hit
              ..clear()
              ..add(l);
          }
        }
      }
      return off;
    }

    final gv = <double>[];
    final gh = <double>[];
    final dx = best(xs, [raw.dx, raw.dx + size.width / 2, raw.dx + size.width], gv);
    final dy = best(ys, [raw.dy, raw.dy + size.height / 2, raw.dy + size.height], gh);
    _state.guides = (canvas.id, gv, gh);
    return Offset(
      dx == null ? (raw.dx / 4).round() * 4 : raw.dx + dx,
      dy == null ? (raw.dy / 4).round() * 4 : raw.dy + dy,
    );
  }

  @override
  Widget? canvasOverlay(WidgetNode canvas) {
    final g = _state.guides;
    if (g == null || g.$1 != canvas.id) return null;
    return Positioned.fill(
      child: IgnorePointer(
        child: CustomPaint(painter: _GuidePainter(g.$2, g.$3, _accent)),
      ),
    );
  }

  /// Align / distribute the given free-canvas children (studio multi-select bar).
  void _align(String how, List<String> ids) {
    final nodes = [for (final id in ids) screen.findNode(id)].whereType<WidgetNode>().toList();
    if (nodes.length < 2) return;
    final parent = screen.parentOf(nodes.first.id);
    if (parent == null || parent.type != 'canvas' || nodes.any((x) => screen.parentOf(x.id)?.id != parent.id)) return;
    final rects = {for (final x in nodes) x.id: _posOf(x) & _sizeOf(x.id)};
    final all = rects.values.reduce((a, b) => a.expandToInclude(b));
    final moves = <(String, Offset)>[];
    if (how == 'hdist' || how == 'vdist') {
      final h = how == 'hdist';
      final sorted = [...nodes]..sort((a, b) => h ? rects[a.id]!.left.compareTo(rects[b.id]!.left) : rects[a.id]!.top.compareTo(rects[b.id]!.top));
      final total = sorted.fold<double>(0, (s, x) => s + (h ? rects[x.id]!.width : rects[x.id]!.height));
      final gap = ((h ? all.width : all.height) - total) / (sorted.length - 1);
      var cur = h ? all.left : all.top;
      for (final x in sorted) {
        final r = rects[x.id]!;
        moves.add((x.id, h ? Offset(cur, r.top) : Offset(r.left, cur)));
        cur += (h ? r.width : r.height) + gap;
      }
    } else {
      for (final x in nodes) {
        final r = rects[x.id]!;
        final o = switch (how) {
          'hcenter' => Offset(all.center.dx - r.width / 2, r.top),
          'right' => Offset(all.right - r.width, r.top),
          'top' => Offset(r.left, all.top),
          'vcenter' => Offset(r.left, all.center.dy - r.height / 2),
          'bottom' => Offset(r.left, all.bottom - r.height),
          _ => Offset(all.left, r.top),
        };
        moves.add((x.id, o));
      }
    }
    _state.canvasMoved(moves);
  }

  /// "Shu yerga tushadi" chizig'i: oldida/keyinida, Row ichida vertikal.
  Widget _insertLine(bool before, bool horizontal) {
    const t = 3.0;
    final bar = IgnorePointer(
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: _accent,
          borderRadius: BorderRadius.circular(2),
          boxShadow: [BoxShadow(color: _accent.withValues(alpha: 0.35), blurRadius: 6)],
        ),
      ),
    );
    return horizontal
        ? Positioned(
            top: 0,
            bottom: 0,
            width: t,
            left: before ? -t : null,
            right: before ? null : -t,
            child: bar,
          )
        : Positioned(
            left: 0,
            right: 0,
            height: t,
            top: before ? -t : null,
            bottom: before ? null : -t,
            child: bar,
          );
  }

  @override
  Widget build(BuildContext context) {
    _state = PreviewScope.of(context);
    if (!widget.mirror && (widget.screenId == null || widget.screenId == _state.screenId)) _state.onAlign = _align;
    if (_state.screen == null) return const SizedBox.shrink();
    // A component is drawn as itself (no Scaffold / AppBar), top-left in its frame.
    if (screen.isComponent) {
      return Material(
        type: MaterialType.transparency,
        child: Align(
          alignment: Alignment.topLeft,
          child: NodeRenderer(screen, this).build(screen.root, null),
        ),
      );
    }
    return buildScreenScaffold(screen, this, _state.project!);
  }
}

class _GuidePainter extends CustomPainter {
  _GuidePainter(this.v, this.h, this.color);
  final List<double> v;
  final List<double> h;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = color
      ..strokeWidth = 1;
    for (final x in v) {
      canvas.drawLine(Offset(x, -8), Offset(x, size.height + 8), p);
    }
    for (final y in h) {
      canvas.drawLine(Offset(-8, y), Offset(size.width + 8, y), p);
    }
  }

  @override
  bool shouldRepaint(_GuidePainter old) => true;
}
