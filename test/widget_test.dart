import 'dart:convert';
import 'dart:io';

import 'package:flutsketch/codegen/dart_generator.dart';
import 'package:flutsketch/model/block_catalog.dart';
import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/widget_catalog.dart' show numProp, parseHexArgb, responsiveProps;
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/preview/board_view.dart';
import 'package:flutsketch/render/fs_app_theme_source.dart';
import 'package:flutsketch/render/fs_extra_source.dart';
import 'package:flutsketch/render/fs_video_source.dart';
import 'package:flutsketch/runtime/net.dart';
import 'package:flutsketch/runtime/media_source.dart';
import 'package:flutsketch/runtime/scanner_source.dart';
import 'package:flutsketch/runtime/net_source.dart';
import 'package:flutsketch/runtime/supabase.dart';
import 'package:flutsketch/runtime/values.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:flutter/painting.dart';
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

  test('New samples (responsive, login, weather) generate clean code', () {
    for (final (name, p) in [
      ('responsive', sampleResponsiveProject()),
      ('login', sampleLoginProject()),
      ('weather', sampleWeatherProject()),
      (
        'themed',
        sampleLoginProject()
          ..theme.addAll({
            'secondary': '#FFD60A',
            'surface': '#F4F8FB',
            'textScale': 1.1,
            'input': 'filled',
            'pillButtons': true,
            'cardElevation': 0,
            'centerTitle': true,
            'coloredAppBar': true,
            'appBarElevation': 0,
            'density': 'compact',
          }),
      ),
    ]) {
      final result = DartGenerator(p).generate();
      expect(result.warnings, isEmpty, reason: name);
      writeOut(name, result);
    }
  });

  test('Free canvas: Stack + Positioned with rotation', () {
    final p = sampleCounterProject();
    p.screens.first.root.children.add(
      WidgetNode(
        id: 'cv1',
        type: 'canvas',
        name: 'card',
        props: {'width': 300, 'height': 180, 'color': '#101828', 'radius': 20},
        children: [
          WidgetNode(id: 'r1', type: 'container', name: 'blob', props: {'width': 80, 'height': 80, 'color': '', 'padding': 0, 'stBg': '#6250F7', 'stX': 10, 'stY': 20}),
          WidgetNode(id: 't1', type: 'text', name: 'title', props: {'text': 'Hi', 'stX': 120, 'stY': 30, 'stRot': 90}),
        ],
      ),
    );
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('canvas', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('Positioned(left: 10, top: 20'));
    expect(main, contains('Transform.rotate(angle: 1.5708'));
    expect(main, contains('clipBehavior: Clip.antiAlias'));
  });

  test('Phase 1 widgets: rich text, chips, date, skeleton, tooltip, table, carousel, search, blur', () {
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.variables.add(VariableDef(name: 'rows', type: 'list', initial: ''));
    s.root.children.addAll([
      WidgetNode(id: 'w1', type: 'richtext', name: 'rich', props: {'text': 'A **b** {#E53935}c{/}', 'align': 'center'}),
      WidgetNode(id: 'w2', type: 'choicechips', name: 'chips', props: {'options': 'A, B', 'value': 'B'}),
      WidgetNode(id: 'w3', type: 'datefield', name: 'date', props: {'label': 'Sana', 'value': '2026-01-02'}),
      WidgetNode(id: 'w4', type: 'skeleton', name: 'sk', props: {'lines': 2}),
      WidgetNode(id: 'w5', type: 'tooltip', name: 'tip', props: {'message': 'Hi'}, children: [
        WidgetNode(id: 'w5a', type: 'icon', name: 'tipIcon', props: {'icon': 'info_outline'}),
      ]),
      WidgetNode(id: 'w6', type: 'table', name: 'tbl', props: {'source': 'rows', 'columns': 'Nomi:name, Narx:price'}),
      WidgetNode(id: 'w7', type: 'carousel', name: 'car', props: {'height': 160}, children: [
        WidgetNode(id: 'w7a', type: 'container', name: 'slide1', props: {'color': '#FF0000'}),
      ]),
      WidgetNode(id: 'w8', type: 'textfield', name: 'search', props: {'variant': 'search', 'hint': 'Qidirish'}),
      WidgetNode(id: 'w9', type: 'container', name: 'glass', props: {'stBlur': 12, 'stRadTL': 16, 'stRadTR': 16, 'stRadBR': 16, 'stRadBL': 16, 'stBg': '#33FFFFFF'}),
    ]);
    s.events['w2:changed'] = [
      Block(id: 'b1', type: 'set_value', fields: {'widget': 'w3', 'value': '2026-05-06'}),
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('phase1', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    for (final c in ['FsRichText(', 'FsChoiceChips(', 'FsDateField(', 'FsSkeleton(', 'Tooltip(', 'FsTable(', 'CarouselView(', 'SearchBar(', 'ImageFilter.blur', "import 'dart:ui' show ImageFilter;"]) {
      expect(main, contains(c), reason: c);
    }
  });

  test('Widget code: one widget snippet, props override, custom Dart code widget', () {
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.root.children.addAll([
      WidgetNode(id: 'h1', type: 'text', name: 'hello', props: {'text': 'Salom', 'fontSize': 18}),
      WidgetNode(id: 'c1', type: 'code', name: 'helloCode', props: {
        'code': "Row(\n  children: const [Icon(Icons.star), Text('Custom')],\n),",
      }, children: [
        WidgetNode(id: 'c1a', type: 'text', name: 'orig', props: {'text': 'Orig'}),
      ]),
    ]);
    final g = DartGenerator(p);
    final one = g.widgetCode(s.id, 'h1').files.single.content;
    expect(one, contains("'Salom'"));
    expect(one, contains('18'));
    final edited = g.widgetCode(s.id, 'h1', props: {'text': 'Hi', 'fontSize': 20}).files.single.content;
    expect(edited, contains("'Hi'"));
    expect(edited, contains('20'));
    // The override must not change the project.
    expect(s.findNode('h1')!.props['text'], 'Salom');
    final result = g.generate();
    expect(result.warnings, isEmpty);
    writeOut('codewidget', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains("Text('Custom')"));
    expect(main, isNot(contains("'Orig'")));
  });

  test('Designer board: frame size/position round-trip and auto placement', () {
    final p = sampleCounterProject();
    p.screens.removeRange(1, p.screens.length);
    p.screens.first.board.addAll({'w': 1280, 'h': 800});
    p.screens.add(ScreenModel.create('second', 'Second')..board.addAll({'x': 50, 'y': -200}));
    p.screens.add(ScreenModel.create('third', 'Third'));
    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(back.screens.first.board, {'w': 1280, 'h': 800});
    final frames = boardFrames(back);
    expect(frames[0].$2, const Rect.fromLTWH(0, 0, 1280, 800));
    expect(frames[1].$2, const Rect.fromLTWH(50, -200, kFrameW, kFrameH));
    // Auto-placed after the rightmost frame so far.
    expect(frames[2].$2.left, 1280 + 120);
  });

  test('Components: parameters, instances with overrides, own widget class', () {
    final p = sampleCounterProject();
    final card = ScreenModel.create('productCard', '')
      ..kind = 'component'
      ..variables.addAll([
        VariableDef(name: 'title', type: 'text', initial: 'Olma'),
        VariableDef(name: 'price', type: 'number', initial: '12000'),
      ]);
    card.root.props.addAll({'stBg': '#FFFFFF', 'stRadTL': 16, 'stRadTR': 16, 'stRadBR': 16, 'stRadBL': 16});
    card.root.children.addAll([
      WidgetNode(id: 'ct', type: 'text', name: 'cardTitle', props: {'text': '{title}'}),
      WidgetNode(id: 'cp', type: 'text', name: 'cardPrice', props: {'text': "{price} so'm"}),
    ]);
    p.screens.add(card);
    p.screens.first.root.children.addAll([
      WidgetNode(id: 'i1', type: 'component', name: 'pear', props: {'ref': card.id, 'p_title': 'Nok', 'p_price': '15000'}),
      WidgetNode(id: 'i2', type: 'component', name: 'apple', props: {'ref': card.id}),
    ]);
    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(back.screenById(card.id)!.isComponent, isTrue);
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('components', result);
    final comp = result.files.firstWhere((f) => f.path == 'lib/screens/product_card_component.dart').content;
    expect(comp, contains('class ProductCard extends StatefulWidget'));
    expect(comp, contains("this.title = 'Olma'"));
    expect(comp, contains('late String title = widget.title;'));
    expect(comp, contains('borderRadius'));
    expect(comp, isNot(contains('Scaffold(')));
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains("import 'product_card_component.dart';"));
    expect(main, contains("const ProductCard(title: 'Nok', price: 15000)"));
    expect(main, contains('const ProductCard()'));
    final app = result.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    expect(app, contains('MainScreen()'));
  });

  test('Phase 5 widgets: stepper, dismissible, PIN, ring, QR, Lottie, map, video, WebView', () {
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.root.children.addAll([
      WidgetNode(id: 'st', type: 'stepper', name: 'steps', props: {'options': 'A, B', 'value': 1}, children: [
        WidgetNode(id: 'st1', type: 'text', name: 'stepA', props: {'text': 'A'}),
        WidgetNode(id: 'st2', type: 'text', name: 'stepB', props: {'text': 'B'}),
      ]),
      WidgetNode(id: 'ds', type: 'dismissible', name: 'swipeRow', props: {}, children: [
        WidgetNode(id: 'ds1', type: 'text', name: 'swipeText', props: {'text': 'Swipe me'}),
      ]),
      WidgetNode(id: 'pn', type: 'pinfield', name: 'pin', props: {'length': 4}),
      WidgetNode(id: 'rg', type: 'ring', name: 'ring', props: {'value': 72}),
      WidgetNode(id: 'qr', type: 'qr', name: 'qrCode', props: {'data': 'hello'}),
      WidgetNode(id: 'lt', type: 'lottie', name: 'anim', props: {'url': 'https://example.com/a.json'}),
      WidgetNode(id: 'mp', type: 'map', name: 'cityMap', props: {'lat': 41.3, 'lng': 69.2}),
      WidgetNode(id: 'vd', type: 'video', name: 'clip', props: {'url': 'https://example.com/a.mp4'}),
      WidgetNode(id: 'wv', type: 'webview', name: 'site', props: {'url': 'https://flutter.dev'}),
    ]);
    s.events['st:finished'] = [Block(id: 'b1', type: 'set_value', fields: {'widget': 'rg', 'value': '100'})];
    s.events['ds:dismissed'] = [Block(id: 'b2', type: 'set_value', fields: {'widget': 'st', 'value': '2'})];
    s.events['pn:completed'] = [Block(id: 'b3', type: 'set_value', fields: {'widget': 'pn', 'value': ''})];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('phase5', result);
    final pubspec = result.files.firstWhere((f) => f.path == 'pubspec.yaml').content;
    for (final d in ['qr_flutter', 'lottie', 'flutter_map', 'latlong2', 'video_player', 'webview_flutter']) {
      expect(pubspec, contains(d), reason: d);
    }
    expect(result.files.any((f) => f.path == 'lib/fs_video.dart'), isTrue);
    expect(fsVideoSource.trim(), File('lib/render/fs_video.dart').readAsStringSync().replaceAll('\r\n', '\n').trim());
    expect(result.files.any((f) => f.path == 'lib/fs_webview.dart'), isTrue);
    // A project without media widgets gets none of those packages.
    final plain = DartGenerator(sampleCounterProject()).generate().files.firstWhere((f) => f.path == 'pubspec.yaml').content;
    expect(plain, isNot(contains('video_player')));
  });

  test('Color tokens: "@name" props resolve to the token color', () {
    final p = sampleCounterProject();
    p.screens.first.root.children.add(WidgetNode(id: 'tk', type: 'text', name: 'brandText', props: {'text': 'Hi', 'color': '@brand'}));
    final back = Project.fromJson(jsonDecode(jsonEncode({...p.toJson(), 'colorTokens': {'brand': '#E53935'}})) as Map<String, dynamic>);
    expect(back.colorTokens['brand'], '#E53935');
    final files = DartGenerator(back).generate().files;
    final main = files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('color: AppColors.brand'));
    expect(main, contains("import '../theme/app_tokens.dart';"));
    final tokens = files.firstWhere((f) => f.path == 'lib/theme/app_tokens.dart').content;
    expect(tokens, contains('static const Color brand = Color(0xFFE53935);'));
  });

  test('Variables: dark mode color values, number variables and AppTextStyles', () {
    final p = sampleCounterProject()..dark = true;
    p.screens.first.root.children.addAll([
      WidgetNode(id: 'c1', type: 'container', name: 'card', props: {'stBg': '@surface', 'stPadT': '@space-md', 'stPadR': '@space-md', 'stPadB': '@space-md', 'stPadL': '@space-md', 'stRadTL': '@radius', 'stRadTR': '@radius', 'stRadBR': '@radius', 'stRadBL': '@radius'}),
      WidgetNode(id: 't1', type: 'text', name: 'heading', props: {'text': 'Hi', 'textStyle': 'title', 'decoration': 'underline'}),
      WidgetNode(id: 't2', type: 'text', name: 'plain', props: {'text': 'Yo', 'textStyle': 'title'}),
    ]);
    final json = {
      ...p.toJson(),
      'colorTokens': {'surface': '#FFFFFF', 'ink': '#111111'},
      'colorTokensDark': {'surface': '#1C1B1F'},
      'numberTokens': {'space-md': 16, 'radius': 12},
      'textStyles': {'title': {'fontSize': 20, 'weight': 'w600', 'color': '@ink'}},
    };
    final back = Project.fromJson(jsonDecode(jsonEncode(json)) as Map<String, dynamic>);
    expect(back.toJson()['colorTokensDark'], {'surface': '#1C1B1F'});
    expect(back.toJson()['numberTokens'], {'space-md': 16.0, 'radius': 12.0});
    // Renderer: the dark value wins in dark mode, "@space-md" resolves to a number.
    expect(parseHexArgb('@surface'), 0xFF1C1B1F);
    expect(parseHexArgb('@ink'), 0xFF111111);
    expect(numProp({'x': '@space-md'}, 'x'), 16);
    expect(numProp({'x': '@missing'}, 'x'), isNull);
    final result = DartGenerator(back).generate();
    expect(result.warnings, isEmpty);
    writeOut('variables', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('color: AppColors.surface'));
    expect(main, contains('EdgeInsets.all(AppSpacing.spaceMd)'));
    expect(main, contains('Radius.circular(AppSpacing.radius)'));
    expect(main, contains('style: AppTextStyles.title,'));
    expect(main, contains('AppTextStyles.title.copyWith(decoration: TextDecoration.underline)'));
    final tokens = result.files.firstWhere((f) => f.path == 'lib/theme/app_tokens.dart').content;
    expect(tokens, contains('static const Color surface = Color(0xFF1C1B1F);'));
    expect(tokens, contains('static const double spaceMd = 16;'));
    expect(tokens, contains('static const TextStyle title = TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: AppColors.ink);'));
    expect(tokenIdent('Primary/500'), 'primary500');
    expect(tokenIdent('2xl'), 't2xl');
    expect(tokenIdent('default'), 'defaultToken');
  });

  test('Component variants and prototype links', () {
    final p = sampleCounterProject();
    final btn = ScreenModel.create('pill', '')..kind = 'component';
    btn.root.children.add(WidgetNode(id: 'pt', type: 'text', name: 'pillText', props: {'text': 'Default'}));
    final hover = ScreenModel.create('pillHover', '')
      ..kind = 'component'
      ..variantOf = btn.id
      ..variantName = 'Hover';
    hover.root.children.add(WidgetNode(id: 'ph', type: 'text', name: 'pillTextHover', props: {'text': 'Hovered'}));
    final details = ScreenModel.create('details', 'Details');
    p.screens.addAll([btn, hover, details]);
    p.screens.first.root.children.addAll([
      WidgetNode(id: 'v1', type: 'component', name: 'hoverPill', props: {'ref': btn.id, 'variant': hover.id}),
      WidgetNode(id: 'l1', type: 'text', name: 'goText', props: {'text': 'Go', 'stLink': details.id}),
    ]);
    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(back.screenById(hover.id)!.variantOf, btn.id);
    final result = DartGenerator(back).generate();
    expect(result.warnings, isEmpty);
    writeOut('variants', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('const PillHover()'));
    expect(main, contains("import 'pill_hover_component.dart';"));
    expect(main, contains('const DetailsScreen()'));
    expect(main, contains("import 'details_screen.dart';"));
  });

  test('Responsive: hide on size classes, board mirrors', () {
    final p = sampleCounterProject();
    p.screens.first.board['mirrors'] = [
      {'w': 834, 'h': 1194},
    ];
    p.screens.first.root.children.add(
      WidgetNode(id: 'hd', type: 'text', name: 'wideOnly', props: {'text': 'Wide', 'stHideOn': 'mobile'}),
    );
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('responsive', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('final w = MediaQuery.sizeOf(context).width;'));
    expect(main, contains('return w < 600 ? const SizedBox.shrink()'));
    final frames = boardFrames(p);
    final mirrors = boardMirrors(p, frames);
    expect(mirrors.single.$2.left, frames.first.$2.right + 60);
    expect(mirrors.single.$2.width, 834);
  });

  test('CMS collections become global lists; asset images use AssetImage and pubspec assets', () {
    final base = sampleCounterProject();
    base.screens.first.root.children.addAll([
      WidgetNode(id: 'lv', type: 'listview', name: 'productList', props: {'source': 'products'}, children: [
        WidgetNode(id: 'lt', type: 'text', name: 'productName', props: {'text': '{item.name}'}),
      ]),
      WidgetNode(id: 'im', type: 'image', name: 'logo', props: {'url': 'asset:logo.png', 'height': 40}),
    ]);
    final j = base.toJson()
      ..['collections'] = [
        {
          'name': 'products',
          'fields': [
            {'name': 'name', 'type': 'text'},
          ],
          'items': [
            {'name': 'Olma'},
            {'name': 'Nok'},
          ],
        },
      ]
      ..['assets'] = [
        {'name': 'logo.png', 'data': 'data:image/png;base64,iVBORw0KGgo='},
      ];
    final p = Project.fromJson(jsonDecode(jsonEncode(j)) as Map<String, dynamic>);
    expect(p.globals.single.name, 'products');
    expect(p.globals.single.type, 'list');
    expect(p.assets.keys, ['logo.png']);
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('cms', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains("fsImageProvider('asset:logo.png')"));
    final globals = result.files.firstWhere((f) => f.path == 'lib/fs_globals.dart').content;
    expect(globals, contains('Olma'));
    final pubspec = result.files.firstWhere((f) => f.path == 'pubspec.yaml').content;
    expect(pubspec, contains('    - assets/'));
  });

  test('Studio templates (built with FlutScript) generate clean code', () {
    for (final name in ['expenses', 'shop', 'fitness', 'recipes', 'events']) {
      final j = jsonDecode(File('studio/src/lib/templates/$name.json').readAsStringSync()) as Map<String, dynamic>;
      final result = DartGenerator(Project.fromJson(j)).generate();
      expect(result.warnings, isEmpty, reason: name);
      writeOut('tpl_$name', result);
    }
  });

  test('json_rows: column-shaped JSON (open-meteo hourly) becomes a list of rows', () {
    const resp = '{"hourly": {"time": ["00:00", "01:00", "02:00"], "temperature_2m": [5.1, 4.8, 4.2]}}';
    final rows = fsJsonRows(resp, 'hourly');
    expect(rows.length, 3);
    expect(fsJsonGet(rows[1], 'time'), '01:00');
    expect(fsJsonGet(rows[2], 'temperature_2m'), 4.2);
    expect(fsJsonRows('[{"a": 1}, {"a": 2}]', '').length, 2);
    final p = sampleCounterProject();
    p.screens.first.variables.addAll([VariableDef(name: 'hours', type: 'list'), VariableDef(name: 'resp', type: 'text', initial: resp)]);
    p.screens.first.events['screen:init'] = [
      Block(id: 'r1', type: 'set_var', fields: {'var': 'hours'}, inputs: {
        'value': Block(id: 'r2', type: 'json_rows', fields: {'path': 'hourly'}, inputs: {'json': Block(id: 'r3', type: 'get_var', fields: {'var': 'resp'})}),
      }),
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('jsonrows', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains("hours = fsJsonRows(resp, 'hourly');"));
  });

  test('Responsive overrides: tablet / desktop variants picked by width', () {
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.root.children.add(WidgetNode(id: 'rg', type: 'grid', name: 'cards', props: {
      'columns': 1,
      '@tablet': {'columns': 2},
      '@desktop': {'columns': 4, 'gap': 24},
    }, children: [WidgetNode(id: 'c1', type: 'text', name: 'cardText', props: {'text': 'Karta', 'fontSize': 16, '@desktop': {'fontSize': 22}})]));
    expect(responsiveProps(s.root.children.last.props, 700)['columns'], 2);
    expect(responsiveProps(s.root.children.last.props, 1200)['columns'], 4);
    expect(responsiveProps(s.root.children.last.props, 390).containsKey('@tablet'), isFalse);
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('responsive2', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('final fsW = MediaQuery.sizeOf(context).width;'));
    expect(main, contains('fsW >= 1024'));
    expect(main, contains('fsW >= 600'));
    expect(main, contains('fontSize: 22'));
  });

  test('iOS style: Cupertino widgets, navigation bar, tab bar and iOS theme', () {
    final p = sampleCounterProject();
    p.theme['platform'] = 'ios';
    final s = p.screens.first;
    s.variables.add(VariableDef(name: 'seg', type: 'text'));
    s.root.children.addAll([
      WidgetNode(id: 'tf', type: 'textfield', name: 'emailField', props: {'label': 'Email', 'hint': 'siz@mail.uz', 'validate': 'email', 'prefixIcon': 'email'}),
      WidgetNode(id: 'sr', type: 'textfield', name: 'searchField', props: {'hint': 'Qidirish', 'variant': 'search'}),
      WidgetNode(id: 'sw', type: 'switch', name: 'notify', props: {'label': 'Bildirishnoma'}),
      WidgetNode(id: 'sl', type: 'slider', name: 'volume', props: {}),
      WidgetNode(id: 'lt', type: 'listtile', name: 'profileTile', props: {'text': 'Profil', 'leading': 'person'}),
      WidgetNode(id: 'sg', type: 'segmented', name: 'period', props: {'options': 'Kun, Hafta, Oy'}),
      WidgetNode(id: 'pr', type: 'progress', name: 'loader', props: {}),
    ]);
    s.events['lt:tap'] = [Block(id: 'x1', type: 'snackbar', fields: {'text': 'Profil'})];
    s.events['${s.root.walk().firstWhere((n) => n.type == 'button').id}:pressed'] = [
      Block(id: 'x2', type: 'if', inputs: {'cond': Block(id: 'x3', type: 'form_valid', fields: {'widget': s.root.id})}),
    ];
    p.navItems.addAll([NavItem(label: 'Asosiy', icon: 'home', screen: s.id), NavItem(label: 'Sozlamalar', icon: 'settings', screen: p.screens.last.id)]);
    final again = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(again.isIos, isTrue);
    final result = DartGenerator(again).generate();
    expect(result.warnings, isEmpty);
    writeOut('ios', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    for (final c in [
      "import 'package:flutter/cupertino.dart';",
      'CupertinoButton',
      'CupertinoTextField(',
      'CupertinoSearchTextField(',
      'Switch.adaptive(',
      'Slider.adaptive(',
      'CupertinoListTile(',
      'CupertinoListTileChevron()',
      'CupertinoSlidingSegmentedControl<String>(',
      'CircularProgressIndicator.adaptive(',
      'CupertinoNavigationBar(',
      'CupertinoTabBar(',
      "_fsErrors['emailField']",
    ]) {
      expect(main, contains(c), reason: c);
    }
    final app = result.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    expect(app, contains('.copyWith(platform: TargetPlatform.iOS'));
  });

  test('List long press: itemLongPress event in templates and plain lists', () {
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.variables.add(VariableDef(name: 'photos', type: 'list', initial: 'a, b'));
    s.root.children.addAll([
      WidgetNode(id: 'pl', type: 'listview', name: 'photoList', props: {'source': 'photos'}, children: [
        WidgetNode(id: 'pi', type: 'text', name: 'photoItem', props: {'text': '{item}'}),
      ]),
      WidgetNode(id: 'pl2', type: 'listview', name: 'plainList', props: {'source': 'photos'}),
    ]);
    for (final id in ['pl', 'pl2']) {
      s.events['$id:itemLongPress'] = [
        Block(id: 'lp$id', type: 'list_remove_at', fields: {'var': 'photos'}, inputs: {
          'index': Block(id: 'lt$id', type: 'list_tapped', fields: {'widget': id, 'what': 'position'}),
        }),
      ];
    }
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('longpress', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('onLongPress: _onPhotoListItemLongPress,'));
    expect(screen, contains('_onPlainListItemLongPress();'));
  });

  test('QR scanner: scanQr writes the code into a variable', () {
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.variables.add(VariableDef(name: 'code', type: 'text'));
    s.events['${s.root.walk().firstWhere((n) => n.type == 'button').id}:pressed'] = [
      Block(id: 'q1', type: 'scan_qr', fields: {'var': 'code'}),
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('scanner', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('final codeScan = await fsScanQr(context);'));
    expect(screen, contains("code = codeScan ?? '';"));
    expect(result.files.firstWhere((f) => f.path == 'pubspec.yaml').content, contains('mobile_scanner:'));
    String lf(String x) => x.replaceAll('\r\n', '\n');
    expect(lf(File('lib/runtime/scanner.dart').readAsStringSync()), lf(fsScannerSource));
  });

  test('Camera / gallery: pickImage writes a data URL into a variable', () {
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.variables.add(VariableDef(name: 'photo', type: 'text'));
    s.root.children.add(WidgetNode(id: 'ph', type: 'image', name: 'photoView', props: {'url': '{photo}', 'height': 200}));
    s.events['${s.root.walk().firstWhere((n) => n.type == 'button').id}:pressed'] = [
      Block(id: 'c1', type: 'pick_image', fields: {'source': 'camera', 'var': 'photo'}),
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('camera', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('final photoPick = await fsPickImage(true);'));
    expect(screen, contains("import '../fs_media.dart';"));
    expect(result.files.firstWhere((f) => f.path == 'pubspec.yaml').content, contains('image_picker:'));
    String lf(String x) => x.replaceAll('\r\n', '\n');
    expect(lf(File('lib/runtime/media.dart').readAsStringSync()), lf(fsMediaSource));
  });

  test('CMS versions: exported apps use the published items, the preview the draft', () {
    final json = sampleCounterProject().toJson();
    json['collections'] = [
      {
        'name': 'news',
        'fields': [{'name': 'title', 'type': 'text'}],
        'items': [{'title': 'Qoralama'}],
        'published': {'at': 1, 'items': [{'title': 'Published'}]},
      },
    ];
    final p = Project.fromJson(jsonDecode(jsonEncode(json)) as Map<String, dynamic>);
    expect(p.publishedLists['news'], contains('Published'));
    final draft = DartGenerator(p).generate().files.firstWhere((f) => f.path == 'lib/fs_globals.dart').content;
    final pub = DartGenerator(p, published: true).generate().files.firstWhere((f) => f.path == 'lib/fs_globals.dart').content;
    expect(draft, contains('Qoralama'));
    expect(pub, contains('Published'));
    expect(pub, isNot(contains('Qoralama')));
  });

  test('Live data sources: a global list loaded from an API on start', () {
    final json = sampleCounterProject().toJson();
    json['dataSources'] = [
      {'name': 'posts', 'url': 'https://jsonplaceholder.typicode.com/posts', 'path': '', 'refresh': 5},
    ];
    final p = Project.fromJson(jsonDecode(jsonEncode(json)) as Map<String, dynamic>);
    expect(p.globals.any((g) => g.name == 'posts' && g.type == 'list'), isTrue);
    final s = p.screens.first;
    s.root.children.add(
      WidgetNode(id: 'pl', type: 'listview', name: 'postList', props: {'source': 'posts'}, children: [
        WidgetNode(id: 'pt', type: 'text', name: 'postTitle', props: {'text': '{item.title}'}),
      ]),
    );
    s.events['${s.root.walk().firstWhere((n) => n.type == 'button').id}:pressed'] = [
      Block(id: 'r1', type: 'refresh_source', fields: {'var': 'posts'}),
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('sources', result);
    final g = result.files.firstWhere((f) => f.path == 'lib/fs_globals.dart').content;
    expect(g, contains("Future<void> fsLoadSource(String name) async {"));
    expect(g, contains("posts = fsJsonRows(body, '');"));
    expect(g, contains("prefs.getString('fs.src.posts')"));
    expect(g, contains('Timer.periodic(const Duration(minutes: 5)'));
    final main = result.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    expect(main, contains('fsLoadSources();'));
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('fsSources.addListener(_fsOnSources);'));
    expect(screen, contains("await fsLoadSource('posts');"));
    expect(result.files.firstWhere((f) => f.path == 'pubspec.yaml').content, contains('http:'));
  });

  test('Live data sources: method, headers and body go into the request', () {
    final json = sampleCounterProject().toJson();
    json['dataSources'] = [
      {
        'name': 'search',
        'url': 'https://api.example.com/search',
        'path': 'items',
        'method': 'POST',
        'body': '{"q": "phones"}',
        'headers': [
          {'k': 'X-Api-Key', 'v': 'public-123'},
          {'k': '', 'v': 'ignored'},
        ],
      },
    ];
    final p = Project.fromJson(jsonDecode(jsonEncode(json)) as Map<String, dynamic>);
    expect(sourceMethod(p.dataSources.first), 'POST');
    expect(sourceHeaders(p.dataSources.first), {'X-Api-Key': 'public-123'});
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('sources_post', result);
    final g = result.files.firstWhere((f) => f.path == 'lib/fs_globals.dart').content;
    expect(g, contains("final body = await fsHttp('POST', 'https://api.example.com/search', '{\"q\": \"phones\"}', headers: const {'X-Api-Key': 'public-123'});"));
    final net = result.files.firstWhere((f) => f.path == 'lib/fs_net.dart').content;
    expect(net, contains('req.headers.addAll(headers);'));
  });

  test('Localization: translations, set_language and the generated app', () {
    final p = sampleCounterProject();
    final s = p.screens.first;
    final greet = s.root.walk().firstWhere((n) => n.type == 'text');
    final tpl = greet.props['text'] as String;
    p.l10n.addAll({
      'langs': ['uz', 'ru'],
      'default': 'uz',
      'strings': {
        tpl: {'ru': tpl.replaceFirst('Hisob', 'Счёт')},
        s.title: {'ru': 'Счётчик'},
      },
    });
    final again = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(again.localized, isTrue);
    expect(fsTr(tpl), tpl);
    fsSetLang('ru');
    expect(fsTr(tpl), startsWith('Счёт'));
    expect(fsTr('no translation'), 'no translation');
    fsLang = 'uz';
    s.events['${s.root.walk().firstWhere((n) => n.type == 'button').id}:pressed'] = [
      Block(id: 'l1', type: 'set_language', fields: {'lang': 'ru'}),
    ];
    final result = DartGenerator(Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>)).generate();
    expect(result.warnings, isEmpty);
    writeOut('l10n', result);
    final l10n = result.files.firstWhere((f) => f.path == 'lib/fs_l10n.dart').content;
    expect(l10n, contains("const fsLanguages = <String>['uz', 'ru'];"));
    expect(l10n, contains("'Счётчик'"));
    final main = result.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    expect(main, contains('await fsInitL10n();'));
    expect(main, contains('valueListenable: fsLangNotifier'));
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains("fsTpl(fsTr("));
    expect(screen, contains("title: Text(fsTr('Hisoblagich'))"));
    expect(result.files.firstWhere((f) => f.path == 'pubspec.yaml').content, contains('shared_preferences'));
  });

  test('Text styles (linked) and an uploaded font', () {
    final p = sampleCounterProject();
    p.textStyles['h1'] = {'fontSize': 32, 'weight': 'w900', 'color': '#111827', 'letterSpacing': -0.5};
    p.assets['Inter.ttf'] = 'data:font/ttf;base64,AAEAAA==';
    p.fontFamily = 'asset:Inter.ttf';
    final title = WidgetNode(id: 'h', type: 'text', name: 'title', props: {'text': 'Salom', 'fontSize': 14, 'textStyle': 'h1'});
    p.screens.first.root.children.add(title);
    final again = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(again.textStyles['h1']?['fontSize'], 32);
    expect(withTextStyle(title)['fontSize'], 32);
    expect(assetFontFamily('asset:Inter.ttf'), 'Inter');
    final result = DartGenerator(again).generate();
    expect(result.warnings, isEmpty);
    writeOut('textstyles', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('style: AppTextStyles.h1'));
    final tokens = result.files.firstWhere((f) => f.path == 'lib/theme/app_tokens.dart').content;
    expect(tokens, contains('fontSize: 32'));
    expect(tokens, contains('FontWeight.w900'));
    final app = result.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    expect(app, contains("font: (t) => t.apply(fontFamily: 'Inter')"));
    final pub = result.files.firstWhere((f) => f.path == 'pubspec.yaml').content;
    expect(pub, contains('    - family: Inter\n      fonts:\n        - asset: assets/Inter.ttf'));
  });

  test('Splash screen in front of the first screen (preview model + export)', () {
    final p = sampleCounterProject();
    p.assets['logo.png'] = 'data:image/png;base64,iVBORw0KGgo=';
    p.splash.addAll({'enabled': true, 'bg': '#4F46E5', 'logo': 'asset:logo.png', 'text': 'Hisoblagich', 'textColor': '#FFFFFF', 'ms': 1200});
    final again = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(again.hasSplash, isTrue);
    expect(again.splash['ms'], 1200);
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('splash', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    expect(main, contains("import 'fs_extra.dart';"));
    expect(main, contains("home: FsSplash(color: Color(0xFF4F46E5), logo: Image.asset('assets/logo.png', fit: BoxFit.contain), title: 'Hisoblagich', titleColor: Color(0xFFFFFFFF), ms: 1200, next: const MainScreen())"));
    expect(result.files.any((f) => f.path == 'lib/fs_extra.dart'), isTrue);
  });

  test('Forms: validation rules, form_valid / form_data / form_clear', () {
    expect(fsValidate('required', '  ', 6, ''), "To'ldirish majburiy");
    expect(fsValidate('email', 'a@b.uz', 6, ''), isNull);
    expect(fsValidate('email', 'ab.uz', 6, 'Xato!'), 'Xato!');
    expect(fsValidate('phone', '+998 90 123-45-67', 6, ''), isNull);
    expect(fsValidate('number', '12,5', 6, ''), isNull);
    expect(fsValidate('minlen', 'abc', 6, ''), 'Kamida 6 ta belgi');
    expect(fsValidate('none', '', 6, ''), isNull);
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.variables.add(VariableDef(name: 'payload', type: 'text'));
    s.root.children.add(
      WidgetNode(id: 'form', type: 'column', name: 'signupForm', children: [
        WidgetNode(id: 'f1', type: 'textfield', name: 'emailField', props: {'label': 'Email', 'validate': 'email'}),
        WidgetNode(id: 'f2', type: 'textfield', name: 'passField', props: {'label': 'Parol', 'validate': 'minlen', 'minLen': 8, 'errorText': 'Parol qisqa'}),
        WidgetNode(id: 'f3', type: 'switch', name: 'agree', props: {'label': 'Roziman'}),
        WidgetNode(id: 'f4', type: 'button', name: 'sendBtn', props: {'text': 'Yuborish'}),
      ]),
    );
    s.events['f4:pressed'] = [
      Block(id: 'b1', type: 'if', inputs: {'cond': Block(id: 'b2', type: 'form_valid', fields: {'widget': 'form'})}, stacks: {
        'do': [
          Block(id: 'b3', type: 'set_var', fields: {'var': 'payload'}, inputs: {'value': Block(id: 'b4', type: 'form_data', fields: {'widget': 'form'})}),
          Block(id: 'b5', type: 'form_clear', fields: {'widget': 'form'}),
        ],
      }),
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('form', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    for (final c in [
      'final Map<String, String?> _fsErrors = {};',
      "_fsFormValid([('emailField', emailField, 'email', 6, ''), ('passField', passField, 'minlen', 8, 'Parol qisqa')])",
      "fsJsonOf({'emailField': emailField.text, 'passField': passField.text, 'agree': agree})",
      'emailField.clear();',
      "errorText: _fsErrors['emailField']",
    ]) {
      expect(main, contains(c), reason: c);
    }
  });

  test('Dates, sort by field, calendar and chat bubble', () {
    expect(fsDateAdd('2026-11-29', 3), '2026-12-02');
    expect(fsDateDiff('2026-11-29', '2026-12-31'), 32);
    expect(fsDateFormat('2026-11-29', 'dd.MM.yyyy'), '29.11.2026');
    expect(fsDateFormat('2026-11-29', 'd MMM'), '29 noy');
    final items = <dynamic>['{"n":"b","p":30}', '{"n":"a","p":5}', '{"n":"c","p":12}'];
    fsListSortBy(items, 'p', false);
    expect(items.map((e) => fsJsonGet(e, 'n')).join(), 'acb');
    fsListSortBy(items, 'n', true);
    expect(items.map((e) => fsJsonGet(e, 'n')).join(), 'cba');
    final p = sampleCounterProject();
    final s = p.screens.first;
    s.variables.addAll([VariableDef(name: 'days', type: 'list', initial: '2026-11-29, 2026-11-30'), VariableDef(name: 'msgs', type: 'list'), VariableDef(name: 'label', type: 'text')]);
    s.root.children.addAll([
      WidgetNode(id: 'cal', type: 'calendar', name: 'cal', props: {'value': '2026-11-29', 'marked': 'days'}),
      WidgetNode(id: 'bb', type: 'bubble', name: 'hello', props: {'text': 'Salom', 'mine': true, 'time': '20:46'}),
    ]);
    s.events['cal:changed'] = [
      Block(id: 'd1', type: 'set_var', fields: {'var': 'label'}, inputs: {
        'value': Block(id: 'd2', type: 'date_format', fields: {'pattern': 'EEE, d MMM'}, inputs: {'date': Block(id: 'd3', type: 'get_value', fields: {'widget': 'cal'})}),
      }),
      Block(id: 'd4', type: 'list_sort_by', fields: {'var': 'msgs', 'key': 'time', 'order': 'desc'}),
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('calendar', result);
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    for (final c in ['FsCalendar(', 'marked: days', 'FsBubble(', 'fsDateFormat(', "fsListSortBy(msgs, 'time', true);"]) {
      expect(main, contains(c), reason: c);
    }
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

  test('Fon rasmi, status bar, drawer, balandlikni to\'ldirish va HTTP kodi', () {
    final p = sampleCounterProject();
    final main = p.screens[0];
    final about = p.screens[1];
    main
      ..bgImage = 'https://picsum.photos/800'
      ..bgDim = 30
      ..showAppBar = false
      ..scrollable = false;
    about.edgeToEdge = true;
    p.drawerItems = [
      NavItem(label: 'Bosh', icon: 'home', screen: main.id),
      NavItem(label: 'Haqida', icon: 'info', screen: about.id),
    ];
    final plus = main.root.walk().firstWhere((n) => n.name == 'plusButton');
    main.root.children.first.props['stHMode'] = 'fill';
    main.variables.add(VariableDef(name: 'resp', type: 'text', initial: ''));
    main.events['${plus.id}:pressed'] = [
      blockSpecOf('http_request')!.create()
        ..fields['method'] = 'POST'
        ..fields['var'] = 'resp',
      blockSpecOf('set_var')!.create()
        ..fields['var'] = 'resp'
        ..inputs['value'] = (blockSpecOf('json_get')!.create()..inputs['json'] = (blockSpecOf('get_var')!.create()..fields['var'] = 'resp')),
    ];
    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(back.drawerItems.length, 2);
    expect(back.screens[0].bgDim, 30);
    expect(back.screens[1].edgeToEdge, isTrue);

    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('extras', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('fsImageProvider('));
    expect(screen, contains('BlendMode.darken'));
    expect(screen, contains('AnnotatedRegion<SystemUiOverlayStyle>('));
    expect(screen, contains('drawer: NavigationDrawer('));
    expect(screen, contains("await fsHttp('POST'"));
    expect(screen, contains('Expanded('));
    final aboutCode = result.files.firstWhere((f) => f.path == 'lib/screens/about_screen.dart').content;
    expect(aboutCode, contains('extendBodyBehindAppBar: true'));
    expect(result.files.firstWhere((f) => f.path == 'pubspec.yaml').content, contains('http:'));
    expect(result.files.any((f) => f.path == 'lib/fs_net.dart'), isTrue);
  });

  test('JSON yordamchilari va HTTP (soxta server)', () async {
    const j = '{"data":{"items":[{"title":"A"},{"title":"B"}]},"n":3}';
    expect(fsJsonGet(j, 'data.items.1.title'), 'B');
    expect(fsJsonGet(j, 'n'), 3);
    expect(fsJsonGet(j, 'data.items'), isA<List>());
    expect(fsJsonGet(j, 'yoq.x'), '');
    expect(fsJsonGet('buzuq', 'a'), '');
    expect(fsJsonEncode(['a', 1]), '["a",1]');
    expect(fsNetSource, contains('Future<String> fsHttp('));
    String lf(String x) => x.replaceAll('\r\n', '\n');
    expect(lf(File('lib/runtime/net.dart').readAsStringSync()), lf(fsNetSource));

    fsHttpClient = () => MockClient((req) async {
      expect(req.method, 'POST');
      expect(req.headers['Content-Type'], startsWith('application/json'));
      return http.Response('{"ok":true}', 201);
    });
    final body = await fsHttp('POST', 'https://example.com/api', '{"a":1}');
    expect(fsHttpStatus, 201);
    expect(fsJsonGet(body, 'ok'), true);
    expect(await fsHttp('GET', 'yomon', ''), startsWith("Noto'g'ri"));
    expect(fsHttpStatus, 0);
    fsHttpClient = http.Client.new;
  });

  test('Do\'kon: ro\'yxat shabloni va global o\'zgaruvchilar kodi', () {
    final p = sampleShopProject();
    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(back.globals.map((g) => g.name), ['cartCount', 'selected']);
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('shop', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('FsGrid('));
    expect(screen, contains("fsStr(fsJsonGet(item, 'name'))"));
    expect(screen, contains("import '../fs_globals.dart';"));
    expect(screen, contains('_productListItem = item;'));
    expect(result.files.firstWhere((f) => f.path == 'lib/fs_globals.dart').content, contains('num cartCount = 0;'));
  });

  test('Yangi widgetlar, animatsiya, shrift va o\'tish kodi', () {
    final p = sampleExtrasProject();
    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect([back.fontFamily, back.radius, back.transition], ['Poppins', 16, 'fade']);
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('extras2', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    for (final w in ['FsTabs(', 'FsPager(', 'ExpansionTile(', 'Badge(', 'FsChart(', 'FsRating(', 'RadioGroup<String>(', 'FsAnimIn(']) {
      expect(screen, contains(w));
    }
    expect(screen, contains("fsRoute(const SecondScreen(), 'fade')"));
    final mainDart = result.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    expect(mainDart, contains("GoogleFonts.getTextTheme('Poppins', t)"));
    expect(mainDart, contains('radius: 16'));
    expect(result.files.firstWhere((f) => f.path == 'pubspec.yaml').content, contains('google_fonts'));
    String lf(String x) => x.replaceAll('\r\n', '\n');
    expect(lf(File('lib/render/fs_extra.dart').readAsStringSync()), lf(fsExtraSource));
    expect(lf(File('lib/render/fs_app_theme.dart').readAsStringSync()), lf(fsAppThemeSource));
  });

  test('Supabase: kirish, o\'qish, qo\'shish (soxta server) va kod', () async {
    fsSbUrl = 'https://demo.supabase.co/';
    fsSbKey = 'anon';
    final seen = <String>[];
    fsHttpClient = () => MockClient((req) async {
      seen.add('${req.method} ${req.url.path}?${req.url.query}');
      expect(req.headers['apikey'], 'anon');
      if (req.url.path == '/auth/v1/token') {
        return http.Response('{"access_token":"tok","user":{"email":"a@b.uz"}}', 200);
      }
      if (req.method == 'GET') {
        expect(req.headers['Authorization'], 'Bearer tok');
        return http.Response('[{"id":1,"text":"Salom"}]', 200);
      }
      if (req.method == 'DELETE') return http.Response('{"message":"ruxsat yo\'q"}', 403);
      return http.Response('', 201);
    });
    expect(await fsSbSignIn('a@b.uz', '123456'), '');
    expect(fsSbEmail, 'a@b.uz');
    final rows = await fsSbSelect('notes', '');
    expect(fsJsonGet(rows, '0.text'), 'Salom');
    await fsSbInsert('notes', '{"text":"x"}');
    expect(fsSbError, '');
    await fsSbDelete('notes', 'id=eq.1');
    expect(fsSbError, "ruxsat yo'q");
    expect(seen.first, '/auth/v1/token?grant_type=password'.replaceFirst('/', 'POST /'));
    await fsSbSignOut();
    expect(fsSbToken, '');
    fsHttpClient = http.Client.new;

    final p = sampleCounterProject()
      ..supabaseUrl = 'https://demo.supabase.co'
      ..supabaseKey = 'anon-key';
    final main = p.screens.first;
    main.variables.addAll([VariableDef(name: 'err', type: 'text'), VariableDef(name: 'notes', type: 'list')]);
    final plus = main.root.walk().firstWhere((n) => n.name == 'plusButton');
    main.events['${plus.id}:pressed'] = [
      blockSpecOf('sb_sign_in')!.create()..fields['var'] = 'err',
      blockSpecOf('sb_select')!.create()..fields['var'] = 'notes',
      blockSpecOf('sb_insert')!.create(),
    ];
    final result = DartGenerator(p).generate();
    expect(result.warnings, isEmpty);
    writeOut('supabase', result);
    final screen = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(screen, contains('err = await fsSbSignIn('));
    expect(screen, contains("import '../fs_supabase.dart';"));
    final sb = result.files.firstWhere((f) => f.path == 'lib/fs_supabase.dart').content;
    expect(sb, contains("String fsSbUrl = 'https://demo.supabase.co';"));
    expect(sb, contains("import 'fs_net.dart' show fsHttpClient;"));
    expect(result.files.any((f) => f.path == 'lib/fs_net.dart'), isTrue);
  });

  test('preview va eksport runtime bir xil funksiyalarga ega', () {
    final defined = RegExp(r'^(?:num|String|bool|Object\??|List<dynamic>|void) (fs[A-Z]\w*)\(', multiLine: true)
        .allMatches(fsRuntimeSource)
        .map((m) => m[1])
        .toSet();
    for (final fn in [
      'fsListMinMax', 'fsListRemoveValue', 'fsFirstLast', 'fsRgb', 'fsRepeat', //
      'fsCharAt', 'fsConst', 'fsDate', 'fsTime', 'fsMath', 'fsTextFunc', 'fsJsonGet', 'fsJsonEncode',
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
