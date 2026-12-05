// Eksport qilinadigan lib/fs_net.dart — net.dart bilan bir xil (testda tekshiriladi).
const fsNetSource = r'''
// FlutterSketch: internet so'rovlari ("HTTP request" bloki).
import 'package:http/http.dart' as http;

/// Oxirgi so'rov holat kodi (200, 404 ...). 0 — tarmoq xatosi.
int fsHttpStatus = 0;

/// Testlar uchun almashtiriladi.
http.Client Function() fsHttpClient = http.Client.new;

/// So'rov yuboradi va javob matnini qaytaradi (xato bo'lsa — xato matni, holat 0).
/// [headers] — qo'shimcha sarlavhalar (Authorization, API kalit ...).
Future<String> fsHttp(String method, String url, String body, {Map<String, String> headers = const {}}) async {
  final uri = Uri.tryParse(url.trim());
  if (uri == null || !uri.hasScheme) {
    fsHttpStatus = 0;
    return "Noto'g'ri URL: $url";
  }
  final client = fsHttpClient();
  try {
    final req = http.Request(method, uri);
    if (method != 'GET' && body.isNotEmpty) {
      req.body = body;
      final t = body.trimLeft();
      req.headers['Content-Type'] = t.startsWith('{') || t.startsWith('[')
          ? 'application/json; charset=utf-8'
          : 'text/plain; charset=utf-8';
    }
    req.headers.addAll(headers);
    final res = await http.Response.fromStream(await client.send(req).timeout(const Duration(seconds: 20)));
    fsHttpStatus = res.statusCode;
    return res.body;
  } catch (e) {
    fsHttpStatus = 0;
    return '$e';
  } finally {
    client.close();
  }
}
''';
