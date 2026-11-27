// Sof Dart: bu fayl Flutter ga bog'liq emas (katalog eksporti uchun).
import 'project.dart';

/// `variable` — ekrandagi ro'yxat o'zgaruvchisi nomi (ListView manbasi).
enum PropType { text, multiline, number, color, boolean, choice, icon, variable }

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

  /// Material ikonka nomi (Flutter `Icons` va Material Symbols bilan bir xil).
  final String icon;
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
    icon: 'view_agenda_outlined',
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
    icon: 'view_column_outlined',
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
    icon: 'crop_square',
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
    icon: 'credit_card',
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
    icon: 'open_in_full',
    category: 'Joylashuv',
    namePrefix: 'expanded',
    maxChildren: 1,
    props: [PropSpec('flex', 'Ulush (flex)', PropType.number, def: 1)],
  ),
  const WidgetSpec(
    type: 'spacer',
    label: 'Bo\'shliq (SizedBox)',
    icon: 'space_bar',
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
    icon: 'horizontal_rule',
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
    icon: 'text_fields',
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
    icon: 'smart_button',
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
    icon: 'input',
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
    icon: 'image_outlined',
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
    icon: 'emoji_emotions_outlined',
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
    icon: 'toggle_on_outlined',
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
    icon: 'check_box_outlined',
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
    icon: 'donut_large',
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
  const WidgetSpec(
    type: 'center',
    label: 'Markaz (Center)',
    icon: 'filter_center_focus',
    category: 'Joylashuv',
    namePrefix: 'center',
    maxChildren: 1,
    props: [_visible],
  ),
  const WidgetSpec(
    type: 'wrap',
    label: 'O\'raluvchi (Wrap)',
    icon: 'wrap_text',
    category: 'Joylashuv',
    namePrefix: 'wrap',
    maxChildren: -1,
    props: [
      PropSpec('spacing', 'Gorizontal oraliq', PropType.number, def: 8),
      PropSpec('runSpacing', 'Qatorlar oralig\'i', PropType.number, def: 8),
      PropSpec(
        'alignment',
        'Tekislash',
        PropType.choice,
        def: 'start',
        choices: ['start', 'center', 'end'],
        choiceLabels: ['Boshida', 'O\'rtada', 'Oxirida'],
      ),
      PropSpec('padding', 'Ichki chekka', PropType.number, def: 0),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'listview',
    label: 'Ro\'yxat (ListView)',
    icon: 'list',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'list',
    props: [
      PropSpec('source', 'Ma\'lumot (ro\'yxat o\'zgaruvchisi)', PropType.variable, def: ''),
      PropSpec('showIcon', 'Ikonka ko\'rsatish', PropType.boolean, def: false),
      PropSpec('icon', 'Ikonka', PropType.icon, def: 'check'),
      PropSpec('dividers', 'Ajratuvchi chiziqlar', PropType.boolean, def: true),
      PropSpec('height', 'Balandlik (bo\'sh — hammasi)', PropType.number),
      _visible,
    ],
    events: [EventSpec('itemTap', 'Element bosilganda')],
  ),
  const WidgetSpec(
    type: 'dropdown',
    label: 'Tanlov (Dropdown)',
    icon: 'arrow_drop_down_circle',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'dropdown',
    props: [
      PropSpec('options', 'Variantlar (vergul bilan)', PropType.text, def: 'Toshkent, Samarqand, Buxoro'),
      PropSpec('value', 'Boshlang\'ich qiymat', PropType.text, def: ''),
      PropSpec('hint', 'Maslahat', PropType.text, def: 'Tanlang'),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
  const WidgetSpec(
    type: 'chip',
    label: 'Chip',
    icon: 'label',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'chip',
    props: [
      PropSpec('label', 'Yorliq', PropType.text, def: 'Filtr'),
      PropSpec('value', 'Tanlangan', PropType.boolean, def: false),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
  const WidgetSpec(
    type: 'slider',
    label: 'Slayder (Slider)',
    icon: 'tune',
    category: 'Asosiy',
    namePrefix: 'slider',
    props: [
      PropSpec('value', 'Qiymat', PropType.number, def: 50),
      PropSpec('min', 'Minimum', PropType.number, def: 0),
      PropSpec('max', 'Maksimum', PropType.number, def: 100),
      PropSpec('divisions', 'Qadamlar soni', PropType.number),
      PropSpec('showLabel', 'Qiymatni ko\'rsatish', PropType.boolean, def: true),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
  const WidgetSpec(
    type: 'avatar',
    label: 'Avatar',
    icon: 'account_circle',
    category: 'Asosiy',
    namePrefix: 'avatar',
    props: [
      PropSpec('text', 'Bosh harflar', PropType.text, def: 'AB'),
      PropSpec('url', 'Rasm URL (ixtiyoriy)', PropType.text, def: ''),
      PropSpec('radius', 'Radius', PropType.number, def: 28),
      PropSpec('color', 'Fon rangi', PropType.color, def: ''),
      _visible,
    ],
    events: [_tap],
  ),
];

final Map<String, WidgetSpec> _byType = {for (final s in widgetCatalog) s.type: s};

WidgetSpec specOf(String type) => _byType[type] ?? widgetCatalog.first;

/// Icon widgeti uchun ruxsat etilgan ikonkalar (Flutter `Icons.<nom>`).
const List<String> kIconNames = [
  'star',
  'favorite',
  'home',
  'settings',
  'person',
  'search',
  'add',
  'remove',
  'delete',
  'edit',
  'check',
  'close',
  'menu',
  'info',
  'warning',
  'email',
  'phone',
  'lock',
  'shopping_cart',
  'notifications',
  'camera_alt',
  'image',
  'map',
  'location_on',
  'share',
  'send',
  'arrow_back',
  'arrow_forward',
  'refresh',
  'play_arrow',
  'pause',
  'music_note',
  'calendar_today',
  'access_time',
  'thumb_up',
  'chat',
  'language',
  'school',
  'work',
  'flutter_dash',
];

/// `#RRGGBB` yoki `#AARRGGBB` -> ARGB int. Bo'sh/noto'g'ri bo'lsa null.
int? parseHexArgb(dynamic v) {
  if (v is! String || v.isEmpty) return null;
  var s = v.replaceAll('#', '').trim();
  if (s.length == 6) s = 'FF$s';
  if (s.length != 8) return null;
  return int.tryParse(s, radix: 16);
}

double? numProp(Map<String, dynamic> p, String k) {
  final v = p[k];
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}

/// Widgetning boshlang'ich qiymati (Slider: son, Dropdown: matn yoki null).
Object? initialWidgetValue(WidgetNode n) {
  switch (n.type) {
    case 'slider':
      final min = numProp(n.props, 'min') ?? 0;
      final max = numProp(n.props, 'max') ?? 100;
      return (numProp(n.props, 'value') ?? min).clamp(min, max < min ? min : max).toDouble();
    case 'dropdown':
      final v = n.props['value']?.toString() ?? '';
      return dropdownOptions(n).contains(v) ? v : null;
  }
  return null;
}

List<String> dropdownOptions(WidgetNode n) => (n.props['options']?.toString() ?? '')
    .split(',')
    .map((e) => e.trim())
    .where((e) => e.isNotEmpty)
    .toSet()
    .toList();
