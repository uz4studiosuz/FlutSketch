import 'package:flutter/material.dart';

import '../../model/widget_catalog.dart';

const _swatches = [
  '',
  '#FFFFFF',
  '#000000',
  '#9E9E9E',
  '#F44336',
  '#E91E63',
  '#9C27B0',
  '#673AB7',
  '#3F51B5',
  '#2196F3',
  '#03A9F4',
  '#00BCD4',
  '#009688',
  '#4CAF50',
  '#8BC34A',
  '#CDDC39',
  '#FFEB3B',
  '#FFC107',
  '#FF9800',
  '#FF5722',
  '#795548',
  '#607D8B',
  '#E8EAF6',
  '#FCE4EC',
  '#E0F2F1',
  '#FFF8E1',
];

/// Rang tanlash: tayyor ranglar + hex kiritish. Bo'sh qiymat — tema rangi.
class ColorField extends StatelessWidget {
  const ColorField({super.key, required this.label, required this.value, required this.onChanged});
  final String label;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final color = parseHexColor(value);
    return InkWell(
      borderRadius: BorderRadius.circular(4),
      onTap: () async {
        final picked = await showDialog<String>(
          context: context,
          builder: (_) => _ColorDialog(initial: value),
        );
        if (picked != null) onChanged(picked);
      },
      child: InputDecorator(
        decoration: InputDecoration(labelText: label, isDense: true, border: const OutlineInputBorder()),
        child: Row(
          children: [
            _Swatch(color: color, size: 20),
            const SizedBox(width: 8),
            Text(value.isEmpty ? 'Tema rangi' : value, style: const TextStyle(fontSize: 14)),
          ],
        ),
      ),
    );
  }
}

class _Swatch extends StatelessWidget {
  const _Swatch({required this.color, this.size = 28, this.selected = false});
  final Color? color;
  final double size;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        border: Border.all(
          color: selected ? t.colorScheme.primary : t.colorScheme.outlineVariant,
          width: selected ? 3 : 1,
        ),
      ),
      child: color == null ? Icon(Icons.format_color_reset, size: size * 0.6) : null,
    );
  }
}

class _ColorDialog extends StatefulWidget {
  const _ColorDialog({required this.initial});
  final String initial;

  @override
  State<_ColorDialog> createState() => _ColorDialogState();
}

class _ColorDialogState extends State<_ColorDialog> {
  late String value = widget.initial;
  late final _ctl = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final valid = value.isEmpty || parseHexColor(value) != null;
    return AlertDialog(
      title: const Text('Rang tanlash'),
      content: SizedBox(
        width: 320,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final s in _swatches)
                  InkWell(
                    customBorder: const CircleBorder(),
                    onTap: () => setState(() {
                      value = s;
                      _ctl.text = s;
                    }),
                    child: _Swatch(color: parseHexColor(s), selected: s == value),
                  ),
              ],
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _ctl,
              decoration: InputDecoration(
                labelText: 'Hex (#RRGGBB)',
                border: const OutlineInputBorder(),
                errorText: valid ? null : 'Noto\'g\'ri format',
                prefixIcon: Padding(
                  padding: const EdgeInsets.all(10),
                  child: _Swatch(color: parseHexColor(value), size: 20),
                ),
              ),
              onChanged: (v) => setState(() => value = v.trim().toUpperCase()),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Bekor')),
        FilledButton(
          onPressed: valid
              ? () {
                  var v = value;
                  if (v.isNotEmpty && !v.startsWith('#')) v = '#$v';
                  Navigator.pop(context, v);
                }
              : null,
          child: const Text('Tanlash'),
        ),
      ],
    );
  }
}
