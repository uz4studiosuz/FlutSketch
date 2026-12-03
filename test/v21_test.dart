import 'package:flutter/cupertino.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:flutsketch/codegen/dart_generator.dart';
import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/preview/bridge.dart';
import 'package:flutsketch/preview/preview_state.dart';
import 'package:flutsketch/render/fs_extra.dart';
import 'package:flutsketch/render/fs_youtube.dart';
import 'package:flutsketch/runtime/runtime_screen.dart';
import 'package:flutsketch/runtime/values.dart';

void main() {
  test('YouTube URL parser extracts 11-char ID from all URL shapes', () {
    expect(fsYoutubeId('https://www.youtube.com/watch?v=fq4N0hgOWzU'), 'fq4N0hgOWzU');
    expect(fsYoutubeId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
    expect(fsYoutubeId('https://youtube.com/shorts/abcDEF_1234'), 'abcDEF_1234');
    expect(fsYoutubeId('https://www.youtube.com/embed/xyz12345678'), 'xyz12345678');
    expect(fsYoutubeId('fq4N0hgOWzU'), 'fq4N0hgOWzU');
    expect(fsYoutubeId(''), '');
  });

  test('iOS mode generates Cupertino dropdown, FAB, AppBar with drawer, card, radio and YouTube', () {
    final p = sampleCounterProject()..theme['platform'] = 'ios';
    final s = p.screens.first..fabIcon = 'add';
    p.drawerItems.add(NavItem(label: 'Home', icon: 'home', screen: s.id));
    s.root.children.addAll([
      WidgetNode(id: 'dd1', type: 'dropdown', name: 'cityDd', props: {'options': 'Toshkent, Samarqand'}),
      WidgetNode(id: 'rd1', type: 'radio', name: 'payRadio', props: {'options': 'Naqd, Karta'}),
      WidgetNode(id: 'yt1', type: 'youtube', name: 'yt1', props: {'url': 'https://youtu.be/fq4N0hgOWzU'}),
      WidgetNode(id: 'vd1', type: 'video', name: 'vid1', props: {'url': 'https://example.com/a.mp4', 'controls': false}),
    ]);

    final res = DartGenerator(p).generate();
    final mainDart = res.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    final screenDart = res.files.firstWhere((f) => f.path.startsWith('lib/screens/main_')).content;
    final pubspec = res.files.firstWhere((f) => f.path == 'pubspec.yaml').content;
    final ytFile = res.files.where((f) => f.path == 'lib/fs_youtube.dart');

    expect(mainDart, contains('cupertinoOverrideTheme'));
    expect(screenDart, contains('CupertinoNavigationBar('));
    expect(screenDart, contains('CupertinoIcons.bars'));
    expect(screenDart, contains('FsCupertinoDropdown('));
    expect(screenDart, contains('CupertinoListTile('));
    expect(screenDart, contains('FsYouTube('));
    expect(screenDart, contains('controls: false'));
    expect(pubspec, contains('webview_flutter:'));
    expect(ytFile, isNotEmpty);
  });

  testWidgets('FsTabs renders CupertinoSlidingSegmentedControl on iOS platform', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(platform: TargetPlatform.iOS),
        home: Scaffold(
          body: FsTabs(
            labels: const ['One', 'Two'],
            index: 1,
            interactive: false,
            onChanged: (_) {},
            children: const [Text('First')],
          ),
        ),
      ),
    );
    expect(find.byType(CupertinoSlidingSegmentedControl<int>), findsOneWidget);
    // Tab 2 has no child yet — shows drop placeholder in design mode!
    expect(find.textContaining('Two:'), findsOneWidget);
  });

  test('CMS collection binds to ListView, GridView, HorizontalScroll, and Carousel in codegen', () {
    final p = sampleCounterProject();
    p.globals.add(VariableDef(name: 'products', type: 'list', initial: '[{"title":"Watch","price":"129"}]'));
    final s = p.screens.first;
    s.root.children.addAll([
      WidgetNode(
        id: 'g1',
        type: 'grid',
        name: 'prodGrid',
        props: {'source': 'products', 'columns': 2, 'sizing': 'auto'},
        children: [WidgetNode(id: 'gt1', type: 'text', name: 'gt1', props: {'text': '{item.title}'})],
      ),
      WidgetNode(
        id: 'h1',
        type: 'hscroll',
        name: 'prodRow',
        props: {'source': 'products'},
        children: [WidgetNode(id: 'ht1', type: 'text', name: 'ht1', props: {'text': '{item.price}'})],
      ),
      WidgetNode(
        id: 'c1',
        type: 'carousel',
        name: 'prodCar',
        props: {'source': 'products'},
        children: [WidgetNode(id: 'ct1', type: 'text', name: 'ct1', props: {'text': '{item.title}'})],
      ),
    ]);
    final res = DartGenerator(p).generate();
    final screenDart = res.files.firstWhere((f) => f.path.startsWith('lib/screens/main_')).content;
    expect(screenDart, contains('for (final (index, item) in (products).indexed)'));
    expect(screenDart, contains("fsJsonGet(item, 'title')"));
    expect(screenDart, contains("fsJsonGet(item, 'price')"));
  });

  test('{var.field} interpolation works in runtime and codegen (Master -> Detail)', () {
    final vars = <String, Object?>{'selectedItem': '{"title":"Osh","price":35000}'};
    expect(interpolate('{selectedItem.title} — {selectedItem.price}', (k) => vars.containsKey(k) ? vars[k] : missingVar), 'Osh — 35000');
    expect(fsTpl('{selectedItem.title}', vars), 'Osh');

    final p = sampleCounterProject();
    p.globals.add(VariableDef(name: 'selectedItem', type: 'text', initial: '{}'));
    p.screens.first.root.children.add(
      WidgetNode(id: 'dt1', type: 'text', name: 'detailTitle', props: {'text': '{selectedItem.title}'}),
    );
    final res = DartGenerator(p).generate();
    final screenDart = res.files.firstWhere((f) => f.path.startsWith('lib/screens/main_')).content;
    expect(screenDart, contains("fsStr(fsJsonGet(selectedItem, 'title'))"));
  });

  test('fsFilterList and zero-block ListView filterBy/categoryBy work in runtime and codegen', () {
    final items = [
      '{"title":"Palov","category":"Taomlar"}',
      '{"title":"Choy","category":"Ichimliklar"}',
      '{"title":"Lagmon","category":"Taomlar"}',
    ];
    expect(fsFilterList(items, 'pal', '').length, 1);
    expect(fsFilterList(items, '', 'Taomlar').length, 2);
    expect(fsFilterList(items, '', 'Hammasi').length, 3);
    expect(fsFilterList(items, 'lag', 'Taomlar').length, 1);

    final p = sampleCounterProject();
    p.globals.add(VariableDef(name: 'menu', type: 'list', initial: '[]'));
    final s = p.screens.first;
    s.root.children.addAll([
      WidgetNode(id: 'sf1', type: 'textfield', name: 'searchInput', props: {'hint': 'Qidirish'}),
      WidgetNode(id: 'cf1', type: 'choicechips', name: 'catChips', props: {'options': 'Hammasi, Taomlar, Ichimliklar'}),
      WidgetNode(id: 'lv1', type: 'listview', name: 'menuList', props: {'source': 'menu', 'filterBy': 'sf1', 'categoryBy': 'cf1'}),
    ]);
    final res = DartGenerator(p).generate();
    final screenDart = res.files.firstWhere((f) => f.path.startsWith('lib/screens/main_')).content;
    expect(screenDart, contains('fsFilterList(menu, searchInput.text, catChips)'));
    expect(screenDart, contains('setState(() {});'));
  });

  testWidgets('RunPreviewApp supports desktop mouse drag-swipe on PageView', (tester) async {
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.root.children
      ..clear()
      ..add(
        WidgetNode(
          id: 'pv1',
          type: 'pageview',
          name: 'pager1',
          props: {'height': 240, 'dots': true},
          children: [
            WidgetNode(id: 'pg1', type: 'text', name: 'pg1', props: {'text': 'Slide One'}),
            WidgetNode(id: 'pg2', type: 'text', name: 'pg2', props: {'text': 'Slide Two'}),
          ],
        ),
      );
    final st = PreviewState(MemoryBridge())
      ..project = p
      ..screenId = s.id
      ..mode = 'run';
    await tester.pumpWidget(PreviewScope(state: st, child: RunPreviewApp(state: st)));
    await tester.pumpAndSettle();
    expect(find.text('Slide One'), findsOneWidget);

    // Drag left with a desktop mouse pointer (PointerDeviceKind.mouse) past 50% of 800px viewport.
    final g = await tester.startGesture(tester.getCenter(find.byType(PageView)), kind: PointerDeviceKind.mouse);
    await g.moveBy(const Offset(-500, 0));
    await g.up();
    await tester.pumpAndSettle();
    expect(find.text('Slide Two'), findsOneWidget);
  });
}
