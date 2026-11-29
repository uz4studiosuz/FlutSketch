import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../preview/bridge.dart';

/// Decodes a studio share code ("2." + base64url of deflate-raw JSON).
Map<String, dynamic> decodeProjectCode(String code) {
  final c = code.trim();
  final v2 = c.startsWith('2.');
  var b64 = (v2 ? c.substring(2) : c).replaceAll('-', '+').replaceAll('_', '/');
  while (b64.length % 4 != 0) {
    b64 += '=';
  }
  final bytes = base64.decode(b64);
  final raw = v2 ? ZLibDecoder(raw: true).convert(bytes) : GZipCodec().decode(bytes);
  final json = jsonDecode(utf8.decode(raw));
  if (json is! Map || json['format'] != 'flutsketch') throw const FormatException('Not a FlutterSketch project');
  return Map<String, dynamic>.from(json);
}

/// Live link to the studio: polls `/api/live/<id>` and turns every new version
/// into a `sync` message (a hot restart); console lines go back to the studio.
class LiveBridge implements Bridge {
  LiveBridge({required this.host, required this.id, http.Client? client}) : _client = client ?? http.Client();

  final String host;
  final String id;
  final http.Client _client;

  MessageHandler? _handler;
  Timer? _poll;
  Timer? _flush;
  String? _version;
  int _runKey = 0;
  final List<Map<String, Object?>> _logs = [];

  /// Connection state for the player UI: null = ok, otherwise the problem.
  final StreamController<String?> status = StreamController<String?>.broadcast();
  String? lastError;
  String? projectName;

  Uri _uri(String path, [Map<String, String>? q]) => Uri.parse('$host$path').replace(queryParameters: q);

  @override
  void listen(MessageHandler handler) {
    _handler = handler;
    _poll = Timer.periodic(const Duration(milliseconds: 1200), (_) => check());
    _flush = Timer.periodic(const Duration(milliseconds: 1500), (_) => _sendLogs());
    check();
  }

  /// One poll; returns once the answer is applied (joins a poll already running).
  Future<void> check() => _inflight ??= _check().whenComplete(() => _inflight = null);
  Future<void>? _inflight;

  Future<void> _check() async {
    try {
      final r = await _client.get(_uri('/api/live/$id', {'v': ?_version})).timeout(const Duration(seconds: 15));
      if (r.statusCode == 404) {
        _setError('not_found');
        return;
      }
      if (r.statusCode != 200) {
        _setError('http_${r.statusCode}');
        return;
      }
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      final v = j['v'] as String?;
      final code = j['code'] as String?;
      _setError(null);
      if (v == null || v == _version) return;
      _version = v;
      if (code == null) return;
      final project = decodeProjectCode(code);
      projectName = project['name'] as String?;
      final screens = (project['screens'] as List?) ?? const [];
      final first = screens.isEmpty ? '' : (screens.first as Map)['id'] as String? ?? '';
      _handler?.call({'type': 'sync', 'project': project, 'screenId': first, 'mode': 'run', 'runKey': ++_runKey});
    } on FormatException catch (e) {
      _setError('bad_project: ${e.message}');
    } catch (_) {
      _setError('offline');
    }
  }

  void _setError(String? e) {
    if (e == lastError) return;
    lastError = e;
    status.add(e);
  }

  /// Restart the app with the current project (keeps the version).
  void restart() {
    _version = null;
    check();
  }

  Future<void> _sendLogs() async {
    if (_logs.isEmpty) return;
    final batch = List.of(_logs);
    _logs.clear();
    try {
      await _client
          .post(_uri('/api/live/$id/log'), headers: {'content-type': 'application/json'}, body: jsonEncode(batch))
          .timeout(const Duration(seconds: 10));
    } catch (_) {
      // The studio console is a convenience — drop lines when offline.
    }
  }

  @override
  void send(Map<String, dynamic> message) {
    if (message['type'] == 'console' && _logs.length < 200) {
      _logs.add({'text': message['text'], 'error': message['error'] == true});
    }
  }

  void log(String text, {bool error = false}) => send({'type': 'console', 'text': text, 'error': error});

  @override
  Future<String?> standaloneApp() async => null;

  void dispose() {
    _poll?.cancel();
    _flush?.cancel();
    _sendLogs();
    status.close();
  }
}
