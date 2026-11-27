import 'bridge_stub.dart' if (dart.library.js_interop) 'bridge_web.dart' as impl;

typedef MessageHandler = void Function(Map<String, dynamic> message);

/// Studiya bilan xabar almashish kanali.
abstract class Bridge {
  void listen(MessageHandler handler);
  void send(Map<String, dynamic> message);

  factory Bridge.platform() => impl.createBridge();
}

/// Testlar uchun: yuborilgan xabarlarni yig'adi.
class MemoryBridge implements Bridge {
  final sent = <Map<String, dynamic>>[];
  MessageHandler? handler;

  @override
  void listen(MessageHandler h) => handler = h;

  @override
  void send(Map<String, dynamic> message) => sent.add(message);

  void receive(Map<String, dynamic> m) => handler?.call(m);
}
