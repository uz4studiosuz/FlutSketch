import 'package:flutter/material.dart';

import '../editor/editor_page.dart';
import '../export/file_io.dart';
import '../model/project.dart';
import '../model/samples.dart';
import '../model/widget_catalog.dart';
import '../storage/project_store.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key, required this.store, required this.onToggleTheme, required this.dark});
  final ProjectStore store;
  final VoidCallback onToggleTheme;
  final bool dark;

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  List<Project>? projects;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final list = await widget.store.loadAll();
    if (mounted) setState(() => projects = list);
  }

  Future<void> _open(Project p) async {
    await widget.store.save(p);
    if (!mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => EditorPage(project: p, store: widget.store),
      ),
    );
    _load();
  }

  Future<void> _create() async {
    final p = await showDialog<Project>(context: context, builder: (_) => const _NewProjectDialog());
    if (p != null) _open(p);
  }

  Future<void> _import() async {
    try {
      final p = await importProjectJson();
      if (p != null) _open(p);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Import xatosi: $e')));
      }
    }
  }

  Future<void> _delete(Project p) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Loyihani o\'chirish?'),
        content: Text('"${p.name}" butunlay o\'chiriladi. Bu amalni qaytarib bo\'lmaydi.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Bekor')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Theme.of(ctx).colorScheme.error),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('O\'chirish'),
          ),
        ],
      ),
    );
    if (ok == true) {
      await widget.store.delete(p.id);
      _load();
    }
  }

  Future<void> _duplicate(Project p) async {
    final copy = Project.fromJson(p.toJson())
      ..id = newId()
      ..name = '${p.name} (nusxa)';
    await widget.store.save(copy);
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Scaffold(
      body: CustomScrollView(
        slivers: [
          SliverAppBar.large(
            title: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(6),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(colors: [t.colorScheme.primary, t.colorScheme.tertiary]),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Icon(Icons.flutter_dash, color: Colors.white),
                ),
                const SizedBox(width: 12),
                const Text('FlutSketch'),
              ],
            ),
            actions: [
              IconButton(
                tooltip: 'Tema',
                icon: Icon(widget.dark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
                onPressed: widget.onToggleTheme,
              ),
              const SizedBox(width: 8),
            ],
          ),
          SliverPadding(
            padding: const EdgeInsets.symmetric(horizontal: 24),
            sliver: SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Bloklar bilan Flutter ilovalar yarating — kod yozmasdan.',
                    style: t.textTheme.titleMedium?.copyWith(color: t.colorScheme.onSurfaceVariant),
                  ),
                  const SizedBox(height: 20),
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    children: [
                      FilledButton.icon(
                        icon: const Icon(Icons.add),
                        label: const Text('Yangi loyiha'),
                        onPressed: _create,
                      ),
                      FilledButton.tonalIcon(
                        icon: const Icon(Icons.auto_awesome_outlined),
                        label: const Text('Namuna: Hisoblagich'),
                        onPressed: () => _open(sampleCounterProject()),
                      ),
                      OutlinedButton.icon(
                        icon: const Icon(Icons.file_open_outlined),
                        label: const Text('Import (.json)'),
                        onPressed: _import,
                      ),
                    ],
                  ),
                  const SizedBox(height: 28),
                  Text('Loyihalarim', style: t.textTheme.titleLarge),
                  const SizedBox(height: 12),
                ],
              ),
            ),
          ),
          if (projects == null)
            const SliverFillRemaining(child: Center(child: CircularProgressIndicator()))
          else if (projects!.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.folder_open, size: 64, color: t.colorScheme.outline),
                    const SizedBox(height: 12),
                    const Text('Hali loyiha yo\'q. Namunadan boshlab ko\'ring!'),
                  ],
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
              sliver: SliverGrid(
                gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                  maxCrossAxisExtent: 300,
                  mainAxisExtent: 170,
                  crossAxisSpacing: 16,
                  mainAxisSpacing: 16,
                ),
                delegate: SliverChildBuilderDelegate(
                  (context, i) => _ProjectCard(
                    project: projects![i],
                    onOpen: () => _open(projects![i]),
                    onDelete: () => _delete(projects![i]),
                    onDuplicate: () => _duplicate(projects![i]),
                    onExport: () => exportProjectJson(projects![i]),
                    onZip: () => exportZip(projects![i]),
                  ),
                  childCount: projects!.length,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ProjectCard extends StatelessWidget {
  const _ProjectCard({
    required this.project,
    required this.onOpen,
    required this.onDelete,
    required this.onDuplicate,
    required this.onExport,
    required this.onZip,
  });

  final Project project;
  final VoidCallback onOpen, onDelete, onDuplicate, onExport, onZip;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final color = parseHexColor(project.primaryColor) ?? t.colorScheme.primary;
    final d = DateTime.fromMillisecondsSinceEpoch(project.updatedAt);
    final widgets = project.screens.fold<int>(0, (a, s) => a + s.root.walk().length - 1);
    final blocks = project.screens.fold<int>(
      0,
      (a, s) => a + s.events.values.fold<int>(0, (x, l) => x + l.expand((b) => b.walk()).length),
    );
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              height: 56,
              color: color,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Row(
                children: [
                  const Icon(Icons.phone_android, color: Colors.white),
                  const Spacer(),
                  PopupMenuButton<String>(
                    iconColor: Colors.white,
                    onSelected: (v) => switch (v) {
                      'dup' => onDuplicate(),
                      'json' => onExport(),
                      'zip' => onZip(),
                      'del' => onDelete(),
                      _ => null,
                    },
                    itemBuilder: (_) => const [
                      PopupMenuItem(value: 'dup', child: Text('Nusxa olish')),
                      PopupMenuItem(value: 'json', child: Text('Eksport (.json)')),
                      PopupMenuItem(value: 'zip', child: Text('Flutter kodi (ZIP)')),
                      PopupMenuDivider(),
                      PopupMenuItem(value: 'del', child: Text('O\'chirish')),
                    ],
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(project.name, style: t.textTheme.titleMedium, overflow: TextOverflow.ellipsis),
                  Text(
                    project.packageId,
                    style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.onSurfaceVariant),
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${project.screens.length} ekran · $widgets widget · $blocks blok\n'
                    '${d.day.toString().padLeft(2, '0')}.${d.month.toString().padLeft(2, '0')}.${d.year} '
                    '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}',
                    style: t.textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _NewProjectDialog extends StatefulWidget {
  const _NewProjectDialog();

  @override
  State<_NewProjectDialog> createState() => _NewProjectDialogState();
}

class _NewProjectDialogState extends State<_NewProjectDialog> {
  final _name = TextEditingController(text: 'Mening ilovam');
  final _pkg = TextEditingController(text: 'uz.example.myapp');
  String? error;

  @override
  void dispose() {
    _name.dispose();
    _pkg.dispose();
    super.dispose();
  }

  void _ok() {
    final pkg = _pkg.text.trim();
    if (!isValidPackageId(pkg)) {
      setState(() => error = 'Masalan: uz.example.myapp (kichik harflar, nuqta bilan)');
      return;
    }
    final name = _name.text.trim().isEmpty ? 'Ilova' : _name.text.trim();
    Navigator.pop(context, Project.create(name, pkg));
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Yangi loyiha'),
      content: SizedBox(
        width: 380,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _name,
              autofocus: true,
              decoration: const InputDecoration(labelText: 'Ilova nomi', border: OutlineInputBorder()),
              onSubmitted: (_) => _ok(),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _pkg,
              decoration: InputDecoration(
                labelText: 'Paket nomi',
                errorText: error,
                border: const OutlineInputBorder(),
              ),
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
