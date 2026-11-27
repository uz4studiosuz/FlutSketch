import 'package:shared_preferences/shared_preferences.dart';

/// "SharedPreferences" bloklari uchun preview ombori. Har bir loyiha o'z
/// kalit prefiksiga ega, shuning uchun loyihalar ma'lumoti aralashmaydi.
/// Eksport qilingan ilovada xuddi shu API `lib/fs_store.dart` da bo'ladi.
class PreviewStore {
  static SharedPreferences? _prefs;
  static final Map<String, String> _memory = {};
  static String _prefix = 'fsapp.';

  static Future<void> init() async {
    try {
      _prefs = await SharedPreferences.getInstance();
    } catch (_) {
      _prefs = null; // Saqlash taqiqlangan muhit — xotirada ishlaymiz.
    }
  }

  static void useProject(String projectId) => _prefix = 'fsapp.$projectId.';

  static String get(String key) {
    final k = '$_prefix$key';
    return _prefs?.getString(k) ?? _memory[k] ?? '';
  }

  static void set(String key, String value) {
    final k = '$_prefix$key';
    _memory[k] = value;
    _prefs?.setString(k, value);
  }

  static void remove(String key) {
    final k = '$_prefix$key';
    _memory.remove(k);
    _prefs?.remove(k);
  }
}
