// Sof Dart: Flutter ga bog'liq emas.
import 'project.dart';
import 'widget_catalog.dart' show kEnableWidgets, kValueWidgets;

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
  BlockCategory('net', 'Internet', 0xFF0E9F9A, 'cloud'),
  BlockCategory('cloud', 'Supabase', 0xFF2FA572, 'cloud_sync'),
  BlockCategory('custom', 'Bloklarim', 0xFFE0457B, 'construction'),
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

const _textWidgets = ['text', 'button', 'textfield', 'listtile'];
const _toggleWidgets = ['switch', 'checkbox', 'chip'];
const _valueWidgets = kValueWidgets;
const _colorWidgets = ['text', 'button', 'container', 'icon', 'card', 'avatar', 'iconbutton', 'listtile', 'progress'];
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
  BlockSpec('scan_qr', 'action', BlockShape.statement, [
    BlockPart.label('scanQr'),
    BlockPart.label('to'),
    BlockPart.field('var', 'var', filter: ['text']),
  ], help: "Kamera bilan QR / shtrix-kodni o'qiydi; kod matni o'zgaruvchiga yoziladi; yopilsa bo'sh matn (text_is_empty bilan tekshiring)"),
  BlockSpec('pick_image', 'action', BlockShape.statement, [
    BlockPart.label('pickImage'),
    BlockPart.field('source', 'choice', options: ['camera', 'gallery']),
    BlockPart.label('to'),
    BlockPart.field('var', 'var', filter: ['text']),
  ], help: "Telefon kamerasini (yoki galereyani) ochadi; olingan rasm o'zgaruvchiga yoziladi — Image widget url'iga {o'zgaruvchi} qo'ying. Bekor qilinsa bo'sh matn"),
  BlockSpec('refresh_source', 'net', BlockShape.statement, [
    BlockPart.label('refreshSource'),
    BlockPart.field('var', 'var', filter: ['list']),
  ], help: "Ma'lumot manbasini (Data → API manbalari) qayta yuklaydi va kutadi"),
  BlockSpec('source_status', 'net', BlockShape.reporter, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('sourceStatus'),
  ], output: 'text', help: "Manba holati: loading | live | cached (internet yo'q — saqlangan ma'lumot) | error"),
  BlockSpec('set_language', 'action', BlockShape.statement, [
    BlockPart.label('setLanguage'),
    BlockPart.input('lang', 'text', def: 'ru'),
  ], help: "Ilova tilini almashtiradi (Tarjimalar: uz, ru, en …); tanlov saqlanadi"),
  BlockSpec('current_language', 'action', BlockShape.reporter, [
    BlockPart.label('currentLanguage'),
  ], output: 'text', help: 'Joriy til kodi (uz, ru, en …)'),
  BlockSpec('form_valid', 'view', BlockShape.boolean, [
    BlockPart.field('widget', 'widget', filter: _anyWidget),
    BlockPart.label('formValid'),
  ], output: 'bool', help: "Ichidagi maydonlarni (Tekshiruv qoidasi bo'yicha) tekshiradi, xatolarni ko'rsatadi; hammasi to'g'ri bo'lsa true"),
  BlockSpec('form_data', 'view', BlockShape.reporter, [
    BlockPart.field('widget', 'widget', filter: _anyWidget),
    BlockPart.label('formData'),
  ], output: 'text', help: "Ichidagi maydonlar qiymatlari JSON obyekt sifatida: {maydonNomi: qiymat}"),
  BlockSpec('form_clear', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _anyWidget),
    BlockPart.label('formClear'),
  ], help: "Ichidagi kiritish maydonlarini va xatolarni tozalaydi"),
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
  BlockSpec('try_catch', 'control', BlockShape.cblock, [
    BlockPart.label('try'),
    BlockPart.stack('do'),
    BlockPart.stack('catch', text: 'on error'),
  ], help: "Ichidagi amallarda xato chiqsa, ilova to'xtamaydi; on error qismi bajariladi"),
  BlockSpec('stop', 'control', BlockShape.statement, [
    BlockPart.label('return'),
  ], help: 'Hodisani shu yerda to\'xtatadi'),

  // ---------- Operator ----------
  BlockSpec('math', 'operator', BlockShape.reporter, [
    BlockPart.input('a', 'num', def: '1'),
    BlockPart.field(
      'op',
      'choice',
      options: ['+', '-', '*', '/', '%', '^'],
      optionLabels: ['+', '-', '×', '/', '%', '^'],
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
      options: ['round', 'floor', 'ceil', 'abs', 'sqrt', 'sin', 'cos', 'tan', 'log10', 'ln'],
      optionLabels: ['round', 'floor', 'ceil', 'abs', 'sqrt', 'sin°', 'cos°', 'tan°', 'log₁₀', 'ln'],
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

  // ---------- View (qo'shimcha) ----------
  BlockSpec(
    'get_value',
    'view',
    BlockShape.reporter,
    [BlockPart.field('widget', 'widget', filter: _valueWidgets), BlockPart.label('getValue')],
    output: 'any',
    help: 'Slider soni yoki Dropdown tanlangan matni',
  ),
  BlockSpec('set_value', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _valueWidgets),
    BlockPart.label('setValue'),
    BlockPart.input('value', 'any', def: '50'),
  ]),
  BlockSpec('set_color', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: _colorWidgets),
    BlockPart.label('setColor'),
    BlockPart.input('value', 'text', def: '#E53935'),
  ], help: 'Rang: #RRGGBB (bo\'sh — asl rang)'),
  BlockSpec(
    'list_tapped',
    'view',
    BlockShape.reporter,
    [
      BlockPart.field('widget', 'widget', filter: ['listview']),
      BlockPart.label('tapped'),
      BlockPart.field('what', 'choice', options: ['item', 'position'], optionLabels: ['item', 'position']),
    ],
    output: 'any',
    help: 'ListView da oxirgi bosilgan element yoki uning o\'rni (1 dan)',
  ),

  // ---------- List (qo'shimcha) ----------
  BlockSpec('list_set', 'list', BlockShape.statement, [
    BlockPart.label('set at'),
    BlockPart.input('index', 'num', def: '1'),
    BlockPart.label('of'),
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('to'),
    BlockPart.input('value', 'any', def: 'element'),
  ]),
  BlockSpec('list_join', 'list', BlockShape.reporter, [
    BlockPart.label('join list'),
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('with'),
    BlockPart.input('sep', 'text', def: ', '),
  ], output: 'text'),
  BlockSpec(
    'for_each',
    'control',
    BlockShape.cblock,
    [
      BlockPart.label('for each'),
      BlockPart.field('item', 'var'),
      BlockPart.label('in'),
      BlockPart.field('var', 'var', filter: ['list']),
      BlockPart.stack('do'),
    ],
    help: 'Ro\'yxatning har bir elementini tanlangan o\'zgaruvchiga yozib, ichidagi bloklarni bajaradi',
  ),

  // ---------- Matn ----------
  BlockSpec('text_func', 'operator', BlockShape.reporter, [
    BlockPart.field(
      'fn',
      'choice',
      options: ['upper', 'lower', 'trim', 'reverse', 'capitalize'],
      optionLabels: ['toUpperCase', 'toLowerCase', 'trim', 'reverse', 'capitalize'],
    ),
    BlockPart.input('a', 'text', def: 'Salom'),
  ], output: 'text'),
  BlockSpec('text_contains', 'operator', BlockShape.boolean, [
    BlockPart.input('a', 'text', def: 'Salom dunyo'),
    BlockPart.label('contains'),
    BlockPart.input('b', 'text', def: 'dunyo'),
  ], output: 'bool'),
  BlockSpec('text_replace', 'operator', BlockShape.reporter, [
    BlockPart.label('replace'),
    BlockPart.input('from', 'text', def: 'a'),
    BlockPart.label('with'),
    BlockPart.input('to', 'text', def: 'o'),
    BlockPart.label('in'),
    BlockPart.input('a', 'text', def: 'banan'),
  ], output: 'text'),
  BlockSpec(
    'text_split',
    'operator',
    BlockShape.reporter,
    [
      BlockPart.label('split'),
      BlockPart.input('a', 'text', def: 'olma,nok'),
      BlockPart.label('by'),
      BlockPart.input('sep', 'text', def: ','),
    ],
    output: 'list',
    help: 'Matnni ro\'yxatga bo\'ladi',
  ),
  BlockSpec('round_to', 'operator', BlockShape.reporter, [
    BlockPart.label('round'),
    BlockPart.input('a', 'num', def: '3.14159'),
    BlockPart.label('to'),
    BlockPart.input('places', 'num', def: '2'),
    BlockPart.label('decimals'),
  ], output: 'num', help: 'Yaxlitlab SON qaytaradi: 3.5 (3.50 emas), butun bo\'lsa 4'),
  BlockSpec('to_fixed', 'operator', BlockShape.reporter, [
    BlockPart.label('toDecimal'),
    BlockPart.input('a', 'num', def: '3.14159'),
    BlockPart.label('places'),
    BlockPart.input('places', 'num', def: '2'),
  ], output: 'text'),
  BlockSpec('now', 'operator', BlockShape.reporter, [
    BlockPart.label('current'),
    BlockPart.field(
      'kind',
      'choice',
      options: ['time', 'seconds', 'date', 'datetime', 'millis'],
      optionLabels: ['time', 'time:sec', 'date', 'date time', 'millis'],
    ),
  ], output: 'any'),

  // ---------- SharedPreferences va boshqalar ----------
  BlockSpec('save_data', 'action', BlockShape.statement, [
    BlockPart.label('SharedPreferences save'),
    BlockPart.input('key', 'text', def: 'kalit'),
    BlockPart.label('value'),
    BlockPart.input('value', 'any', def: 'qiymat'),
  ], help: 'Qiymat ilova yopilsa ham saqlanib qoladi'),
  BlockSpec(
    'load_data',
    'action',
    BlockShape.reporter,
    [BlockPart.label('SharedPreferences get'), BlockPart.input('key', 'text', def: 'kalit')],
    output: 'text',
    help: 'Saqlangan qiymat (bo\'lmasa bo\'sh matn)',
  ),
  BlockSpec('remove_data', 'action', BlockShape.statement, [
    BlockPart.label('SharedPreferences remove'),
    BlockPart.input('key', 'text', def: 'kalit'),
  ]),
  BlockSpec('copy_clipboard', 'action', BlockShape.statement, [
    BlockPart.label('copy to clipboard'),
    BlockPart.input('text', 'text', def: 'matn'),
  ]),

  // ---------- Matematika (qo'shimcha) ----------
  BlockSpec('math_minmax', 'operator', BlockShape.reporter, [
    BlockPart.field('fn', 'choice', options: ['min', 'max'], optionLabels: ['min', 'max']),
    BlockPart.input('a', 'num', def: '3'),
    BlockPart.input('b', 'num', def: '7'),
  ], output: 'num'),
  BlockSpec('math_check', 'operator', BlockShape.boolean, [
    BlockPart.input('a', 'num', def: '4'),
    BlockPart.label('is'),
    BlockPart.field(
      'what',
      'choice',
      options: ['even', 'odd', 'positive', 'negative', 'whole'],
      optionLabels: ['even', 'odd', 'positive', 'negative', 'whole'],
    ),
  ], output: 'bool'),

  // ---------- Matn (qo'shimcha) ----------
  BlockSpec(
    'text_index_of',
    'operator',
    BlockShape.reporter,
    [
      BlockPart.label('index of'),
      BlockPart.input('b', 'text', def: 'o'),
      BlockPart.label('in'),
      BlockPart.input('a', 'text', def: 'Salom'),
    ],
    output: 'num',
    help: '1 dan boshlanadi, topilmasa 0',
  ),
  BlockSpec('text_sub', 'operator', BlockShape.reporter, [
    BlockPart.label('substring'),
    BlockPart.input('a', 'text', def: 'Flutter'),
    BlockPart.label('from'),
    BlockPart.input('from', 'num', def: '1'),
    BlockPart.label('to'),
    BlockPart.input('to', 'num', def: '3'),
  ], output: 'text'),
  BlockSpec('text_starts', 'operator', BlockShape.boolean, [
    BlockPart.input('a', 'text', def: 'Flutter'),
    BlockPart.field('fn', 'choice', options: ['starts', 'ends'], optionLabels: ['startsWith', 'endsWith']),
    BlockPart.input('b', 'text', def: 'Fl'),
  ], output: 'bool'),
  BlockSpec('text_is_empty', 'operator', BlockShape.boolean, [
    BlockPart.input('a', 'text', def: ''),
    BlockPart.label('isEmpty'),
  ], output: 'bool'),

  // ---------- Ro'yxat (qo'shimcha) ----------
  BlockSpec('list_insert', 'list', BlockShape.statement, [
    BlockPart.label('insert'),
    BlockPart.input('value', 'any', def: 'element'),
    BlockPart.label('at'),
    BlockPart.input('index', 'num', def: '1'),
    BlockPart.label('of'),
    BlockPart.field('var', 'var', filter: ['list']),
  ]),
  BlockSpec(
    'list_index_of',
    'list',
    BlockShape.reporter,
    [
      BlockPart.label('index of'),
      BlockPart.input('value', 'any', def: 'element'),
      BlockPart.label('in'),
      BlockPart.field('var', 'var', filter: ['list']),
    ],
    output: 'num',
    help: '1 dan boshlanadi, topilmasa 0',
  ),
  BlockSpec('list_sort', 'list', BlockShape.statement, [
    BlockPart.label('sort'),
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.field('order', 'choice', options: ['asc', 'desc'], optionLabels: ['A → Z', 'Z → A']),
  ]),
  BlockSpec('list_reverse', 'list', BlockShape.statement, [
    BlockPart.label('reverse'),
    BlockPart.field('var', 'var', filter: ['list']),
  ]),
  BlockSpec('list_shuffle', 'list', BlockShape.statement, [
    BlockPart.label('shuffle'),
    BlockPart.field('var', 'var', filter: ['list']),
  ]),
  BlockSpec('list_random', 'list', BlockShape.reporter, [
    BlockPart.label('random item of'),
    BlockPart.field('var', 'var', filter: ['list']),
  ], output: 'any'),
  BlockSpec('list_sum', 'list', BlockShape.reporter, [
    BlockPart.label('sum of'),
    BlockPart.field('var', 'var', filter: ['list']),
  ], output: 'num'),

  // ---------- O'zgaruvchi (qo'shimcha) ----------
  BlockSpec('toggle_var', 'var', BlockShape.statement, [
    BlockPart.label('toggle'),
    BlockPart.field('var', 'var', filter: ['bool']),
  ], help: 'Ha/Yo\'q o\'zgaruvchini teskarisiga almashtiradi'),

  // ---------- Taymer ----------
  BlockSpec(
    'timer_after',
    'control',
    BlockShape.cblock,
    [
      BlockPart.label('Timer after'),
      BlockPart.input('ms', 'num', def: '1000'),
      BlockPart.label('ms do'),
      BlockPart.stack('do'),
    ],
    help: 'Kutmasdan davom etadi; ichidagi bloklar keyinroq bir marta bajariladi',
  ),
  BlockSpec(
    'timer_every',
    'control',
    BlockShape.cblock,
    [
      BlockPart.label('Timer every'),
      BlockPart.input('ms', 'num', def: '1000'),
      BlockPart.label('ms do'),
      BlockPart.stack('do'),
    ],
    help: 'Ichidagi bloklar har safar takrorlanadi ("cancel timers" gacha)',
  ),
  BlockSpec('timer_cancel', 'control', BlockShape.statement, [BlockPart.label('Timer cancel all')]),

  // ---------- Amallar (qo'shimcha) ----------
  BlockSpec('confirm', 'action', BlockShape.cblock, [
    BlockPart.label('Dialog confirm title'),
    BlockPart.input('title', 'text', def: 'Tasdiqlang'),
    BlockPart.label('message'),
    BlockPart.input('text', 'text', def: 'Ishonchingiz komilmi?'),
    BlockPart.stack('yes', text: 'if yes'),
    BlockPart.stack('no', text: 'if no'),
  ], help: '"Ha" va "Yo\'q" tugmali dialog'),
  BlockSpec('set_image', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: ['image']),
    BlockPart.label('setImageUrl'),
    BlockPart.input('value', 'text', def: 'https://picsum.photos/400/240'),
  ]),
  BlockSpec(
    'open_url',
    'action',
    BlockShape.statement,
    [BlockPart.label('open url'), BlockPart.input('url', 'text', def: 'https://flutter.dev')],
    help: 'Brauzer, telefon (tel:), xat (mailto:) yoki boshqa ilovani ochadi',
  ),
  BlockSpec('vibrate', 'action', BlockShape.statement, [BlockPart.label('vibrate')]),
  BlockSpec(
    'share',
    'action',
    BlockShape.statement,
    [BlockPart.label('share'), BlockPart.input('text', 'text', def: 'https://flutter.dev')],
    help: 'Matn yoki havolani boshqa ilovalar (Telegram, WhatsApp…) orqali ulashadi',
  ),

  // ---------- Ko'rinish (yangi) ----------
  BlockSpec('set_enabled', 'view', BlockShape.statement, [
    BlockPart.field('widget', 'widget', filter: kEnableWidgets),
    BlockPart.label('setEnabled'),
    BlockPart.input('value', 'bool'),
  ], help: 'Tugma yoki maydonni faol/nofaol qiladi'),
  BlockSpec('set_title', 'view', BlockShape.statement, [
    BlockPart.label('AppBar setTitle'),
    BlockPart.input('value', 'text', def: 'Yangi sarlavha'),
  ], help: 'Ekran sarlavhasini o\'zgartiradi'),

  // ---------- Ro'yxat (yangi) ----------
  BlockSpec('list_is_empty', 'list', BlockShape.boolean, [
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('isEmpty'),
  ], output: 'bool'),
  BlockSpec('list_first_last', 'list', BlockShape.reporter, [
    BlockPart.field('which', 'choice', options: ['first', 'last'], optionLabels: ['first', 'last']),
    BlockPart.label('item of'),
    BlockPart.field('var', 'var', filter: ['list']),
  ], output: 'any'),
  BlockSpec('list_remove_value', 'list', BlockShape.statement, [
    BlockPart.label('remove item'),
    BlockPart.input('value', 'any', def: 'element'),
    BlockPart.label('from'),
    BlockPart.field('var', 'var', filter: ['list']),
  ], help: 'Ro\'yxatdagi birinchi mos elementni o\'chiradi'),
  BlockSpec('list_minmax', 'list', BlockShape.reporter, [
    BlockPart.field('fn', 'choice', options: ['min', 'max'], optionLabels: ['min', 'max']),
    BlockPart.label('of'),
    BlockPart.field('var', 'var', filter: ['list']),
  ], output: 'num'),

  // ---------- Boshqaruv (yangi) ----------
  BlockSpec(
    'for_range',
    'control',
    BlockShape.cblock,
    [
      BlockPart.label('for'),
      BlockPart.field('var', 'var', filter: ['number']),
      BlockPart.label('from'),
      BlockPart.input('from', 'num', def: '1'),
      BlockPart.label('to'),
      BlockPart.input('to', 'num', def: '10'),
      BlockPart.stack('do'),
    ],
    help: 'Son o\'zgaruvchini boshlang\'ich qiymatdan oxirgisigacha 1 qadam bilan o\'zgartiradi',
  ),

  // ---------- Operator (yangi) ----------
  BlockSpec('ternary', 'operator', BlockShape.reporter, [
    BlockPart.label('if'),
    BlockPart.input('cond', 'bool'),
    BlockPart.label('then'),
    BlockPart.input('a', 'any', def: 'ha'),
    BlockPart.label('else'),
    BlockPart.input('b', 'any', def: 'yo\'q'),
  ], output: 'any', help: 'Shart to\'g\'ri bo\'lsa birinchi, aks holda ikkinchi qiymat'),
  BlockSpec('math_const', 'operator', BlockShape.reporter, [
    BlockPart.field('c', 'choice', options: ['pi', 'e', 'rand'], optionLabels: ['π', 'e', 'random 0–1']),
  ], output: 'num'),
  BlockSpec('color_rgb', 'operator', BlockShape.reporter, [
    BlockPart.label('color R'),
    BlockPart.input('r', 'num', def: '255'),
    BlockPart.label('G'),
    BlockPart.input('g', 'num', def: '87'),
    BlockPart.label('B'),
    BlockPart.input('b', 'num', def: '34'),
  ], output: 'text', help: '#RRGGBB rang (setColor bilan ishlating)'),
  BlockSpec('text_repeat', 'operator', BlockShape.reporter, [
    BlockPart.label('repeat'),
    BlockPart.input('a', 'text', def: 'ha'),
    BlockPart.input('n', 'num', def: '3'),
    BlockPart.label('times'),
  ], output: 'text'),
  BlockSpec('text_char_at', 'operator', BlockShape.reporter, [
    BlockPart.label('letter'),
    BlockPart.input('n', 'num', def: '1'),
    BlockPart.label('of'),
    BlockPart.input('a', 'text', def: 'Flutter'),
  ], output: 'text', help: '1 dan boshlanadi'),

  // ---------- Amallar (yangi) ----------
  BlockSpec(
    'input_dialog',
    'action',
    BlockShape.statement,
    [
      BlockPart.label('Dialog input title'),
      BlockPart.input('title', 'text', def: 'Ismingiz?'),
      BlockPart.label('hint'),
      BlockPart.input('hint', 'text', def: 'Ism'),
      BlockPart.label('to'),
      BlockPart.field('var', 'var'),
    ],
    help: 'Foydalanuvchi kiritgan matnni o\'zgaruvchiga yozadi (bekor qilinsa — bo\'sh)',
  ),
  BlockSpec('date_picker', 'action', BlockShape.statement, [
    BlockPart.label('DatePicker pick to'),
    BlockPart.field('var', 'var', filter: ['text']),
  ], help: 'Sana tanlash oynasi: kk.oo.yyyy (bekor qilinsa — o\'zgarmaydi)'),
  BlockSpec('time_picker', 'action', BlockShape.statement, [
    BlockPart.label('TimePicker pick to'),
    BlockPart.field('var', 'var', filter: ['text']),
  ], help: 'Vaqt tanlash oynasi: ss:dd (bekor qilinsa — o\'zgarmaydi)'),
  // ---------- Internet ----------
  BlockSpec(
    'http_request',
    'net',
    BlockShape.statement,
    [
      BlockPart.label('HTTP'),
      BlockPart.field('method', 'choice', options: ['GET', 'POST', 'PUT', 'DELETE']),
      BlockPart.input('url', 'text', def: 'https://jsonplaceholder.typicode.com/todos/1'),
      BlockPart.label('body'),
      BlockPart.input('body', 'text', def: ''),
      BlockPart.label('response to'),
      BlockPart.field('var', 'var', filter: ['text']),
    ],
    help: 'So\'rov yuboradi, javob matnini o\'zgaruvchiga yozadi (kutadi). JSON body bo\'lsa Content-Type o\'zi qo\'yiladi',
  ),
  BlockSpec('http_status', 'net', BlockShape.reporter, [
    BlockPart.label('HTTP status'),
  ], output: 'num', help: 'Oxirgi so\'rov holati: 200 — muvaffaqiyat, 0 — internet xatosi'),
  BlockSpec('http_ok', 'net', BlockShape.boolean, [
    BlockPart.label('HTTP success'),
  ], help: 'Oxirgi so\'rov muvaffaqiyatli bo\'ldimi (status 200-299)'),
  BlockSpec('json_get', 'net', BlockShape.reporter, [
    BlockPart.label('JSON'),
    BlockPart.input('json', 'any', def: '{"name":"Ali"}'),
    BlockPart.label('get'),
    BlockPart.input('path', 'text', def: 'name'),
  ], help: 'JSON dan qiymat: "name", "data.items.0.title" (indeks 0 dan). Ro\'yxat qaytsa ListView manbasi bo\'la oladi'),
  BlockSpec('list_sort_by', 'list', BlockShape.statement, [
    BlockPart.label('sort'),
    BlockPart.field('var', 'var', filter: ['list']),
    BlockPart.label('by'),
    BlockPart.input('key', 'text', def: 'price'),
    BlockPart.field('order', 'choice', options: ['asc', 'desc'], optionLabels: ['o\'sish', 'kamayish']),
  ], help: 'JSON elementlar ro\'yxatini maydon bo\'yicha saralaydi (sonlar son sifatida)'),
  BlockSpec('date_add', 'operator', BlockShape.reporter, [
    BlockPart.label('date'),
    BlockPart.input('date', 'text', def: ''),
    BlockPart.label('+ days'),
    BlockPart.input('days', 'num', def: '7'),
  ], output: 'text', help: 'Sanaga kun qo\'shadi ("yyyy-mm-dd"; bo\'sh — bugun)'),
  BlockSpec('date_diff', 'operator', BlockShape.reporter, [
    BlockPart.label('days from'),
    BlockPart.input('a', 'text', def: ''),
    BlockPart.label('to'),
    BlockPart.input('b', 'text', def: '2026-12-31'),
  ], output: 'num', help: 'Ikki sana orasidagi kunlar (b − a; bo\'sh — bugun)'),
  BlockSpec('date_format', 'operator', BlockShape.reporter, [
    BlockPart.label('format'),
    BlockPart.input('date', 'text', def: ''),
    BlockPart.field('pattern', 'choice', options: ['dd.MM.yyyy', 'd MMM', 'd MMM yyyy', 'EEE, d MMM', 'HH:mm', 'yyyy-MM-dd']),
  ], output: 'text', help: 'Sanani chiroyli ko\'rinishda (29.11.2026, 29 noy, Sh, 29 noy …)'),
  BlockSpec('json_rows', 'net', BlockShape.reporter, [
    BlockPart.label('rows of'),
    BlockPart.input('json', 'any'),
    BlockPart.label('at'),
    BlockPart.input('path', 'text', def: 'hourly'),
  ], output: 'list', help: 'Ustunli JSON ({"time":[..],"temp":[..]}) → qatorlar ro\'yxati [{time, temp}, ..] — ListView manbasi uchun (open-meteo hourly/daily)'),
  BlockSpec('json_set', 'net', BlockShape.reporter, [
    BlockPart.input('json', 'text', def: '{}'),
    BlockPart.label('set'),
    BlockPart.input('key', 'text', def: 'name'),
    BlockPart.label('='),
    BlockPart.input('value', 'any'),
  ], output: 'text', help: 'JSON obyektga kalit qo\'yadi va yangi JSON matn qaytaradi ("{}" dan boshlang)'),
  BlockSpec('json_encode', 'net', BlockShape.reporter, [
    BlockPart.label('to JSON'),
    BlockPart.input('value', 'any'),
  ], output: 'text', help: 'Qiymat yoki ro\'yxatni JSON matnga aylantiradi (POST body uchun)'),
  // ---------- Supabase ----------
  BlockSpec(
    'sb_sign_up',
    'cloud',
    BlockShape.statement,
    [
      BlockPart.label('Supabase sign up email'),
      BlockPart.input('email', 'text', def: ''),
      BlockPart.label('password'),
      BlockPart.input('password', 'text', def: ''),
      BlockPart.label('error to'),
      BlockPart.field('var', 'var', filter: ['text']),
    ],
    help: 'Ro\'yxatdan o\'tkazadi. O\'zgaruvchiga xato yoziladi (bo\'sh — muvaffaqiyatli)',
  ),
  BlockSpec(
    'sb_sign_in',
    'cloud',
    BlockShape.statement,
    [
      BlockPart.label('Supabase sign in email'),
      BlockPart.input('email', 'text', def: ''),
      BlockPart.label('password'),
      BlockPart.input('password', 'text', def: ''),
      BlockPart.label('error to'),
      BlockPart.field('var', 'var', filter: ['text']),
    ],
    help: 'Email va parol bilan kirish. O\'zgaruvchiga xato yoziladi (bo\'sh — kirdi)',
  ),
  BlockSpec('sb_sign_out', 'cloud', BlockShape.statement, [BlockPart.label('Supabase sign out')]),
  BlockSpec('sb_restore', 'cloud', BlockShape.statement, [
    BlockPart.label('Supabase restore session'),
  ], help: 'Saqlangan Supabase sessiyasini tiklaydi va kerak bo\'lsa tokenni yangilaydi'),
  BlockSpec('sb_user', 'cloud', BlockShape.reporter, [
    BlockPart.label('Supabase user email'),
  ], output: 'text', help: 'Kirgan foydalanuvchi emaili (kirmagan bo\'lsa — bo\'sh)'),
  BlockSpec('sb_user_id', 'cloud', BlockShape.reporter, [
    BlockPart.label('Supabase user id'),
  ], output: 'text', help: 'Kirgan foydalanuvchi ID si (UUID)'),
  BlockSpec('sb_logged_in', 'cloud', BlockShape.boolean, [BlockPart.label('Supabase logged in')]),
  BlockSpec(
    'sb_select',
    'cloud',
    BlockShape.statement,
    [
      BlockPart.label('Supabase select table'),
      BlockPart.input('table', 'text', def: 'notes'),
      BlockPart.label('query'),
      BlockPart.input('query', 'text', def: 'select=*&order=id.desc'),
      BlockPart.label('to'),
      BlockPart.field('var', 'var', filter: ['list']),
    ],
    help: 'Jadval qatorlarini ro\'yxatga yuklaydi (har biri JSON obyekt — shablonda {item.ustun})',
  ),
  BlockSpec('sb_insert', 'cloud', BlockShape.statement, [
    BlockPart.label('Supabase insert table'),
    BlockPart.input('table', 'text', def: 'notes'),
    BlockPart.label('json'),
    BlockPart.input('json', 'text', def: '{"text":"Salom"}'),
  ], help: 'Yangi qator qo\'shadi. JSON ni json_encode yoki join bilan tuzing'),
  BlockSpec('sb_update', 'cloud', BlockShape.statement, [
    BlockPart.label('Supabase update table'),
    BlockPart.input('table', 'text', def: 'notes'),
    BlockPart.label('json'),
    BlockPart.input('json', 'text', def: '{"done":true}'),
    BlockPart.label('where'),
    BlockPart.input('filter', 'text', def: 'id=eq.1'),
  ], help: 'Shartga mos qatorlarni yangilaydi: where "id=eq.5"'),
  BlockSpec('sb_delete', 'cloud', BlockShape.statement, [
    BlockPart.label('Supabase delete table'),
    BlockPart.input('table', 'text', def: 'notes'),
    BlockPart.label('where'),
    BlockPart.input('filter', 'text', def: 'id=eq.1'),
  ], help: 'Shartga mos qatorlarni o\'chiradi: where "id=eq.5"'),
  BlockSpec(
    'sb_upload',
    'cloud',
    BlockShape.statement,
    [
      BlockPart.label('Supabase upload bucket'),
      BlockPart.input('bucket', 'text', def: 'photos'),
      BlockPart.label('path'),
      BlockPart.input('path', 'text', def: 'avatar.jpg'),
      BlockPart.label('data'),
      BlockPart.input('data', 'text', def: ''),
      BlockPart.label('url to'),
      BlockPart.field('var', 'var', filter: ['text']),
    ],
    help: 'Fayl yoki rasmni (pickImage data URL) Supabase Storage ga yuklaydi va public URL qaytaradi',
  ),
  BlockSpec('sb_error', 'cloud', BlockShape.reporter, [
    BlockPart.label('Supabase last error'),
  ], output: 'text', help: 'Oxirgi Supabase amalining xatosi (bo\'sh — muvaffaqiyatli)'),
  BlockSpec('hide_keyboard', 'action', BlockShape.statement, [BlockPart.label('hide keyboard')]),
  BlockSpec('set_theme', 'view', BlockShape.statement, [
    BlockPart.label('App theme'),
    BlockPart.field('mode', 'choice', options: ['dark', 'light', 'toggle'], optionLabels: ['dark', 'light', 'toggle']),
  ], help: 'Butun ilovani qorong\'i / yorug\' temaga o\'tkazadi (rangi bo\'sh widgetlar o\'zi moslashadi)'),
  BlockSpec('is_dark', 'view', BlockShape.boolean, [BlockPart.label('isDarkTheme')], output: 'bool'),
  BlockSpec('set_bg_color', 'view', BlockShape.statement, [
    BlockPart.label('Screen setBackground'),
    BlockPart.input('value', 'text', def: '#FFFFFF'),
  ], help: 'Ekran fon rangi: #RRGGBB (bo\'sh — tema rangi)'),
  BlockSpec('bottom_sheet', 'action', BlockShape.statement, [
    BlockPart.label('BottomSheet show title'),
    BlockPart.input('title', 'text', def: 'Ma\'lumot'),
    BlockPart.label('message'),
    BlockPart.input('text', 'text', def: 'Matn'),
  ], help: 'Pastdan chiquvchi oyna (yopilguncha kutadi)'),

  // ---------- Custom kod ----------
  BlockSpec(
    'dart_code',
    'custom',
    BlockShape.statement,
    [BlockPart.label('Dart code'), BlockPart.field('code', 'code')],
    help: 'Ixtiyoriy Dart kodi (o\'zgaruvchi va widget nomlari bilan). Preview\'da bajarilmaydi — APK/eksportda ishlaydi',
  ),
  BlockSpec(
    'dart_expr',
    'custom',
    BlockShape.reporter,
    [BlockPart.label('Dart'), BlockPart.field('code', 'code')],
    output: 'any',
    help: 'Dart ifodasi qiymati (masalan: DateTime.now().weekday). Preview\'da bo\'sh qiymat',
  ),
];
final Map<String, BlockSpec> _blockByType = {for (final b in blockCatalog) b.type: b};

BlockSpec? blockSpecOf(String type) => _blockByType[type];

const screenInitEvent = 'screen:init';

/// Suzuvchi tugma (FAB) bosilganda.
const screenFabEvent = 'screen:fab';
