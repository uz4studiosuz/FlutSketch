import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../preview/preview_state.dart';
import '../render/fs_extra.dart' show FsSkeleton;
import '../runtime/runtime_screen.dart';
import '../runtime/scanner.dart';
import '../runtime/store.dart';
import 'live_bridge.dart';

/// FlutSketch Player: runs studio projects natively on a phone.
/// Scan the studio's QR (or type the 6-letter code) and every change in the
/// studio reloads here within a second. Console lines go back to the studio.
const kDefaultHost = 'https://flutsketch.vercel.app';
const _accent = Color(0xFF4F46E5);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await PreviewStore.init();
  runApp(const PlayerApp());
}

/// A link from the studio: `flutsketch://live/ABC123?h=https://host`
/// or `https://host/live/ABC123`. Returns (host, id).
(String, String)? parseLiveLink(String? link) {
  if (link == null || link.isEmpty) return null;
  final id = RegExp(r'(?:^|/)([A-HJ-NP-Z2-9]{6})(?:[/?#]|$)', caseSensitive: false).firstMatch(link)?.group(1);
  if (id == null) return null;
  Uri? uri;
  try {
    uri = Uri.parse(link);
  } catch (_) {}
  var host = uri?.queryParameters['h'];
  if ((host == null || host.isEmpty) && uri != null && (uri.scheme == 'http' || uri.scheme == 'https')) {
    host = uri.origin;
  }
  return (_cleanHost(host ?? kDefaultHost), id.toUpperCase());
}

String _cleanHost(String h) {
  var s = h.trim().replaceAll(RegExp(r'/+$'), '');
  if (!s.startsWith('http://') && !s.startsWith('https://')) s = 'http://$s';
  return s;
}

class PlayerApp extends StatefulWidget {
  const PlayerApp({super.key});

  @override
  State<PlayerApp> createState() => _PlayerAppState();
}

class _PlayerAppState extends State<PlayerApp> with WidgetsBindingObserver {
  final _nav = GlobalKey<NavigatorState>();

  @override
  void initState() {
    super.initState();
    // Registered before MaterialApp's own observer, so links are handled here.
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Android back: the running app's own pages first, then leave the project.
  @override
  Future<bool> didPopRoute() async => await _LivePageState.active?.handleBack() ?? false;

  @override
  Future<bool> didPushRouteInformation(RouteInformation info) async {
    final link = parseLiveLink(info.uri.toString());
    if (link == null) return true;
    _nav.currentState?.popUntil((r) => r.isFirst);
    _nav.currentState?.push(_liveRoute(link.$1, link.$2));
    return true;
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: _nav,
      title: 'FlutSketch Player',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(colorSchemeSeed: _accent, useMaterial3: true),
      darkTheme: ThemeData(colorSchemeSeed: _accent, useMaterial3: true, brightness: Brightness.dark),
      onGenerateInitialRoutes: (name) {
        final link = parseLiveLink(name);
        return [MaterialPageRoute(builder: (_) => const PlayerHome()), if (link != null) _liveRoute(link.$1, link.$2)];
      },
      onGenerateRoute: (s) {
        final link = parseLiveLink(s.name);
        return link == null ? MaterialPageRoute(builder: (_) => const PlayerHome()) : _liveRoute(link.$1, link.$2);
      },
    );
  }
}

Route<void> _liveRoute(String host, String id) => MaterialPageRoute(
  builder: (_) => LivePage(host: host, id: id),
);

// ---------------------------------------------------------------- home

class PlayerHome extends StatefulWidget {
  const PlayerHome({super.key});

  @override
  State<PlayerHome> createState() => _PlayerHomeState();
}

class _PlayerHomeState extends State<PlayerHome> {
  final _code = TextEditingController();
  final _host = TextEditingController(text: kDefaultHost);
  List<String> _recent = [];
  bool _showServer = false;

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((p) {
      if (!mounted) return;
      setState(() {
        _recent = p.getStringList('player.recent') ?? [];
        _host.text = p.getString('player.host') ?? kDefaultHost;
      });
    });
  }

  Future<void> _open(String host, String id) async {
    final p = await SharedPreferences.getInstance();
    final entry = '$host|$id';
    final list = [entry, ...(p.getStringList('player.recent') ?? []).where((e) => e != entry)].take(6).toList();
    await p.setStringList('player.recent', list);
    await p.setString('player.host', host);
    if (!mounted) return;
    setState(() => _recent = list);
    await Navigator.of(context).push(_liveRoute(host, id));
  }

  void _connect() {
    final text = _code.text.trim();
    final link = parseLiveLink(text.contains('/') ? text : '/${text.toUpperCase()}');
    if (link == null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text("Kod 6 ta belgidan iborat (masalan: K7QX2M)")));
      return;
    }
    _open(text.contains('://') ? link.$1 : _cleanHost(_host.text), link.$2);
  }

  Future<void> _scanQr() async {
    final raw = await fsScanQr(context);
    if (!mounted || raw == null || raw.trim().isEmpty) return;
    final text = raw.trim();
    final link = parseLiveLink(text.contains('/') ? text : '/${text.toUpperCase()}');
    if (link == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text("Bu QR kod FlutSketch havolasi emas")),
      );
      return;
    }
    final host = text.contains('://') ? link.$1 : _cleanHost(_host.text);
    _code.text = link.$2;
    await _open(host, link.$2);
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 32, 24, 24),
          children: [
            Row(
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(16),
                    gradient: const LinearGradient(colors: [_accent, Color(0xFF9333EA)]),
                  ),
                  child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 34),
                ),
                const SizedBox(width: 14),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('FlutSketch Player', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                      Text('Loyihangizni haqiqiy telefonda sinang'),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 28),
            Card(
              elevation: 0,
              color: cs.surfaceContainerHighest,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text('1. Studiyada "Telefonda sinash" → Player ni oching', style: TextStyle(height: 1.5)),
                    const Text(
                      '2. QR kodni telefon kamerasi bilan skanerlang yoki kodni yozing',
                      style: TextStyle(height: 1.5),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _code,
                      textCapitalization: TextCapitalization.characters,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700, letterSpacing: 6),
                      inputFormatters: [LengthLimitingTextInputFormatter(200)],
                      decoration: InputDecoration(
                        hintText: 'K7QX2M',
                        filled: true,
                        fillColor: cs.surface,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: BorderSide.none,
                        ),
                      ),
                      onSubmitted: (_) => _connect(),
                    ),
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      onPressed: _scanQr,
                      icon: const Icon(Icons.qr_code_scanner_rounded),
                      label: const Text('QR kodni skanerlash'),
                      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                    ),
                    const SizedBox(height: 8),
                    FilledButton.tonalIcon(
                      onPressed: _connect,
                      icon: const Icon(Icons.link_rounded),
                      label: const Text('Kod bilan ulanish'),
                      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                    ),
                    TextButton(
                      onPressed: () => setState(() => _showServer = !_showServer),
                      child: Text(_showServer ? 'Serverni yashirish' : 'Server manzili'),
                    ),
                    if (_showServer)
                      TextField(
                        controller: _host,
                        keyboardType: TextInputType.url,
                        decoration: const InputDecoration(
                          labelText: 'Studiya manzili',
                          helperText: "O'z kompyuteringiz: http://192.168.x.x:3000",
                          border: OutlineInputBorder(),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            if (_recent.isNotEmpty) ...[
              const SizedBox(height: 24),
              Text(
                'Oxirgilar',
                style: TextStyle(fontWeight: FontWeight.w700, color: cs.onSurfaceVariant),
              ),
              const SizedBox(height: 6),
              for (final e in _recent)
                if (e.split('|') case [final host, final id])
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.history_rounded),
                    title: Text(id, style: const TextStyle(fontWeight: FontWeight.w700, letterSpacing: 2)),
                    subtitle: Text(host.replaceFirst(RegExp(r'^https?://'), '')),
                    trailing: const Icon(Icons.chevron_right_rounded),
                    onTap: () => _open(host, id),
                  ),
            ],
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- running project

class LivePage extends StatefulWidget {
  const LivePage({super.key, required this.host, required this.id});
  final String host;
  final String id;

  @override
  State<LivePage> createState() => _LivePageState();
}

class _LivePageState extends State<LivePage> {
  late final LiveBridge bridge = LiveBridge(host: widget.host, id: widget.id);
  late final PreviewState state = PreviewState(bridge)..standalone = true;
  StreamSubscription<String?>? _sub;
  String? _error;
  Offset? _dot;
  FlutterExceptionHandler? _prevOnError;

  static _LivePageState? active;
  final _appKey = GlobalKey();

  /// Pops the running project's navigator (it is a MaterialApp nested inside the player).
  Future<bool> handleBack() async {
    NavigatorState? nav;
    void visit(Element e) {
      if (nav != null) return;
      if (e is StatefulElement && e.state is NavigatorState) {
        nav = e.state as NavigatorState;
        return;
      }
      e.visitChildren(visit);
    }

    _appKey.currentContext?.visitChildElements(visit);
    final n = nav;
    if (n == null || !n.canPop()) return false;
    return n.maybePop();
  }

  @override
  void initState() {
    super.initState();
    active = this;
    _sub = bridge.status.stream.listen((e) => setState(() => _error = e));
    state.addListener(_onProject);
    // Flutter errors of the running app go to the studio console too.
    _prevOnError = FlutterError.onError;
    FlutterError.onError = (d) {
      bridge.log(d.exceptionAsString(), error: true);
      _prevOnError?.call(d);
    };
  }

  String? _projectId;
  void _onProject() {
    final p = state.project;
    if (p != null && p.id != _projectId) {
      _projectId = p.id;
      PreviewStore.useProject(p.id);
    }
  }

  @override
  void dispose() {
    if (active == this) active = null;
    FlutterError.onError = _prevOnError;
    _sub?.cancel();
    state.removeListener(_onProject);
    bridge.dispose();
    state.dispose();
    super.dispose();
  }

  void _menu() {
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              title: Text(bridge.projectName ?? 'Loyiha', style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text('${widget.id} · ${widget.host.replaceFirst(RegExp(r'^https?://'), '')}'),
            ),
            ListTile(
              leading: const Icon(Icons.restart_alt_rounded),
              title: const Text('Qayta ishga tushirish'),
              onTap: () {
                Navigator.pop(c);
                bridge.restart();
              },
            ),
            ListTile(
              leading: const Icon(Icons.logout_rounded),
              title: const Text('Uzish'),
              onTap: () {
                Navigator.pop(c);
                Navigator.pop(context);
              },
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final dot = _dot ?? Offset(size.width - 58, size.height - 150);
    return Scaffold(
      body: PreviewScope(
        state: state,
        child: ListenableBuilder(
          listenable: state,
          builder: (context, _) => Stack(
            children: [
              Positioned.fill(
                child: state.project == null || state.screen == null
                    ? _Waiting(error: _error, id: widget.id)
                    : KeyedSubtree(
                        key: _appKey,
                        child: RunPreviewApp(state: state),
                      ),
              ),
              if (_error != null && state.project != null)
                Positioned(
                  left: 12,
                  right: 12,
                  top: MediaQuery.paddingOf(context).top + 8,
                  child: _Banner(text: _errorText(_error!)),
                ),
              Positioned(
                left: dot.dx,
                top: dot.dy,
                child: GestureDetector(
                  onTap: _menu,
                  onPanUpdate: (d) => setState(() {
                    final p = dot + d.delta;
                    _dot = Offset(p.dx.clamp(0, size.width - 46), p.dy.clamp(0, size.height - 46));
                  }),
                  child: Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(
                      color: _accent.withValues(alpha: 0.85),
                      shape: BoxShape.circle,
                      boxShadow: const [BoxShadow(blurRadius: 12, color: Color(0x44000000))],
                    ),
                    child: const Icon(Icons.bolt_rounded, color: Colors.white),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

String _errorText(String e) => switch (e) {
  'not_found' => "Sessiya topilmadi — studiyada «Telefonda sinash» oynasini qayta oching",
  'offline' => "Aloqa yo'q — qayta urinilmoqda…",
  _ when e.startsWith('bad_project') => "Loyihani o'qib bo'lmadi",
  _ => 'Server xatosi ($e)',
};

class _Waiting extends StatelessWidget {
  const _Waiting({required this.error, required this.id});
  final String? error;
  final String id;

  @override
  Widget build(BuildContext context) {
    if (error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.wifi_off_rounded, size: 48),
              const SizedBox(height: 18),
              Text(_errorText(error!), textAlign: TextAlign.center),
            ],
          ),
        ),
      );
    }
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const FsSkeleton(height: 44, radius: 12),
            const SizedBox(height: 20),
            const FsSkeleton(height: 150, radius: 16),
            const SizedBox(height: 18),
            const FsSkeleton(lines: 3, height: 14, gap: 10),
            const SizedBox(height: 20),
            const Row(
              children: [
                Expanded(child: FsSkeleton(height: 84, radius: 14)),
                SizedBox(width: 12),
                Expanded(child: FsSkeleton(height: 84, radius: 14)),
              ],
            ),
            const Spacer(),
            Text(
              'Loyiha yuklanmoqda… ($id)',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          ],
        ),
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner({required this.text});
  final String text;

  @override
  Widget build(BuildContext context) => Material(
    color: const Color(0xEE1F2937),
    borderRadius: BorderRadius.circular(12),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      child: Text(text, style: const TextStyle(color: Colors.white, fontSize: 13)),
    ),
  );
}
