import 'package:flutter/material.dart';

import '../model/project.dart';
import '../model/widget_catalog.dart';
import 'design_canvas.dart';
import 'editor_controller.dart';
import 'widgets/color_field.dart';

/// Chap panel: widget palitrasi.
class WidgetPalette extends StatelessWidget {
  const WidgetPalette({super.key, required this.c});
  final EditorController c;

  @override
  Widget build(BuildContext context) {
    final cats = <String, List<WidgetSpec>>{};
    for (final s in widgetCatalog) {
      cats.putIfAbsent(s.category, () => []).add(s);
    }
    final t = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(8),
      children: [
        for (final e in cats.entries) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 10, 4, 6),
            child: Text(
              e.key.toUpperCase(),
              style: t.textTheme.labelSmall?.copyWith(
                letterSpacing: 1.2,
                color: t.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          for (final s in e.value)
            Draggable<Object>(
              data: NewWidgetDrag(s.type),
              feedback: DragChip(icon: s.icon, label: s.label),
              child: Card(
                margin: const EdgeInsets.symmetric(vertical: 2),
                elevation: 0,
                color: t.colorScheme.surfaceContainerHigh,
                child: ListTile(
                  dense: true,
                  visualDensity: VisualDensity.compact,
                  leading: Icon(s.icon, size: 20, color: t.colorScheme.primary),
                  title: Text(s.label, style: const TextStyle(fontSize: 13)),
                  onTap: () => c.addToSelection(s.type),
                  mouseCursor: SystemMouseCursors.grab,
                ),
              ),
            ),
        ],
        const SizedBox(height: 12),
        Text(
          'Sudrab kanvasga tashlang yoki bosing — tanlangan konteynerga qo\'shiladi.',
          style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.onSurfaceVariant),
        ),
      ],
    );
  }
}

/// Widget daraxti (outline).
class WidgetTree extends StatelessWidget {
  const WidgetTree({super.key, required this.c});
  final EditorController c;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    void add(WidgetNode n, int depth) {
      rows.add(_TreeRow(c: c, node: n, depth: depth));
      for (final ch in n.children) {
        add(ch, depth + 1);
      }
    }

    add(c.screen.root, 0);
    return ListView(padding: const EdgeInsets.symmetric(vertical: 4), children: rows);
  }
}

class _TreeRow extends StatelessWidget {
  const _TreeRow({required this.c, required this.node, required this.depth});
  final EditorController c;
  final WidgetNode node;
  final int depth;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final spec = specOf(node.type);
    final selected = c.selectedNodeId == node.id;
    final isRoot = node.id == c.screen.root.id;
    final eventCount = c.screen.events.entries
        .where((e) => e.key.startsWith('${node.id}:') && e.value.isNotEmpty)
        .length;

    Widget row = DragTarget<Object>(
      onWillAcceptWithDetails: (d) => c.canDrop(node.id, d.data),
      onAcceptWithDetails: (d) => c.drop(node.id, d.data),
      builder: (context, cand, _) => Material(
        color: cand.isNotEmpty
            ? Colors.green.withValues(alpha: 0.15)
            : selected
            ? t.colorScheme.secondaryContainer
            : Colors.transparent,
        child: InkWell(
          onTap: () => c.select(node.id),
          child: Padding(
            padding: EdgeInsets.only(left: 8.0 + depth * 14, right: 8, top: 5, bottom: 5),
            child: Row(
              children: [
                Icon(spec.icon, size: 16, color: t.colorScheme.primary),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    isRoot ? 'Ekran (root)' : node.name,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 13, fontWeight: selected ? FontWeight.w600 : null),
                  ),
                ),
                if (eventCount > 0)
                  Tooltip(
                    message: 'Mantiq bor',
                    child: Icon(Icons.bolt, size: 14, color: t.colorScheme.tertiary),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
    if (!isRoot) {
      row = Draggable<Object>(
        data: MoveNodeDrag(node.id),
        feedback: DragChip(icon: spec.icon, label: node.name),
        child: row,
      );
    }
    return row;
  }
}

/// O'ng panel: tanlangan widget yoki ekran xususiyatlari.
class PropertiesPanel extends StatelessWidget {
  const PropertiesPanel({super.key, required this.c});
  final EditorController c;

  @override
  Widget build(BuildContext context) {
    final n = c.selectedNode;
    if (n == null || n.id == c.screen.root.id) {
      return _ScreenProps(c: c, root: c.screen.root);
    }
    return _NodeProps(key: ValueKey(n.id), c: c, n: n);
  }
}

class _Section extends StatelessWidget {
  const _Section(this.title, this.children);
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              title.toUpperCase(),
              style: t.textTheme.labelSmall?.copyWith(
                letterSpacing: 1.2,
                color: t.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          ...children,
        ],
      ),
    );
  }
}

class _ScreenProps extends StatelessWidget {
  const _ScreenProps({required this.c, required this.root});
  final EditorController c;
  final WidgetNode root;

  @override
  Widget build(BuildContext context) {
    final s = c.screen;
    final rootSpec = specOf('column');
    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        _Section('Ekran', [
          CommitTextField(
            key: ValueKey('title-${s.id}'),
            label: 'Sarlavha',
            value: s.title,
            onCommit: (v) => c.mutate(() => s.title = v),
          ),
          const SizedBox(height: 8),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            dense: true,
            title: const Text('AppBar ko\'rsatish'),
            value: s.showAppBar,
            onChanged: (v) => c.mutate(() => s.showAppBar = v),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            dense: true,
            title: const Text('Aylantiriladigan (scroll)'),
            subtitle: const Text('O\'chirilsa, ustunda Expanded ishlaydi'),
            value: s.scrollable,
            onChanged: (v) => c.mutate(() => s.scrollable = v),
          ),
          ColorField(label: 'Fon rangi', value: s.bgColor, onChanged: (v) => c.mutate(() => s.bgColor = v)),
        ]),
        _Section('Asosiy ustun (root)', [
          for (final p in rootSpec.props.where((p) => p.key != 'visible'))
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: PropEditor(c: c, n: root, spec: p),
            ),
        ]),
        _Section('Hodisalar', [
          OutlinedButton.icon(
            icon: const Icon(Icons.bolt, size: 18),
            label: const Text('Ekran ochilganda'),
            onPressed: () => c.openEvent('screen:init'),
          ),
        ]),
      ],
    );
  }
}

class _NodeProps extends StatelessWidget {
  const _NodeProps({super.key, required this.c, required this.n});
  final EditorController c;
  final WidgetNode n;

  @override
  Widget build(BuildContext context) {
    final spec = specOf(n.type);
    final t = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        Row(
          children: [
            Icon(spec.icon, color: t.colorScheme.primary),
            const SizedBox(width: 8),
            Expanded(child: Text(spec.label, style: t.textTheme.titleSmall)),
          ],
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 4,
          children: [
            IconButton.filledTonal(
              tooltip: 'Yuqoriga',
              icon: const Icon(Icons.arrow_upward, size: 18),
              onPressed: () => c.moveNode(n.id, -1),
            ),
            IconButton.filledTonal(
              tooltip: 'Pastga',
              icon: const Icon(Icons.arrow_downward, size: 18),
              onPressed: () => c.moveNode(n.id, 1),
            ),
            IconButton.filledTonal(
              tooltip: 'Nusxa (Ctrl+D)',
              icon: const Icon(Icons.copy, size: 18),
              onPressed: () => c.duplicateNode(n.id),
            ),
            PopupMenuButton<String>(
              tooltip: 'O\'rab olish',
              icon: const Icon(Icons.select_all, size: 20),
              onSelected: (v) => c.wrapNode(n.id, v),
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'container', child: Text('Konteyner bilan o\'rash')),
                PopupMenuItem(value: 'card', child: Text('Karta bilan o\'rash')),
                PopupMenuItem(value: 'row', child: Text('Qator bilan o\'rash')),
                PopupMenuItem(value: 'column', child: Text('Ustun bilan o\'rash')),
                PopupMenuItem(value: 'expanded', child: Text('Expanded bilan o\'rash')),
              ],
            ),
            IconButton.filledTonal(
              tooltip: 'O\'chirish (Delete)',
              style: IconButton.styleFrom(foregroundColor: t.colorScheme.error),
              icon: const Icon(Icons.delete_outline, size: 18),
              onPressed: () => c.deleteNode(n.id),
            ),
          ],
        ),
        const SizedBox(height: 12),
        _Section('Identifikator', [
          CommitTextField(
            label: 'Nom (kodda)',
            value: n.name,
            validator: (v) => v == n.name ? null : c.renameNode(n, v),
            onCommit: (_) {},
          ),
        ]),
        _Section('Xususiyatlar', [
          for (final p in spec.props)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: PropEditor(c: c, n: n, spec: p),
            ),
        ]),
        if (spec.events.isNotEmpty)
          _Section('Hodisalar', [
            for (final e in spec.events)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: OutlinedButton.icon(
                  icon: Icon(
                    Icons.bolt,
                    size: 18,
                    color: (c.screen.events['${n.id}:${e.key}']?.isNotEmpty ?? false)
                        ? t.colorScheme.tertiary
                        : null,
                  ),
                  label: Text(e.label),
                  onPressed: () => c.openEvent('${n.id}:${e.key}'),
                ),
              ),
          ]),
      ],
    );
  }
}

/// Bitta xususiyat muharriri.
class PropEditor extends StatelessWidget {
  const PropEditor({super.key, required this.c, required this.n, required this.spec});
  final EditorController c;
  final WidgetNode n;
  final PropSpec spec;

  @override
  Widget build(BuildContext context) {
    final v = n.props[spec.key];
    switch (spec.type) {
      case PropType.text:
      case PropType.multiline:
        return CommitTextField(
          key: ValueKey('${n.id}-${spec.key}'),
          label: spec.label,
          value: v?.toString() ?? '',
          multiline: spec.type == PropType.multiline,
          live: true,
          onCommit: (s) => c.setProp(n, spec.key, s),
        );
      case PropType.number:
        return CommitTextField(
          key: ValueKey('${n.id}-${spec.key}'),
          label: spec.label,
          value: v == null ? '' : _fmtNum(v),
          hint: 'avto',
          number: true,
          live: true,
          onCommit: (s) => c.setProp(n, spec.key, s.trim().isEmpty ? null : num.tryParse(s)),
        );
      case PropType.boolean:
        return SwitchListTile(
          contentPadding: EdgeInsets.zero,
          dense: true,
          title: Text(spec.label),
          value: v == true,
          onChanged: (b) => c.setProp(n, spec.key, b),
        );
      case PropType.choice:
        return DropdownButtonFormField<String>(
          initialValue: spec.choices.contains(v) ? v as String : spec.choices.first,
          isDense: true,
          decoration: InputDecoration(labelText: spec.label, border: const OutlineInputBorder()),
          items: [
            for (final ch in spec.choices) DropdownMenuItem(value: ch, child: Text(spec.choiceLabel(ch))),
          ],
          onChanged: (s) => c.setProp(n, spec.key, s),
        );
      case PropType.color:
        return ColorField(
          label: spec.label,
          value: v?.toString() ?? '',
          onChanged: (s) => c.setProp(n, spec.key, s),
        );
      case PropType.icon:
        return _IconPicker(value: v?.toString() ?? 'star', onChanged: (s) => c.setProp(n, spec.key, s));
    }
  }

  static String _fmtNum(dynamic v) {
    if (v is double && v == v.truncateToDouble()) return v.toInt().toString();
    return v.toString();
  }
}

class _IconPicker extends StatelessWidget {
  const _IconPicker({required this.value, required this.onChanged});
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return InputDecorator(
      decoration: const InputDecoration(labelText: 'Ikonka', border: OutlineInputBorder()),
      child: Wrap(
        spacing: 2,
        runSpacing: 2,
        children: [
          for (final e in kIcons.entries)
            Tooltip(
              message: e.key,
              child: InkWell(
                borderRadius: BorderRadius.circular(6),
                onTap: () => onChanged(e.key),
                child: Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    color: e.key == value ? t.colorScheme.primaryContainer : null,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Icon(e.value, size: 20),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Fokus yo'qolganda yoki Enter bosilganda qiymatni saqlaydigan maydon.
/// [live] bo'lsa har o'zgarishda saqlaydi (preview darhol yangilanadi).
class CommitTextField extends StatefulWidget {
  const CommitTextField({
    super.key,
    required this.label,
    required this.value,
    required this.onCommit,
    this.validator,
    this.multiline = false,
    this.number = false,
    this.live = false,
    this.hint,
  });

  final String label;
  final String value;
  final String? hint;
  final ValueChanged<String> onCommit;

  /// Xato matnini qaytaradi; null bo'lsa qabul qilindi.
  final String? Function(String)? validator;
  final bool multiline;
  final bool number;
  final bool live;

  @override
  State<CommitTextField> createState() => _CommitTextFieldState();
}

class _CommitTextFieldState extends State<CommitTextField> {
  late final _ctl = TextEditingController(text: widget.value);
  final _focus = FocusNode();
  String? _error;

  @override
  void initState() {
    super.initState();
    _focus.addListener(() {
      if (!_focus.hasFocus) _commit();
    });
  }

  @override
  void didUpdateWidget(CommitTextField old) {
    super.didUpdateWidget(old);
    if (!_focus.hasFocus && widget.value != _ctl.text) _ctl.text = widget.value;
  }

  @override
  void dispose() {
    _ctl.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _commit() {
    final v = _ctl.text;
    if (widget.validator != null) {
      final err = widget.validator!(v);
      setState(() => _error = err);
      if (err != null) return;
    }
    if (v != widget.value) widget.onCommit(v);
  }

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: _ctl,
      focusNode: _focus,
      minLines: 1,
      maxLines: widget.multiline ? 5 : 1,
      keyboardType: widget.number ? const TextInputType.numberWithOptions(decimal: true, signed: true) : null,
      style: const TextStyle(fontSize: 14),
      decoration: InputDecoration(
        labelText: widget.label,
        hintText: widget.hint,
        isDense: true,
        errorText: _error,
        errorMaxLines: 3,
        border: const OutlineInputBorder(),
      ),
      onChanged: widget.live
          ? (v) {
              if (widget.number && v.trim().isNotEmpty && num.tryParse(v) == null) return;
              widget.onCommit(v);
            }
          : null,
      onSubmitted: (_) => _commit(),
    );
  }
}
