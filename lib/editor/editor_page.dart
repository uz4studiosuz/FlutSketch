import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../blocks/logic_editor.dart';
import '../codegen/code_view.dart';
import '../export/file_io.dart';
import '../model/project.dart';
import '../storage/project_store.dart';
import 'design_canvas.dart';
import 'design_panels.dart';
import 'editor_controller.dart';
import 'run_panel.dart';
import 'widgets/color_field.dart';

class EditorPage extends StatefulWidget {
  const EditorPage({super.key, required this.project, required this.store});
  final Project project;
  final ProjectStore store;

  @override
  State<EditorPage> createState() => _EditorPageState();
}

class _EditorPageState extends State<EditorPage> {
  late final c = EditorController(widget.project, widget.store);
  DeviceKind device = DeviceKind.phone;

  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  void _toast(String m) => ScaffoldMessenger.of(
    context,
  ).showSnackBar(SnackBar(content: Text(m), duration: const Duration(seconds: 2)));

  Map<ShortcutActivator, VoidCallback> get _shortcuts => {
    const SingleActivator(LogicalKeyboardKey.keyZ, control: true): c.undo,
    const SingleActivator(LogicalKeyboardKey.keyZ, meta: true): c.undo,
    const SingleActivator(LogicalKeyboardKey.keyY, control: true): c.redo,
    const SingleActivator(LogicalKeyboardKey.keyZ, control: true, shift: true): c.redo,
    const SingleActivator(LogicalKeyboardKey.keyZ, meta: true, shift: true): c.redo,
    const SingleActivator(LogicalKeyboardKey.keyS, control: true): () async {
      await c.saveNow();
      _toast('Saqlandi');
    },
    const SingleActivator(LogicalKeyboardKey.delete): () {
      final n = c.selectedNode;
      if (c.tab == EditorTab.design && n != null) c.deleteNode(n.id);
    },
    const SingleActivator(LogicalKeyboardKey.keyD, control: true): () {
      final n = c.selectedNode;
      if (c.tab == EditorTab.design && n != null) c.duplicateNode(n.id);
    },
    const SingleActivator(LogicalKeyboardKey.f5): c.restartRun,
    const SingleActivator(LogicalKeyboardKey.escape): () => c.select(null),
  };

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: c,
      builder: (context, _) => CallbackShortcuts(
        bindings: _shortcuts,
        child: Focus(
          autofocus: true,
          child: Scaffold(
            body: Column(
              children: [
                _toolbar(context),
                const Divider(height: 1),
                Expanded(child: _body(context)),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _toolbar(BuildContext context) {
    final t = Theme.of(context);
    return Material(
      color: t.colorScheme.surfaceContainerLow,
      child: SizedBox(
        height: 56,
        child: Row(
          children: [
            const SizedBox(width: 4),
            IconButton(
              tooltip: 'Loyihalar',
              icon: const Icon(Icons.arrow_back),
              onPressed: () async {
                await c.saveNow();
                if (context.mounted) Navigator.pop(context);
              },
            ),
            const SizedBox(width: 4),
            Flexible(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(c.project.name, style: t.textTheme.titleSmall, overflow: TextOverflow.ellipsis),
                  Text(
                    c.project.packageId,
                    style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            _screenMenu(context),
            const SizedBox(width: 8),
            IconButton(
              tooltip: 'Bekor qilish (Ctrl+Z)',
              icon: const Icon(Icons.undo),
              onPressed: c.canUndo ? c.undo : null,
            ),
            IconButton(
              tooltip: 'Qaytarish (Ctrl+Y)',
              icon: const Icon(Icons.redo),
              onPressed: c.canRedo ? c.redo : null,
            ),
            const Spacer(),
            SegmentedButton<EditorTab>(
              segments: const [
                ButtonSegment(
                  value: EditorTab.design,
                  icon: Icon(Icons.design_services_outlined),
                  label: Text('Dizayn'),
                ),
                ButtonSegment(
                  value: EditorTab.logic,
                  icon: Icon(Icons.extension_outlined),
                  label: Text('Mantiq'),
                ),
                ButtonSegment(value: EditorTab.code, icon: Icon(Icons.code), label: Text('Kod')),
              ],
              selected: {c.tab},
              showSelectedIcon: false,
              onSelectionChanged: (s) => c.setTab(s.first),
            ),
            const Spacer(),
            IconButton(
              tooltip: device == DeviceKind.phone ? 'Planshet ko\'rinishi' : 'Telefon ko\'rinishi',
              icon: Icon(device == DeviceKind.phone ? Icons.tablet_mac : Icons.phone_android),
              onPressed: () =>
                  setState(() => device = device == DeviceKind.phone ? DeviceKind.tablet : DeviceKind.phone),
            ),
            if (c.tab == EditorTab.design)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: c.running
                    ? FilledButton.tonalIcon(
                        icon: const Icon(Icons.stop),
                        label: const Text('To\'xtatish'),
                        onPressed: () => c.setRunning(false),
                      )
                    : FilledButton.icon(
                        icon: const Icon(Icons.play_arrow),
                        label: const Text('Ishga tushirish'),
                        style: FilledButton.styleFrom(backgroundColor: Colors.green.shade600),
                        onPressed: () => c.setRunning(true),
                      ),
              ),
            IconButton(
              tooltip: 'Flutter loyiha (ZIP) yuklab olish',
              icon: const Icon(Icons.download_outlined),
              onPressed: () async {
                final ok = await exportZip(c.project);
                if (ok) _toast('ZIP tayyor');
              },
            ),
            IconButton(
              tooltip: 'Loyiha sozlamalari',
              icon: const Icon(Icons.settings_outlined),
              onPressed: () => showDialog<void>(
                context: context,
                builder: (_) => ProjectSettingsDialog(c: c),
              ),
            ),
            const SizedBox(width: 8),
          ],
        ),
      ),
    );
  }

  Widget _screenMenu(BuildContext context) {
    return PopupMenuButton<String>(
      tooltip: 'Ekranlar',
      onSelected: (v) async {
        if (v == '+') {
          await showDialog<void>(
            context: context,
            builder: (_) => _NewScreenDialog(c: c),
          );
        } else if (v.startsWith('del:')) {
          final id = v.substring(4);
          final ok = await showDialog<bool>(
            context: context,
            builder: (ctx) => AlertDialog(
              title: const Text('Ekranni o\'chirish?'),
              content: Text('"${c.project.screenById(id)?.name}" ekrani va uning mantiqi o\'chadi.'),
              actions: [
                TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Bekor')),
                FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('O\'chirish')),
              ],
            ),
          );
          if (ok == true) c.deleteScreen(id);
        } else {
          c.openScreen(v);
        }
      },
      itemBuilder: (_) => [
        for (final s in c.project.screens)
          PopupMenuItem(
            value: s.id,
            child: Row(
              children: [
                Icon(
                  s.id == c.screenId ? Icons.radio_button_checked : Icons.radio_button_unchecked,
                  size: 18,
                ),
                const SizedBox(width: 8),
                Expanded(child: Text('${s.name}  ·  ${s.title}')),
                if (c.project.screens.length > 1 && s.id != c.project.screens.first.id)
                  IconButton(
                    icon: const Icon(Icons.delete_outline, size: 18),
                    onPressed: () => Navigator.pop(context, 'del:${s.id}'),
                  ),
              ],
            ),
          ),
        const PopupMenuDivider(),
        const PopupMenuItem(
          value: '+',
          child: Row(children: [Icon(Icons.add, size: 18), SizedBox(width: 8), Text('Yangi ekran')]),
        ),
      ],
      child: Chip(
        avatar: const Icon(Icons.phone_android, size: 18),
        label: Row(
          mainAxisSize: MainAxisSize.min,
          children: [Text(c.screen.name), const Icon(Icons.arrow_drop_down, size: 18)],
        ),
      ),
    );
  }

  Widget _body(BuildContext context) {
    final t = Theme.of(context);
    switch (c.tab) {
      case EditorTab.design:
        return Row(
          children: [
            SizedBox(
              width: 250,
              child: Column(
                children: [
                  _panelHeader(t, 'Widgetlar', Icons.widgets_outlined),
                  Expanded(flex: 3, child: WidgetPalette(c: c)),
                  const Divider(height: 1),
                  _panelHeader(t, 'Daraxt', Icons.account_tree_outlined),
                  Expanded(flex: 2, child: WidgetTree(c: c)),
                ],
              ),
            ),
            VerticalDivider(width: 1, color: t.dividerColor),
            Expanded(
              child: Container(
                color: t.colorScheme.surfaceContainerLowest,
                child: c.running
                    ? RunPanel(c: c, device: device)
                    : GestureDetector(
                        onTap: () => c.select(null),
                        child: DesignCanvas(c: c, device: device),
                      ),
              ),
            ),
            VerticalDivider(width: 1, color: t.dividerColor),
            SizedBox(
              width: 320,
              child: Column(
                children: [
                  _panelHeader(t, 'Xususiyatlar', Icons.tune),
                  Expanded(child: PropertiesPanel(c: c)),
                ],
              ),
            ),
          ],
        );
      case EditorTab.logic:
        return Row(
          children: [
            Expanded(child: LogicEditor(c: c)),
            VerticalDivider(width: 1, color: t.dividerColor),
            SizedBox(
              width: 380,
              child: RunPanel(c: c, device: device),
            ),
          ],
        );
      case EditorTab.code:
        return CodeView(c: c);
    }
  }

  Widget _panelHeader(ThemeData t, String title, IconData icon) => Container(
    width: double.infinity,
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
    color: t.colorScheme.surfaceContainer,
    child: Row(
      children: [
        Icon(icon, size: 16, color: t.colorScheme.onSurfaceVariant),
        const SizedBox(width: 6),
        Text(title, style: t.textTheme.labelLarge),
      ],
    ),
  );
}

class _NewScreenDialog extends StatefulWidget {
  const _NewScreenDialog({required this.c});
  final EditorController c;

  @override
  State<_NewScreenDialog> createState() => _NewScreenDialogState();
}

class _NewScreenDialogState extends State<_NewScreenDialog> {
  final _name = TextEditingController(text: 'second');
  final _title = TextEditingController(text: 'Ikkinchi ekran');
  String? error;

  @override
  void dispose() {
    _name.dispose();
    _title.dispose();
    super.dispose();
  }

  void _ok() {
    final name = _name.text.trim();
    var err = validateIdentifier(name);
    if (err == null && name != name.toLowerCase()) err = 'Kichik harflar bilan yozing';
    if (err == null && widget.c.project.screens.any((s) => s.name == name)) err = 'Bu nom band';
    if (err != null) {
      setState(() => error = err);
      return;
    }
    widget.c.addScreen(name, _title.text.trim());
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Yangi ekran'),
      content: SizedBox(
        width: 340,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _name,
              autofocus: true,
              decoration: InputDecoration(
                labelText: 'Kod nomi (masalan: profile)',
                errorText: error,
                border: const OutlineInputBorder(),
              ),
              onSubmitted: (_) => _ok(),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _title,
              decoration: const InputDecoration(labelText: 'Sarlavha', border: OutlineInputBorder()),
              onSubmitted: (_) => _ok(),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Bekor')),
        FilledButton(onPressed: _ok, child: const Text('Yaratish')),
      ],
    );
  }
}

class ProjectSettingsDialog extends StatefulWidget {
  const ProjectSettingsDialog({super.key, required this.c});
  final EditorController c;

  @override
  State<ProjectSettingsDialog> createState() => _ProjectSettingsDialogState();
}

class _ProjectSettingsDialogState extends State<ProjectSettingsDialog> {
  late final p = widget.c.project;
  late final _name = TextEditingController(text: p.name);
  late final _pkg = TextEditingController(text: p.packageId);
  late String color = p.primaryColor;
  late bool dark = p.dark;
  String? pkgError;

  @override
  void dispose() {
    _name.dispose();
    _pkg.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Loyiha sozlamalari'),
      content: SizedBox(
        width: 380,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Ilova nomi', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _pkg,
              decoration: InputDecoration(
                labelText: 'Paket (uz.kompaniya.ilova)',
                errorText: pkgError,
                border: const OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            ColorField(label: 'Asosiy rang', value: color, onChanged: (v) => setState(() => color = v)),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Qorong\'i tema'),
              value: dark,
              onChanged: (v) => setState(() => dark = v),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Bekor')),
        FilledButton(
          onPressed: () {
            final pkg = _pkg.text.trim();
            if (!isValidPackageId(pkg)) {
              setState(() => pkgError = 'Masalan: uz.example.myapp (kichik harflar)');
              return;
            }
            widget.c.updateProject(() {
              p.name = _name.text.trim().isEmpty ? p.name : _name.text.trim();
              p.packageId = pkg;
              p.primaryColor = color.isEmpty ? '#3F51B5' : color;
              p.dark = dark;
            });
            Navigator.pop(context);
          },
          child: const Text('Saqlash'),
        ),
      ],
    );
  }
}

bool isValidPackageId(String s) => RegExp(r'^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$').hasMatch(s);
