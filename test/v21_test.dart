import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:flutsketch/codegen/dart_generator.dart';
import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/render/fs_extra.dart';
import 'package:flutsketch/render/fs_youtube.dart';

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
    expect(screenDart, contains('for (var index = 0; index < products.length; index++)'));
    expect(screenDart, contains("fsJsonGet(item, 'title')"));
    expect(screenDart, contains("fsJsonGet(item, 'price')"));
  });
}
