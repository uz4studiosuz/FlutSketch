import 'package:flutter/material.dart';

enum PropType { text, multiline, number, color, boolean, choice, icon }

class PropSpec {
  const PropSpec(
    this.key,
    this.label,
    this.type, {
    this.def,
    this.choices = const [],
    this.choiceLabels = const [],
  });

  final String key;
  final String label;
  final PropType type;
  final dynamic def;
  final List<String> choices;
  final List<String> choiceLabels;

  String choiceLabel(String v) {
    final i = choices.indexOf(v);
    return i >= 0 && i < choiceLabels.length ? choiceLabels[i] : v;
  }
}

class EventSpec {
  const EventSpec(this.key, this.label);
  final String key;
  final String label;
}

class WidgetSpec {
  const WidgetSpec({
    required this.type,
    required this.label,
    required this.icon,
    required this.category,
    required this.namePrefix,
    this.maxChildren = 0,
    this.props = const [],
    this.events = const [],
  });

  final String type;
  final String label;
  final IconData icon;
  final String category;
  final String namePrefix;

  /// 0 — bola yo'q, 1 — bitta bola, -1 — cheksiz.
  final int maxChildren;
  final List<PropSpec> props;
  final List<EventSpec> events;

  bool get isContainer => maxChildren != 0;

  Map<String, dynamic> defaults() => {
    for (final p in props)
      if (p.def != null) p.key: p.def,
  };
}

const _mainAxis = PropSpec(
  'mainAxis',
  'Asosiy o\'q',
  PropType.choice,
  def: 'start',
  choices: ['start', 'center', 'end', 'spaceBetween', 'spaceAround', 'spaceEvenly'],
  choiceLabels: ['Boshida', 'O\'rtada', 'Oxirida', 'Orasida', 'Atrofida', 'Teng'],
);
const _crossAxis = PropSpec(
  'crossAxis',
  'Ko\'ndalang o\'q',
  PropType.choice,
  def: 'center',
  choices: ['start', 'center', 'end', 'stretch'],
  choiceLabels: ['Boshida', 'O\'rtada', 'Oxirida', 'Cho\'zilgan'],
);
const _visible = PropSpec('visible', 'Ko\'rinadi', PropType.boolean, def: true);
const _tap = EventSpec('tap', 'Bosilganda');

final List<WidgetSpec> widgetCatalog = [
  const WidgetSpec(
    type: 'column',
    label: 'Ustun (Column)',
    icon: Icons.view_agenda_outlined,
    category: 'Joylashuv',
    namePrefix: 'column',
    maxChildren: -1,
    props: [
      _mainAxis,
      _crossAxis,
      PropSpec('spacing', 'Oraliq', PropType.number, def: 8),
      PropSpec('padding', 'Ichki chekka', PropType.number, def: 0),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'row',
    label: 'Qator (Row)',
    icon: Icons.view_column_outlined,
    category: 'Joylashuv',
    namePrefix: 'row',
    maxChildren: -1,
    props: [
      _mainAxis,
      _crossAxis,
      PropSpec('spacing', 'Oraliq', PropType.number, def: 8),
      PropSpec('padding', 'Ichki chekka', PropType.number, def: 0),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'container',
    label: 'Konteyner',
    icon: Icons.crop_square,
    category: 'Joylashuv',
    namePrefix: 'container',
    maxChildren: 1,
    props: [
      PropSpec('width', 'Kenglik', PropType.number),
      PropSpec('height', 'Balandlik', PropType.number),
      PropSpec('color', 'Fon rangi', PropType.color, def: '#E8EAF6'),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 12),
      PropSpec('padding', 'Ichki chekka', PropType.number, def: 12),
      PropSpec('margin', 'Tashqi chekka', PropType.number, def: 0),
      PropSpec(
        'alignment',
        'Joylashuv',
        PropType.choice,
        def: 'none',
        choices: ['none', 'center', 'topLeft', 'topCenter', 'centerLeft', 'bottomCenter'],
        choiceLabels: ['Yo\'q', 'Markaz', 'Yuqori-chap', 'Yuqori', 'Chap', 'Past'],
      ),
      _visible,
    ],
    events: [_tap],
  ),
  const WidgetSpec(
    type: 'card',
    label: 'Karta (Card)',
    icon: Icons.credit_card,
    category: 'Joylashuv',
    namePrefix: 'card',
    maxChildren: 1,
    props: [
      PropSpec('elevation', 'Soya', PropType.number, def: 2),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      PropSpec('padding', 'Ichki chekka', PropType.number, def: 16),
      _visible,
    ],
    events: [_tap],
  ),
  const WidgetSpec(
    type: 'expanded',
    label: 'Kengaytir (Expanded)',
    icon: Icons.open_in_full,
    category: 'Joylashuv',
    namePrefix: 'expanded',
    maxChildren: 1,
    props: [PropSpec('flex', 'Ulush (flex)', PropType.number, def: 1)],
  ),
  const WidgetSpec(
    type: 'spacer',
    label: 'Bo\'shliq (SizedBox)',
    icon: Icons.space_bar,
    category: 'Joylashuv',
    namePrefix: 'space',
    props: [
      PropSpec('width', 'Kenglik', PropType.number),
      PropSpec('height', 'Balandlik', PropType.number, def: 16),
    ],
  ),
  const WidgetSpec(
    type: 'divider',
    label: 'Chiziq (Divider)',
    icon: Icons.horizontal_rule,
    category: 'Joylashuv',
    namePrefix: 'divider',
    props: [
      PropSpec('thickness', 'Qalinlik', PropType.number, def: 1),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'text',
    label: 'Matn (Text)',
    icon: Icons.text_fields,
    category: 'Asosiy',
    namePrefix: 'text',
    props: [
      PropSpec('text', 'Matn  ({o\'zgaruvchi})', PropType.multiline, def: 'Matn'),
      PropSpec('fontSize', 'Shrift o\'lchami', PropType.number, def: 16),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      PropSpec('bold', 'Qalin', PropType.boolean, def: false),
      PropSpec(
        'align',
        'Tekislash',
        PropType.choice,
        def: 'start',
        choices: ['start', 'center', 'end'],
        choiceLabels: ['Chap', 'Markaz', 'O\'ng'],
      ),
      _visible,
    ],
    events: [_tap],
  ),
  const WidgetSpec(
    type: 'button',
    label: 'Tugma (Button)',
    icon: Icons.smart_button,
    category: 'Asosiy',
    namePrefix: 'button',
    props: [
      PropSpec('text', 'Matn', PropType.text, def: 'Tugma'),
      PropSpec(
        'style',
        'Uslub',
        PropType.choice,
        def: 'filled',
        choices: ['filled', 'elevated', 'outlined', 'text'],
        choiceLabels: ['To\'ldirilgan', 'Ko\'tarilgan', 'Chegarali', 'Matnli'],
      ),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
    events: [EventSpec('pressed', 'Bosilganda')],
  ),
  const WidgetSpec(
    type: 'textfield',
    label: 'Kiritish maydoni',
    icon: Icons.input,
    category: 'Asosiy',
    namePrefix: 'input',
    props: [
      PropSpec('label', 'Yorliq', PropType.text, def: 'Ism'),
      PropSpec('hint', 'Maslahat', PropType.text, def: ''),
      PropSpec('initial', 'Boshlang\'ich matn', PropType.text, def: ''),
      PropSpec(
        'keyboard',
        'Klaviatura',
        PropType.choice,
        def: 'text',
        choices: ['text', 'number', 'email', 'phone'],
        choiceLabels: ['Matn', 'Raqam', 'Email', 'Telefon'],
      ),
      PropSpec('obscure', 'Parol (yashirin)', PropType.boolean, def: false),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda'), EventSpec('submitted', 'Yuborilganda (Enter)')],
  ),
  const WidgetSpec(
    type: 'image',
    label: 'Rasm (Image)',
    icon: Icons.image_outlined,
    category: 'Asosiy',
    namePrefix: 'image',
    props: [
      PropSpec('url', 'URL manzil', PropType.text, def: 'https://picsum.photos/seed/flutsketch/400/240'),
      PropSpec('width', 'Kenglik', PropType.number),
      PropSpec('height', 'Balandlik', PropType.number, def: 160),
      PropSpec(
        'fit',
        'Moslash',
        PropType.choice,
        def: 'cover',
        choices: ['cover', 'contain', 'fill'],
        choiceLabels: ['Qoplash', 'Sig\'dirish', 'To\'ldirish'],
      ),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 12),
      _visible,
    ],
    events: [_tap],
  ),
  const WidgetSpec(
    type: 'icon',
    label: 'Ikonka (Icon)',
    icon: Icons.emoji_emotions_outlined,
    category: 'Asosiy',
    namePrefix: 'icon',
    props: [
      PropSpec('icon', 'Ikonka', PropType.icon, def: 'star'),
      PropSpec('size', 'O\'lcham', PropType.number, def: 32),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
    events: [_tap],
  ),
  const WidgetSpec(
    type: 'switch',
    label: 'Kalit (Switch)',
    icon: Icons.toggle_on_outlined,
    category: 'Asosiy',
    namePrefix: 'switch',
    props: [
      PropSpec('label', 'Yorliq', PropType.text, def: 'Yoqish'),
      PropSpec('value', 'Yoqilgan', PropType.boolean, def: false),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
  const WidgetSpec(
    type: 'checkbox',
    label: 'Belgi (Checkbox)',
    icon: Icons.check_box_outlined,
    category: 'Asosiy',
    namePrefix: 'check',
    props: [
      PropSpec('label', 'Yorliq', PropType.text, def: 'Roziman'),
      PropSpec('value', 'Belgilangan', PropType.boolean, def: false),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
  const WidgetSpec(
    type: 'progress',
    label: 'Yuklanish',
    icon: Icons.donut_large,
    category: 'Asosiy',
    namePrefix: 'progress',
    props: [
      PropSpec(
        'style',
        'Ko\'rinish',
        PropType.choice,
        def: 'circular',
        choices: ['circular', 'linear'],
        choiceLabels: ['Doira', 'Chiziq'],
      ),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
  ),
];

final Map<String, WidgetSpec> _byType = {for (final s in widgetCatalog) s.type: s};

WidgetSpec specOf(String type) => _byType[type] ?? widgetCatalog.first;

/// Ikonkalar ro'yxati: nom -> IconData. Kodda `Icons.<nom>` bo'lib chiqadi.
const Map<String, IconData> kIcons = {
  'star': Icons.star,
  'favorite': Icons.favorite,
  'home': Icons.home,
  'settings': Icons.settings,
  'person': Icons.person,
  'search': Icons.search,
  'add': Icons.add,
  'remove': Icons.remove,
  'delete': Icons.delete,
  'edit': Icons.edit,
  'check': Icons.check,
  'close': Icons.close,
  'menu': Icons.menu,
  'info': Icons.info,
  'warning': Icons.warning,
  'email': Icons.email,
  'phone': Icons.phone,
  'lock': Icons.lock,
  'shopping_cart': Icons.shopping_cart,
  'notifications': Icons.notifications,
  'camera_alt': Icons.camera_alt,
  'image': Icons.image,
  'map': Icons.map,
  'location_on': Icons.location_on,
  'share': Icons.share,
  'send': Icons.send,
  'arrow_back': Icons.arrow_back,
  'arrow_forward': Icons.arrow_forward,
  'refresh': Icons.refresh,
  'play_arrow': Icons.play_arrow,
  'pause': Icons.pause,
  'music_note': Icons.music_note,
  'calendar_today': Icons.calendar_today,
  'access_time': Icons.access_time,
  'thumb_up': Icons.thumb_up,
  'chat': Icons.chat,
  'language': Icons.language,
  'school': Icons.school,
  'work': Icons.work,
  'flutter_dash': Icons.flutter_dash,
};

/// `#RRGGBB` yoki `#AARRGGBB` -> Color. Bo'sh bo'lsa null.
Color? parseHexColor(dynamic v) {
  if (v is! String || v.isEmpty) return null;
  var s = v.replaceAll('#', '').trim();
  if (s.length == 6) s = 'FF$s';
  if (s.length != 8) return null;
  final n = int.tryParse(s, radix: 16);
  return n == null ? null : Color(n);
}

String colorToHex(Color c) {
  final v = c.toARGB32();
  final a = (v >> 24) & 0xFF;
  final rgb = (v & 0xFFFFFF).toRadixString(16).padLeft(6, '0').toUpperCase();
  return a == 0xFF ? '#$rgb' : '#${a.toRadixString(16).padLeft(2, '0').toUpperCase()}$rgb';
}

double? numProp(Map<String, dynamic> p, String k) {
  final v = p[k];
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}
