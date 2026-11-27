import 'package:flutter/material.dart';

import '../editor/editor_controller.dart';
import '../model/block_catalog.dart';
import '../model/project.dart';
import '../model/widget_catalog.dart';

/// Statement bloklar uchun "puzzle" shakli: tepada o'yiq, pastda tish.
class PuzzleBorder extends ShapeBorder {
  const PuzzleBorder({this.top = true, this.bottom = true});
  final bool top;
  final bool bottom;

  static const r = 5.0, nx = 14.0, nw = 18.0, nh = 5.0;

  @override
  EdgeInsetsGeometry get dimensions => EdgeInsets.zero;

  @override
  Path getInnerPath(Rect rect, {TextDirection? textDirection}) => getOuterPath(rect);

  @override
  Path getOuterPath(Rect rect, {TextDirection? textDirection}) {
    final l = rect.left, t = rect.top, rt = rect.right, b = rect.bottom;
    final p = Path()..moveTo(l + r, t);
    if (top) {
      p
        ..lineTo(l + nx, t)
        ..lineTo(l + nx + 4, t + nh)
        ..lineTo(l + nx + nw - 4, t + nh)
        ..lineTo(l + nx + nw, t);
    }
    p
      ..lineTo(rt - r, t)
      ..arcToPoint(Offset(rt, t + r), radius: const Radius.circular(r))
      ..lineTo(rt, b - r)
      ..arcToPoint(Offset(rt - r, b), radius: const Radius.circular(r));
    if (bottom) {
      p
        ..lineTo(l + nx + nw, b)
        ..lineTo(l + nx + nw - 4, b + nh)
        ..lineTo(l + nx + 4, b + nh)
        ..lineTo(l + nx, b);
    }
    p
      ..lineTo(l + r, b)
      ..arcToPoint(Offset(l, b - r), radius: const Radius.circular(r))
      ..lineTo(l, t + r)
      ..arcToPoint(Offset(l + r, t), radius: const Radius.circular(r))
      ..close();
    return p;
  }

  @override
  void paint(Canvas canvas, Rect rect, {TextDirection? textDirection}) {}

  @override
  ShapeBorder scale(double t) => this;
}

Color _darken(Color c, [double f = 0.18]) {
  final h = HSLColor.fromColor(c);
  return h.withLightness((h.lightness - f).clamp(0.0, 1.0)).toColor();
}

const _labelStyle = TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600);

/// Bitta blokni chizadi. [readOnly] — palitradagi namuna.
class BlockView extends StatelessWidget {
  const BlockView({super.key, required this.c, required this.block, this.readOnly = false});

  final EditorController c;
  final Block block;
  final bool readOnly;

  @override
  Widget build(BuildContext context) {
    final spec = blockSpecOf(block.type);
    if (spec == null) {
      return Chip(label: Text('? ${block.type}'));
    }
    final color = categoryOf(spec.category).color;

    // Bo'laklarni qatorlarga ajratamiz: stek bo'lak qatorni yopadi.
    final lines = <List<BlockPart>>[[]];
    final stacks = <BlockPart>[];
    for (final p in spec.parts) {
      if (p.kind == PartKind.stack) {
        stacks.add(p);
        lines.add([]);
      } else {
        lines.last.add(p);
      }
    }

    Widget line(List<BlockPart> parts, {String? prefix}) => Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 6,
      runSpacing: 4,
      children: [
        if (prefix != null && prefix.isNotEmpty) Text(prefix, style: _labelStyle),
        for (final p in parts) _part(context, p, color),
      ],
    );

    Widget body;
    switch (spec.shape) {
      case BlockShape.statement:
        body = Container(
          constraints: const BoxConstraints(minHeight: 34, minWidth: 60),
          padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
          decoration: ShapeDecoration(
            color: color,
            shape: PuzzleBorder(bottom: block.type != 'stop'),
            shadows: [BoxShadow(color: _darken(color, 0.3), offset: const Offset(0, 1.5))],
          ),
          child: line(lines.first),
        );
      case BlockShape.cblock:
        body = Container(
          decoration: ShapeDecoration(
            color: color,
            shape: const PuzzleBorder(),
            shadows: [BoxShadow(color: _darken(color, 0.3), offset: const Offset(0, 1.5))],
          ),
          padding: const EdgeInsets.only(bottom: 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Padding(padding: const EdgeInsets.fromLTRB(10, 8, 10, 6), child: line(lines.first)),
              for (var i = 0; i < stacks.length; i++) ...[
                if (i > 0)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(10, 6, 10, 6),
                    child: line(lines[i], prefix: stacks[i].text),
                  ),
                Padding(
                  padding: const EdgeInsets.only(left: 14),
                  child: Container(
                    constraints: const BoxConstraints(minWidth: 120, minHeight: 26),
                    color: Theme.of(context).colorScheme.surfaceContainerLowest,
                    padding: const EdgeInsets.only(top: 2, bottom: 2, right: 4),
                    child: readOnly
                        ? const SizedBox(height: 22)
                        : BlockStackView(c: c, list: block.stacks.putIfAbsent(stacks[i].name, () => [])),
                  ),
                ),
              ],
            ],
          ),
        );
      case BlockShape.reporter:
      case BlockShape.boolean:
        body = Container(
          constraints: const BoxConstraints(minHeight: 28),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: ShapeDecoration(
            color: color,
            shape: spec.shape == BlockShape.boolean
                ? BeveledRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                    side: BorderSide(color: _darken(color), width: 1),
                  )
                : StadiumBorder(side: BorderSide(color: _darken(color), width: 1)),
          ),
          child: line(lines.first),
        );
    }

    if (readOnly) return body;
    return GestureDetector(
      onSecondaryTapDown: (d) => _menu(context, d.globalPosition),
      onLongPressStart: (d) => _menu(context, d.globalPosition),
      child: Tooltip(message: spec.help, waitDuration: const Duration(seconds: 1), child: body),
    );
  }

  Future<void> _menu(BuildContext context, Offset pos) async {
    final v = await showMenu<String>(
      context: context,
      position: RelativeRect.fromLTRB(pos.dx, pos.dy, pos.dx, pos.dy),
      items: const [
        PopupMenuItem(
          value: 'dup',
          child: ListTile(dense: true, leading: Icon(Icons.copy), title: Text('Nusxa')),
        ),
        PopupMenuItem(
          value: 'del',
          child: ListTile(dense: true, leading: Icon(Icons.delete_outline), title: Text('O\'chirish')),
        ),
      ],
    );
    if (v == 'dup') c.duplicateBlock(block);
    if (v == 'del') c.deleteBlock(block);
  }

  Widget _part(BuildContext context, BlockPart p, Color color) {
    switch (p.kind) {
      case PartKind.label:
        return Text(p.text, style: _labelStyle);
      case PartKind.input:
        return _InputSlot(c: c, block: block, part: p, color: color, readOnly: readOnly);
      case PartKind.field:
        return _FieldChip(c: c, block: block, part: p, color: color, readOnly: readOnly);
      case PartKind.stack:
        return const SizedBox.shrink();
    }
  }
}

/// Qiymat uyasi: ichida blok yoki literal maydon.
class _InputSlot extends StatelessWidget {
  const _InputSlot({
    required this.c,
    required this.block,
    required this.part,
    required this.color,
    required this.readOnly,
  });

  final EditorController c;
  final Block block;
  final BlockPart part;
  final Color color;
  final bool readOnly;

  @override
  Widget build(BuildContext context) {
    final child = block.inputs[part.name];
    Widget content;
    if (child != null) {
      content = readOnly
          ? BlockView(c: c, block: child, readOnly: true)
          : Draggable<Object>(
              data: BlockDrag(child, fromPalette: false),
              feedback: Material(
                color: Colors.transparent,
                child: BlockView(c: c, block: child, readOnly: true),
              ),
              childWhenDragging: Opacity(
                opacity: 0.3,
                child: BlockView(c: c, block: child, readOnly: true),
              ),
              child: BlockView(c: c, block: child),
            );
    } else if (part.valueKind == 'bool') {
      content = Container(
        width: 38,
        height: 22,
        decoration: ShapeDecoration(
          color: _darken(color, 0.12),
          shape: BeveledRectangleBorder(borderRadius: BorderRadius.circular(11)),
        ),
      );
    } else {
      content = _LiteralField(
        key: ValueKey('${block.id}-${part.name}'),
        value: block.fields[part.name]?.toString() ?? '',
        number: part.valueKind == 'num',
        readOnly: readOnly,
        onChanged: (v) => c.setLiteral(block, part.name, v),
      );
    }
    if (readOnly) return content;
    return DragTarget<Object>(
      onWillAcceptWithDetails: (d) => d.data is BlockDrag && c.canPutInput(d.data as BlockDrag, block),
      onAcceptWithDetails: (d) => c.putInput(d.data as BlockDrag, block, part.name),
      builder: (context, cand, _) => cand.isEmpty
          ? content
          : DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(14),
                boxShadow: const [BoxShadow(color: Colors.white, blurRadius: 0, spreadRadius: 2.5)],
              ),
              child: content,
            ),
    );
  }
}

class _LiteralField extends StatefulWidget {
  const _LiteralField({
    super.key,
    required this.value,
    required this.number,
    required this.readOnly,
    required this.onChanged,
  });

  final String value;
  final bool number;
  final bool readOnly;
  final ValueChanged<String> onChanged;

  @override
  State<_LiteralField> createState() => _LiteralFieldState();
}

class _LiteralFieldState extends State<_LiteralField> {
  late final _ctl = TextEditingController(text: widget.value);

  @override
  void didUpdateWidget(_LiteralField old) {
    super.didUpdateWidget(old);
    if (widget.value != _ctl.text) _ctl.text = widget.value;
  }

  @override
  void dispose() {
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    const style = TextStyle(fontSize: 13, color: Colors.black87);
    final tp = TextPainter(
      text: TextSpan(text: _ctl.text.isEmpty ? ' ' : _ctl.text, style: style),
      textDirection: TextDirection.ltr,
      maxLines: 1,
    )..layout();
    final width = (tp.width + 18).clamp(30.0, 220.0);
    return Container(
      width: width,
      height: 24,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(widget.number ? 12 : 5),
      ),
      child: widget.readOnly
          ? Text(_ctl.text, style: style, maxLines: 1, overflow: TextOverflow.clip)
          : TextField(
              controller: _ctl,
              style: style,
              textAlign: TextAlign.center,
              cursorHeight: 14,
              keyboardType: widget.number
                  ? const TextInputType.numberWithOptions(decimal: true, signed: true)
                  : null,
              decoration: const InputDecoration(
                isCollapsed: true,
                border: InputBorder.none,
                contentPadding: EdgeInsets.symmetric(horizontal: 4, vertical: 5),
              ),
              onChanged: (v) {
                setState(() {});
                widget.onChanged(v);
              },
            ),
    );
  }
}

/// Tanlov: o'zgaruvchi, widget, ekran yoki operator.
class _FieldChip extends StatelessWidget {
  const _FieldChip({
    required this.c,
    required this.block,
    required this.part,
    required this.color,
    required this.readOnly,
  });

  final EditorController c;
  final Block block;
  final BlockPart part;
  final Color color;
  final bool readOnly;

  List<(String, String)> _options() {
    final s = c.screen;
    switch (part.fieldKind) {
      case 'var':
        return [
          for (final v in s.variables)
            if (part.filter.isEmpty || part.filter.contains(v.type)) (v.name, v.name),
        ];
      case 'widget':
        return [
          for (final n in s.root.walk())
            if (n.id != s.root.id && (part.filter.isEmpty || part.filter.contains(n.type))) (n.id, n.name),
        ];
      case 'screen':
        return [for (final x in c.project.screens) (x.id, x.name)];
      default:
        return [
          for (var i = 0; i < part.options.length; i++)
            (part.options[i], i < part.optionLabels.length ? part.optionLabels[i] : part.options[i]),
        ];
    }
  }

  @override
  Widget build(BuildContext context) {
    final opts = _options();
    final value = block.fields[part.name]?.toString();
    final current = opts.where((o) => o.$1 == value).firstOrNull;
    final missing = current == null;
    final label =
        current?.$2 ??
        (part.fieldKind == 'var'
            ? 'o\'zgaruvchi?'
            : part.fieldKind == 'widget'
            ? 'widget?'
            : '?');
    final chip = Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: missing && !readOnly ? Colors.red.shade400 : _darken(color, 0.12),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(label, style: _labelStyle),
          if (!readOnly) const Icon(Icons.arrow_drop_down, color: Colors.white, size: 16),
        ],
      ),
    );
    if (readOnly) return chip;
    return PopupMenuButton<String>(
      tooltip: '',
      onSelected: (v) => c.setField(block, part.name, v),
      itemBuilder: (_) => opts.isEmpty
          ? [
              PopupMenuItem<String>(
                enabled: false,
                child: Text(
                  part.fieldKind == 'var'
                      ? 'Avval mos o\'zgaruvchi yarating'
                      : part.fieldKind == 'widget'
                      ? 'Ekranda mos widget yo\'q'
                      : 'Bo\'sh',
                ),
              ),
            ]
          : [
              for (final o in opts)
                PopupMenuItem(
                  value: o.$1,
                  child: Row(
                    children: [
                      if (part.fieldKind == 'widget')
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: Icon(specOf(c.screen.findNode(o.$1)?.type ?? 'text').icon, size: 18),
                        ),
                      Text(o.$2),
                    ],
                  ),
                ),
            ],
      child: chip,
    );
  }
}

/// Bloklar ketma-ketligi: bloklar orasida tashlash nuqtalari bor.
class BlockStackView extends StatelessWidget {
  const BlockStackView({super.key, required this.c, required this.list, this.emptyHint});

  final EditorController c;
  final List<Block> list;
  final String? emptyHint;

  @override
  Widget build(BuildContext context) {
    final children = <Widget>[];
    for (var i = 0; i <= list.length; i++) {
      children.add(
        _Gap(c: c, list: list, index: i, last: i == list.length, hint: list.isEmpty ? emptyHint : null),
      );
      if (i < list.length) {
        final b = list[i];
        children.add(
          Draggable<Object>(
            data: BlockDrag(b, fromPalette: false),
            feedback: Material(
              color: Colors.transparent,
              child: BlockView(c: c, block: b, readOnly: true),
            ),
            childWhenDragging: Opacity(
              opacity: 0.3,
              child: BlockView(c: c, block: b, readOnly: true),
            ),
            child: BlockView(c: c, block: b),
          ),
        );
      }
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: children,
    );
  }
}

class _Gap extends StatelessWidget {
  const _Gap({required this.c, required this.list, required this.index, required this.last, this.hint});
  final EditorController c;
  final List<Block> list;
  final int index;
  final bool last;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    return DragTarget<Object>(
      onWillAcceptWithDetails: (d) => d.data is BlockDrag && c.canInsertInto(d.data as BlockDrag, list),
      onAcceptWithDetails: (d) => c.insertBlock(d.data as BlockDrag, list, index),
      builder: (context, cand, _) {
        final active = cand.isNotEmpty;
        final t = Theme.of(context);
        return AnimatedContainer(
          duration: const Duration(milliseconds: 120),
          width: active ? 160 : (hint != null ? 220 : (last ? 160 : 120)),
          height: active ? 30 : (hint != null ? 40 : (last ? 22 : 4)),
          margin: const EdgeInsets.symmetric(vertical: 1),
          alignment: Alignment.centerLeft,
          decoration: BoxDecoration(
            color: active ? t.colorScheme.primary.withValues(alpha: 0.25) : null,
            borderRadius: BorderRadius.circular(5),
            border: active ? Border.all(color: t.colorScheme.primary, width: 1.5) : null,
          ),
          child: hint != null && !active
              ? Padding(
                  padding: const EdgeInsets.only(left: 8),
                  child: Text(hint!, style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.outline)),
                )
              : null,
        );
      },
    );
  }
}

/// Hodisa sarlavhasi ("shlyapa" blok).
class HatBlock extends StatelessWidget {
  const HatBlock({super.key, required this.label, required this.color});
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 14, 16, 10),
      decoration: ShapeDecoration(
        color: color,
        shape: const _HatBorder(),
        shadows: [BoxShadow(color: _darken(color, 0.3), offset: const Offset(0, 1.5))],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.bolt, color: Colors.white, size: 18),
          const SizedBox(width: 6),
          Text(label, style: _labelStyle.copyWith(fontSize: 14)),
        ],
      ),
    );
  }
}

class _HatBorder extends ShapeBorder {
  const _HatBorder();

  @override
  EdgeInsetsGeometry get dimensions => EdgeInsets.zero;

  @override
  Path getInnerPath(Rect rect, {TextDirection? textDirection}) => getOuterPath(rect);

  @override
  Path getOuterPath(Rect rect, {TextDirection? textDirection}) {
    final base = const PuzzleBorder(top: false).getOuterPath(rect);
    final cap = Path()
      ..addRRect(
        RRect.fromRectAndCorners(
          Rect.fromLTWH(rect.left, rect.top, rect.width.clamp(0, 160).toDouble(), 16),
          topLeft: const Radius.circular(14),
          topRight: const Radius.circular(14),
        ),
      );
    return Path.combine(PathOperation.union, base, cap);
  }

  @override
  void paint(Canvas canvas, Rect rect, {TextDirection? textDirection}) {}

  @override
  ShapeBorder scale(double t) => this;
}

/// Hodisa nomi (UI uchun).
String eventLabel(ScreenModel s, String key) {
  if (key == screenInitEvent) return 'Ekran ochilganda';
  final parts = key.split(':');
  final n = s.findNode(parts.first);
  if (n == null) return key;
  final ev = specOf(n.type).events.where((e) => e.key == parts.last).firstOrNull;
  return '${n.name} · ${ev?.label ?? parts.last}';
}
