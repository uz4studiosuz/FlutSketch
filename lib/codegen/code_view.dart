import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../editor/editor_controller.dart';
import '../export/file_io.dart';
import 'dart_generator.dart';

/// Generatsiya qilingan kodni ko'rish.
class CodeView extends StatefulWidget {
  const CodeView({super.key, required this.c});
  final EditorController c;

  @override
  State<CodeView> createState() => _CodeViewState();
}

class _CodeViewState extends State<CodeView> {
  String? selected;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final result = DartGenerator(widget.c.project).generate();
    final files = result.files;
    final file = files.firstWhere(
      (f) => f.path == selected,
      orElse: () => files.firstWhere((f) => f.path.startsWith('lib/screens/'), orElse: () => files.first),
    );

    return Row(
      children: [
        SizedBox(
          width: 260,
          child: Column(
            children: [
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  children: [
                    for (final f in files)
                      ListTile(
                        dense: true,
                        selected: f.path == file.path,
                        selectedTileColor: t.colorScheme.secondaryContainer,
                        leading: Icon(
                          f.path.endsWith('.dart')
                              ? Icons.code
                              : f.path.endsWith('.md')
                              ? Icons.description_outlined
                              : Icons.settings_outlined,
                          size: 18,
                        ),
                        title: Text(f.path, style: const TextStyle(fontSize: 13)),
                        onTap: () => setState(() => selected = f.path),
                      ),
                  ],
                ),
              ),
              if (result.warnings.isNotEmpty)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.all(8),
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: t.colorScheme.errorContainer,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Ogohlantirishlar (${result.warnings.length})',
                        style: TextStyle(fontWeight: FontWeight.bold, color: t.colorScheme.onErrorContainer),
                      ),
                      const SizedBox(height: 4),
                      for (final w in result.warnings.toSet().take(8))
                        Text('• $w', style: TextStyle(fontSize: 12, color: t.colorScheme.onErrorContainer)),
                    ],
                  ),
                ),
              Padding(
                padding: const EdgeInsets.all(8),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    icon: const Icon(Icons.archive_outlined),
                    label: const Text('ZIP yuklab olish'),
                    onPressed: () => exportZip(widget.c.project),
                  ),
                ),
              ),
            ],
          ),
        ),
        VerticalDivider(width: 1, color: t.dividerColor),
        Expanded(
          child: Container(
            color: const Color(0xFF1E1F22),
            child: Column(
              children: [
                Container(
                  color: const Color(0xFF2B2D30),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  child: Row(
                    children: [
                      Text(file.path, style: const TextStyle(color: Colors.white70, fontSize: 13)),
                      const Spacer(),
                      Text(
                        '${'\n'.allMatches(file.content).length + 1} qator',
                        style: const TextStyle(color: Colors.white38, fontSize: 12),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        tooltip: 'Nusxa olish',
                        icon: const Icon(Icons.copy, size: 18, color: Colors.white70),
                        onPressed: () {
                          Clipboard.setData(ClipboardData(text: file.content));
                          ScaffoldMessenger.of(
                            context,
                          ).showSnackBar(const SnackBar(content: Text('Kod nusxalandi')));
                        },
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: LayoutBuilder(
                    builder: (context, cons) => SingleChildScrollView(
                      padding: const EdgeInsets.all(16),
                      child: SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: ConstrainedBox(
                          constraints: BoxConstraints(
                            minWidth: (cons.maxWidth - 32).clamp(0, double.infinity),
                          ),
                          child: SelectableText.rich(
                            highlightDart(file.content),
                            style: const TextStyle(
                              fontFamily: 'monospace',
                              fontFamilyFallback: ['Consolas', 'Menlo', 'Courier New'],
                              fontSize: 13,
                              height: 1.45,
                              color: Color(0xFFBCBEC4),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

const _keywords = {
  'import',
  'class',
  'extends',
  'const',
  'final',
  'var',
  'void',
  'return',
  'if',
  'else',
  'for',
  'while',
  'async',
  'await',
  'try',
  'finally',
  'super',
  'true',
  'false',
  'null',
  'new',
  'this',
  'override',
  'late',
  'static',
  'switch',
  'case',
  'default',
  'break',
};

final _token = RegExp(r"(//[^\n]*)|('(?:\\.|[^'\\])*')|(@\w+)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)");

/// Juda sodda Dart sintaksis bo'yog'i.
TextSpan highlightDart(String src) {
  final spans = <TextSpan>[];
  var last = 0;
  for (final m in _token.allMatches(src)) {
    if (m.start > last) spans.add(TextSpan(text: src.substring(last, m.start)));
    final s = m[0]!;
    Color? c;
    if (m[1] != null) {
      c = const Color(0xFF7A7E85);
    } else if (m[2] != null) {
      c = const Color(0xFF6AAB73);
    } else if (m[3] != null) {
      c = const Color(0xFFB3AE60);
    } else if (m[4] != null) {
      c = const Color(0xFF2AACB8);
    } else if (_keywords.contains(s)) {
      c = const Color(0xFFCF8E6D);
    } else if (s[0].toUpperCase() == s[0] && s[0] != '_') {
      c = const Color(0xFF56A8F5);
    }
    spans.add(
      TextSpan(
        text: s,
        style: c == null ? null : TextStyle(color: c),
      ),
    );
    last = m.end;
  }
  if (last < src.length) spans.add(TextSpan(text: src.substring(last)));
  return TextSpan(children: spans);
}
