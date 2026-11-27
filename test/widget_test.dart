import 'dart:convert';
import 'dart:io';

import 'package:flutsketch/codegen/dart_generator.dart';
import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/runtime/values.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('loyiha JSON orqali yo\'qotishsiz saqlanadi', () {
    final p = sampleCounterProject();
    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(jsonEncode(back.toJson()), jsonEncode(p.toJson()));
  });

  test('qiymat semantikasi', () {
    expect(fsStr(3.0), '3');
    expect(fsNum(' 42 '), 42);
    expect(fsEq('5', 5), isTrue);
    expect(fsBool('0'), isFalse);
    expect(interpolate('Hisob: {count} {x}', (n) => n == 'count' ? 7 : missingVar), 'Hisob: 7 {x}');
  });

  void writeOut(String name, GenerationResult result) {
    final out = Platform.environment['FS_GEN_OUT'];
    if (out == null) return;
    for (final f in result.files) {
      final file = File('$out/$name/${f.path}');
      file.parent.createSync(recursive: true);
      file.writeAsStringSync(f.content);
    }
  }

  test('namuna loyihadan kod generatsiya qilinadi va diskka yoziladi', () {
    final result = DartGenerator(sampleCounterProject()).generate();
    expect(result.warnings, isEmpty);
    writeOut('counter', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('class MainScreen extends StatefulWidget'));
    expect(main, contains("'Hisob: \${fsStr(count)}'"));
    expect(result.files.any((f) => f.path == 'lib/fs_store.dart'), isFalse);
  });

  test('Vazifalar: ListView, ro\'yxat va SharedPreferences kodi', () {
    final p = sampleTodoProject();
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('todo', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('ListView.separated('));
    expect(screen, contains('FsStore.set('));
    expect(screen, contains('_taskListIndex = index + 1;'));
    expect(result.files.any((f) => f.path == 'lib/fs_store.dart'), isTrue);
    expect(result.files.firstWhere((f) => f.path == 'pubspec.yaml').content, contains('shared_preferences'));
    expect(result.files.firstWhere((f) => f.path == 'lib/main.dart').content, contains('await FsStore.init();'));
  });

  test('Ko\'rgazma: barcha yangi widget va bloklar kodi', () {
    final result = DartGenerator(sampleShowcaseProject()).generate();
    expect(result.warnings, isEmpty);
    writeOut('showcase', result);
  });

  test('har bir hodisaning kodi alohida olinadi', () {
    final p = sampleTodoProject();
    final s = p.screens.first;
    final list = s.root.walk().firstWhere((n) => n.name == 'taskList');
    final r = DartGenerator(p).eventCode(s.id, '${list.id}:itemTap');
    expect(r.files.single.content, contains('Future<void> _onTaskListItemTap() async {'));
    expect(r.files.single.content, contains('fsListRemoveAt(tasks, _taskListIndex);'));
    final empty = DartGenerator(p).eventCode(s.id, '${list.id}:missing');
    expect(empty.files.single.content, contains("hali blok yo'q"));
  });

  test('Dizayn: uslub, yangi widget va bloklar kodi', () {
    final result = DartGenerator(sampleDesignProject()).generate();
    expect(result.warnings, isEmpty);
    writeOut('design', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('gradient: LinearGradient('));
    expect(screen, contains('GridView.count('));
    expect(screen, contains('SegmentedButton<String>('));
    expect(screen, contains('_likeButtonEnabled ? '));
    expect(screen, contains('AppBar(title: Text(_title))'));
    expect(screen, contains('FsFill('));
    expect(result.files.any((f) => f.path == 'lib/fs_widgets.dart'), isTrue);
  });

  test('preview va eksport runtime bir xil funksiyalarga ega', () {
    final defined = RegExp(r'^(?:num|String|bool|Object\??|List<dynamic>|void) (fs[A-Z]\w*)\(', multiLine: true)
        .allMatches(fsRuntimeSource)
        .map((m) => m[1])
        .toSet();
    for (final fn in [
      'fsListMinMax', 'fsListRemoveValue', 'fsFirstLast', 'fsRgb', 'fsRepeat', //
      'fsCharAt', 'fsConst', 'fsDate', 'fsTime', 'fsMath', 'fsTextFunc',
    ]) {
      expect(defined, contains(fn));
    }
    expect(fsMath('sin', 90), 1);
    expect(fsMath('cos', 180), -1);
    expect(fsTextFunc('reverse', 'abc'), 'cba');
    expect(fsTextFunc('capitalize', 'salom'), 'Salom');
    expect(fsRgb(255, 0, 16), '#FF0010');
    expect(fsCharAt('Flutter', 2), 'l');
    expect(fsRepeat('ab', 3), 'ababab');
    expect(fsListMinMax([3, 9, 1], 'max'), 9);
    expect(fsTime(7, 5), '07:05');
  });

  test('yangi matn va ro\'yxat yordamchilari', () {
    expect(fsTextFunc('upper', 'salom'), 'SALOM');
    expect(fsSplit('', ','), isEmpty);
    expect(fsSplit('a,b', ','), ['a', 'b']);
    expect(fsToFixed(3.14159, 2), '3.14');
    final l = <dynamic>['a', 'b'];
    fsListSet(l, 2, 'c');
    expect(l, ['a', 'c']);
  });
}
