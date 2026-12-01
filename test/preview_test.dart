import 'dart:convert';
import 'dart:io';

import 'package:flutsketch/main.dart';
import 'package:flutsketch/model/block_catalog.dart';
import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/model/tree_ops.dart';
import 'package:flutsketch/model/widget_catalog.dart';
import 'package:flutsketch/render/flutter_bits.dart';
import 'package:flutsketch/render/fs_extra.dart';
import 'package:flutsketch/runtime/net.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:flutsketch/preview/bridge.dart';
import 'package:flutsketch/preview/preview_state.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late MemoryBridge bridge;
  late PreviewState state;

  setUp(() {
    bridge = MemoryBridge();
    state = PreviewState(bridge);
  });

  Future<void> start(WidgetTester tester, String mode, {Project? project}) async {
    tester.view.physicalSize = const Size(390, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final p = project ?? sampleCounterProject();
    await tester.pumpWidget(PreviewRoot(state: state));
    await state.start();
    bridge.receive({'type': 'sync', 'project': p.toJson(), 'screenId': p.screens.first.id, 'mode': mode});
    await tester.pumpAndSettle();
  }

  testWidgets('dizayn: chizadi, tanlashni va tashlash niyatini yuboradi', (tester) async {
    await start(tester, 'design');
    expect(bridge.sent.first['type'], 'ready');
    expect(tester.takeException(), isNull);
    expect(find.text('Hisob: 0'), findsOneWidget);

    await tester.tap(find.text('Hisob: 0'), warnIfMissed: false);
    await tester.pump();
    expect(bridge.sent.last['type'], 'select');
    expect(state.selectedId, isNotNull);

    // Tashqi (palitra) drag: nuqtadagi tugun topiladi.
    final center = tester.getCenter(find.text('Salomlash'));
    bridge.receive({'type': 'dragDrop', 'x': center.dx, 'y': center.dy, 'newType': 'text'});
    await tester.pump();
    final intent = bridge.sent.lastWhere((m) => m['type'] == 'dropIntent');
    expect(intent['newType'], 'text');
    expect(state.screen!.findNode(intent['targetId'] as String)!.name, 'greetButton');

    // Tugmaning yuqori qismi -> oldiga, pastki qismi -> keyiniga.
    final rect = tester.getRect(find.text('Salomlash'));
    final btnTop = state.targetAt(Offset(rect.center.dx, rect.top - 4), newType: 'text');
    final btnBottom = state.targetAt(Offset(rect.center.dx, rect.bottom + 4), newType: 'text');
    expect(btnTop?.pos, DropPos.before);
    expect(btnBottom?.pos, DropPos.after);

    // Row ichidagi tugma: chap/o'ng.
    final plus = tester.getRect(find.text('+1'));
    expect(state.targetAt(plus.centerLeft + const Offset(2, 0), newType: 'text')?.pos, DropPos.before);
    expect(state.targetAt(plus.centerRight - const Offset(2, 0), newType: 'text')?.pos, DropPos.after);
  });

  testWidgets('ishga tushirish: bloklar ishlaydi, konsolga yozadi', (tester) async {
    await start(tester, 'run');
    await tester.tap(find.text('+1'));
    await tester.pumpAndSettle();
    expect(find.text('Hisob: 1'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'Ali');
    await tester.tap(find.text('Salomlash'));
    await tester.pumpAndSettle();
    expect(find.text('Salom, Ali'), findsOneWidget);
    expect(bridge.sent.where((m) => m['type'] == 'console').last['text'], 'Ali');

    await tester.tap(find.text('Ilova haqida →'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Orqaga'));
    await tester.pumpAndSettle();
    expect(find.text('Hisob: 1'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('generate: Dart fayllarini qaytaradi', (tester) async {
    await start(tester, 'design');
    bridge.receive({'type': 'generate', 'reqId': 7});
    final r = bridge.sent.lastWhere((m) => m['type'] == 'generated');
    expect(r['reqId'], 7);
    expect((r['files'] as List).any((f) => f['path'] == 'lib/main.dart'), isTrue);
  });

  testWidgets('Vazifalar: qo\'shish, ListView, bosib o\'chirish va saqlash', (tester) async {
    await start(tester, 'run', project: sampleTodoProject());
    expect(find.text('Jami: 0 ta vazifa'), findsOneWidget);

    await tester.enterText(find.byType(TextField), '  Kitob o\'qish ');
    await tester.tap(find.text('Qo\'shish'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Sport');
    await tester.tap(find.text('Qo\'shish'));
    await tester.pumpAndSettle();
    expect(find.text('Kitob o\'qish'), findsOneWidget);
    expect(find.text('Sport'), findsOneWidget);
    expect(find.text('Jami: 2 ta vazifa'), findsOneWidget);

    // Bo'sh matn -> xabar
    await tester.tap(find.text('Qo\'shish'));
    await tester.pumpAndSettle();
    expect(find.text('Vazifa matnini kiriting'), findsOneWidget);

    // Element bosilsa o'chadi
    await tester.tap(find.text('Kitob o\'qish'));
    await tester.pumpAndSettle();
    expect(find.text('Bajarildi: Kitob o\'qish'), findsOneWidget);
    expect(find.text('Jami: 1 ta vazifa'), findsOneWidget);
    expect(find.text('Kitob o\'qish'), findsNothing);

    // Saqlangan ma'lumot qayta ishga tushirilganda tiklanadi
    bridge.receive({'type': 'sync', 'runKey': 99});
    await tester.pumpAndSettle();
    expect(find.text('Sport'), findsOneWidget);
    expect(find.text('Jami: 1 ta vazifa'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Ko\'rgazma: yangi widgetlar dizayn va ishga tushirishda ishlaydi', (tester) async {
    await start(tester, 'design', project: sampleShowcaseProject());
    expect(tester.takeException(), isNull);
    expect(find.text('alfa'), findsOneWidget);
    expect(find.byType(Slider), findsOneWidget);

    await start(tester, 'run', project: sampleShowcaseProject());
    expect(find.textContaining('Soat: '), findsOneWidget);
    expect(bridge.sent.where((m) => m['type'] == 'console').map((m) => m['text']), containsAll(['ALFA', 'BETA', 'GAMMA']));

    await tester.tap(find.text('Ranglarni o\'zgartirish'));
    await tester.pumpAndSettle();
    expect(find.text('Shahar: —'), findsOneWidget);
    expect(tester.widget<Slider>(find.byType(Slider)).value, 30);
    expect(tester.widget<FilterChip>(find.widgetWithText(FilterChip, 'Flutter')).selected, isTrue);

    await tester.tap(find.text('alfa'));
    await tester.pumpAndSettle();
    expect(find.text('AlfA'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Pastki navigatsiya, FAB va bottom sheet ishlaydi', (tester) async {
    final p = sampleCounterProject();
    final main = p.screens[0];
    final about = p.screens[1];
    p.navItems = [
      NavItem(label: 'Bosh', icon: 'home', screen: main.id),
      NavItem(label: 'Haqida', icon: 'info', screen: about.id),
    ];
    main.fabIcon = 'add';
    main.events[screenFabEvent] = [
      blockSpecOf('bottom_sheet')!.create()
        ..fields['title'] = 'Sarlavha'
        ..fields['text'] = 'Pastdan oyna',
    ];
    await start(tester, 'run', project: p);
    expect(find.byType(NavigationBar), findsOneWidget);
    await tester.tap(find.byType(FloatingActionButton));
    await tester.pumpAndSettle();
    expect(find.text('Pastdan oyna'), findsOneWidget);
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Haqida'));
    await tester.pumpAndSettle();
    expect(find.byType(FloatingActionButton), findsNothing);
    expect(tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex, 1);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Fon rasmi, status bar rangi, drawer va HTTP so\'rov', (tester) async {
    final p = sampleCounterProject();
    final main = p.screens[0];
    final about = p.screens[1];
    main.bgImage =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    main
      ..bgDim = 40
      ..edgeToEdge = true;
    p.drawerItems = [
      NavItem(label: 'Bosh', icon: 'home', screen: main.id),
      NavItem(label: 'Haqida', icon: 'info', screen: about.id),
    ];
    final greeting = main.root.walk().firstWhere((n) => n.name == 'greetingText');
    greeting.props['text'] = 'Javob: {title}';
    main.variables.add(VariableDef(name: 'title', type: 'text'));
    final plus = main.root.walk().firstWhere((n) => n.name == 'plusButton');
    main.events['${plus.id}:pressed'] = [
      blockSpecOf('http_request')!.create()..fields['var'] = 'title',
      blockSpecOf('set_var')!.create()
        ..fields['var'] = 'title'
        ..inputs['value'] = (blockSpecOf('json_get')!.create()
          ..inputs['json'] = (blockSpecOf('get_var')!.create()..fields['var'] = 'title')
          ..fields['path'] = 'title'),
    ];
    fsHttpClient = () => MockClient((req) async => http.Response('{"title":"Salom API"}', 200));
    await start(tester, 'run', project: p);
    expect(find.byType(DecoratedBox), findsWidgets);
    expect(bridge.sent.where((m) => m['type'] == 'statusInk').last['light'], isTrue);
    await tester.tap(find.text('+1'));
    await tester.pumpAndSettle();
    expect(find.text('Javob: Salom API'), findsOneWidget);
    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    expect(find.byType(NavigationDrawer), findsOneWidget);
    await tester.tap(find.text('Haqida'));
    await tester.pumpAndSettle();
    expect(find.text('Ilova haqida'), findsWidgets);
    expect(tester.takeException(), isNull);
    fsHttpClient = http.Client.new;
  });

  testWidgets('Do\'kon: shablon kartochkalar, global savat, tafsilotlar ekrani', (tester) async {
    await start(tester, 'run', project: sampleShopProject());
    expect(find.text('2. Nok'), findsOneWidget);
    expect(find.text("12000 so'm"), findsOneWidget);
    await tester.tap(find.text('Savatga').at(1));
    await tester.pumpAndSettle();
    expect(find.text('Savatda: 1'), findsOneWidget);
    await tester.tap(find.text('3. Uzum'));
    await tester.pumpAndSettle();
    expect(find.text('Tanlangan: Uzum, savatda 1 ta'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Yangi widgetlar: yorliq, karusel, reyting, radio, grafik', (tester) async {
    final p = sampleExtrasProject()..fontFamily = '';
    await start(tester, 'run', project: p);
    await tester.pumpAndSettle();
    expect(find.text('Birinchi yorliq'), findsOneWidget);
    expect(find.byType(FsChart), findsOneWidget);
    await tester.tap(find.byIcon(Icons.star_outline_rounded).first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Karta'));
    await tester.pumpAndSettle();
    expect(find.text('Ikkinchi yorliq'), findsOneWidget);
    await tester.tap(find.text('Savol'));
    await tester.pumpAndSettle();
    expect(find.text('Javob'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Web eksport: app.json bilan studiyasiz ishga tushadi', (tester) async {
    tester.view.physicalSize = const Size(390, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final b = MemoryBridge()..app = jsonEncode(sampleShopProject().toJson());
    final st = PreviewState(b);
    await tester.pumpWidget(PreviewRoot(state: st));
    await st.start();
    await tester.pumpAndSettle();
    expect(st.standalone, isTrue);
    expect(b.sent.where((m) => m['type'] == 'ready'), isEmpty);
    expect(find.text('1. Olma'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Tema almashtirish va ekran foni bloklari', (tester) async {
    final p = sampleCounterProject();
    final main = p.screens[0];
    final plus = main.root.walk().firstWhere((n) => n.name == 'plusButton');
    main.events['${plus.id}:pressed'] = [
      blockSpecOf('set_theme')!.create()..fields['mode'] = 'toggle',
      blockSpecOf('set_bg_color')!.create()..fields['value'] = '#102030',
      blockSpecOf('print')!.create()..inputs['value'] = blockSpecOf('is_dark')!.create(),
    ];
    await start(tester, 'run', project: p);
    Brightness brightness() => Theme.of(tester.element(find.text('+1'))).brightness;
    expect(brightness(), Brightness.light);
    await tester.tap(find.text('+1'));
    await tester.pumpAndSettle();
    expect(brightness(), Brightness.dark);
    expect(tester.widget<Scaffold>(find.byType(Scaffold).first).backgroundColor, const Color(0xFF102030));
    expect(bridge.sent.where((m) => m['type'] == 'console').last['text'], 'true');
    await tester.tap(find.text('+1'));
    await tester.pumpAndSettle();
    expect(brightness(), Brightness.light);
    expect(tester.takeException(), isNull);
  });

  test('har bir katalog ikonkasi Flutter da bor', () {
    expect(kIcons.keys.toSet(), kIconSet);
    expect(kIconSet.containsAll(kIconNames), isTrue);
  });

  testWidgets('Dizayn: uslub, yangi widgetlar va bloklar', (tester) async {
    tester.view.physicalSize = const Size(390, 1400);
    await start(tester, 'design', project: sampleDesignProject());
    tester.view.physicalSize = const Size(390, 1400);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.byType(GridView), findsOneWidget);
    expect(find.byType(SegmentedButton<String>), findsOneWidget);
    expect(find.text('Hisobot'), findsOneWidget);

    await start(tester, 'run', project: sampleDesignProject());
    tester.view.physicalSize = const Size(390, 1400);
    await tester.pumpAndSettle();
    expect(find.text('Profil · Dizayn'), findsOneWidget);
    IconButton like() => tester.widget<IconButton>(find.byType(IconButton).last);
    expect(like().onPressed, isNull);

    await tester.tap(find.text('Hisoblash'));
    await tester.pumpAndSettle();
    expect(find.text('Eng yuqori: 95'), findsOneWidget);
    expect(find.text('Eng past: 64'), findsOneWidget);
    expect(find.text('Natija: A\'lo'), findsOneWidget);
    expect(like().onPressed, isNotNull);
    final bar = tester.widget<LinearProgressIndicator>(find.byType(LinearProgressIndicator));
    expect(bar.value, closeTo(0.7975, 1e-9));
    final logs = bridge.sent.where((m) => m['type'] == 'console').map((m) => m['text']).toList();
    expect(logs, containsAllInOrder(['319', 'haha', 'l', '88', '1', 'cba', 'false', '3']));

    await tester.tap(find.text('Oy'));
    await tester.pumpAndSettle();
    expect(find.text('Oy'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Ko\'rgazma: taymer, ro\'yxat, matn va tasdiqlash bloklari', (tester) async {
    tester.view.physicalSize = const Size(390, 1600);
    await start(tester, 'run', project: sampleShowcaseProject());
    tester.view.physicalSize = const Size(390, 1600);
    await tester.pumpAndSettle();

    await tester.tap(find.text('Ro\'yxat amallari'));
    await tester.pumpAndSettle();
    expect(find.text('Ro\'yxat: 2, 5, 9, 1 | yig\'indi: 17'), findsOneWidget);
    final logs = bridge.sent.where((m) => m['type'] == 'console').map((m) => m['text']).toList();
    expect(logs, containsAllInOrder(['3', '1024', '7', 'true', '3', 'Flu', 'true', 'true']));

    // Taymer: har 200 ms da +1, 3 ga yetganda to'xtaydi.
    await tester.tap(find.text('Taymer'));
    for (var i = 0; i < 10; i++) {
      await tester.pump(const Duration(milliseconds: 200));
    }
    expect(find.text('Taymer: 3'), findsOneWidget);

    // Tasdiqlash: "Ha" -> rasm manzili almashadi.
    await tester.tap(find.text('Rasmni almashtirish'));
    await tester.pumpAndSettle();
    expect(find.text('Rasm almashtirilsinmi?'), findsOneWidget);
    await tester.tap(find.text('Ha'));
    await tester.pumpAndSettle();
    final img = tester.widget<Image>(find.byType(Image).last);
    expect((img.image as NetworkImage).url, contains('seed/b'));
    expect(tester.takeException(), isNull);
  });

  testWidgets('Drop into a card: the text inside the card is the target, not the screen', (tester) async {
    final json = jsonDecode(File('test/fixtures/dd.json').readAsStringSync()) as Map<String, dynamic>;
    await start(tester, 'design', project: Project.fromJson(json));
    final r = tester.getRect(find.text('Karta matni'));
    for (final (dy, label) in [(r.top + 2, 'top'), (r.center.dy, 'center'), (r.bottom - 2, 'bottom'), (r.bottom + 6, 'card padding')]) {
      final t = state.targetAt(Offset(r.center.dx, dy), moveId: 't1');
      debugPrint('$label -> ${t?.id} ${t?.pos}');
    }
    final t = state.targetAt(r.center, moveId: 't1');
    expect(t?.id, isNot('root'));
    // A real drag of "Birinchi" onto the card text.
    final g = await tester.startGesture(tester.getCenter(find.text('Birinchi')));
    for (var i = 1; i <= 10; i++) {
      await g.moveTo(Offset.lerp(tester.getCenter(find.text('Birinchi')), r.center, i / 10)!);
      await tester.pump(const Duration(milliseconds: 30));
    }
    debugPrint('hover during drag -> ${state.hover?.id} ${state.hover?.pos}');
    await g.up();
    await tester.pumpAndSettle();
    final intent = bridge.sent.lastWhere((m) => m['type'] == 'dropIntent');
    debugPrint('drop intent -> $intent');
    expect(intent['targetId'], 'k1');
  });

  testWidgets('Drop in the gap between two widgets inserts there (not at the end)', (tester) async {
    final json = jsonDecode(File('test/fixtures/dd.json').readAsStringSync()) as Map<String, dynamic>;
    await start(tester, 'design', project: Project.fromJson(json));
    final ab = tester.getRect(find.text('A'));
    final card = tester.getRect(find.text('Karta matni'));
    // Between the row (A B) and the card: in the column spacing.
    final gapY = (ab.bottom + card.top) / 2 - 8;
    final t = state.targetAt(Offset(200, gapY), moveId: 't3');
    debugPrint('gap -> ${t?.id} ${t?.pos}');
    expect(t?.id == 'card1' && t?.pos == DropPos.before || t?.id == 'row1' && t?.pos == DropPos.after, isTrue);
    // Dragging t3 into that gap keeps it there.
    final g = await tester.startGesture(tester.getCenter(find.text('Uchinchi')));
    for (var i = 1; i <= 10; i++) {
      await g.moveTo(Offset.lerp(tester.getCenter(find.text('Uchinchi')), Offset(200, gapY), i / 10)!);
      await tester.pump(const Duration(milliseconds: 30));
    }
    await g.up();
    await tester.pumpAndSettle();
    final intent = bridge.sent.lastWhere((m) => m['type'] == 'dropIntent');
    expect(intent['targetId'], isNot('root'));
  });

  testWidgets('Dragging a child out of its row (the line shows on the row) still drops', (tester) async {
    final json = jsonDecode(File('test/fixtures/dd.json').readAsStringSync()) as Map<String, dynamic>;
    await start(tester, 'design', project: Project.fromJson(json));
    final from = tester.getCenter(find.text('A'));
    final ik = tester.getRect(find.text('Ikkinchi'));
    final to = Offset(200, ik.bottom + 4);
    final g = await tester.startGesture(from);
    for (var i = 1; i <= 12; i++) {
      await g.moveTo(Offset.lerp(from, to, i / 12)!);
      await tester.pump(const Duration(milliseconds: 30));
    }
    expect(state.hover?.id, isNotNull);
    await g.up();
    await tester.pumpAndSettle();
    expect(state.hover, isNull, reason: 'the drop line must go away');
    final intent = bridge.sent.lastWhere((m) => m['type'] == 'dropIntent');
    expect(intent['moveId'], 'r1');
  });

  testWidgets('Grid: dropping on the right half of a cell goes after it (beside)', (tester) async {
    Map<String, Object> t(String id, String txt) => {'id': id, 'type': 'text', 'name': id, 'props': {'text': txt}, 'children': <Object>[]};
    final p = Project.fromJson({
      'format': 'flutsketch', 'formatVersion': 1, 'id': 'g', 'name': 'G', 'packageId': 'a.b.c', 'primaryColor': '#4F46E5', 'dark': false, 'updatedAt': 0,
      'screens': [
        {'id': 's', 'name': 'main', 'title': 'G', 'bgColor': '', 'variables': <Object>[], 'events': <String, Object>{},
          'root': {'id': 'root', 'type': 'column', 'name': 'root', 'props': <String, Object>{}, 'children': [
            {'id': 'grid1', 'type': 'grid', 'name': 'grid1', 'props': {'columns': 2}, 'children': [t('g1', 'Bir'), t('g2', 'Ikki'), t('g3', 'Uch'), t('g4', "To'rt")]},
            t('x', 'Pastki'),
          ]}},
      ],
    });
    await start(tester, 'design', project: p);
    final r = tester.getRect(find.text('Bir'));
    expect(state.targetAt(r.centerRight - const Offset(1, 0), moveId: 'x')?.pos, DropPos.after);
    expect(state.targetAt(r.centerLeft + const Offset(1, 0), moveId: 'x')?.pos, DropPos.before);
  });

  testWidgets('Responsive: a tablet override shows on a wide screen only', (tester) async {
    final p = sampleCounterProject();
    p.screens.first.root.children.add(WidgetNode(id: 'rt', type: 'text', name: 'hello', props: {'text': 'Telefon', '@tablet': {'text': 'Planshet'}}));
    await start(tester, 'design', project: p);
    expect(find.text('Telefon'), findsOneWidget);
    tester.view.physicalSize = const Size(900, 1000);
    await tester.pumpAndSettle();
    expect(find.text('Planshet'), findsOneWidget);
    expect(find.text('Telefon'), findsNothing);
  });

  testWidgets('Custom widget in a list template: parameters take {item.field}', (tester) async {
    final p = Project.fromJson({
      'format': 'flutsketch', 'formatVersion': 1, 'id': 'cw', 'name': 'CW', 'packageId': 'a.b.c', 'primaryColor': '#4F46E5', 'dark': false, 'updatedAt': 0,
      'screens': [
        {'id': 's', 'name': 'main', 'title': 'CW', 'bgColor': '',
          'variables': [{'name': 'products', 'type': 'list', 'initial': '[{"name":"Olma","price":12000},{"name":"Nok","price":9000}]'}],
          'events': <String, Object>{},
          'root': {'id': 'root', 'type': 'column', 'name': 'root', 'props': <String, Object>{}, 'children': [
            {'id': 'lv', 'type': 'listview', 'name': 'productList', 'props': {'source': 'products'}, 'children': [
              {'id': 'ci', 'type': 'component', 'name': 'cardInstance', 'props': {'ref': 'pc', 'p_title': '{item.name}', 'p_price': '{item.price}'}, 'children': <Object>[]},
            ]},
          ]}},
        {'id': 'pc', 'name': 'ProductCard', 'title': 'ProductCard', 'kind': 'component', 'bgColor': '',
          'variables': [{'name': 'title', 'type': 'text', 'initial': 'Nomi'}, {'name': 'price', 'type': 'number', 'initial': '0'}],
          'events': <String, Object>{},
          'root': {'id': 'pcr', 'type': 'column', 'name': 'root', 'props': <String, Object>{}, 'children': [
            {'id': 'pt', 'type': 'text', 'name': 'titleText', 'props': {'text': '{title} — {price}'}, 'children': <Object>[]},
          ]}},
      ],
    });
    await start(tester, 'run', project: p);
    expect(find.text('Olma — 12000'), findsOneWidget);
    expect(find.text('Nok — 9000'), findsOneWidget);
  });

  testWidgets('iOS: a button with an icon keeps its text visible', (tester) async {
    final p = sampleCounterProject();
    p.theme['platform'] = 'ios';
    p.screens.first.root.children.add(WidgetNode(id: 'bc', type: 'container', name: 'box', props: {'width': 150}, children: [
      WidgetNode(id: 'ib', type: 'button', name: 'cartBtn', props: {'text': 'Savatga', 'icon': 'add_shopping_cart', 'style': 'outlined'}),
    ]));
    await start(tester, 'design', project: Project.fromJson(p.toJson()));
    expect(tester.takeException(), isNull);
    expect(tester.getSize(find.text('Savatga')).width, greaterThan(30));
  });
}
