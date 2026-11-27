import 'package:flutter/material.dart';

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
  final Color color;
  final IconData icon;
}

const blockCategories = [
  BlockCategory('view', 'Ko\'rinish', Color(0xFF4C7BF4), Icons.widgets_outlined),
  BlockCategory('var', 'O\'zgaruvchi', Color(0xFFF08C2E), Icons.data_object),
  BlockCategory('list', 'Ro\'yxat', Color(0xFFD9534F), Icons.list_alt),
  BlockCategory('control', 'Boshqaruv', Color(0xFFE6A800), Icons.account_tree_outlined),
  BlockCategory('operator', 'Operator', Color(0xFF3FAE5A), Icons.calculate_outlined),
  BlockCategory('action', 'Amallar', Color(0xFF8E5BD8), Icons.bolt),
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

const List<BlockSpec> blockCatalog = [
  // ---------- Ko'rinish ----------
  BlockSpec('set_text', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _textWidgets),
    BlockPart.label('matni ='),
    BlockPart.input('value', 'text', def: 'Salom'),
  ], help: 'Text, Button yoki kiritish maydoni matnini o\'zgartiradi'),
  BlockSpec('set_visible', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _anyWidget),
    BlockPart.label('ko\'rinadi ='),
    BlockPart.input('value', 'bool'),
  ]),
  BlockSpec('set_switch', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _toggleWidgets),
    BlockPart.label('holati ='),
    BlockPart.input('value', 'bool'),
  ]),
  BlockSpec('get_text', 'view', BlockShape.reporter, [
    BlockPart.field('widget', 'widget', filter: ['textfield']),
    BlockPart.label('matni'),
  ], output: 'text'),
  BlockSpec('get_switch', 'view', BlockShape.boolean, [
    BlockPart.field('widget', 'widget', filter: _toggleWidgets),
    BlockPart.label('yoqilganmi'),
  ], output: 'bool'),

  // ---------- O'zgaruvchi ----------
  BlockSpec('set_var', 'var', BlockShape.statement, [
    BlockPart.label('o\'rnat'),
    BlockPart.field('var', 'var'),
    BlockPart.label('='),
    BlockPart.input('value', 'any', def: '0'),
  ]),
  BlockSpec('change_var', 'var', BlockShape.statement, [
    BlockPart.label('o\'zgartir'),
    BlockPart.field('var', 'var', filter: ['number']),
    BlockPart.label('ga'),
    BlockPart.input('value', 'num', def: '1'),
  ], help: 'Son o\'zgaruvchiga qiymat qo\'shadi (manfiy bo\'lsa ayiradi)'),
  BlockSpec('get_var', 'var', BlockShape.reporter, [BlockPart.field('var', 'var')], output: 'var'),

  // ---------- Ro'yxat ----------
  BlockSpec('list_add', 'list', BlockShape.statement, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('ga qo\'sh'),
    BlockPart.input('value', 'any', def: 'element'),
  ]),
  BlockSpec('list_remove_at', 'list', BlockShape.statement, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('dan o\'chir #'),
    BlockPart.input('index', 'num', def: '1'),
  ]),
  BlockSpec('list_clear', 'list', BlockShape.statement, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('ni tozala'),
  ]),
  BlockSpec('list_get', 'list', BlockShape.reporter, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('element #'),
    BlockPart.input('index', 'num', def: '1'),
  ], output: 'any'),
  BlockSpec('list_length', 'list', BlockShape.reporter, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('uzunligi'),
  ], output: 'num'),
  BlockSpec('list_contains', 'list', BlockShape.boolean, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('da bor'),
    BlockPart.input('value', 'any', def: 'element'),
  ], output: 'bool'),

  // ---------- Boshqaruv ----------
  BlockSpec('if', 'control', BlockShape.cblock, [
    BlockPart.label('agar'),
    BlockPart.input('cond', 'bool'),
    BlockPart.label('bo\'lsa'),
    BlockPart.stack('do'),
  ]),
  BlockSpec('if_else', 'control', BlockShape.cblock, [
    BlockPart.label('agar'),
    BlockPart.input('cond', 'bool'),
    BlockPart.label('bo\'lsa'),
    BlockPart.stack('do'),
    BlockPart.stack('else', text: 'aks holda'),
  ]),
  BlockSpec('repeat', 'control', BlockShape.cblock, [
    BlockPart.label('takrorla'),
    BlockPart.input('times', 'num', def: '10'),
    BlockPart.label('marta'),
    BlockPart.stack('do'),
  ]),
  BlockSpec('while', 'control', BlockShape.cblock, [
    BlockPart.label('toki'),
    BlockPart.input('cond', 'bool'),
    BlockPart.label('takrorla'),
    BlockPart.stack('do'),
  ]),
  BlockSpec('delay', 'control', BlockShape.statement, [
    BlockPart.label('kut'),
    BlockPart.input('ms', 'num', def: '1000'),
    BlockPart.label('ms'),
  ]),
  BlockSpec('stop', 'control', BlockShape.statement, [BlockPart.label('to\'xtat (return)')]),

  // ---------- Operator ----------
  BlockSpec('math', 'operator', BlockShape.reporter, [
    BlockPart.input('a', 'num', def: '1'),
    BlockPart.field(
      'op',
      'choice',
      options: ['+', '-', '*', '/', '%'],
      optionLabels: ['+', '−', '×', '÷', 'qoldiq'],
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
    BlockPart.field('op', 'choice', options: ['&&', '||'], optionLabels: ['va', 'yoki']),
    BlockPart.input('b', 'bool'),
  ], output: 'bool'),
  BlockSpec('not', 'operator', BlockShape.boolean, [
    BlockPart.label('emas'),
    BlockPart.input('a', 'bool'),
  ], output: 'bool'),
  BlockSpec('bool_lit', 'operator', BlockShape.boolean, [
    BlockPart.field('value', 'choice', options: ['true', 'false'], optionLabels: ['rost', 'yolg\'on']),
  ], output: 'bool'),
  BlockSpec('join', 'operator', BlockShape.reporter, [
    BlockPart.label('birlashtir'),
    BlockPart.input('a', 'text', def: 'Salom, '),
    BlockPart.input('b', 'text', def: 'dunyo'),
  ], output: 'text'),
  BlockSpec('length', 'operator', BlockShape.reporter, [
    BlockPart.label('uzunligi'),
    BlockPart.input('a', 'text', def: 'olma'),
  ], output: 'num'),
  BlockSpec('to_number', 'operator', BlockShape.reporter, [
    BlockPart.label('songa'),
    BlockPart.input('a', 'text', def: '42'),
  ], output: 'num'),
  BlockSpec('random', 'operator', BlockShape.reporter, [
    BlockPart.label('tasodifiy'),
    BlockPart.input('a', 'num', def: '1'),
    BlockPart.label('dan'),
    BlockPart.input('b', 'num', def: '10'),
    BlockPart.label('gacha'),
  ], output: 'num'),
  BlockSpec('math_func', 'operator', BlockShape.reporter, [
    BlockPart.field(
      'fn',
      'choice',
      options: ['round', 'floor', 'ceil', 'abs', 'sqrt'],
      optionLabels: ['yaxlitla', 'pastga', 'yuqoriga', 'modul', 'ildiz'],
    ),
    BlockPart.input('a', 'num', def: '2.5'),
  ], output: 'num'),

  // ---------- Amallar ----------
  BlockSpec('snackbar', 'action', BlockShape.statement, [
    BlockPart.label('xabar ko\'rsat'),
    BlockPart.input('text', 'text', def: 'Salom!'),
  ]),
  BlockSpec('dialog', 'action', BlockShape.statement, [
    BlockPart.label('dialog'),
    BlockPart.input('title', 'text', def: 'Diqqat'),
    BlockPart.input('text', 'text', def: 'Xabar matni'),
  ]),
  BlockSpec('navigate', 'action', BlockShape.statement, [
    BlockPart.label('ekranga o\'t'),
    BlockPart.field('screen', 'screen'),
  ]),
  BlockSpec('go_back', 'action', BlockShape.statement, [BlockPart.label('orqaga qayt')]),
  BlockSpec('print', 'action', BlockShape.statement, [
    BlockPart.label('konsolga yoz'),
    BlockPart.input('value', 'any', def: 'log'),
  ]),
];

final Map<String, BlockSpec> _blockByType = {for (final b in blockCatalog) b.type: b};

BlockSpec? blockSpecOf(String type) => _blockByType[type];

const screenInitEvent = 'screen:init';
