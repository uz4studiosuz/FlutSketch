import 'package:flutsketch/blocks/logic_editor.dart';
import 'package:flutsketch/codegen/code_view.dart';
import 'package:flutsketch/editor/design_canvas.dart';
import 'package:flutsketch/editor/design_panels.dart';
import 'package:flutsketch/editor/editor_controller.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/runtime/runtime_screen.dart';
import 'package:flutsketch/storage/project_store.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  late EditorController c;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    c = EditorController(sampleCounterProject(), ProjectStore());
  });

  Future<void> pump(WidgetTester tester, Widget child) async {
    tester.view.physicalSize = const Size(1600, 1100);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: child)));
    await tester.pump();
  }

  testWidgets('dizayn kanvasi va panellar xatosiz chiziladi', (tester) async {
    await pump(
      tester,
      Row(
        children: [
          SizedBox(width: 250, child: WidgetTree(c: c)),
          Expanded(
            child: DesignCanvas(c: c, device: DeviceKind.phone),
          ),
          SizedBox(width: 320, child: PropertiesPanel(c: c)),
        ],
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.text('Hisob: 0'), findsOneWidget);

    // Widget tanlash va xususiyatlar paneli
    await tester.tap(find.text('Hisob: 0'));
    await tester.pump();
    expect(c.selectedNode?.name, 'countText');
    expect(tester.takeException(), isNull);
  });

  testWidgets('jonli preview: bloklar interpretator orqali ishlaydi', (tester) async {
    await pump(tester, RunPreviewApp(c: c));
    await tester.pumpAndSettle();
    expect(find.text('Hisob: 0'), findsOneWidget);

    await tester.tap(find.text('+1'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('+1'));
    await tester.pumpAndSettle();
    expect(find.text('Hisob: 2'), findsOneWidget);

    await tester.tap(find.text('−1'));
    await tester.pumpAndSettle();
    expect(find.text('Hisob: 1'), findsOneWidget);

    // Bo'sh ism -> dialog
    await tester.tap(find.text('Salomlash'));
    await tester.pumpAndSettle();
    expect(find.text('Avval ismingizni kiriting'), findsOneWidget);
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), 'Ali');
    await tester.tap(find.text('Salomlash'));
    await tester.pumpAndSettle();
    expect(find.text('Salom, Ali'), findsOneWidget);
    expect(c.console.value.last.text, 'Ali');

    // Ikkinchi ekranga o'tish va qaytish
    await tester.tap(find.text('Ilova haqida →'));
    await tester.pumpAndSettle();
    expect(find.text('FlutSketch'), findsOneWidget);
    await tester.tap(find.text('Orqaga'));
    await tester.pumpAndSettle();
    expect(find.text('Hisob: 1'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('mantiq muharriri va kod ko\'rinishi chiziladi', (tester) async {
    final plus = c.screen.root.walk().firstWhere((n) => n.name == 'greetButton');
    c.eventKey = '${plus.id}:pressed';
    await pump(tester, LogicEditor(c: c));
    expect(tester.takeException(), isNull);
    expect(find.text('greetButton · Bosilganda'), findsWidgets);

    await pump(tester, CodeView(c: c));
    expect(tester.takeException(), isNull);
  });
}
