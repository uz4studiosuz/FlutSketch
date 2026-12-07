import 'dart:convert';

import 'dart:math';

import '../runtime/values.dart' show fsDefaultLang, fsL10n, fsLang;

final _rnd = Random();

/// Qisqa, yetarlicha noyob identifikator.
String newId() =>
    DateTime.now().microsecondsSinceEpoch.toRadixString(36) + _rnd.nextInt(0x7fffffff).toRadixString(36);

Map<String, dynamic> _map(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

List<dynamic> _list(dynamic v) => v is List ? v : const [];

/// Dizayndagi bitta widget (Column, Text, Button ...).
class WidgetNode {
  WidgetNode({
    required this.id,
    required this.type,
    required this.name,
    Map<String, dynamic>? props,
    List<WidgetNode>? children,
  }) : props = props ?? {},
       children = children ?? [];

  String id;
  String type;

  /// Kodda ishlatiladigan nom (masalan `button1`).
  String name;
  Map<String, dynamic> props;
  List<WidgetNode> children;

  factory WidgetNode.fromJson(Map<String, dynamic> j) => WidgetNode(
    id: j['id'] as String? ?? newId(),
    type: j['type'] as String? ?? 'column',
    name: j['name'] as String? ?? 'widget',
    props: _map(j['props']),
    children: _list(j['children']).map((e) => WidgetNode.fromJson(_map(e))).toList(),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'type': type,
    'name': name,
    'props': props,
    'children': children.map((e) => e.toJson()).toList(),
  };

  Iterable<WidgetNode> walk() sync* {
    yield this;
    for (final c in children) {
      yield* c.walk();
    }
  }
}

/// Ekran darajasidagi o'zgaruvchi.
class VariableDef {
  VariableDef({required this.name, required this.type, this.initial = ''});

  String name;

  /// number | text | bool | list
  String type;
  String initial;

  factory VariableDef.fromJson(Map<String, dynamic> j) => VariableDef(
    name: j['name'] as String? ?? 'x',
    type: j['type'] as String? ?? 'number',
    initial: j['initial']?.toString() ?? '',
  );

  Map<String, dynamic> toJson() => {'name': name, 'type': type, 'initial': initial};
}

/// Mantiq bloki. Statement, C-blok yoki qiymat (reporter) bo'lishi mumkin.
class Block {
  Block({
    required this.id,
    required this.type,
    Map<String, dynamic>? fields,
    Map<String, Block>? inputs,
    Map<String, List<Block>>? stacks,
  }) : fields = fields ?? {},
       inputs = inputs ?? {},
       stacks = stacks ?? {};

  String id;
  String type;

  /// Literal qiymatlar va tanlovlar (o'zgaruvchi nomi, widget id, operator).
  Map<String, dynamic> fields;

  /// Qiymat uyalariga qo'yilgan bloklar.
  Map<String, Block> inputs;

  /// Ichki bloklar ketma-ketligi (agar/takrorla).
  Map<String, List<Block>> stacks;

  factory Block.fromJson(Map<String, dynamic> j) => Block(
    id: j['id'] as String? ?? newId(),
    type: j['type'] as String? ?? 'print',
    fields: _map(j['fields']),
    inputs: _map(j['inputs']).map((k, v) => MapEntry(k, Block.fromJson(_map(v)))),
    stacks: _map(
      j['stacks'],
    ).map((k, v) => MapEntry(k, _list(v).map((e) => Block.fromJson(_map(e))).toList())),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'type': type,
    'fields': fields,
    'inputs': inputs.map((k, v) => MapEntry(k, v.toJson())),
    'stacks': stacks.map((k, v) => MapEntry(k, v.map((e) => e.toJson()).toList())),
  };

  /// Yangi id lar bilan nusxa.
  Block clone() {
    final b = Block.fromJson(toJson());
    void reId(Block x) {
      x.id = newId();
      x.inputs.values.forEach(reId);
      for (final s in x.stacks.values) {
        s.forEach(reId);
      }
    }

    reId(b);
    return b;
  }

  Iterable<Block> walk() sync* {
    yield this;
    for (final i in inputs.values) {
      yield* i.walk();
    }
    for (final s in stacks.values) {
      for (final b in s) {
        yield* b.walk();
      }
    }
  }
}

/// Pastki navigatsiya elementi (loyiha darajasida).
class NavItem {
  NavItem({required this.label, required this.icon, required this.screen});

  String label;
  String icon;

  /// Ekran id si.
  String screen;

  factory NavItem.fromJson(Map<String, dynamic> j) => NavItem(
    label: j['label'] as String? ?? '',
    icon: j['icon'] as String? ?? 'home',
    screen: j['screen'] as String? ?? '',
  );

  Map<String, dynamic> toJson() => {'label': label, 'icon': icon, 'screen': screen};
}

class ScreenModel {
  ScreenModel({
    required this.id,
    required this.name,
    required this.title,
    required this.root,
    this.showAppBar = true,
    this.scrollable = true,
    this.bgColor = '',
    this.fabIcon = '',
    this.fabLabel = '',
    this.bgImage = '',
    this.bgDim = 0,
    this.edgeToEdge = false,
    this.statusBar = 'auto',
    List<VariableDef>? variables,
    Map<String, List<Block>>? events,
    Map<String, dynamic>? board,
    this.kind = 'screen',
    this.variantOf = '',
    this.variantName = '',
  }) : variables = variables ?? [],
       events = events ?? {},
       board = board ?? {};

  /// Designer board frame: w, h (frame size) and x, y (position on the infinite canvas).
  Map<String, dynamic> board;

  /// 'screen' or 'component' (a reusable widget: its variables are its parameters).
  String kind;
  bool get isComponent => kind == 'component';

  /// A component variant: id of the base component and the variant's name (Hover, Disabled ...).
  String variantOf;
  String variantName;

  String id;

  /// Kod nomi: `main` -> `MainScreen`.
  String name;
  String title;
  bool showAppBar;
  bool scrollable;
  String bgColor;

  /// Suzuvchi tugma (FAB): ikonka (bo'sh — yo'q) va ixtiyoriy yozuv.
  String fabIcon;
  String fabLabel;

  /// Fon rasmi (URL yoki data URL): butun ekran, status bar ostigacha.
  String bgImage;

  /// Fon rasmi ustidagi qoraytirish, 0-90 (%).
  int bgDim;

  /// AppBar shaffof va kontent ustida (fon status bar ostidan boshlanadi).
  bool edgeToEdge;

  /// Status bar ikonkalari: auto | light (oq) | dark (qora).
  String statusBar;
  WidgetNode root;
  List<VariableDef> variables;

  /// Kalit: `screen:init` yoki `<nodeId>:<event>`.
  Map<String, List<Block>> events;

  factory ScreenModel.create(String name, String title) => ScreenModel(
    id: newId(),
    name: name,
    title: title,
    root: WidgetNode(
      id: newId(),
      type: 'column',
      name: 'root',
      props: {'padding': 16, 'spacing': 12, 'crossAxis': 'stretch'},
    ),
  );

  factory ScreenModel.fromJson(Map<String, dynamic> j) => ScreenModel(
    id: j['id'] as String? ?? newId(),
    name: j['name'] as String? ?? 'main',
    title: j['title'] as String? ?? '',
    showAppBar: j['showAppBar'] as bool? ?? true,
    scrollable: j['scrollable'] as bool? ?? true,
    bgColor: j['bgColor'] as String? ?? '',
    fabIcon: j['fabIcon'] as String? ?? '',
    fabLabel: j['fabLabel'] as String? ?? '',
    bgImage: j['bgImage'] as String? ?? '',
    bgDim: (j['bgDim'] as num?)?.toInt() ?? 0,
    edgeToEdge: j['edgeToEdge'] as bool? ?? false,
    statusBar: j['statusBar'] as String? ?? 'auto',
    root: WidgetNode.fromJson(_map(j['root'])),
    variables: _list(j['variables']).map((e) => VariableDef.fromJson(_map(e))).toList(),
    events: _map(
      j['events'],
    ).map((k, v) => MapEntry(k, _list(v).map((e) => Block.fromJson(_map(e))).toList())),
    board: _map(j['board']),
    kind: j['kind'] == 'component' ? 'component' : 'screen',
    variantOf: j['variantOf'] as String? ?? '',
    variantName: j['variantName'] as String? ?? '',
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'title': title,
    if (board.isNotEmpty) 'board': board,
    if (isComponent) 'kind': kind,
    if (variantOf.isNotEmpty) 'variantOf': variantOf,
    if (variantName.isNotEmpty) 'variantName': variantName,
    'showAppBar': showAppBar,
    'scrollable': scrollable,
    'bgColor': bgColor,
    'fabIcon': fabIcon,
    'fabLabel': fabLabel,
    'bgImage': bgImage,
    'bgDim': bgDim,
    'edgeToEdge': edgeToEdge,
    'statusBar': statusBar,
    'root': root.toJson(),
    'variables': variables.map((e) => e.toJson()).toList(),
    'events': events.map((k, v) => MapEntry(k, v.map((e) => e.toJson()).toList())),
  };

  WidgetNode? findNode(String id) {
    for (final n in root.walk()) {
      if (n.id == id) return n;
    }
    return null;
  }

  WidgetNode? parentOf(String id) {
    for (final n in root.walk()) {
      if (n.children.any((c) => c.id == id)) return n;
    }
    return null;
  }

  VariableDef? variable(String name) {
    for (final v in variables) {
      if (v.name == name) return v;
    }
    return null;
  }
}

/// Foydalanuvchi yaratgan blok (Block Maker): yozuv, parametrlar va Dart shabloni.
///
/// Yozuvdagi `%s` — matn, `%n` — son, `%b` — mantiqiy parametr. Kodda ular
/// `%1`, `%2` ... bilan almashtiriladi.
class CustomBlockDef {
  CustomBlockDef({
    required this.type,
    required this.label,
    this.shape = 'statement',
    this.output = 'any',
    this.color = '#E0457B',
    this.code = '',
    this.imports = '',
  });

  /// `cb_` bilan boshlanadi.
  String type;
  String label;

  /// statement | reporter | boolean
  String shape;

  /// Reporter natijasi: text | num | bool | any
  String output;
  String color;
  String code;

  /// Qo'shimcha importlar (har biri alohida qatorda, faqat dart: va package:flutter/).
  String imports;

  /// Parameter kinds in order: 's' text | 'n' number | 'b' yes/no | 'c' colour |
  /// 'v' variable | 'w' widget.
  List<String> get params => RegExp(r'%([snbcvw])').allMatches(label).map((m) => m[1]!).toList();

  /// statement or cblock (C-shaped: `%do` / `%else` in the code are the inner blocks).
  bool get isStatement => shape == 'statement' || shape == 'cblock';

  /// Ruxsat etilgan import satrlari.
  List<String> get importLines => imports
      .split('\n')
      .map((e) => e.trim())
      .where((e) => RegExp(r"^import '(dart:[a-z_]+|package:[a-z][a-z0-9_]*/[a-z0-9_/]+\.dart)'( as [a-z][a-zA-Z0-9_]*)?;$").hasMatch(e))
      .toList();

  factory CustomBlockDef.fromJson(Map<String, dynamic> j) => CustomBlockDef(
    type: j['type'] as String? ?? 'cb_x',
    label: j['label'] as String? ?? 'blok',
    shape: j['shape'] as String? ?? 'statement',
    output: j['output'] as String? ?? 'any',
    color: j['color'] as String? ?? '#E0457B',
    code: j['code'] as String? ?? '',
    imports: j['imports'] as String? ?? '',
  );

  Map<String, dynamic> toJson() => {
    'type': type,
    'label': label,
    'shape': shape,
    'output': output,
    'color': color,
    'code': code,
    'imports': imports,
  };
}

/// Color tokens of the project being rendered / generated (see [Project.colorTokens]).
final Map<String, String> kColorTokens = {};

/// Number variables (spacing, radius …) of the project being rendered: a number prop "@name" uses them.
final Map<String, double> kNumberTokens = {};

/// Uploaded files of the project being rendered (name -> data URL); images use `asset:name`.
final Map<String, String> kAssets = {};

/// The project is styled for iOS (theme.platform == 'ios'): Cupertino widgets and iOS behaviour.
bool kIos = false;

/// Text styles of the project being rendered / generated (see [Project.textStyles]).
final Map<String, Map<String, dynamic>> kTextStyles = {};

/// Props of a text widget with its linked text style applied (the style wins over its own size, weight …).
Map<String, dynamic> withTextStyle(WidgetNode n) {
  if (n.type != 'text') return n.props;
  final style = kTextStyles[n.props['textStyle']?.toString() ?? ''];
  if (style == null) return n.props;
  return {...n.props, for (final e in style.entries) if (e.value != null && e.value != '') e.key: e.value};
}

/// A font uploaded to the asset manager ("asset:Inter.ttf") → its family name ("Inter").
String? assetFontFamily(String fontFamily) {
  if (!fontFamily.startsWith('asset:')) return null;
  final name = fontFamily.substring(6).trim();
  final dot = name.lastIndexOf('.');
  return (dot > 0 ? name.substring(0, dot) : name).replaceAll(RegExp(r'[^A-Za-z0-9 _-]'), '');
}

class Project {
  Project({
    required this.id,
    required this.name,
    required this.packageId,
    required this.screens,
    this.primaryColor = '#3F51B5',
    this.dark = false,
    this.version = '1.0.0',
    this.buildNumber = 1,
    List<String>? permissions,
    this.icon = '',
    List<CustomBlockDef>? customBlocks,
    List<NavItem>? navItems,
    List<NavItem>? drawerItems,
    this.drawerTitle = '',
    List<VariableDef>? globals,
    this.transition = 'material',
    Map<String, dynamic>? splash,
    Map<String, dynamic>? theme,
    Map<String, String>? packages,
    this.fontFamily = '',
    this.radius = -1,
    this.supabaseUrl = '',
    this.supabaseKey = '',
    int? updatedAt,
    Map<String, String>? colorTokens,
    Map<String, String>? colorTokensDark,
    Map<String, double>? numberTokens,
    Map<String, String>? assets,
    Map<String, Map<String, dynamic>>? textStyles,
    Map<String, dynamic>? l10n,
    List<Map<String, dynamic>>? dataSources,
    Map<String, String>? publishedLists,
    List<Map<String, dynamic>>? dataTypes,
    List<Map<String, dynamic>>? enums,
  }) : dataTypes = dataTypes ?? [],
       enums = enums ?? [],
       colorTokens = colorTokens ?? {},
       colorTokensDark = colorTokensDark ?? {},
       numberTokens = numberTokens ?? {},
       publishedLists = publishedLists ?? {},
       dataSources = dataSources ?? [],
       l10n = l10n ?? {},
       textStyles = textStyles ?? {},
       assets = assets ?? {},
       permissions = permissions ?? ['INTERNET'],
       navItems = navItems ?? [],
       drawerItems = drawerItems ?? [],
       globals = globals ?? [],
       customBlocks = customBlocks ?? [],
       splash = splash ?? {},
       theme = theme ?? {},
       packages = packages ?? {},
       updatedAt = updatedAt ?? DateTime.now().millisecondsSinceEpoch {
    kColorTokens
      ..clear()
      ..addAll(resolvedColorTokens);
    kNumberTokens
      ..clear()
      ..addAll(this.numberTokens);
    kAssets
      ..clear()
      ..addAll(this.assets);
    kTextStyles
      ..clear()
      ..addAll(this.textStyles);
    kIos = isIos;
    fsL10n
      ..clear()
      ..addAll(translations);
    fsDefaultLang = defaultLang;
    // Studio preview language (Localization manager), else the default one.
    final preview = this.l10n['preview'] as String?;
    fsLang = preview != null && languages.contains(preview) ? preview : defaultLang;
  }

  /// CMS content versions: collection name → its published items (JSON). Exported apps use these;
  /// the studio preview shows the draft.
  final Map<String, String> publishedLists;

  /// Data schema: custom data types {name, fields: [{name, type, list, nullable}]} — exported as
  /// Dart classes with fromJson / toJson in lib/data_types.dart.
  final List<Map<String, dynamic>> dataTypes;

  /// Data schema: enums {name, values: [..]}.
  final List<Map<String, dynamic>> enums;

  /// Live data sources: {name, url, path} — the app loads the URL on start into the global list [name].
  final List<Map<String, dynamic>> dataSources;

  /// iOS look (Cupertino widgets, iOS transitions and scrolling) instead of Material.
  bool get isIos => theme['platform'] == 'ios';

  /// Localization: {langs: [uz, ru, en], default: uz, strings: {source text: {ru: …, en: …}}, preview: ru}.
  final Map<String, dynamic> l10n;

  List<String> get languages => [for (final l in (l10n['langs'] as List?) ?? const []) '$l'];
  String get defaultLang => l10n['default'] as String? ?? (languages.isEmpty ? '' : languages.first);

  /// More than one language: texts with translations go through fsTr in the app.
  bool get localized => languages.length > 1;
  Map<String, Map<String, String>> get translations => {
    for (final e in ((l10n['strings'] as Map?) ?? const {}).entries)
      if (e.value is Map) '${e.key}': {for (final t in (e.value as Map).entries) '${t.key}': '${t.value}'},
  };

  /// Named text styles ("h1", "body" …): {fontSize, weight, color, italic, letterSpacing, lineHeight}.
  final Map<String, Map<String, dynamic>> textStyles;

  /// Named colors ("color styles"): a color prop "@name" uses the token's current value.
  final Map<String, String> colorTokens;

  /// Dark-mode values of color tokens (Figma "modes"); a missing one keeps its light value.
  final Map<String, String> colorTokensDark;

  /// Number variables: "space-md" → 16, "radius-lg" → 20 (a number prop "@name").
  final Map<String, double> numberTokens;

  /// Color tokens in the project's current mode (light / dark).
  Map<String, String> get resolvedColorTokens => {
    ...colorTokens,
    if (dark)
      for (final e in colorTokensDark.entries)
        if (colorTokens.containsKey(e.key) && e.value.isNotEmpty) e.key: e.value,
  };

  /// Asset manager: file name -> data URL (exported into the app's assets/ folder).
  final Map<String, String> assets;

  static const formatVersion = 1;

  String id;
  String name;

  /// Masalan `uz.example.myapp`. Oxirgi qismi Dart paket nomi.
  String packageId;
  String primaryColor;
  bool dark;
  List<ScreenModel> screens;
  int updatedAt;

  /// Ilova versiyasi (`1.2.0`) va yig'ish raqami (versionCode).
  String version;
  int buildNumber;

  /// Android ruxsatlari (`CAMERA`, `INTERNET` ...).
  List<String> permissions;

  /// Ilova ikonkasi: 512×512 PNG data URL (bo'sh — Flutter standarti).
  String icon;
  List<CustomBlockDef> customBlocks;

  /// Pastki navigatsiya: kamida 2 ta element bo'lsa, ro'yxatdagi ekranlarda ko'rinadi.
  List<NavItem> navItems;

  /// Yon menyu (Drawer): elementlari bo'lsa, ro'yxatdagi ekranlarda AppBar da ochiladi.
  List<NavItem> drawerItems;
  String drawerTitle;

  /// Ekranlar orasidagi o'tish animatsiyasi: material | fade | slide | up | none.
  String transition;

  /// Splash screen before the first screen: {enabled, bg, logo (asset:/url/icon), text, textColor, ms}.
  Map<String, dynamic> splash;

  bool get hasSplash => splash['enabled'] == true;

  /// Theme Manager options (secondary, surface, input, pillButtons, ...).
  Map<String, dynamic> theme;

  /// Extra pub.dev packages (name -> version), added in App Settings.
  Map<String, String> packages;

  /// Google Fonts shrifti (bo'sh — standart).
  String fontFamily;

  /// Tugma, karta va maydonlar burchagi (-1 — Material standarti).
  int radius;

  /// Supabase: Project URL va anon (public) kalit.
  String supabaseUrl;
  String supabaseKey;

  /// Global o'zgaruvchilar: barcha ekranlarda bir xil (ekranlar orasida ma'lumot uzatish).
  List<VariableDef> globals;

  /// Ekran uchun o'zgaruvchi: avval ekranning o'zidan, keyin globallardan.
  VariableDef? varFor(ScreenModel s, String name) {
    final local = s.variable(name);
    if (local != null) return local;
    for (final g in globals) {
      if (g.name == name) return g;
    }
    return null;
  }

  /// Ekranda ko'rinadigan barcha o'zgaruvchilar (mahalliy + yopilmagan globallar).
  List<VariableDef> varsFor(ScreenModel s) => [
    ...s.variables,
    ...globals.where((g) => s.variable(g.name) == null),
  ];

  bool isGlobal(ScreenModel s, String name) => s.variable(name) == null && globals.any((g) => g.name == name);

  /// Shu ekranda ko'rinadigan drawer elementlari (bo'sh — drawer yo'q).
  List<NavItem> drawerFor(ScreenModel s) {
    final items = drawerItems.where((i) => screenById(i.screen) != null).toList();
    return items.isNotEmpty && items.any((i) => i.screen == s.id) ? items : const [];
  }

  /// Shu ekranda ko'rinadigan navigatsiya elementlari (bo'sh — panel yo'q).
  List<NavItem> navFor(ScreenModel s) {
    final items = navItems.where((i) => screenById(i.screen) != null).toList();
    return items.length >= 2 && items.any((i) => i.screen == s.id) ? items : const [];
  }

  /// pubspec dagi `version:` qiymati.
  String get pubVersion {
    final v = RegExp(r'^\d+\.\d+\.\d+$').hasMatch(version) ? version : '1.0.0';
    return '$v+${buildNumber.clamp(1, 2100000000)}';
  }

  CustomBlockDef? customBlock(String type) {
    for (final c in customBlocks) {
      if (c.type == type) return c;
    }
    return null;
  }

  String get dartPackage {
    final last = packageId.split('.').last.toLowerCase();
    final clean = last.replaceAll(RegExp(r'[^a-z0-9_]'), '_');
    if (clean.isEmpty || RegExp(r'^[0-9]').hasMatch(clean)) return 'app_$clean';
    return clean;
  }

  factory Project.create(String name, String packageId) =>
      Project(id: newId(), name: name, packageId: packageId, screens: [ScreenModel.create('main', name)]);

  factory Project.fromJson(Map<String, dynamic> j) => Project(
    id: j['id'] as String? ?? newId(),
    name: j['name'] as String? ?? 'Loyiha',
    packageId: j['packageId'] as String? ?? 'uz.example.app',
    primaryColor: j['primaryColor'] as String? ?? '#3F51B5',
    dark: j['dark'] as bool? ?? false,
    updatedAt: j['updatedAt'] as int?,
    screens: _list(j['screens']).map((e) => ScreenModel.fromJson(_map(e))).toList(),
    version: j['version'] as String? ?? '1.0.0',
    buildNumber: (j['buildNumber'] as num?)?.toInt() ?? 1,
    permissions: j['permissions'] is List ? _list(j['permissions']).map((e) => '$e').toList() : null,
    icon: j['icon'] as String? ?? '',
    customBlocks: _list(j['customBlocks']).map((e) => CustomBlockDef.fromJson(_map(e))).toList(),
    navItems: _list(j['navItems']).map((e) => NavItem.fromJson(_map(e))).toList(),
    drawerItems: _list(j['drawerItems']).map((e) => NavItem.fromJson(_map(e))).toList(),
    drawerTitle: j['drawerTitle'] as String? ?? '',
    globals: [
      ..._list(j['globals']).map((e) => VariableDef.fromJson(_map(e))),
      // Live data sources: a global list filled from the API when the app starts.
      for (final d in _list(j['dataSources']))
        if (d is Map && d['name'] is String && !_list(j['globals']).any((g) => g is Map && g['name'] == d['name']))
          VariableDef(name: d['name'] as String, type: 'list', initial: '[]'),
      // CMS collections: each is a global list (items as JSON) named after the collection.
      for (final c in _list(j['collections']))
        if (c is Map && c['name'] is String && !_list(j['globals']).any((g) => g is Map && g['name'] == c['name']))
          VariableDef(name: c['name'] as String, type: 'list', initial: jsonEncode(_list(c['items']))),
    ],
    transition: j['transition'] as String? ?? 'material',
    splash: j['splash'] is Map ? Map<String, dynamic>.from(j['splash'] as Map) : null,
    theme: j['theme'] is Map ? Map<String, dynamic>.from(j['theme'] as Map) : null,
    packages: j['packages'] is Map ? {for (final e in (j['packages'] as Map).entries) '${e.key}': '${e.value}'} : null,
    fontFamily: j['fontFamily'] as String? ?? '',
    radius: (j['radius'] as num?)?.toInt() ?? -1,
    supabaseUrl: j['supabaseUrl'] as String? ?? '',
    supabaseKey: j['supabaseKey'] as String? ?? '',
    assets: {
      for (final a in _list(j['assets']))
        if (a is Map && a['name'] is String && a['data'] is String) a['name'] as String: a['data'] as String,
    },
    colorTokens: j['colorTokens'] is Map ? {for (final e in (j['colorTokens'] as Map).entries) '${e.key}': '${e.value}'} : null,
    colorTokensDark: j['colorTokensDark'] is Map
        ? {for (final e in (j['colorTokensDark'] as Map).entries) '${e.key}': '${e.value}'}
        : null,
    numberTokens: j['numberTokens'] is Map
        ? {
            for (final e in (j['numberTokens'] as Map).entries)
              if (e.value is num) '${e.key}': (e.value as num).toDouble(),
          }
        : null,
    l10n: j['l10n'] is Map ? Map<String, dynamic>.from(j['l10n'] as Map) : null,
    publishedLists: {
      for (final c in _list(j['collections']))
        if (c is Map && c['name'] is String && c['published'] is Map && (c['published'] as Map)['items'] is List)
          c['name'] as String: jsonEncode((c['published'] as Map)['items']),
    },
    dataSources: [
      for (final d in _list(j['dataSources']))
        if (d is Map && d['name'] is String && d['url'] is String) Map<String, dynamic>.from(d),
    ],
    dataTypes: [
      for (final d in _list(j['dataTypes']))
        if (d is Map && d['name'] is String) Map<String, dynamic>.from(d),
    ],
    enums: [
      for (final d in _list(j['enums']))
        if (d is Map && d['name'] is String) Map<String, dynamic>.from(d),
    ],
    textStyles: j['textStyles'] is Map
        ? {
            for (final e in (j['textStyles'] as Map).entries)
              if (e.value is Map) '${e.key}': Map<String, dynamic>.from(e.value as Map),
          }
        : null,
  );

  Map<String, dynamic> toJson() => {
    'format': 'flutsketch',
    if (colorTokens.isNotEmpty) 'colorTokens': colorTokens,
    if (colorTokensDark.isNotEmpty) 'colorTokensDark': colorTokensDark,
    if (numberTokens.isNotEmpty) 'numberTokens': numberTokens,
    if (textStyles.isNotEmpty) 'textStyles': textStyles,
    if (l10n.isNotEmpty) 'l10n': l10n,
    if (dataSources.isNotEmpty) 'dataSources': dataSources,
    if (dataTypes.isNotEmpty) 'dataTypes': dataTypes,
    if (enums.isNotEmpty) 'enums': enums,
    if (assets.isNotEmpty) 'assets': [for (final e in assets.entries) {'name': e.key, 'data': e.value}],
    'formatVersion': formatVersion,
    'id': id,
    'name': name,
    'packageId': packageId,
    'primaryColor': primaryColor,
    'dark': dark,
    'updatedAt': updatedAt,
    'screens': screens.map((e) => e.toJson()).toList(),
    'version': version,
    'buildNumber': buildNumber,
    'permissions': permissions,
    'icon': icon,
    'customBlocks': customBlocks.map((e) => e.toJson()).toList(),
    'navItems': navItems.map((e) => e.toJson()).toList(),
    'drawerItems': drawerItems.map((e) => e.toJson()).toList(),
    'drawerTitle': drawerTitle,
    'globals': globals.map((e) => e.toJson()).toList(),
    'transition': transition,
    if (splash.isNotEmpty) 'splash': splash,
    if (theme.isNotEmpty) 'theme': theme,
    if (packages.isNotEmpty) 'packages': packages,
    'fontFamily': fontFamily,
    'radius': radius,
    'supabaseUrl': supabaseUrl,
    'supabaseKey': supabaseKey,
  };

  ScreenModel? screenById(String id) {
    for (final s in screens) {
      if (s.id == id) return s;
    }
    return null;
  }
}

const dartReserved = {
  'abstract', 'as', 'assert', 'async', 'await', 'break', 'case', 'catch',
  'class', 'const', 'continue', 'covariant', 'default', 'deferred', 'do',
  'dynamic', 'else', 'enum', 'export', 'extends', 'extension', 'external',
  'factory', 'false', 'final', 'finally', 'for', 'function', 'get', 'hide',
  'if', 'implements', 'import', 'in', 'interface', 'is', 'late', 'library',
  'mixin', 'new', 'null', 'on', 'operator', 'part', 'required', 'rethrow',
  'return', 'sealed', 'set', 'show', 'static', 'super', 'switch', 'sync',
  'this', 'throw', 'true', 'try', 'typedef', 'var', 'void', 'when', 'while',
  'with', 'yield', 'base',
  // Flutter State a'zolari va generatsiya qilingan nomlar bilan to'qnashuv
  'context', 'widget', 'mounted', 'build', 'setState', 'initState',
  'dispose', 'root', 'num', 'int', 'double', 'bool', 'String', 'List', 'Map',
  'print', 'main', 'key',
};

/// Nom kodda identifikator sifatida yaroqlimi.
String? validateIdentifier(String s) {
  if (s.isEmpty) return 'Nom bo\'sh bo\'lmasin';
  if (!RegExp(r'^[a-zA-Z][a-zA-Z0-9_]*$').hasMatch(s)) {
    return 'Faqat lotin harflari, raqam va _ (harf bilan boshlansin)';
  }
  if (s.startsWith('fs')) return '"fs" bilan boshlanuvchi nomlar band';
  if (dartReserved.contains(s)) return '"$s" — band so\'z';
  return null;
}

String pascal(String s) {
  final parts = s.split(RegExp(r'[_\s]+')).where((e) => e.isNotEmpty);
  return parts.map((p) => p[0].toUpperCase() + p.substring(1)).join();
}

/// HTTP method of a data source (GET when not set).
String sourceMethod(Map<String, dynamic> src) {
  final m = src['method']?.toString().toUpperCase() ?? '';
  return m.isEmpty ? 'GET' : m;
}

/// Request headers of a data source: [{k, v}, …] → map (empty names skipped).
Map<String, String> sourceHeaders(Map<String, dynamic> src) => {
  for (final h in (src['headers'] as List?) ?? const [])
    if (h is Map && '${h['k'] ?? ''}'.trim().isNotEmpty) '${h['k']}'.trim(): '${h['v'] ?? ''}',
};
