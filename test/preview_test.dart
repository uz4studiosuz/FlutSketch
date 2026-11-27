import 'package:flutsketch/main.dart';
import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/model/tree_ops.dart';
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
    state.start();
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
}
