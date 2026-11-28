import 'dart:convert';
import 'dart:js_interop';

import 'package:web/web.dart' as web;

import 'bridge.dart';

Bridge createBridge() => _WebBridge();

/// `window.postMessage` orqali ota sahifa (studiya) bilan aloqa.
/// Faqat bir xil origin dan kelgan va `fs: true` belgili xabarlar qabul qilinadi.
class _WebBridge implements Bridge {
  String get _origin => web.window.location.origin;

  @override
  void listen(MessageHandler handler) {
    void onMessage(web.MessageEvent e) {
      if (e.origin != _origin) return;
      final data = e.data;
      if (data == null || !data.isA<JSString>()) return;
      try {
        final m = jsonDecode((data as JSString).toDart);
        if (m is Map<String, dynamic> && m['fs'] == true) handler(m);
      } catch (_) {
        // Begona xabar.
      }
    }

    web.window.addEventListener('message', onMessage.toJS);
  }

  @override
  Future<String?> standaloneApp() async {
    // Studiya iframe'ida emas (yuqori oyna) — eksport qilingan web ilova bo'lishi mumkin.
    if (web.window.frameElement != null) return null;
    try {
      final res = await web.window.fetch('app.json'.toJS).toDart;
      if (!res.ok) return null;
      return (await res.text().toDart).toDart;
    } catch (_) {
      return null;
    }
  }

  @override
  void send(Map<String, dynamic> message) {
    final parent = web.window.parent;
    if (parent == null) return;
    parent.postMessage(jsonEncode({...message, 'fs': true}).toJS, _origin.toJS);
  }
}
