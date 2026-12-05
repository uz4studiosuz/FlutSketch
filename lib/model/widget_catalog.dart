// Sof Dart: bu fayl Flutter ga bog'liq emas (katalog eksporti uchun).
import 'icon_names.dart';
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
    this.group = '',
  });

  final String key;
  final String label;
  final PropType type;
  final dynamic def;
  final List<String> choices;
  final List<String> choiceLabels;

  /// Xususiyatlar panelidagi bo'lim: '' — umumiy, 'text' — matn uslubi.
  final String group;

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

/// Flutter `Alignment` nomlari (3×3 to'r).
const kAlignments = [
  'topLeft',
  'topCenter',
  'topRight',
  'centerLeft',
  'center',
  'centerRight',
  'bottomLeft',
  'bottomCenter',
  'bottomRight',
];
const _alignLabels = [
  'Yuqori-chap',
  'Yuqori',
  'Yuqori-o\'ng',
  'Chap',
  'Markaz',
  'O\'ng',
  'Past-chap',
  'Past',
  'Past-o\'ng',
];
const kWeights = ['w300', 'w400', 'w500', 'w600', 'w700', 'w900'];
const _weight = PropSpec(
  'weight',
  'Qalinlik',
  PropType.choice,
  def: 'w400',
  choices: kWeights,
  choiceLabels: ['Ingichka', 'Oddiy', 'O\'rta', 'Yarim qalin', 'Qalin', 'Juda qalin'],
  group: 'text',
);

/// Matn qalinligi; eski loyihalardagi `bold: true` ham hisobga olinadi.
String fontWeightOf(Map<String, dynamic> p) {
  final w = p['weight'];
  if (w is String && kWeights.contains(w) && (w != 'w400' || p['bold'] != true)) return w;
  return p['bold'] == true ? 'w700' : 'w400';
}

const _align9 = PropSpec(
  'alignment',
  'Joylashuv',
  PropType.choice,
  def: 'center',
  choices: kAlignments,
  choiceLabels: _alignLabels,
);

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
        choices: ['none', ...kAlignments],
        choiceLabels: ['Yo\'q', ..._alignLabels],
      ),
      PropSpec(
        'shape',
        'Shakl',
        PropType.choice,
        def: 'rect',
        choices: ['rect', 'circle'],
        choiceLabels: ['To\'rtburchak', 'Doira'],
      ),
      _visible,
    ],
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
      PropSpec('radius', 'Burchak radiusi', PropType.number),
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
    type: 'gesture',
    label: 'Bosish detektori (GestureDetector)',
    icon: 'touch_app',
    category: 'Joylashuv',
    namePrefix: 'gesture',
    maxChildren: 1,
    props: [
      PropSpec('ripple', 'Bosilganda effekt (InkWell)', PropType.boolean, def: false),
      PropSpec('radius', 'Effekt burchagi', PropType.number, def: 8),
      _visible,
    ],
    events: [
      EventSpec('tap', 'Bosilganda (onTap)'),
      EventSpec('doubleTap', 'Ikki marta bosilganda (onDoubleTap)'),
      EventSpec('longPress', 'Uzoq bosilganda (onLongPress)'),
    ],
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
      PropSpec('textStyle', 'Matn uslubi', PropType.text, def: '', group: 'text'),
      PropSpec('fontSize', 'Shrift o\'lchami', PropType.number, def: 16, group: 'text'),
      PropSpec('color', 'Rang', PropType.color, def: '', group: 'text'),
      _weight,
      PropSpec('italic', 'Kursiv', PropType.boolean, def: false, group: 'text'),
      PropSpec(
        'align',
        'Tekislash',
        PropType.choice,
        def: 'start',
        choices: ['start', 'center', 'end'],
        choiceLabels: ['Chap', 'Markaz', 'O\'ng'],
        group: 'text',
      ),
      PropSpec(
        'decoration',
        'Chiziq',
        PropType.choice,
        def: 'none',
        choices: ['none', 'underline', 'lineThrough'],
        choiceLabels: ['Yo\'q', 'Ostidan', 'Ustidan'],
        group: 'text',
      ),
      PropSpec('letterSpacing', 'Harflar oralig\'i', PropType.number, group: 'text'),
      PropSpec('lineHeight', 'Qator balandligi (×)', PropType.number, group: 'text'),
      PropSpec('maxLines', 'Maks. qatorlar', PropType.number, group: 'text'),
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
      PropSpec('icon', 'Ikonka', PropType.icon, def: ''),
      PropSpec('radius', 'Burchak radiusi', PropType.number),
      PropSpec('height', 'Balandlik', PropType.number),
      PropSpec('textColor', 'Matn rangi', PropType.color, def: '', group: 'text'),
      PropSpec('fontSize', 'Shrift o\'lchami', PropType.number, group: 'text'),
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
      PropSpec(
        'variant',
        'Ko\'rinish',
        PropType.choice,
        def: 'outlined',
        choices: ['outlined', 'filled', 'underline', 'search'],
        choiceLabels: ['Chegarali', 'To\'ldirilgan', 'Ost chiziq', 'Qidiruv (SearchBar)'],
      ),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 12),
      PropSpec('fillColor', 'Fon rangi', PropType.color, def: ''),
      PropSpec('prefixIcon', 'Old ikonka', PropType.icon, def: ''),
      PropSpec('lines', 'Qatorlar soni', PropType.number),
      PropSpec('maxLength', 'Maks. belgilar', PropType.number),
      PropSpec(
        'validate',
        'Tekshiruv',
        PropType.choice,
        def: 'none',
        choices: ['none', 'required', 'email', 'phone', 'number', 'minlen'],
        choiceLabels: ["Yo'q", 'Majburiy', 'Email', 'Telefon', 'Raqam', 'Min. uzunlik'],
      ),
      PropSpec('minLen', 'Min. uzunlik', PropType.number, def: 6),
      PropSpec('errorText', 'Xato matni', PropType.text, def: ''),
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
      PropSpec('value', 'Qiymat (0–100, bo\'sh — cheksiz)', PropType.number),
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
    maxChildren: 1,
    props: [
      PropSpec('source', 'Ma\'lumot (ro\'yxat o\'zgaruvchisi)', PropType.variable, def: ''),
      PropSpec('filterBy', 'Qidiruv maydoni', PropType.text, def: ''),
      PropSpec('categoryBy', 'Kategoriya filtri', PropType.text, def: ''),
      PropSpec('columns', 'Ustunlar (shablon bilan)', PropType.number, def: 1),
      PropSpec('gap', 'Oraliq (shablon bilan)', PropType.number, def: 8),
      PropSpec('showIcon', 'Ikonka ko\'rsatish', PropType.boolean, def: false),
      PropSpec('icon', 'Ikonka', PropType.icon, def: 'check'),
      PropSpec('dividers', 'Ajratuvchi chiziqlar', PropType.boolean, def: true),
      PropSpec('height', 'Balandlik (bo\'sh — hammasi)', PropType.number),
      _visible,
    ],
    events: [EventSpec('itemTap', 'Element bosilganda'), EventSpec('itemLongPress', 'Element uzoq bosilganda')],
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
  const WidgetSpec(
    type: 'stack',
    label: 'Ustma-ust (Stack)',
    icon: 'layers',
    category: 'Joylashuv',
    namePrefix: 'stack',
    maxChildren: -1,
    props: [_align9, _visible],
  ),
  const WidgetSpec(
    type: 'canvas',
    label: 'Erkin kanvas (Canvas)',
    icon: 'draw',
    category: 'Joylashuv',
    namePrefix: 'canvas',
    maxChildren: -1,
    props: [
      PropSpec('width', 'Kenglik', PropType.number, def: 320),
      PropSpec('height', 'Balandlik', PropType.number, def: 200),
      PropSpec('color', 'Fon rangi', PropType.color, def: ''),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 16),
      PropSpec('clip', 'Chetidan kesish', PropType.boolean, def: true),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'align',
    label: 'Tekislash (Align)',
    icon: 'format_align_center',
    category: 'Joylashuv',
    namePrefix: 'align',
    maxChildren: 1,
    props: [_align9, _visible],
  ),
  const WidgetSpec(
    type: 'hscroll',
    label: 'Gorizontal scroll',
    icon: 'swipe',
    category: 'Joylashuv',
    namePrefix: 'scroll',
    maxChildren: -1,
    props: [
      PropSpec('source', 'Ma\'lumot (CMS / API / ro\'yxat)', PropType.variable, def: ''),
      PropSpec('spacing', 'Oraliq', PropType.number, def: 12),
      PropSpec('padding', 'Ichki chekka', PropType.number, def: 0),
      PropSpec(
        'crossAxis',
        'Ko\'ndalang o\'q',
        PropType.choice,
        def: 'center',
        choices: ['start', 'center', 'end'],
        choiceLabels: ['Tepada', 'O\'rtada', 'Pastda'],
      ),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'grid',
    label: 'To\'r (Grid)',
    icon: 'grid_view',
    category: 'Joylashuv',
    namePrefix: 'grid',
    maxChildren: -1,
    props: [
      PropSpec('source', 'Ma\'lumot (CMS / API / ro\'yxat)', PropType.variable, def: ''),
      PropSpec('filterBy', 'Qidiruv maydoni', PropType.text, def: ''),
      PropSpec('categoryBy', 'Kategoriya filtri', PropType.text, def: ''),
      PropSpec('columns', 'Ustunlar soni', PropType.number, def: 2),
      PropSpec(
        'sizing',
        'Katak balandligi',
        PropType.choice,
        def: 'auto',
        choices: ['auto', 'aspect', 'fixed'],
        choiceLabels: ['Mazmunga qarab', 'Nisbat', 'Aniq'],
      ),
      PropSpec('spacing', 'Oraliq', PropType.number, def: 8),
      PropSpec('aspect', 'Nisbat (kenglik / balandlik)', PropType.number, def: 1),
      PropSpec('cellHeight', 'Aniq balandlik (px)', PropType.number),
      PropSpec('padding', 'Ichki chekka', PropType.number, def: 0),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'listtile',
    label: 'Ro\'yxat qatori (ListTile)',
    icon: 'view_list',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'tile',
    props: [
      PropSpec('text', 'Sarlavha  ({o\'zgaruvchi})', PropType.text, def: 'Sarlavha'),
      PropSpec('subtitle', 'Izoh', PropType.text, def: 'Qisqa izoh'),
      PropSpec('leading', 'Chap ikonka', PropType.icon, def: 'person'),
      PropSpec('trailing', 'O\'ng ikonka', PropType.icon, def: 'chevron_right'),
      PropSpec('color', 'Ikonka rangi', PropType.color, def: ''),
      _visible,
    ],
    events: [_tap],
  ),
  const WidgetSpec(
    type: 'iconbutton',
    label: 'Ikonka tugma',
    icon: 'touch_app',
    category: 'Asosiy',
    namePrefix: 'iconButton',
    props: [
      PropSpec('icon', 'Ikonka', PropType.icon, def: 'favorite'),
      PropSpec('text', 'Matn (ixtiyoriy)', PropType.text, def: ''),
      PropSpec(
        'style',
        'Uslub',
        PropType.choice,
        def: 'standard',
        choices: ['standard', 'filled', 'tonal', 'outlined'],
        choiceLabels: ['Oddiy', 'To\'ldirilgan', 'Yumshoq', 'Chegarali'],
      ),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      PropSpec('size', 'O\'lcham', PropType.number, def: 24),
      _visible,
    ],
    events: [EventSpec('pressed', 'Bosilganda')],
  ),
  const WidgetSpec(
    type: 'segmented',
    label: 'Segment tanlov',
    icon: 'view_week',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'segment',
    props: [
      PropSpec('options', 'Variantlar (vergul bilan)', PropType.text, def: 'Kun, Hafta, Oy'),
      PropSpec('value', 'Boshlang\'ich qiymat', PropType.text, def: ''),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
  const WidgetSpec(
    type: 'tabs',
    label: 'Yorliqlar (TabBar)',
    icon: 'tab',
    category: 'Joylashuv',
    namePrefix: 'tabs',
    maxChildren: -1,
    props: [
      PropSpec('options', 'Yorliqlar (vergul bilan; har biriga bitta bola)', PropType.text, def: 'Bosh, Profil, Sozlamalar'),
      PropSpec('value', 'Boshlang\'ich yorliq', PropType.text, def: ''),
      _visible,
    ],
    events: [EventSpec('changed', 'Yorliq almashganda')],
  ),
  const WidgetSpec(
    type: 'pageview',
    label: 'Karusel (PageView)',
    icon: 'view_carousel',
    category: 'Joylashuv',
    namePrefix: 'pager',
    maxChildren: -1,
    props: [
      PropSpec('height', 'Balandlik', PropType.number, def: 200),
      PropSpec('dots', 'Nuqtali ko\'rsatkich', PropType.boolean, def: true),
      _visible,
    ],
    events: [EventSpec('changed', 'Sahifa almashganda')],
  ),
  const WidgetSpec(
    type: 'expansion',
    label: 'Ochiluvchi blok',
    icon: 'expand_circle_down',
    category: 'Joylashuv',
    namePrefix: 'expansion',
    maxChildren: -1,
    props: [
      PropSpec('text', 'Sarlavha', PropType.text, def: 'Batafsil'),
      PropSpec('leading', 'Ikonka', PropType.icon, def: ''),
      PropSpec('expanded', 'Ochiq holda', PropType.boolean, def: false),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'badge',
    label: 'Belgi (Badge)',
    icon: 'notifications_active',
    category: 'Asosiy',
    namePrefix: 'badge',
    maxChildren: 1,
    props: [
      PropSpec('text', 'Belgi matni ({o\'zgaruvchi}; bo\'sh yoki 0 — yashirin)', PropType.text, def: '3'),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'chart',
    label: 'Grafik (Chart)',
    icon: 'bar_chart',
    category: 'Asosiy',
    namePrefix: 'chart',
    props: [
      PropSpec('source', 'Ma\'lumot (ro\'yxat o\'zgaruvchisi)', PropType.variable, def: ''),
      PropSpec('kind', 'Turi', PropType.choice, def: 'bar', choices: ['bar', 'line'], choiceLabels: ['Ustunli', 'Chiziqli']),
      PropSpec('valueKey', 'Qiymat maydoni (JSON; bo\'sh — element o\'zi)', PropType.text, def: ''),
      PropSpec('labelKey', 'Yorliq maydoni (JSON)', PropType.text, def: ''),
      PropSpec('height', 'Balandlik', PropType.number, def: 180),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'component',
    label: 'Komponent nusxasi',
    icon: 'widgets',
    category: 'Asosiy',
    namePrefix: 'instance',
    props: [
      PropSpec('ref', 'Komponent', PropType.text, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'code',
    label: 'Dart kod widgeti',
    icon: 'code',
    category: 'Asosiy',
    namePrefix: 'code',
    maxChildren: 1,
    props: [
      PropSpec('code', 'Dart kodi (widget ifodasi)', PropType.text, def: "const Text('Salom')"),
    ],
  ),
  const WidgetSpec(
    type: 'calendar',
    label: 'Kalendar (oy)',
    icon: 'calendar_month',
    category: 'Asosiy',
    namePrefix: 'calendar',
    props: [
      PropSpec('value', 'Tanlangan sana (yyyy-mm-dd)', PropType.text, def: ''),
      PropSpec('marked', 'Belgilangan kunlar (sanalar ro\'yxati)', PropType.variable, def: ''),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
    events: [EventSpec('changed', 'Kun tanlanganda')],
  ),
  const WidgetSpec(
    type: 'bubble',
    label: 'Chat pufakchasi',
    icon: 'chat_bubble',
    category: 'Asosiy',
    namePrefix: 'bubble',
    props: [
      PropSpec('text', 'Xabar', PropType.text, def: 'Salom! Qalaysiz?'),
      PropSpec('mine', 'Mening xabarim (o\'ngda)', PropType.boolean, def: false),
      PropSpec('time', 'Vaqt', PropType.text, def: ''),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'stepper',
    label: 'Qadamlar (Stepper)',
    icon: 'format_list_numbered',
    category: 'Joylashuv',
    namePrefix: 'stepper',
    maxChildren: -1,
    props: [
      PropSpec('options', 'Qadamlar (vergul bilan; har biriga bitta bola)', PropType.text, def: 'Ma\'lumot, Manzil, To\'lov'),
      PropSpec('value', 'Boshlang\'ich qadam (1 dan)', PropType.number, def: 1),
      PropSpec('continueLabel', 'Davom etish tugmasi', PropType.text, def: 'Davom'),
      PropSpec('finishLabel', 'Tugatish tugmasi', PropType.text, def: 'Tugatish'),
      PropSpec('cancelLabel', 'Orqaga tugmasi', PropType.text, def: 'Orqaga'),
      PropSpec('horizontal', 'Gorizontal', PropType.boolean, def: false),
      _visible,
    ],
    events: [EventSpec('changed', 'Qadam almashganda'), EventSpec('finished', 'Oxirgi qadamda "Davom"')],
  ),
  const WidgetSpec(
    type: 'dismissible',
    label: 'Surib o\'chirish (Dismissible)',
    icon: 'swipe_left',
    category: 'Joylashuv',
    namePrefix: 'swipe',
    maxChildren: 1,
    props: [
      PropSpec('color', 'Fon rangi (surilganda)', PropType.color, def: '#E53935'),
      PropSpec('icon', 'Ikonka', PropType.icon, def: 'delete_outline'),
      _visible,
    ],
    events: [EventSpec('dismissed', 'Surib o\'chirilganda')],
  ),
  const WidgetSpec(
    type: 'pinfield',
    label: 'PIN / OTP kod',
    icon: 'pin',
    category: 'Asosiy',
    namePrefix: 'pin',
    props: [
      PropSpec('length', 'Raqamlar soni', PropType.number, def: 4),
      PropSpec('obscure', 'Yashirin (•)', PropType.boolean, def: false),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda'), EventSpec('completed', 'To\'liq kiritilganda')],
  ),
  const WidgetSpec(
    type: 'ring',
    label: 'Foiz halqasi',
    icon: 'donut_large',
    category: 'Asosiy',
    namePrefix: 'ring',
    props: [
      PropSpec('value', 'Qiymat (0–100)', PropType.number, def: 72),
      PropSpec('size', 'O\'lcham', PropType.number, def: 120),
      PropSpec('thickness', 'Qalinlik', PropType.number, def: 12),
      PropSpec('label', 'Foizni ko\'rsatish', PropType.boolean, def: true),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'qr',
    label: 'QR kod',
    icon: 'qr_code_2',
    category: 'Media',
    namePrefix: 'qr',
    props: [
      PropSpec('data', 'Matn yoki havola', PropType.text, def: 'https://flutsketch.vercel.app'),
      PropSpec('size', 'O\'lcham', PropType.number, def: 180),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'lottie',
    label: 'Lottie animatsiya',
    icon: 'animation',
    category: 'Media',
    namePrefix: 'lottie',
    props: [
      PropSpec('url', 'Lottie JSON havolasi', PropType.text, def: 'https://raw.githubusercontent.com/xvrh/lottie-flutter/master/example/assets/Mobilo/A.json'),
      PropSpec('size', 'O\'lcham', PropType.number, def: 200),
      PropSpec('repeat', 'Takrorlash', PropType.boolean, def: true),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'map',
    label: 'Xarita (OpenStreetMap)',
    icon: 'map',
    category: 'Media',
    namePrefix: 'map',
    props: [
      PropSpec('lat', 'Kenglik (lat)', PropType.number, def: 41.3111),
      PropSpec('lng', 'Uzunlik (lng)', PropType.number, def: 69.2797),
      PropSpec('zoom', 'Masshtab', PropType.number, def: 13),
      PropSpec('height', 'Balandlik', PropType.number, def: 240),
      PropSpec('marker', 'Belgi (marker)', PropType.boolean, def: true),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 16),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'video',
    label: 'Video',
    icon: 'smart_display',
    category: 'Media',
    namePrefix: 'video',
    props: [
      PropSpec('url', 'Video havolasi (mp4)', PropType.text, def: 'https://flutter.github.io/assets-for-api-docs/assets/videos/butterfly.mp4'),
      PropSpec('height', 'Balandlik', PropType.number, def: 220),
      PropSpec('controls', 'Boshqaruv tugmalari', PropType.boolean, def: true),
      PropSpec('autoplay', 'Avtomatik boshlash (ovozsiz)', PropType.boolean, def: false),
      PropSpec('loop', 'Takrorlash', PropType.boolean, def: false),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 16),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'youtube',
    label: 'YouTube Player',
    icon: 'play_circle',
    category: 'Media',
    namePrefix: 'youtube',
    props: [
      PropSpec('url', 'YouTube havola yoki ID', PropType.text, def: 'https://www.youtube.com/watch?v=fq4N0hgOWzU'),
      PropSpec('height', 'Balandlik', PropType.number, def: 220),
      PropSpec('controls', 'Boshqaruv tugmalari', PropType.boolean, def: true),
      PropSpec('autoplay', 'Avtomatik boshlash', PropType.boolean, def: false),
      PropSpec('loop', 'Takrorlash', PropType.boolean, def: false),
      PropSpec('mute', 'Ovozsiz', PropType.boolean, def: false),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 14),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'webview',
    label: 'Veb sahifa (WebView)',
    icon: 'web',
    category: 'Media',
    namePrefix: 'web',
    props: [
      PropSpec('url', 'Sahifa havolasi', PropType.text, def: 'https://flutter.dev'),
      PropSpec('height', 'Balandlik', PropType.number, def: 400),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'richtext',
    label: 'Boy matn (RichText)',
    icon: 'format_color_text',
    category: 'Asosiy',
    namePrefix: 'rich',
    props: [
      PropSpec('text', 'Matn: **qalin**, _kursiv_, ~~chizilgan~~, {#E53935}rangli{/}', PropType.text,
          def: 'Bu **muhim** va {#E53935}qizil{/} so\'z'),
      PropSpec('fontSize', 'Shrift o\'lchami', PropType.number, def: 16),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      PropSpec('align', 'Tekislash', PropType.choice, def: 'start', choices: ['start', 'center', 'end'], choiceLabels: ['Chap', 'Markaz', 'O\'ng']),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'choicechips',
    label: 'Chip tanlov (ChoiceChip)',
    icon: 'label_outline',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'chips',
    props: [
      PropSpec('options', 'Variantlar (vergul bilan)', PropType.text, def: 'Hammasi, Yangi, Mashhur'),
      PropSpec('value', 'Boshlang\'ich qiymat', PropType.text, def: ''),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
  const WidgetSpec(
    type: 'datefield',
    label: 'Sana tanlash',
    icon: 'event',
    category: 'Asosiy',
    namePrefix: 'date',
    props: [
      PropSpec('label', 'Yorliq', PropType.text, def: 'Sana'),
      PropSpec('value', 'Boshlang\'ich sana (yyyy-mm-dd)', PropType.text, def: ''),
      _visible,
    ],
    events: [EventSpec('changed', 'Sana tanlanganda')],
  ),
  const WidgetSpec(
    type: 'skeleton',
    label: 'Skeleton (yuklanish)',
    icon: 'view_day',
    category: 'Asosiy',
    namePrefix: 'skeleton',
    props: [
      PropSpec('lines', 'Qatorlar soni', PropType.number, def: 3),
      PropSpec('height', 'Qator balandligi', PropType.number, def: 14),
      PropSpec('width', 'Kenglik (bo\'sh — to\'liq)', PropType.number),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 8),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'tooltip',
    label: 'Maslahat (Tooltip)',
    icon: 'info_outline',
    category: 'Joylashuv',
    namePrefix: 'tooltip',
    maxChildren: 1,
    props: [
      PropSpec('message', 'Maslahat matni', PropType.text, def: 'Maslahat'),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'table',
    label: 'Jadval (DataTable)',
    icon: 'table_chart',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'table',
    props: [
      PropSpec('source', 'Ma\'lumot (ro\'yxat o\'zgaruvchisi)', PropType.variable, def: ''),
      PropSpec('columns', 'Ustunlar: "Sarlavha:kalit" vergul bilan', PropType.text, def: 'Nomi:name, Narx:price'),
      PropSpec('striped', 'Yo\'l-yo\'l qatorlar', PropType.boolean, def: true),
      PropSpec('color', 'Sarlavha rangi', PropType.color, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'carousel',
    label: 'Karusel (CarouselView)',
    icon: 'view_carousel',
    category: 'Joylashuv',
    namePrefix: 'carousel',
    maxChildren: -1,
    props: [
      PropSpec('source', 'Ma\'lumot (CMS / API / ro\'yxat)', PropType.variable, def: ''),
      PropSpec('height', 'Balandlik', PropType.number, def: 200),
      PropSpec('itemWidth', 'Element kengligi', PropType.number, def: 280),
      PropSpec('radius', 'Burchak radiusi', PropType.number, def: 20),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'heatmap',
    label: 'Aktivlik xaritasi (Heatmap)',
    icon: 'grid_on',
    category: 'Asosiy',
    namePrefix: 'heatmap',
    props: [
      PropSpec('source', 'Ma\'lumot (ro\'yxat: har kun uchun 0–100 foiz)', PropType.variable, def: ''),
      PropSpec('valueKey', 'Foiz maydoni (JSON; bo\'sh — element o\'zi)', PropType.text, def: ''),
      PropSpec('labelKey', 'Sana/yorliq maydoni (JSON)', PropType.text, def: ''),
      PropSpec('cell', 'Katak o\'lchami', PropType.number, def: 12),
      PropSpec('gap', 'Oraliq', PropType.number, def: 3),
      PropSpec('legend', 'Shkala (0% … 100%)', PropType.boolean, def: true),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
  ),
  const WidgetSpec(
    type: 'rating',
    label: 'Reyting (yulduzcha)',
    icon: 'star',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'rating',
    props: [
      PropSpec('value', 'Qiymat', PropType.number, def: 3),
      PropSpec('max', 'Yulduzlar soni', PropType.number, def: 5),
      PropSpec('size', 'O\'lcham', PropType.number, def: 28),
      PropSpec('editable', 'Bosib o\'zgartirish', PropType.boolean, def: true),
      PropSpec('color', 'Rang', PropType.color, def: ''),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
  const WidgetSpec(
    type: 'radio',
    label: 'Radio tanlov',
    icon: 'radio_button_checked',
    category: 'Ro\'yxat va tanlov',
    namePrefix: 'radio',
    props: [
      PropSpec('options', 'Variantlar (vergul bilan)', PropType.text, def: 'Naqd, Karta, Click'),
      PropSpec('value', 'Boshlang\'ich qiymat', PropType.text, def: ''),
      _visible,
    ],
    events: [EventSpec('changed', 'O\'zgarganda')],
  ),
];

/// Grid katak rejimi: auto — kontentga qarab (sig'may qolmaydi), aspect — nisbat, fixed — aniq balandlik.
/// Eski loyihalarda `sizing` yo'q: cellHeight bo'lsa fixed, aks holda aspect.
String gridSizing(Map<String, dynamic> p) {
  final s = p['sizing'];
  if (s == 'auto' || s == 'aspect' || s == 'fixed') return s as String;
  return (numProp(p, 'cellHeight') ?? 0) > 0 ? 'fixed' : 'aspect';
}

/// Widgetlar orasida harakatlanish yo'nalishi gorizontal bo'lgan ota-onalar.
/// Children flow left to right: drop before/after by x (grids and wraps fill rows, so x decides too).
bool isHorizontalParent(String? type) => const {'row', 'hscroll', 'grid', 'wrap', 'carousel'}.contains(type);

/// The Flutter class a widget type stands for (shown on the designer's selection tag).
const kFlutterNames = <String, String>{
  'column': 'Column', 'row': 'Row', 'container': 'Container', 'card': 'Card', 'expanded': 'Expanded', 'gesture': 'GestureDetector', 'spacer': 'SizedBox',
  'divider': 'Divider', 'text': 'Text', 'button': 'Button', 'textfield': 'TextField', 'image': 'Image', 'icon': 'Icon',
  'switch': 'Switch', 'checkbox': 'Checkbox', 'progress': 'ProgressIndicator', 'center': 'Center', 'wrap': 'Wrap',
  'listview': 'ListView', 'dropdown': 'DropdownButton', 'chip': 'Chip', 'slider': 'Slider', 'avatar': 'CircleAvatar',
  'stack': 'Stack', 'canvas': 'Canvas', 'align': 'Align', 'hscroll': 'HorizontalScroll', 'grid': 'GridView',
  'listtile': 'ListTile', 'iconbutton': 'IconButton', 'segmented': 'SegmentedButton', 'tabs': 'TabBar', 'pageview': 'PageView',
  'expansion': 'ExpansionTile', 'badge': 'Badge', 'chart': 'Chart', 'component': 'Component', 'calendar': 'Calendar',
  'bubble': 'ChatBubble', 'stepper': 'Stepper', 'dismissible': 'Dismissible', 'pinfield': 'PinField', 'ring': 'ProgressRing',
  'qr': 'QrCode', 'lottie': 'Lottie', 'map': 'Map', 'video': 'VideoPlayer', 'webview': 'WebView', 'youtube': 'YouTube',
  'richtext': 'RichText', 'choicechips': 'ChoiceChips', 'datefield': 'DatePicker', 'skeleton': 'Skeleton', 'tooltip': 'Tooltip',
  'table': 'DataTable', 'carousel': 'CarouselView', 'heatmap': 'Heatmap', 'rating': 'Rating', 'radio': 'Radio',
};

/// Responsive overrides: props["@tablet"] applies from 600 px wide, props["@desktop"] from 1024 px (after tablet).
const kBreakpoints = <String, double>{'@tablet': 600, '@desktop': 1024};

bool hasResponsive(WidgetNode n) => n.props['@tablet'] is Map || n.props['@desktop'] is Map;

/// The props a widget has at [width]: the phone (base) props with the breakpoint overrides on top.
Map<String, dynamic> responsiveProps(Map<String, dynamic> props, double width) {
  final out = Map<String, dynamic>.of(props)
    ..remove('@tablet')
    ..remove('@desktop');
  for (final e in kBreakpoints.entries) {
    final o = props[e.key];
    if (width >= e.value && o is Map) out.addAll(Map<String, dynamic>.from(o));
  }
  return out;
}

/// The same node with the props it has at [width] (children shared).
WidgetNode atWidth(WidgetNode n, double width) =>
    WidgetNode(id: n.id, type: n.type, name: n.name, props: responsiveProps(n.props, width), children: n.children);

/// Children laid out in rows and columns (grid, wrap): the nearest cell decides the drop position.
bool isGridParent(String? type) => type == 'grid' || type == 'wrap';

// ------------------------------------------------------------------ uslub

/// Figma uslubidagi umumiy bezak kalitlari (har qanday widget uchun; `st` bilan boshlanadi).
const kStyleKeys = [
  'stPadT', 'stPadR', 'stPadB', 'stPadL', //
  'stMarT', 'stMarR', 'stMarB', 'stMarL',
  'stBg', 'stBg2', 'stGrad',
  'stRadTL', 'stRadTR', 'stRadBR', 'stRadBL',
  'stBorderW', 'stBorderC', 'stShadow', 'stOpacity',
  'stWMode', 'stW', 'stHMode', 'stH', 'stAlign',
  'stAnim', 'stAnimMs', 'stAnimDelay',
  'stX', 'stY', 'stRot', 'stBlur',
];

/// Uslub qo'llanmaydigan widgetlar (Flex bolasi yoki bo'shliq).
bool styleable(String type) => type != 'expanded' && type != 'spacer';

/// Soya darajalari: (xiralik, pastga siljish, shaffoflik ARGB).
const kShadows = <String, (double, double, int)>{
  'sm': (4, 1, 0x1F000000),
  'md': (12, 4, 0x29000000),
  'lg': (24, 10, 0x38000000),
};

const kDefaultBorderColor = 0xFFBDBDBD;

/// Gradient yo'nalishi -> (boshi, oxiri) Alignment nomlari.
(String, String) gradientEnds(String dir) => switch (dir) {
  'horizontal' => ('centerLeft', 'centerRight'),
  'diagonal' => ('topLeft', 'bottomRight'),
  _ => ('topCenter', 'bottomCenter'),
};

/// Widgetning umumiy bezagi (renderer va kod generatori bir xil o'qiydi).
class FsStyle {
  FsStyle._(this.p);
  final Map<String, dynamic> p;

  static FsStyle? of(WidgetNode n) {
    if (!styleable(n.type) || !kStyleKeys.any(n.props.containsKey)) return null;
    final s = FsStyle._(n.props);
    return s.isEmpty ? null : s;
  }

  double _n(String k) => (numProp(p, k) ?? 0).clamp(0, 100000).toDouble();

  double get padT => _n('stPadT');
  double get padR => _n('stPadR');
  double get padB => _n('stPadB');
  double get padL => _n('stPadL');
  double get marT => _n('stMarT');
  double get marR => _n('stMarR');
  double get marB => _n('stMarB');
  double get marL => _n('stMarL');
  double get radTL => _n('stRadTL');
  double get radTR => _n('stRadTR');
  double get radBR => _n('stRadBR');
  double get radBL => _n('stRadBL');
  double get borderW => _n('stBorderW');

  int? get bg => parseHexArgb(p['stBg']);
  int? get bg2 => bg == null ? null : parseHexArgb(p['stBg2']);
  int get borderColor => parseHexArgb(p['stBorderC']) ?? kDefaultBorderColor;

  /// vertical | horizontal | diagonal
  String get gradient => switch (p['stGrad']) {
    'horizontal' => 'horizontal',
    'diagonal' => 'diagonal',
    _ => 'vertical',
  };

  (double, double, int)? get shadow => kShadows[p['stShadow']];
  /// Paydo bo'lish animatsiyasi (bo'sh — yo'q).
  String get anim => const ['fade', 'slideUp', 'slideLeft', 'scale', 'bounce'].contains(p['stAnim']) ? p['stAnim'] as String : '';
  int get animMs => (numProp(p, 'stAnimMs') ?? 450).toInt().clamp(50, 5000);
  int get animDelay => (numProp(p, 'stAnimDelay') ?? 0).toInt().clamp(0, 10000);

  double get opacity => (numProp(p, 'stOpacity') ?? 100).clamp(0, 100).toDouble();

  /// Background blur (frosted glass) sigma, 0 — none.
  double get blur => (numProp(p, 'stBlur') ?? 0).clamp(0, 60).toDouble();

  /// Position inside a free canvas (px) and rotation (degrees).
  double get x => (numProp(p, 'stX') ?? 0).toDouble();
  double get y => (numProp(p, 'stY') ?? 0).toDouble();
  double get rot => (numProp(p, 'stRot') ?? 0).toDouble();

  /// auto | fixed | fill
  String get widthMode => p['stWMode'] == 'fill' ? 'fill' : (p['stWMode'] == 'fixed' ? 'fixed' : 'auto');
  double? get width => widthMode == 'fixed' ? numProp(p, 'stW') : null;
  double? get height => p['stHMode'] == 'fixed' ? numProp(p, 'stH') : null;
  bool get fillH => p['stHMode'] == 'fill';
  bool get fill => widthMode == 'fill';
  String? get align => kAlignments.contains(p['stAlign']) ? p['stAlign'] as String : null;

  bool get hasPadding => padT + padR + padB + padL > 0;
  bool get hasMargin => marT + marR + marB + marL > 0;
  bool get hasRadius => radTL + radTR + radBR + radBL > 0;
  bool get uniformRadius => radTL == radTR && radTR == radBR && radBR == radBL;
  bool get hasDecoration => bg != null || borderW > 0 || shadow != null || hasRadius;
  bool get needsContainer =>
      hasPadding || hasMargin || hasDecoration || width != null || height != null || align != null;
  bool get isEmpty => !needsContainer && opacity >= 100 && !fill && !fillH && anim.isEmpty && blur == 0;
}

final Map<String, WidgetSpec> _byType = {for (final s in widgetCatalog) s.type: s};

WidgetSpec specOf(String type) => _byType[type] ?? widgetCatalog.first;

/// Every icon the studio accepts (Flutter `Icons.<name>`).
final Set<String> kIconSet = {...kAllIconNames};

/// Popular icons shown first in pickers.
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
  'chevron_right',
  'more_vert',
  'favorite_border',
  'star_border',
  'bookmark',
  'cloud',
  'download',
  'upload',
  'visibility',
  'visibility_off',
  'login',
  'logout',
  'dashboard',
  'list',
  'grid_view',
  'shopping_bag',
  'payment',
  'directions_car',
  'restaurant',
  'local_cafe',
  'sports_soccer',
  'pets',
  'wb_sunny',
  'nightlight',
  'help',
  'check_circle',
  'cancel',
  'attach_file',
  'mic',
  'videocam',
  'qr_code',
  'filter_list',
  'sort',
  'account_circle',
  'group',
  'emoji_events',
  'bolt',
  'lightbulb',
  'timer',
  'alarm',
  'event',
  'call',
  'message',
  'thumb_down',
];

/// `#RRGGBB` yoki `#AARRGGBB` -> ARGB int. Bo'sh/noto'g'ri bo'lsa null.
int? parseHexArgb(dynamic v) {
  // "@name" — a color token (color style) of the project.
  if (v is String && v.startsWith('@')) v = kColorTokens[v.substring(1)];
  if (v is! String || v.isEmpty) return null;
  var s = v.replaceAll('#', '').trim();
  if (s.length == 6) s = 'FF$s';
  if (s.length != 8) return null;
  return int.tryParse(s, radix: 16);
}

/// A button's icon size for its text size (null — the theme default): the icon scales with the text.
double? buttonIconSize(double? fontSize) => fontSize == null ? null : (fontSize * 1.25).roundToDouble().clamp(12, 48);

double? numProp(Map<String, dynamic> p, String k) {
  final v = p[k];
  if (v is num) return v.toDouble();
  // "@name" — a number variable (spacing, radius …) of the project.
  if (v is String && v.startsWith('@')) return kNumberTokens[v.substring(1)];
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
    case 'segmented':
      final v = n.props['value']?.toString() ?? '';
      final opts = dropdownOptions(n);
      return opts.contains(v) ? v : (opts.isEmpty ? null : opts.first);
    case 'progress':
      return numProp(n.props, 'value')?.clamp(0, 100).toDouble();
    case 'tabs':
    case 'radio':
      final v = n.props['value']?.toString() ?? '';
      final opts = dropdownOptions(n);
      return opts.contains(v) ? v : (opts.isEmpty || n.type == 'radio' ? null : opts.first);
    case 'pageview':
      return 1;
    case 'stepper':
      final steps = dropdownOptions(n).length;
      return (numProp(n.props, 'value') ?? 1).toInt().clamp(1, steps < 1 ? 1 : steps);
    case 'ring':
      return (numProp(n.props, 'value') ?? 0).clamp(0, 100);
    case 'pinfield':
      return '';
    case 'choicechips':
      final v = n.props['value']?.toString() ?? '';
      return dropdownOptions(n).contains(v) ? v : null;
    case 'datefield':
    case 'calendar':
      final v = n.props['value']?.toString().trim() ?? '';
      return DateTime.tryParse(v) == null ? null : v;
    case 'rating':
      final max = (numProp(n.props, 'max') ?? 5).clamp(1, 10);
      return (numProp(n.props, 'value') ?? 0).clamp(0, max);
  }
  return null;
}

/// Qiymatli widgetlar (getValue/setValue bloklari).
const kValueWidgets = ['slider', 'dropdown', 'segmented', 'progress', 'tabs', 'radio', 'pageview', 'rating', 'choicechips', 'datefield', 'stepper', 'ring', 'pinfield', 'calendar'];

/// Qiymati matn (variantlardan biri) bo'lgan widgetlar.
const kChoiceWidgets = ['dropdown', 'segmented', 'tabs', 'radio', 'choicechips'];

/// Faol/nofaol qilinadigan widgetlar (setEnabled bloki).
const kEnableWidgets = ['button', 'iconbutton', 'textfield', 'switch', 'checkbox', 'slider'];

List<String> dropdownOptions(WidgetNode n) => (n.props['options']?.toString() ?? '')
    .split(',')
    .map((e) => e.trim())
    .where((e) => e.isNotEmpty)
    .toSet()
    .toList();

/// Tanlash mumkin bo'lgan Google Fonts shriftlari.
const kFonts = [
  'Inter', 'Roboto', 'Poppins', 'Montserrat', 'Nunito', 'Lato', 'Open Sans', 'Raleway', //
  'Ubuntu', 'Rubik', 'Manrope', 'Playfair Display', 'Merriweather', 'Source Code Pro', 'Comfortaa', 'Lobster',
];

/// Ro'yxat shablonidagi `{item}`, `{item.title}`, `{index}` belgilari.
final RegExp kItemToken = RegExp(r'\{(item(?:\.[A-Za-z0-9_.]+)?|index)\}');

/// Component parameters: the component screen's text / number / bool variables.
List<VariableDef> componentParams(ScreenModel c) =>
    c.variables.where((v) => v.type == 'text' || v.type == 'number' || v.type == 'bool').toList();

/// An instance's value for a parameter (prop `p_<name>`), or null — the component's default.
String? instanceParam(WidgetNode n, String name) {
  final v = n.props['p_$name'];
  return v == null || '$v'.isEmpty ? null : '$v';
}

/// The component screen an instance shows: its chosen variant, else the base component.
String instanceTarget(WidgetNode n) {
  final v = n.props['variant']?.toString() ?? '';
  return v.isNotEmpty ? v : n.props['ref']?.toString() ?? '';
}

/// Responsive rule: the size classes a widget is hidden on ("mobile", "tablet", "desktop").
/// Breakpoints: mobile < 600, tablet < 1024, desktop >= 1024 logical pixels.
Set<String> hiddenOn(WidgetNode n) =>
    (n.props['stHideOn']?.toString() ?? '').split(',').map((e) => e.trim()).where((e) => e.isNotEmpty).toSet();

String sizeClassOf(double width) => width < 600 ? 'mobile' : (width < 1024 ? 'tablet' : 'desktop');
