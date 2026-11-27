import 'package:flutter/material.dart';

import '../model/project.dart';
import '../model/widget_catalog.dart';
import '../render/node_renderer.dart';
import '../runtime/values.dart';
import 'editor_controller.dart';

enum DeviceKind { phone, tablet }

extension DeviceSize on DeviceKind {
  Size get size => this == DeviceKind.phone ? const Size(390, 800) : const Size(820, 1100);
}

/// Telefon ramkasi: ichidagi ilova haqiqiy o'lchamda chiziladi va sig'ishi
/// uchun kichraytiriladi.
class DeviceFrame extends StatelessWidget {
  const DeviceFrame({super.key, required this.child, this.device = DeviceKind.phone});
  final Widget child;
  final DeviceKind device;

  @override
  Widget build(BuildContext context) {
    final size = device.size;
    return Padding(
      padding: const EdgeInsets.all(20),
      child: Center(
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Container(
            width: size.width + 24,
            height: size.height + 24,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFF1B1B1F),
              borderRadius: BorderRadius.circular(40),
              boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 30, offset: Offset(0, 12))],
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(28),
              child: SizedBox(
                width: size.width,
                height: size.height,
                child: MediaQuery(
                  data: MediaQuery.of(context).copyWith(
                    size: size,
                    padding: EdgeInsets.zero,
                    viewPadding: EdgeInsets.zero,
                    viewInsets: EdgeInsets.zero,
                  ),
                  child: child,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class DesignCanvas extends StatefulWidget {
  const DesignCanvas({super.key, required this.c, required this.device});
  final EditorController c;
  final DeviceKind device;

  @override
  State<DesignCanvas> createState() => _DesignCanvasState();
}

class _DesignCanvasState extends State<DesignCanvas> implements RenderHost {
  final Map<String, TextEditingController> _controllers = {};

  EditorController get c => widget.c;
  ScreenModel get screen => c.screen;

  @override
  void dispose() {
    for (final x in _controllers.values) {
      x.dispose();
    }
    super.dispose();
  }

  @override
  bool get design => true;

  @override
  String textOf(WidgetNode n, String template) {
    return interpolate(template, (name) {
      final v = screen.variable(name);
      return v == null ? missingVar : initialValue(v.type, v.initial);
    });
  }

  @override
  bool visibleOf(WidgetNode n) => true;

  @override
  TextEditingController controllerOf(WidgetNode n) {
    final text = n.props['initial']?.toString() ?? '';
    final ctl = _controllers.putIfAbsent(n.id, () => TextEditingController(text: text));
    if (ctl.text != text) ctl.text = text;
    return ctl;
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
    final selected = c.selectedNodeId == n.id;
    final spec = specOf(n.type);

    // Diqqat: builder ichida qayta tayinlanmaydigan `content` ishlatiladi,
    // aks holda closure keyingi `inner` ni ushlab, cheksiz rekursiya bo'ladi.
    final Widget content = spec.isContainer ? w : IgnorePointer(child: w);
    Widget inner = DragTarget<Object>(
      onWillAcceptWithDetails: (d) => c.canDrop(n.id, d.data),
      onAcceptWithDetails: (d) => c.drop(n.id, d.data),
      builder: (context, candidates, rejected) {
        final hover = candidates.isNotEmpty;
        final borderColor = hover
            ? Colors.green
            : selected
            ? scheme.primary
            : Colors.transparent;
        final boxed = DecoratedBox(
          position: DecorationPosition.foreground,
          decoration: BoxDecoration(
            color: hover ? Colors.green.withValues(alpha: 0.08) : null,
            border: Border.all(color: borderColor, width: 2),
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
    inner = GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => c.select(n.id), child: inner);
    if (!isRoot) {
      inner = Draggable<Object>(
        data: MoveNodeDrag(n.id),
        feedback: DragChip(icon: spec.icon, label: n.name),
        childWhenDragging: Opacity(opacity: 0.35, child: inner),
        child: inner,
      );
    }
    return inner;
  }

  @override
  Widget build(BuildContext context) {
    return DeviceFrame(
      device: widget.device,
      child: Theme(
        data: projectTheme(c.project),
        child: Builder(builder: (context) => buildScreenScaffold(screen, this)),
      ),
    );
  }
}

/// Sudrash paytida ko'rinadigan kichik yorliq.
class DragChip extends StatelessWidget {
  const DragChip({super.key, required this.icon, required this.label});
  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Material(
      elevation: 6,
      borderRadius: BorderRadius.circular(8),
      color: scheme.primaryContainer,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 16, color: scheme.onPrimaryContainer),
            const SizedBox(width: 6),
            Text(label, style: TextStyle(color: scheme.onPrimaryContainer)),
          ],
        ),
      ),
    );
  }
}
