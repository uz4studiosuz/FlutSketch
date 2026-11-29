import 'package:flutter/material.dart';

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
  const DesignView({super.key, this.screenId});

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
    final isRoot = n.id == screen.root.id;
    final selected = _state.selectedId == n.id;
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
    if ((selected && !isRoot) || line) {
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
      onTap: () => _state.select(n.id, inScreen: widget.screenId),
      onSecondaryTapUp: (d) => _state.contextMenu(n.id, d.globalPosition, inScreen: widget.screenId),
      child: inner,
    );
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
    return MetaData(metaData: NodeMeta(n.id, widget.screenId), behavior: HitTestBehavior.translucent, child: inner);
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
