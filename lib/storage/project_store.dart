import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../model/project.dart';

/// Loyihalarni lokal saqlash (web: localStorage, desktop: prefs fayli).
class ProjectStore {
  static const _indexKey = 'fs.index.v1';
  static String _key(String id) => 'fs.project.$id';

  Future<SharedPreferences> get _prefs => SharedPreferences.getInstance();

  Future<List<Project>> loadAll() async {
    final p = await _prefs;
    final ids = p.getStringList(_indexKey) ?? [];
    final out = <Project>[];
    for (final id in ids) {
      final raw = p.getString(_key(id));
      if (raw == null) continue;
      try {
        out.add(Project.fromJson(jsonDecode(raw) as Map<String, dynamic>));
      } catch (_) {
        // Buzilgan yozuvni o'tkazib yuboramiz.
      }
    }
    out.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    return out;
  }

  Future<void> save(Project project) async {
    final p = await _prefs;
    project.updatedAt = DateTime.now().millisecondsSinceEpoch;
    await p.setString(_key(project.id), jsonEncode(project.toJson()));
    final ids = p.getStringList(_indexKey) ?? [];
    if (!ids.contains(project.id)) {
      await p.setStringList(_indexKey, [...ids, project.id]);
    }
  }

  Future<void> delete(String id) async {
    final p = await _prefs;
    await p.remove(_key(id));
    final ids = p.getStringList(_indexKey) ?? [];
    await p.setStringList(_indexKey, ids.where((e) => e != id).toList());
  }

  Future<String?> getSetting(String k) async => (await _prefs).getString('fs.setting.$k');
  Future<void> setSetting(String k, String v) async => (await _prefs).setString('fs.setting.$k', v);
}
