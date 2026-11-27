import 'dart:convert';
import 'dart:io';

import 'package:flutsketch/codegen/dart_generator.dart';
import 'package:flutsketch/model/block_catalog.dart';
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

  test('Block Maker, Dart kod bloki, versiya va ruxsatlar', () {
    final p = sampleCounterProject()
      ..version = '2.3.1'
      ..buildNumber = 7
      ..permissions = ['INTERNET', 'CAMERA'];
    p.customBlocks.addAll([
      CustomBlockDef(
        type: 'cb_toast',
        label: 'toast %s %n times',
        code: 'for (var i = 0; i < %2; i++) {\n  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(%1)));\n}',
      ),
      CustomBlockDef(
        type: 'cb_root',
        label: 'square root of %n',
        shape: 'reporter',
        output: 'num',
        code: 'math.sqrt(%1)',
        imports: "import 'dart:math' as math;\nimport 'package:evil/evil.dart';",
      ),
    ]);
    final main = p.screens.first;
    final plus = main.root.walk().firstWhere((n) => n.name == 'plusButton');
    final toast = Block(id: 't1', type: 'cb_toast', fields: {'p1': 'Salom', 'p2': '2'});
    final rootBlock = Block(id: 'r1', type: 'cb_root', fields: {'p1': '16'});
    final setVar = blockSpecOf('set_var')!.create()
      ..fields['var'] = 'count'
      ..inputs['value'] = rootBlock;
    final code = Block(id: 'c1', type: 'dart_code', fields: {'code': "debugPrint('custom');\ndebugPrint('ikki');"});
    main.events['${plus.id}:pressed']!.addAll([toast, setVar, code]);

    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(back.customBlocks.length, 2);
    expect(back.permissions, ['INTERNET', 'CAMERA']);

    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('custom', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains("Text('Salom')"));
    expect(screen, contains('i < 2;'));
    expect(screen, contains('count = (math.sqrt(16));'));
    expect(screen, contains("import 'dart:math' as math;"));
    expect(screen, isNot(contains('package:evil')));
    expect(screen, contains("debugPrint('ikki');"));
    expect(result.files.firstWhere((f) => f.path == 'pubspec.yaml').content, contains('version: 2.3.1+7'));
    expect(result.files.firstWhere((f) => f.path == 'README.md').content, contains('android.permission.CAMERA'));
  });

  test('Pastki navigatsiya, FAB va bottom sheet kodi', () {
    final p = sampleCounterProject();
    final main = p.screens[0];
    final about = p.screens[1];
    p.navItems = [
      NavItem(label: 'Bosh', icon: 'home', screen: main.id),
      NavItem(label: 'Haqida', icon: 'info', screen: about.id),
    ];
    main
      ..fabIcon = 'add'
      ..fabLabel = 'Yangi';
    main.events[screenFabEvent] = [
      blockSpecOf('bottom_sheet')!.create()
        ..fields['title'] = 'Salom'
        ..fields['text'] = 'Pastdan oyna',
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('nav', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('bottomNavigationBar: NavigationBar('));
    expect(screen, contains('FloatingActionButton.extended(onPressed: _onFab'));
    expect(screen, contains('showModalBottomSheet<void>('));
    expect(screen, contains("import 'about_screen.dart';"));
    final aboutCode = result.files.firstWhere((f) => f.path == 'lib/screens/about_screen.dart').content;
    expect(aboutCode, contains('selectedIndex: 1'));
  });

  test('Tema, ekran foni, Row ichida Flexible va grid katak balandligi kodi', () {
    final p = sampleDesignProject();
    final main = p.screens.first;
    final calc = main.root.walk().firstWhere((n) => n.name == 'calcButton');
    main.root.walk().firstWhere((n) => n.type == 'grid').props.addAll({'sizing': 'fixed', 'cellHeight': 90});
    main.root.walk().firstWhere((n) => n.name == 'nameText').props.remove('stWMode');
    main.events['${calc.id}:pressed'] = [
      blockSpecOf('set_theme')!.create()..fields['mode'] = 'toggle',
      blockSpecOf('set_bg_color')!.create()..fields['value'] = '#000000',
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('theme', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('fsDarkMode.value = !fsDarkMode.value;'));
    expect(screen, contains('backgroundColor: _bgColor ?? const Color(0xFFF5F5F7)'));
    expect(screen, contains('Flexible('));
    expect(screen, contains('mainAxisExtent: 90'));
    expect(result.files.firstWhere((f) => f.path == 'lib/main.dart').content, contains('ValueListenableBuilder<bool>('));
    expect(result.files.any((f) => f.path == 'lib/fs_theme.dart'), isTrue);
  });

  test('Grid: kontentga qarab balandlik (auto)', () {
    final p = sampleDesignProject();
    p.screens.first.root.walk().firstWhere((n) => n.type == 'grid').props['sizing'] = 'auto';
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('gridauto', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('IntrinsicHeight('));
    expect(screen, isNot(contains('GridView')));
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
    expect(fsRoundTo(3.5, 2), 3.5);
    expect(fsRoundTo(7 / 2, 2), 3.5);
    expect(fsRoundTo(1 / 3, 2), 0.33);
    expect(fsRoundTo(4.0, 2), 4);
    expect(defined, contains('fsRoundTo'));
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
