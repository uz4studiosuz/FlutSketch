// Sof Dart: Flutter ga bog'liq emas.
import 'project.dart';

enum BlockShape { statement, cblock, reporter, boolean }

enum PartKind { label, input, field, stack }

/// Blok ichidagi bitta bo'lak: yozuv, qiymat uyasi, tanlov yoki ichki stek.
class BlockPart {
  const BlockPart.label(this.text)
    : kind = PartKind.label,
      name = '',
      valueKind = '',
      def = null,
      fieldKind = '',
      filter = const [],
      options = const [],
      optionLabels = const [];

  /// [valueKind]: num | text | bool | any
  const BlockPart.input(this.name, this.valueKind, {this.def})
    : kind = PartKind.input,
      text = '',
      fieldKind = '',
      filter = const [],
      options = const [],
      optionLabels = const [];

  /// [fieldKind]: var | widget | screen | choice
  const BlockPart.field(
    this.name,
    this.fieldKind, {
    this.filter = const [],
    this.options = const [],
    this.optionLabels = const [],
  }) : kind = PartKind.field,
       text = '',
       valueKind = '',
       def = null;

  const BlockPart.stack(this.name, {this.text = ''})
    : kind = PartKind.stack,
      valueKind = '',
      def = null,
      fieldKind = '',
      filter = const [],
      options = const [],
      optionLabels = const [];

  final PartKind kind;
  final String name;
  final String text;
  final String valueKind;
  final dynamic def;
  final String fieldKind;

  /// var uchun: o'zgaruvchi turlari; widget uchun: widget turlari.
  final List<String> filter;
  final List<String> options;
  final List<String> optionLabels;
}

class BlockCategory {
  const BlockCategory(this.key, this.label, this.color, this.icon);
  final String key;
  final String label;

  /// ARGB rang.
  final int color;

  /// Material ikonka nomi.
  final String icon;
}

/// Sketchware uslubidagi ranglar: View — ko'k, o'zgaruvchi — to'q sariq,
/// ro'yxat — jigarrang, boshqaruv — oltin, operator — yashil, amal — binafsha.
const blockCategories = [
  BlockCategory('view', 'Ko\'rinish', 0xFF4A6CD4, 'widgets'),
  BlockCategory('var', 'O\'zgaruvchi', 0xFFEE7D16, 'data_object'),
  BlockCategory('list', 'Ro\'yxat', 0xFFCC5B22, 'list_alt'),
  BlockCategory('control', 'Boshqaruv', 0xFFE1A92A, 'account_tree'),
  BlockCategory('operator', 'Operator', 0xFF5CB712, 'calculate'),
  BlockCategory('action', 'Amallar', 0xFF8A55D7, 'bolt'),
];
BlockCategory categoryOf(String key) =>
    blockCategories.firstWhere((c) => c.key == key, orElse: () => blockCategories.first);

class BlockSpec {
  const BlockSpec(this.type, this.category, this.shape, this.parts, {this.output = 'any', this.help = ''});

  final String type;
  final String category;
  final BlockShape shape;
  final List<BlockPart> parts;

  /// Reporter natija turi: num | text | bool | any | var (o'zgaruvchidan).
  final String output;
  final String help;

  bool get isStatement => shape == BlockShape.statement || shape == BlockShape.cblock;

  Block create({ScreenModel? screen}) {
    final b = Block(id: newId(), type: type);
    for (final p in parts) {
      switch (p.kind) {
        case PartKind.input:
          if (p.def != null) b.fields[p.name] = p.def;
        case PartKind.stack:
          b.stacks[p.name] = [];
        case PartKind.field:
          if (p.fieldKind == 'choice' && p.options.isNotEmpty) {
            b.fields[p.name] = p.options.first;
          } else if (p.fieldKind == 'var' && screen != null) {
            final v = screen.variables.where((v) => p.filter.isEmpty || p.filter.contains(v.type));
            if (v.isNotEmpty) b.fields[p.name] = v.first.name;
          } else if (p.fieldKind == 'widget' && screen != null) {
            final w = screen.root.walk().where(
              (n) => n.name != 'root' && (p.filter.isEmpty || p.filter.contains(n.type)),
            );
            if (w.isNotEmpty) b.fields[p.name] = w.first.id;
          }
        case PartKind.label:
          break;
      }
    }
    return b;
  }
}

const _textWidgets = ['text', 'button', 'textfield'];
const _toggleWidgets = ['switch', 'checkbox'];
const _anyWidget = <String>[];

// Blok yozuvlari Sketchware uslubida: "obyekt ▼ metod [qiymat]".
const List<BlockSpec> blockCatalog = [
  // ---------- View ----------
  BlockSpec('set_text', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _textWidgets),
    BlockPart.label('setText'),
    BlockPart.input('value', 'text', def: 'Salom'),
  ], help: 'Text, Button yoki TextField matnini o\'zgartiradi'),
  BlockSpec('set_visible', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _anyWidget),
    BlockPart.label('setVisible'),
    BlockPart.input('value', 'bool'),
  ], help: 'Widgetni ko\'rsatadi yoki yashiradi'),
  BlockSpec('set_switch', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _toggleWidgets),
    BlockPart.label('setChecked'),
    BlockPart.input('value', 'bool'),
  ]),
  BlockSpec('get_text', 'view', BlockShape.reporter, [
    BlockPart.field('widget', 'widget', filter: ['textfield']),
    BlockPart.label('getText'),
  ], output: 'text'),
  BlockSpec('get_switch', 'view', BlockShape.boolean, [
    BlockPart.field('widget', 'widget', filter: _toggleWidgets),
    BlockPart.label('isChecked'),
  ], output: 'bool'),

  // ---------- Variable ----------
  BlockSpec('set_var', 'var', BlockShape.statement, [
    BlockPart.label('set'),
    BlockPart.field('var', 'var'),
    BlockPart.label('to'),
    BlockPart.input('value', 'any', def: '0'),
  ]),
  BlockSpec('change_var', 'var', BlockShape.statement, [
    BlockPart.field('var', 'var', filter: ['number']),
    BlockPart.label('increase'),
    BlockPart.input('value', 'num', def: '1'),
  ], help: 'Son o\'zgaruvchiga qiymat qo\'shadi (manfiy bo\'lsa ayiradi)'),
  BlockSpec('get_var', 'var', BlockShape.reporter, [BlockPart.field('var', 'var')], output: 'var'),

  // ---------- List ----------
  BlockSpec('list_add', 'list', BlockShape.statement, [
    BlockPart.label('add'),
    BlockPart.input('value', 'any', def: 'element'),
    BlockPart.label('to'),
    BlockPart.field('var', 'var', filter: ['list']),
  ]),
  BlockSpec('list_remove_at', 'list', BlockShape.statement, [
    BlockPart.label('delete at'),
    BlockPart.input('index', 'num', def: '1'),
    BlockPart.label('of'),
    BlockPart.field('var', 'var', filter: ['list']),
  ]),
  BlockSpec('list_clear', 'list', BlockShape.statement, [
    BlockPart.label('clear'),
    BlockPart.field('var', 'var', filter: ['list']),
  ]),
  BlockSpec('list_get', 'list', BlockShape.reporter, [
    BlockPart.label('get at'),
    BlockPart.input('index', 'num', def: '1'),
    BlockPart.label('of'),
    BlockPart.field('var', 'var', filter: ['list']),
  ], output: 'any'),
  BlockSpec('list_length', 'list', BlockShape.reporter, [
    BlockPart.label('length of'),
    BlockPart.field('var', 'var', filter: ['list']),
  ], output: 'num'),
  BlockSpec('list_contains', 'list', BlockShape.boolean, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('contains'),
    BlockPart.input('value', 'any', def: 'element'),
  ], output: 'bool'),

  // ---------- Control ----------
  BlockSpec('if', 'control', BlockShape.cblock, [
    BlockPart.label('if'),
    BlockPart.input('cond', 'bool'),
    BlockPart.label('then'),
    BlockPart.stack('do'),
  ]),
  BlockSpec('if_else', 'control', BlockShape.cblock, [
    BlockPart.label('if'),
    BlockPart.input('cond', 'bool'),
    BlockPart.label('then'),
    BlockPart.stack('do'),
    BlockPart.stack('else', text: 'else'),
  ]),
  BlockSpec('repeat', 'control', BlockShape.cblock, [
    BlockPart.label('repeat'),
    BlockPart.input('times', 'num', def: '10'),
    BlockPart.stack('do'),
  ]),
  BlockSpec('while', 'control', BlockShape.cblock, [
    BlockPart.label('repeat while'),
    BlockPart.input('cond', 'bool'),
    BlockPart.stack('do'),
  ]),
  BlockSpec('delay', 'control', BlockShape.statement, [
    BlockPart.label('wait'),
    BlockPart.input('ms', 'num', def: '1000'),
    BlockPart.label('ms'),
  ]),
  BlockSpec('stop', 'control', BlockShape.statement, [
    BlockPart.label('return'),
  ], help: 'Hodisani shu yerda to\'xtatadi'),

  // ---------- Operator ----------
  BlockSpec('math', 'operator', BlockShape.reporter, [
    BlockPart.input('a', 'num', def: '1'),
    BlockPart.field(
      'op',
      'choice',
      options: ['+', '-', '*', '/', '%'],
      optionLabels: ['+', '-', '×', '/', '%'],
    ),
    BlockPart.input('b', 'num', def: '1'),
  ], output: 'num'),
  BlockSpec('compare', 'operator', BlockShape.boolean, [
    BlockPart.input('a', 'any', def: ''),
    BlockPart.field(
      'op',
      'choice',
      options: ['==', '!=', '<', '>', '<=', '>='],
      optionLabels: ['=', '≠', '<', '>', '≤', '≥'],
    ),
    BlockPart.input('b', 'any', def: ''),
  ], output: 'bool'),
  BlockSpec('logic', 'operator', BlockShape.boolean, [
    BlockPart.input('a', 'bool'),
    BlockPart.field('op', 'choice', options: ['&&', '||'], optionLabels: ['and', 'or']),
    BlockPart.input('b', 'bool'),
  ], output: 'bool'),
  BlockSpec('not', 'operator', BlockShape.boolean, [
    BlockPart.label('not'),
    BlockPart.input('a', 'bool'),
  ], output: 'bool'),
  BlockSpec('bool_lit', 'operator', BlockShape.boolean, [
    BlockPart.field('value', 'choice', options: ['true', 'false'], optionLabels: ['true', 'false']),
  ], output: 'bool'),
  BlockSpec('join', 'operator', BlockShape.reporter, [
    BlockPart.label('join'),
    BlockPart.input('a', 'text', def: 'Salom, '),
    BlockPart.label('and'),
    BlockPart.input('b', 'text', def: 'dunyo'),
  ], output: 'text'),
  BlockSpec('length', 'operator', BlockShape.reporter, [
    BlockPart.label('length of'),
    BlockPart.input('a', 'text', def: 'olma'),
  ], output: 'num'),
  BlockSpec('to_number', 'operator', BlockShape.reporter, [
    BlockPart.label('toNumber'),
    BlockPart.input('a', 'text', def: '42'),
  ], output: 'num'),
  BlockSpec('random', 'operator', BlockShape.reporter, [
    BlockPart.label('pick random'),
    BlockPart.input('a', 'num', def: '1'),
    BlockPart.label('to'),
    BlockPart.input('b', 'num', def: '10'),
  ], output: 'num'),
  BlockSpec('math_func', 'operator', BlockShape.reporter, [
    BlockPart.field(
      'fn',
      'choice',
      options: ['round', 'floor', 'ceil', 'abs', 'sqrt'],
      optionLabels: ['round', 'floor', 'ceil', 'abs', 'sqrt'],
    ),
    BlockPart.input('a', 'num', def: '2.5'),
  ], output: 'num'),

  // ---------- Component / amallar ----------
  BlockSpec('snackbar', 'action', BlockShape.statement, [
    BlockPart.label('showMessage'),
    BlockPart.input('text', 'text', def: 'Salom!'),
  ], help: 'Ekranning pastida qisqa xabar (SnackBar)'),
  BlockSpec('dialog', 'action', BlockShape.statement, [
    BlockPart.label('Dialog show title'),
    BlockPart.input('title', 'text', def: 'Diqqat'),
    BlockPart.label('message'),
    BlockPart.input('text', 'text', def: 'Xabar matni'),
  ]),
  BlockSpec('navigate', 'action', BlockShape.statement, [
    BlockPart.label('Intent open'),
    BlockPart.field('screen', 'screen'),
  ], help: 'Boshqa ekranga o\'tadi'),
  BlockSpec('go_back', 'action', BlockShape.statement, [
    BlockPart.label('finish'),
  ], help: 'Joriy ekranni yopib, oldingisiga qaytadi'),
  BlockSpec('print', 'action', BlockShape.statement, [
    BlockPart.label('print'),
    BlockPart.input('value', 'any', def: 'log'),
  ], help: 'Konsolga yozadi'),
];
final Map<String, BlockSpec> _blockByType = {for (final b in blockCatalog) b.type: b};

BlockSpec? blockSpecOf(String type) => _blockByType[type];

const screenInitEvent = 'screen:init';
