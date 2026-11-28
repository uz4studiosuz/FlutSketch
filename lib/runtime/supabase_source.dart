// Eksport qilinadigan lib/fs_supabase.dart — supabase.dart bilan bir xil (import yo'li bundan mustasno).
const fsSupabaseSource = r'''
// FlutterSketch: Supabase (login va bulutdagi jadvallar) — REST orqali, alohida paketsiz.
// Eksport qilingan ilovadagi lib/fs_supabase.dart aynan shu fayl (supabase_source.dart).
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'fs_net.dart' show fsHttpClient;

/// Loyiha sozlamalari: Project URL va anon (public) kalit.
String fsSbUrl = '';
String fsSbKey = '';

/// Joriy sessiya (kirgan foydalanuvchi).
String fsSbToken = '';
String fsSbEmail = '';

/// Oxirgi amal xatosi (bo'sh — muvaffaqiyatli).
String fsSbError = '';

Future<http.Response?> _sbSend(String method, String path, {String? body, Map<String, String>? extra}) async {
  if (fsSbUrl.isEmpty || fsSbKey.isEmpty) {
    fsSbError = 'Supabase sozlanmagan: Loyiha sozlamalari → Supabase';
    return null;
  }
  final base = fsSbUrl.trim().replaceAll(RegExp(r'/+$'), '');
  final client = fsHttpClient();
  try {
    final req = http.Request(method, Uri.parse('$base$path'))
      ..headers.addAll({
        'apikey': fsSbKey,
        'Authorization': 'Bearer ${fsSbToken.isEmpty ? fsSbKey : fsSbToken}',
        'Content-Type': 'application/json',
        ...?extra,
      });
    if (body != null) req.body = body;
    final res = await http.Response.fromStream(await client.send(req).timeout(const Duration(seconds: 20)));
    fsSbError = res.statusCode >= 200 && res.statusCode < 300 ? '' : _sbMessage(res.body, res.statusCode);
    return res;
  } catch (e) {
    fsSbError = '$e';
    return null;
  } finally {
    client.close();
  }
}

String _sbMessage(String body, int code) {
  try {
    final j = jsonDecode(body);
    if (j is Map) {
      final m = j['msg'] ?? j['message'] ?? j['error_description'] ?? j['error'];
      if (m != null) return '$m';
    }
  } catch (_) {}
  return 'Xato $code';
}

void _sbSession(String body) {
  try {
    final j = jsonDecode(body);
    if (j is Map && j['access_token'] is String) {
      fsSbToken = j['access_token'] as String;
      final user = j['user'];
      fsSbEmail = user is Map ? '${user['email'] ?? ''}' : '';
    }
  } catch (_) {}
}

/// Ro'yxatdan o'tish. Natija: bo'sh — muvaffaqiyatli, aks holda xato matni.
Future<String> fsSbSignUp(String email, String password) async {
  final r = await _sbSend('POST', '/auth/v1/signup', body: jsonEncode({'email': email.trim(), 'password': password}));
  if (r != null && fsSbError.isEmpty) _sbSession(r.body);
  return fsSbError;
}

/// Kirish (email + parol).
Future<String> fsSbSignIn(String email, String password) async {
  final r = await _sbSend(
    'POST',
    '/auth/v1/token?grant_type=password',
    body: jsonEncode({'email': email.trim(), 'password': password}),
  );
  if (r != null && fsSbError.isEmpty) _sbSession(r.body);
  return fsSbError;
}

Future<void> fsSbSignOut() async {
  if (fsSbToken.isNotEmpty) await _sbSend('POST', '/auth/v1/logout');
  fsSbToken = '';
  fsSbEmail = '';
}

/// Jadvaldan o'qish. [query] — PostgREST: "select=*&order=id.desc&limit=20" (bo'sh — hammasi).
Future<List<dynamic>> fsSbSelect(String table, String query) async {
  final q = query.trim();
  final r = await _sbSend('GET', '/rest/v1/${Uri.encodeComponent(table.trim())}?${q.isEmpty ? 'select=*' : q}');
  if (r == null || fsSbError.isNotEmpty) return [];
  try {
    final d = jsonDecode(r.body);
    return d is List ? d : [];
  } catch (_) {
    return [];
  }
}

/// Qo'shish: [json] — obyekt yoki obyektlar massivi.
Future<void> fsSbInsert(String table, String json) =>
    _sbSend('POST', '/rest/v1/${Uri.encodeComponent(table.trim())}', body: json, extra: {'Prefer': 'return=minimal'});

/// Yangilash: [filter] — "id=eq.5".
Future<void> fsSbUpdate(String table, String json, String filter) => _sbSend(
  'PATCH',
  '/rest/v1/${Uri.encodeComponent(table.trim())}?${filter.trim()}',
  body: json,
  extra: {'Prefer': 'return=minimal'},
);

/// O'chirish: [filter] — "id=eq.5".
Future<void> fsSbDelete(String table, String filter) =>
    _sbSend('DELETE', '/rest/v1/${Uri.encodeComponent(table.trim())}?${filter.trim()}');
''';
