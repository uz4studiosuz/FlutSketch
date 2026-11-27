import 'dart:math';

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

class ScreenModel {
  ScreenModel({
    required this.id,
    required this.name,
    required this.title,
    required this.root,
    this.showAppBar = true,
    this.scrollable = true,
    this.bgColor = '',
    List<VariableDef>? variables,
    Map<String, List<Block>>? events,
  }) : variables = variables ?? [],
       events = events ?? {};

  String id;

  /// Kod nomi: `main` -> `MainScreen`.
  String name;
  String title;
  bool showAppBar;
  bool scrollable;
  String bgColor;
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
    root: WidgetNode.fromJson(_map(j['root'])),
    variables: _list(j['variables']).map((e) => VariableDef.fromJson(_map(e))).toList(),
    events: _map(
      j['events'],
    ).map((k, v) => MapEntry(k, _list(v).map((e) => Block.fromJson(_map(e))).toList())),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'title': title,
    'showAppBar': showAppBar,
    'scrollable': scrollable,
    'bgColor': bgColor,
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

class Project {
  Project({
    required this.id,
    required this.name,
    required this.packageId,
    required this.screens,
    this.primaryColor = '#3F51B5',
    this.dark = false,
    int? updatedAt,
  }) : updatedAt = updatedAt ?? DateTime.now().millisecondsSinceEpoch;

  static const formatVersion = 1;

  String id;
  String name;

  /// Masalan `uz.example.myapp`. Oxirgi qismi Dart paket nomi.
  String packageId;
  String primaryColor;
  bool dark;
  List<ScreenModel> screens;
  int updatedAt;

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
  );

  Map<String, dynamic> toJson() => {
    'format': 'flutsketch',
    'formatVersion': formatVersion,
    'id': id,
    'name': name,
    'packageId': packageId,
    'primaryColor': primaryColor,
    'dark': dark,
    'updatedAt': updatedAt,
    'screens': screens.map((e) => e.toJson()).toList(),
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
