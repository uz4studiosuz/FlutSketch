import 'package:flutter/material.dart';

import '../model/project.dart';
import '../model/tree_ops.dart';
import '../model/widget_catalog.dart';
import '../render/node_renderer.dart';
import '../runtime/values.dart';
import 'preview_state.dart';

/// Dizayn rejimi: tanlash, ramka, ichki drag & drop. O'zgarishlarni o'zi
/// qilmaydi — studiyaga "niyat" yuboradi, studiya loyihani yangilaydi.
class DesignView extends StatefulWidget {
  const DesignView({super.key});

  @override
  State<DesignView> createState() => _DesignViewState();
}

class _DesignViewState extends State<DesignView> implements RenderHost {
  final Map<String, TextEditingController> _controllers = {};
  late PreviewState _state;

  ScreenModel get screen => _state.screen!;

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
    final v = screen.variable(name);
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
  Widget decorate(WidgetNode n, Widget w, WidgetNode? parent) {
    final scheme = Theme.of(context).colorScheme;
    final isRoot = n.id == screen.root.id;
    final selected = _state.selectedId == n.id;
    final external = _state.hoverId == n.id;
    // Builder ichida faqat `content` ishlatiladi (closure qayta tayinlanmasin).
    final Widget content = specOf(n.type).isContainer ? w : IgnorePointer(child: w);

    Widget inner = DragTarget<String>(
      onWillAcceptWithDetails: (d) => canDrop(screen, n.id, moveId: d.data),
      onAcceptWithDetails: (d) => _state.dropIntent(n.id, moveId: d.data),
      builder: (context, candidates, _) {
        final hover = candidates.isNotEmpty || external;
        final boxed = DecoratedBox(
          position: DecorationPosition.foreground,
          decoration: BoxDecoration(
            color: hover ? Colors.green.withValues(alpha: 0.10) : null,
            border: Border.all(
              color: hover
                  ? Colors.green
                  : selected
                  ? scheme.primary
                  : Colors.transparent,
              width: 2,
            ),
          ),
          child: content,
        );
        if (!selected || isRoot) return boxed;
        return Stack(
          fit: StackFit.passthrough,
          clipBehavior: Clip.none,
          children: [
            boxed,
            Positioned(
              left: 0,
              top: -18,
              child: IgnorePointer(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(color: scheme.primary, borderRadius: BorderRadius.circular(4)),
                  child: Text(n.name, style: TextStyle(color: scheme.onPrimary, fontSize: 11)),
                ),
              ),
            ),
          ],
        );
      },
    );
    inner = GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => _state.select(n.id),
      child: inner,
    );
    if (!isRoot) {
      inner = Draggable<String>(
        data: n.id,
        feedback: Material(
          elevation: 6,
          borderRadius: BorderRadius.circular(8),
          color: scheme.primaryContainer,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            child: Text(n.name, style: TextStyle(color: scheme.onPrimaryContainer)),
          ),
        ),
        childWhenDragging: Opacity(opacity: 0.35, child: inner),
        child: inner,
      );
    }
    return MetaData(metaData: NodeMeta(n.id), behavior: HitTestBehavior.translucent, child: inner);
  }

  @override
  Widget build(BuildContext context) {
    _state = PreviewScope.of(context);
    if (_state.screen == null) return const SizedBox.shrink();
    return buildScreenScaffold(screen, this);
  }
}
