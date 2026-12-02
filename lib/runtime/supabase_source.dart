// Eksport qilinadigan lib/fs_supabase.dart — supabase.dart bilan bir xil API (SharedPreferences bilan).
const fsSupabaseSource = r'''
// FlutterSketch: Supabase (auth + persistent session + token refresh + storage + tables) — REST orqali.
// Eksport qilingan ilovadagi lib/fs_supabase.dart aynan shu fayl (supabase_source.dart).
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'fs_net.dart' show fsHttpClient;

const _kSessionKey = '__fs_sb_session';

/// Loyiha sozlamalari: Project URL va anon (public) kalit.
String fsSbUrl = '';
String fsSbKey = '';

/// Joriy sessiya (kirgan foydalanuvchi).
String fsSbToken = '';
String fsSbRefreshToken = '';
int fsSbExpiresAt = 0;
String fsSbEmail = '';
String fsSbUserId = '';

/// Oxirgi amal xatosi (bo'sh — muvaffaqiyatli).
String fsSbError = '';

bool get fsSbIsSignedIn => fsSbToken.isNotEmpty;

int _nowSec() => DateTime.now().millisecondsSinceEpoch ~/ 1000;

Future<void> _sbPersist() async {
  try {
    final prefs = await SharedPreferences.getInstance();
    if (fsSbToken.isEmpty && fsSbRefreshToken.isEmpty) {
      await prefs.remove(_kSessionKey);
      return;
    }
    await prefs.setString(
      _kSessionKey,
      jsonEncode({
        'access_token': fsSbToken,
        'refresh_token': fsSbRefreshToken,
        'expires_at': fsSbExpiresAt,
        'email': fsSbEmail,
        'user_id': fsSbUserId,
      }),
    );
  } catch (_) {}
}

Future<void> _sbClearLocal() async {
  fsSbToken = '';
  fsSbRefreshToken = '';
  fsSbExpiresAt = 0;
  fsSbEmail = '';
  fsSbUserId = '';
  try {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kSessionKey);
  } catch (_) {}
}

Future<void> _sbSession(String body) async {
  try {
    final j = jsonDecode(body);
    if (j is Map && j['access_token'] is String) {
      fsSbToken = j['access_token'] as String;
      if (j['refresh_token'] is String) fsSbRefreshToken = j['refresh_token'] as String;
      final expAt = j['expires_at'];
      final expIn = j['expires_in'];
      if (expAt is num) {
        fsSbExpiresAt = expAt.toInt();
      } else if (expIn is num) {
        fsSbExpiresAt = _nowSec() + expIn.toInt();
      }
      final user = j['user'];
      if (user is Map) {
        fsSbEmail = '${user['email'] ?? ''}';
        fsSbUserId = '${user['id'] ?? ''}';
      }
      await _sbPersist();
    }
  } catch (_) {}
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

/// Token muddati tugaganda (yoki 60 soniyadan kam qolganda) sessiyani yangilaydi.
Future<bool> fsSbRefresh() async {
  if (fsSbUrl.isEmpty || fsSbKey.isEmpty || fsSbRefreshToken.isEmpty) return false;
  final r = await _sbSend(
    'POST',
    '/auth/v1/token?grant_type=refresh_token',
    body: jsonEncode({'refresh_token': fsSbRefreshToken}),
    useAuth: false,
    retryAuth: false,
  );
  if (r != null && fsSbError.isEmpty) {
    await _sbSession(r.body);
    return fsSbToken.isNotEmpty;
  }
  if (r != null && (r.statusCode == 400 || r.statusCode == 401)) {
    await _sbClearLocal();
  }
  return false;
}

/// Saqlangan sessiyani tiklaydi; kerak bo'lsa tokenni yangilaydi.
Future<bool> fsSbRestore() async {
  String raw = '';
  try {
    final prefs = await SharedPreferences.getInstance();
    raw = prefs.getString(_kSessionKey) ?? '';
  } catch (_) {
    return fsSbToken.isNotEmpty;
  }
  if (raw.isEmpty) return fsSbToken.isNotEmpty;
  try {
    final j = jsonDecode(raw);
    if (j is Map) {
      fsSbToken = '${j['access_token'] ?? ''}';
      fsSbRefreshToken = '${j['refresh_token'] ?? ''}';
      fsSbExpiresAt = (j['expires_at'] as num?)?.toInt() ?? 0;
      fsSbEmail = '${j['email'] ?? ''}';
      fsSbUserId = '${j['user_id'] ?? ''}';
    }
  } catch (_) {
    await _sbClearLocal();
    return false;
  }
  if (fsSbToken.isNotEmpty && fsSbExpiresAt > 0 && _nowSec() >= fsSbExpiresAt - 60 && fsSbRefreshToken.isNotEmpty) {
    await fsSbRefresh();
  }
  return fsSbToken.isNotEmpty;
}

Future<http.Response?> _sbSend(
  String method,
  String path, {
  String? body,
  Uint8List? bodyBytes,
  Map<String, String>? extra,
  bool useAuth = true,
  bool retryAuth = true,
}) async {
  if (fsSbUrl.isEmpty || fsSbKey.isEmpty) {
    fsSbError = 'Supabase sozlanmagan: Loyiha sozlamalari → Supabase';
    return null;
  }
  if (useAuth && retryAuth && fsSbToken.isNotEmpty && fsSbRefreshToken.isNotEmpty && fsSbExpiresAt > 0 && _nowSec() >= fsSbExpiresAt - 60) {
    await fsSbRefresh();
  }
  final base = fsSbUrl.trim().replaceAll(RegExp(r'/+$'), '');
  Future<http.Response?> attempt() async {
    final client = fsHttpClient();
    try {
      final req = http.Request(method, Uri.parse('$base$path'))
        ..headers.addAll({
          'apikey': fsSbKey,
          'Authorization': 'Bearer ${(useAuth && fsSbToken.isNotEmpty) ? fsSbToken : fsSbKey}',
          if (bodyBytes == null) 'Content-Type': 'application/json',
          ...?extra,
        });
      if (bodyBytes != null) {
        req.bodyBytes = bodyBytes;
      } else if (body != null) {
        req.body = body;
      }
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

  var res = await attempt();
  if (res != null && res.statusCode == 401 && useAuth && retryAuth && fsSbRefreshToken.isNotEmpty) {
    final ok = await fsSbRefresh();
    if (ok) res = await attempt();
  }
  return res;
}

/// Ro'yxatdan o'tish. Natija: bo'sh — muvaffaqiyatli, aks holda xato matni.
Future<String> fsSbSignUp(String email, String password) async {
  final r = await _sbSend(
    'POST',
    '/auth/v1/signup',
    body: jsonEncode({'email': email.trim(), 'password': password}),
    useAuth: false,
    retryAuth: false,
  );
  if (r != null && fsSbError.isEmpty) await _sbSession(r.body);
  return fsSbError;
}

/// Kirish (email + parol).
Future<String> fsSbSignIn(String email, String password) async {
  final r = await _sbSend(
    'POST',
    '/auth/v1/token?grant_type=password',
    body: jsonEncode({'email': email.trim(), 'password': password}),
    useAuth: false,
    retryAuth: false,
  );
  if (r != null && fsSbError.isEmpty) await _sbSession(r.body);
  return fsSbError;
}

Future<void> fsSbSignOut() async {
  if (fsSbToken.isNotEmpty) await _sbSend('POST', '/auth/v1/logout', retryAuth: false);
  await _sbClearLocal();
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

/// Supabase Storage public URL.
String fsSbPublicUrl(String bucket, String path) {
  final base = fsSbUrl.trim().replaceAll(RegExp(r'/+$'), '');
  final cleanPath = path.trim().replaceAll(RegExp(r'^/+'), '').split('/').map(Uri.encodeComponent).join('/');
  return '$base/storage/v1/object/public/${Uri.encodeComponent(bucket.trim())}/$cleanPath';
}

/// Supabase Storage ga fayl yoki rasm (data URL yoki matn) yuklash.
/// Muvaffaqiyatli bo'lsa public URL qaytaradi, aks holda bo'sh satr (xato `fsSbError` da).
Future<String> fsSbUpload(String bucket, String path, String data) async {
  if (bucket.trim().isEmpty || path.trim().isEmpty) {
    fsSbError = 'Bucket va fayl yo\'li bo\'sh bo\'lmasligi kerak';
    return '';
  }
  var contentType = 'application/octet-stream';
  Uint8List bytes;
  final m = RegExp(r'^data:([^;,]+)?(?:;base64)?,(.*)$', dotAll: true).firstMatch(data);
  if (m != null) {
    if (m[1] != null && m[1]!.isNotEmpty) contentType = m[1]!;
    final raw = m[2] ?? '';
    try {
      bytes = data.contains(';base64,') ? base64Decode(raw) : Uint8List.fromList(utf8.encode(Uri.decodeComponent(raw)));
    } catch (e) {
      fsSbError = 'Faylni o\'qib bo\'lmadi: $e';
      return '';
    }
  } else {
    contentType = 'text/plain; charset=utf-8';
    bytes = Uint8List.fromList(utf8.encode(data));
  }
  final cleanPath = path.trim().replaceAll(RegExp(r'^/+'), '').split('/').map(Uri.encodeComponent).join('/');
  final r = await _sbSend(
    'POST',
    '/storage/v1/object/${Uri.encodeComponent(bucket.trim())}/$cleanPath',
    bodyBytes: bytes,
    extra: {'Content-Type': contentType, 'x-upsert': 'true'},
  );
  if (r == null || fsSbError.isNotEmpty) return '';
  return fsSbPublicUrl(bucket, path);
}
''';
