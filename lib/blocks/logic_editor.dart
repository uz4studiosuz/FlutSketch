import 'package:flutter/material.dart';

import '../editor/editor_controller.dart';
import '../model/block_catalog.dart';
import '../model/widget_catalog.dart';
import 'block_view.dart';

/// Mantiq muharriri: blok palitrasi | hodisalar | ish maydoni.
class LogicEditor extends StatefulWidget {
  const LogicEditor({super.key, required this.c});
  final EditorController c;

  @override
  State<LogicEditor> createState() => _LogicEditorState();
}

class _LogicEditorState extends State<LogicEditor> {
  String category = 'view';

  EditorController get c => widget.c;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Row(
      children: [
        SizedBox(width: 300, child: _palette(t)),
        VerticalDivider(width: 1, color: t.dividerColor),
        SizedBox(width: 220, child: _events(t)),
        VerticalDivider(width: 1, color: t.dividerColor),
        Expanded(child: _workspace(t)),
      ],
    );
  }

  // ------------------------------------------------------------ palitra

  Widget _palette(ThemeData t) {
    final specs = blockCatalog.where((b) => b.category == category).toList();
    return Row(
      children: [
        Container(
          width: 74,
          color: t.colorScheme.surfaceContainer,
          child: ListView(
            padding: const EdgeInsets.symmetric(vertical: 6),
            children: [
              for (final cat in blockCategories)
                InkWell(
                  onTap: () => setState(() => category = cat.key),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    color: category == cat.key ? t.colorScheme.surfaceContainerHighest : null,
                    child: Column(
                      children: [
                        CircleAvatar(
                          radius: 14,
                          backgroundColor: cat.color,
                          child: Icon(cat.icon, size: 16, color: Colors.white),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          cat.label,
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 10.5),
                          maxLines: 2,
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(10),
            children: [
              if (category == 'var' || category == 'list') _variables(t),
              for (final s in specs)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Align(alignment: Alignment.centerLeft, child: _paletteBlock(s)),
                ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _paletteBlock(BlockSpec s) {
    final b = s.create(screen: c.screen);
    final view = BlockView(c: c, block: b, readOnly: true);
    return Draggable<Object>(
      data: BlockDrag(b, fromPalette: true),
      feedback: Material(color: Colors.transparent, child: view),
      child: MouseRegion(
        cursor: SystemMouseCursors.grab,
        child: GestureDetector(
          onTap: s.isStatement
              ? () => c.insertBlock(
                  BlockDrag(s.create(screen: c.screen), fromPalette: true),
                  c.stackFor(c.eventKey),
                  c.stackFor(c.eventKey).length,
                )
              : null,
          child: view,
        ),
      ),
    );
  }

  Widget _variables(ThemeData t) {
    final vars = c.screen.variables;
    const typeLabels = {'number': 'son', 'text': 'matn', 'bool': 'mantiqiy', 'list': 'ro\'yxat'};
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          FilledButton.tonalIcon(
            icon: const Icon(Icons.add),
            label: const Text('O\'zgaruvchi qo\'shish'),
            onPressed: () => showDialog<void>(
              context: context,
              builder: (_) => _AddVarDialog(c: c),
            ),
          ),
          const SizedBox(height: 6),
          for (final v in vars)
            ListTile(
              dense: true,
              contentPadding: const EdgeInsets.only(left: 6),
              leading: Icon(Icons.data_object, size: 18, color: categoryOf('var').color),
              title: Text(v.name),
              subtitle: Text('${typeLabels[v.type]} = ${v.initial.isEmpty ? '—' : v.initial}'),
              trailing: IconButton(
                icon: const Icon(Icons.close, size: 18),
                tooltip: 'O\'chirish',
                onPressed: () => c.deleteVariable(v.name),
              ),
            ),
          if (vars.isEmpty)
            Text('Hali o\'zgaruvchi yo\'q', style: t.textTheme.bodySmall, textAlign: TextAlign.center),
          const Divider(height: 20),
        ],
      ),
    );
  }

  // ------------------------------------------------------------ hodisalar

  Widget _events(ThemeData t) {
    final s = c.screen;
    final items = <(String, String, IconData)>[
      (screenInitEvent, 'Ekran ochilganda', Icons.phone_android),
      for (final n in s.root.walk())
        for (final e in specOf(n.type).events)
          ('${n.id}:${e.key}', '${n.name} · ${e.label}', specOf(n.type).icon),
    ];
    return ListView(
      padding: const EdgeInsets.symmetric(vertical: 8),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
          child: Text(
            'HODISALAR',
            style: t.textTheme.labelSmall?.copyWith(
              letterSpacing: 1.2,
              color: t.colorScheme.onSurfaceVariant,
            ),
          ),
        ),
        for (final it in items)
          ListTile(
            dense: true,
            selected: c.eventKey == it.$1,
            selectedTileColor: t.colorScheme.secondaryContainer,
            leading: Icon(it.$3, size: 18),
            title: Text(it.$2, style: const TextStyle(fontSize: 13)),
            trailing: (s.events[it.$1]?.isNotEmpty ?? false)
                ? CircleAvatar(
                    radius: 10,
                    backgroundColor: t.colorScheme.tertiary,
                    child: Text(
                      '${s.events[it.$1]!.length}',
                      style: TextStyle(fontSize: 10, color: t.colorScheme.onTertiary),
                    ),
                  )
                : null,
            onTap: () => c.openEvent(it.$1),
          ),
        if (items.length == 1)
          Padding(
            padding: const EdgeInsets.all(12),
            child: Text(
              'Tugma, kiritish maydoni yoki kalit qo\'shsangiz, ularning hodisalari shu yerda chiqadi.',
              style: t.textTheme.bodySmall,
            ),
          ),
      ],
    );
  }

  // ------------------------------------------------------------ ish maydoni

  Widget _workspace(ThemeData t) {
    final key = c.eventKey;
    final s = c.screen;
    final valid = key == screenInitEvent || s.findNode(key.split(':').first) != null;
    if (!valid) {
      return const Center(child: Text('Hodisani tanlang'));
    }
    final list = c.stackFor(key);
    return Stack(
      children: [
        Positioned.fill(child: CustomPaint(painter: _GridPainter(t.colorScheme.outlineVariant))),
        Positioned.fill(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(28),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  HatBlock(label: eventLabel(s, key), color: const Color(0xFFCF8B17)),
                  BlockStackView(c: c, list: list, emptyHint: 'Chapdan bloklarni shu yerga sudrang'),
                  const SizedBox(height: 200),
                ],
              ),
            ),
          ),
        ),
        Positioned(right: 20, bottom: 20, child: _Trash(c: c)),
        Positioned(
          left: 16,
          bottom: 16,
          child: Text(
            'O\'ng tugma / uzoq bosish: nusxa, o\'chirish',
            style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.outline),
          ),
        ),
      ],
    );
  }
}

class _Trash extends StatelessWidget {
  const _Trash({required this.c});
  final EditorController c;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return DragTarget<Object>(
      onWillAcceptWithDetails: (d) => d.data is BlockDrag && !(d.data as BlockDrag).fromPalette,
      onAcceptWithDetails: (d) => c.deleteBlock((d.data as BlockDrag).block),
      builder: (context, cand, _) => AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        width: cand.isEmpty ? 56 : 76,
        height: cand.isEmpty ? 56 : 76,
        decoration: BoxDecoration(
          color: cand.isEmpty ? t.colorScheme.surfaceContainerHighest : t.colorScheme.errorContainer,
          shape: BoxShape.circle,
          boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 8)],
        ),
        child: Icon(
          Icons.delete_outline,
          color: cand.isEmpty ? t.colorScheme.onSurfaceVariant : t.colorScheme.error,
          size: 28,
        ),
      ),
    );
  }
}

class _GridPainter extends CustomPainter {
  _GridPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..color = color.withValues(alpha: 0.5);
    for (double x = 0; x < size.width; x += 24) {
      for (double y = 0; y < size.height; y += 24) {
        canvas.drawCircle(Offset(x, y), 1, p);
      }
    }
  }

  @override
  bool shouldRepaint(_GridPainter old) => old.color != color;
}

class _AddVarDialog extends StatefulWidget {
  const _AddVarDialog({required this.c});
  final EditorController c;

  @override
  State<_AddVarDialog> createState() => _AddVarDialogState();
}

class _AddVarDialogState extends State<_AddVarDialog> {
  final _name = TextEditingController();
  final _initial = TextEditingController();
  String type = 'number';
  String? error;

  @override
  void dispose() {
    _name.dispose();
    _initial.dispose();
    super.dispose();
  }

  void _submit() {
    final err = widget.c.addVariable(_name.text.trim(), type, _initial.text.trim());
    if (err != null) {
      setState(() => error = err);
    } else {
      Navigator.pop(context);
    }
  }

  @override
  Widget build(BuildContext context) {
    const hints = {
      'number': '0',
      'text': 'Salom',
      'bool': 'true yoki false',
      'list': 'olma, nok, 3 (vergul bilan)',
    };
    return AlertDialog(
      title: const Text('Yangi o\'zgaruvchi'),
      content: SizedBox(
        width: 340,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _name,
              autofocus: true,
              decoration: InputDecoration(
                labelText: 'Nomi',
                errorText: error,
                border: const OutlineInputBorder(),
              ),
              onSubmitted: (_) => _submit(),
            ),
            const SizedBox(height: 12),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'number', label: Text('Son')),
                ButtonSegment(value: 'text', label: Text('Matn')),
                ButtonSegment(value: 'bool', label: Text('Ha/Yo\'q')),
                ButtonSegment(value: 'list', label: Text('Ro\'yxat')),
              ],
              selected: {type},
              showSelectedIcon: false,
              onSelectionChanged: (s) => setState(() => type = s.first),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _initial,
              decoration: InputDecoration(
                labelText: 'Boshlang\'ich qiymat',
                hintText: hints[type],
                border: const OutlineInputBorder(),
              ),
              onSubmitted: (_) => _submit(),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Bekor')),
        FilledButton(onPressed: _submit, child: const Text('Qo\'shish')),
      ],
    );
  }
}
