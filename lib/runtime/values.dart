// Bloklar uchun qiymat semantikasi. Generatsiya qilingan `fs_runtime.dart`
// fayli ([fsRuntimeSource]) aynan shu funksiyalarni o'z ichiga oladi, shuning
// uchun preview va eksport qilingan ilova bir xil ishlaydi.
import 'dart:convert';
import 'dart:math' as math;

final _rnd = math.Random();

num fsNum(Object? v) {
  if (v is num) return v;
  if (v is bool) return v ? 1 : 0;
  if (v is String) return num.tryParse(v.trim()) ?? 0;
  if (v is List) return v.length;
  return 0;
}

String fsStr(Object? v) {
  if (v == null) return '';
  if (v is double) {
    if (v.isFinite && v == v.truncateToDouble()) return v.toInt().toString();
    return v.toString();
  }
  if (v is List) return '[${v.map(fsStr).join(', ')}]';
  return v.toString();
}

bool fsBool(Object? v) {
  if (v is bool) return v;
  if (v is num) return v != 0;
  if (v is String) return v.isNotEmpty && v != 'false' && v != '0';
  if (v is List) return v.isNotEmpty;
  return false;
}

List<dynamic> fsList(Object? v) {
  if (v is List) return v;
  if (v == null || v == '') return [];
  if (v is String && v.trimLeft().startsWith('[')) {
    try {
      final d = jsonDecode(v);
      if (d is List) return d;
    } catch (_) {}
  }
  return [v];
}

bool fsEq(Object? a, Object? b) {
  if (a is num && b is num) return a == b;
  final na = a is String ? num.tryParse(a.trim()) : (a is num ? a : null);
  final nb = b is String ? num.tryParse(b.trim()) : (b is num ? b : null);
  if (na != null && nb != null) return na == nb;
  return fsStr(a) == fsStr(b);
}

num fsLen(Object? v) => v is List ? v.length : fsStr(v).length;

num fsRandom(Object? a, Object? b) {
  var lo = fsNum(a).toInt();
  var hi = fsNum(b).toInt();
  if (lo > hi) {
    final t = lo;
    lo = hi;
    hi = t;
  }
  return lo + _rnd.nextInt(hi - lo + 1);
}

num fsMath(String fn, Object? v) {
  final x = fsNum(v);
  switch (fn) {
    case 'round':
      return x.round();
    case 'floor':
      return x.floor();
    case 'ceil':
      return x.ceil();
    case 'abs':
      return x.abs();
    case 'sqrt':
      return math.sqrt(x);
    case 'sin':
      return _clean(math.sin(x * math.pi / 180));
    case 'cos':
      return _clean(math.cos(x * math.pi / 180));
    case 'tan':
      return _clean(math.tan(x * math.pi / 180));
    case 'log10':
      return math.log(x) / math.ln10;
    case 'ln':
      return math.log(x);
  }
  return x;
}

/// sin(180°) kabi juda kichik xatoliklarni yaxlitlaydi.
num _clean(double v) {
  final r = (v * 1e10).roundToDouble() / 1e10;
  return r == r.truncateToDouble() ? r.toInt() : r;
}

/// 1 dan boshlanuvchi indeks. Chegaradan tashqarida bo'lsa bo'sh qator.
Object? fsListGet(List<dynamic> l, Object? index) {
  final i = fsNum(index).toInt() - 1;
  if (i < 0 || i >= l.length) return '';
  return l[i];
}

void fsListRemoveAt(List<dynamic> l, Object? index) {
  final i = fsNum(index).toInt() - 1;
  if (i >= 0 && i < l.length) l.removeAt(i);
}

bool fsContains(List<dynamic> l, Object? v) => l.any((e) => fsEq(e, v));
String fsTextFunc(String fn, Object? v) {
  final s = fsStr(v);
  switch (fn) {
    case 'upper':
      return s.toUpperCase();
    case 'lower':
      return s.toLowerCase();
    case 'trim':
      return s.trim();
    case 'reverse':
      return String.fromCharCodes(s.runes.toList().reversed);
    case 'capitalize':
      return s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);
  }
  return s;
}

List<dynamic> fsSplit(Object? text, Object? sep) {
  final s = fsStr(text);
  if (s.isEmpty) return <dynamic>[];
  final d = fsStr(sep);
  return d.isEmpty ? s.split('').cast<dynamic>().toList() : s.split(d).cast<dynamic>().toList();
}

String fsToFixed(Object? v, Object? places) => fsNum(v).toStringAsFixed(fsNum(places).toInt().clamp(0, 10));

/// [places] xonagacha yaxlitlaydi va son qaytaradi (3.50 emas, 3.5; butun bo'lsa butun).
num fsRoundTo(Object? v, Object? places) {
  final p = fsNum(places).toInt().clamp(0, 10);
  final f = math.pow(10, p);
  final r = (fsNum(v) * f).round() / f;
  return r == r.truncateToDouble() ? r.toInt() : r;
}

/// JSON dan qiymat olish. Yo'l: "data.items.0.name" (ro'yxat indeksi 0 dan; bo'sh — butun JSON).
/// Matn berilsa avval JSON sifatida o'qiladi. Topilmasa — bo'sh matn.
Object? fsJsonGet(Object? json, Object? path) {
  Object? cur = json;
  if (cur is String) {
    try {
      cur = jsonDecode(cur);
    } catch (_) {
      return '';
    }
  }
  final p = fsStr(path).trim();
  if (p.isEmpty) return cur ?? '';
  for (final k in p.split('.')) {
    if (cur is Map) {
      cur = cur[k];
    } else if (cur is List) {
      final i = int.tryParse(k);
      if (i == null || i < 0 || i >= cur.length) return '';
      cur = cur[i];
    } else {
      return '';
    }
  }
  return cur ?? '';
}

/// Qiymatni JSON matnga aylantiradi (ro'yxat, son, matn ...).
String fsJsonEncode(Object? v) {
  try {
    return jsonEncode(v);
  } catch (_) {
    return jsonEncode(fsStr(v));
  }
}

/// JSON obyektga kalit qo'yadi va yangi JSON matn qaytaradi ("{}" dan boshlang).
/// Qiymat JSON obyekt/ro'yxat matni bo'lsa — ichma-ich joylanadi.
/// Sorts a list of JSON objects (or plain values) by a field; numbers compare as numbers.
void fsListSortBy(List<dynamic> list, Object? key, bool desc) {
  final k = fsStr(key).trim();
  Object? field(Object? e) => k.isEmpty ? e : fsJsonGet(e, k);
  int cmp(Object? a, Object? b) {
    final x = field(a);
    final y = field(b);
    final nx = num.tryParse(fsStr(x));
    final ny = num.tryParse(fsStr(y));
    final r = nx != null && ny != null ? nx.compareTo(ny) : fsStr(x).toLowerCase().compareTo(fsStr(y).toLowerCase());
    return desc ? -r : r;
  }

  list.sort(cmp);
}

DateTime? _fsDate(Object? v) => DateTime.tryParse(fsStr(v).trim());

String _fsYmd(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// "2026-11-29" + days → "2026-12-04" (empty date = today).
String fsDateAdd(Object? date, Object? days) {
  final d = fsStr(date).trim().isEmpty ? DateTime.now() : _fsDate(date);
  if (d == null) return '';
  return _fsYmd(DateTime(d.year, d.month, d.day + fsNum(days).round()));
}

/// Whole days from a to b (b − a); an empty date means today.
num fsDateDiff(Object? a, Object? b) {
  final now = DateTime.now();
  final x = fsStr(a).trim().isEmpty ? now : _fsDate(a);
  final y = fsStr(b).trim().isEmpty ? now : _fsDate(b);
  if (x == null || y == null) return 0;
  return DateTime(y.year, y.month, y.day).difference(DateTime(x.year, x.month, x.day)).inDays;
}

const _fsMonths = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const _fsWeekdays = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/// Formats a date: "dd.MM.yyyy", "d MMM", "d MMM yyyy", "EEE, d MMM", "HH:mm", "yyyy-MM-dd".
String fsDateFormat(Object? date, Object? pattern) {
  final d = fsStr(date).trim().isEmpty ? DateTime.now() : _fsDate(date);
  if (d == null) return fsStr(date);
  String two(int v) => v.toString().padLeft(2, '0');
  return switch (fsStr(pattern)) {
    'dd.MM.yyyy' => '${two(d.day)}.${two(d.month)}.${d.year}',
    'd MMM' => '${d.day} ${_fsMonths[d.month - 1]}',
    'd MMM yyyy' => '${d.day} ${_fsMonths[d.month - 1]} ${d.year}',
    'EEE, d MMM' => '${_fsWeekdays[d.weekday - 1]}, ${d.day} ${_fsMonths[d.month - 1]}',
    'HH:mm' => '${two(d.hour)}:${two(d.minute)}',
    _ => _fsYmd(d),
  };
}

/// App translations: source text → {language: text}. The default language shows the source text.
final Map<String, Map<String, String>> fsL10n = {};
String fsDefaultLang = '';
String fsLang = '';

/// Called after the language changes (the app rebuilds).
void Function()? fsOnLangChanged;

/// A text in the current language ({var} templates are translated before they are filled).
String fsTr(String s) {
  if (fsLang.isEmpty || fsLang == fsDefaultLang) return s;
  final t = fsL10n[s]?[fsLang];
  return t == null || t.isEmpty ? s : t;
}

/// Fills {name} and {name.field} placeholders of a (translated) template.
String fsTpl(String template, Map<String, Object?> vars) =>
    template.replaceAllMapped(RegExp(r'\{([a-zA-Z][a-zA-Z0-9_]*(?:\.[A-Za-z0-9_.]+)?)\}'), (m) {
      final token = m[1]!;
      final dot = token.indexOf('.');
      if (dot > 0) {
        final base = token.substring(0, dot);
        if (!vars.containsKey(base)) return m[0]!;
        return fsStr(fsJsonGet(vars[base], token.substring(dot + 1)));
      }
      if (!vars.containsKey(token)) return m[0]!;
      final v = vars[token];
      return v is List ? '${v.length}' : fsStr(v);
    });

/// Filters a list by search query and/or category (empty or All/Hammasi/Barchasi skips).
List<dynamic> fsFilterList(List<dynamic> items, Object? query, Object? category) {
  final q = fsStr(query).trim().toLowerCase();
  final c = fsStr(category).trim().toLowerCase();
  final skipCat = c.isEmpty || c == 'all' || c == 'hammasi' || c == 'barchasi';
  if (q.isEmpty && skipCat) return items;
  return [
    for (final it in items)
      if ((q.isEmpty || fsStr(it).toLowerCase().contains(q)) && (skipCat || _fsCatMatch(it, c))) it,
  ];
}

bool _fsCatMatch(Object? it, String c) {
  final cat = fsStr(fsJsonGet(it, 'category')).trim().toLowerCase();
  if (cat.isNotEmpty) return cat == c;
  return fsStr(it).toLowerCase().contains(c);
}

void fsSetLang(Object? lang) {
  final l = fsStr(lang).trim();
  if (l.isEmpty || l == fsLang) return;
  fsLang = l;
  fsOnLangChanged?.call();
}

/// Text for the device store: lists and maps as JSON (load_data gives the list back), others as text.
String fsStoreText(Object? v) => v is List || v is Map ? jsonEncode(v) : fsStr(v);

/// A JSON object from form values (form_data block).
String fsJsonOf(Map<String, Object?> m) => jsonEncode(m);

/// Form field check: null when the value passes [rule], else the message.
/// Rules: none | required | email | phone | number | minlen.
String? fsValidate(String rule, String value, Object? minLen, String message) {
  final v = value.trim();
  String? fail(String def) => message.isNotEmpty ? message : def;
  switch (rule) {
    case 'required':
      return v.isEmpty ? fail("To'ldirish majburiy") : null;
    case 'email':
      return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]{2,}$').hasMatch(v) ? null : fail("Email noto'g'ri");
    case 'phone':
      final digits = v.replaceAll(RegExp(r'[\s()+-]'), '');
      return RegExp(r'^\d{9,15}$').hasMatch(digits) ? null : fail("Telefon raqami noto'g'ri");
    case 'number':
      return num.tryParse(v.replaceAll(',', '.')) == null ? fail('Raqam kiriting') : null;
    case 'minlen':
      final n = minLen is num ? minLen.toInt() : int.tryParse('$minLen') ?? 6;
      return v.length < n ? fail('Kamida $n ta belgi') : null;
    default:
      return null;
  }
}

/// Column-shaped JSON ({"time": [..], "temp": [..]}, e.g. open-meteo "hourly") → a list of
/// row objects as JSON text: [{"time": .., "temp": ..}, ..]. A list of objects is returned as is.
List<dynamic> fsJsonRows(Object? json, Object? path) {
  Object? cur = json;
  if (cur is String) {
    try {
      cur = jsonDecode(cur);
    } catch (_) {
      return [];
    }
  }
  for (final k in fsStr(path).split('.').where((e) => e.trim().isNotEmpty)) {
    if (cur is Map) {
      cur = cur[k.trim()];
    } else if (cur is List) {
      final i = int.tryParse(k.trim());
      cur = i != null && i >= 0 && i < cur.length ? cur[i] : null;
    } else {
      return [];
    }
  }
  if (cur is List) return [for (final e in cur) e is Map || e is List ? jsonEncode(e) : e];
  if (cur is! Map) return [];
  final cols = cur.entries.where((e) => e.value is List).toList();
  if (cols.isEmpty) return [jsonEncode(cur)];
  final n = cols.map((e) => (e.value as List).length).reduce((a, b) => a < b ? a : b);
  return [
    for (var i = 0; i < n; i++) jsonEncode({for (final c in cols) '${c.key}': (c.value as List)[i]}),
  ];
}

String fsJsonSet(Object? json, Object? key, Object? value) {
  Object? cur = json;
  if (cur is String) {
    try {
      cur = cur.trim().isEmpty ? <String, dynamic>{} : jsonDecode(cur);
    } catch (_) {
      cur = <String, dynamic>{};
    }
  }
  final m = cur is Map ? Map<String, dynamic>.from(cur) : <String, dynamic>{};
  Object? v = value;
  if (v is String) {
    final t = v.trim();
    if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
      try {
        v = jsonDecode(t);
      } catch (_) {}
    }
  }
  m[fsStr(key)] = v;
  return fsJsonEncode(m);
}

void fsListSet(List<dynamic> l, Object? index, Object? v) {
  final i = fsNum(index).toInt() - 1;
  if (i >= 0 && i < l.length) l[i] = v;
}

Object fsNow(String kind) {
  final t = DateTime.now();
  String two(int n) => n.toString().padLeft(2, '0');
  final time = '${two(t.hour)}:${two(t.minute)}';
  final date = '${two(t.day)}.${two(t.month)}.${t.year}';
  switch (kind) {
    case 'date':
      return date;
    case 'datetime':
      return '$date $time';
    case 'millis':
      return t.millisecondsSinceEpoch;
    case 'seconds':
      return '$time:${two(t.second)}';
  }
  return time;
}

num fsPow(Object? a, Object? b) {
  final r = math.pow(fsNum(a), fsNum(b));
  return r is double && r == r.truncateToDouble() && r.abs() < 1e15 ? r.toInt() : r;
}

num fsMinMax(String fn, Object? a, Object? b) =>
    fn == 'max' ? math.max(fsNum(a), fsNum(b)) : math.min(fsNum(a), fsNum(b));

bool fsCheck(Object? v, String what) {
  final x = fsNum(v);
  switch (what) {
    case 'even':
      return x == x.truncate() && x.toInt().isEven;
    case 'odd':
      return x == x.truncate() && x.toInt().isOdd;
    case 'positive':
      return x > 0;
    case 'negative':
      return x < 0;
    case 'whole':
      return x == x.truncate();
  }
  return false;
}

/// 1 dan boshlanuvchi o'rin, topilmasa 0.
num fsIndexOf(Object? text, Object? part) => fsStr(text).indexOf(fsStr(part)) + 1;

/// [from]..[to] (1 dan, ikkalasi ham kiradi).
String fsSubstring(Object? text, Object? from, Object? to) {
  final s = fsStr(text);
  final a = (fsNum(from).toInt() - 1).clamp(0, s.length);
  final b = fsNum(to).toInt().clamp(a, s.length);
  return s.substring(a, b);
}

void fsListInsert(List<dynamic> l, Object? index, Object? v) {
  final i = (fsNum(index).toInt() - 1).clamp(0, l.length);
  l.insert(i, v);
}

num fsListIndexOf(List<dynamic> l, Object? v) => l.indexWhere((e) => fsEq(e, v)) + 1;

void fsListSort(List<dynamic> l, bool desc) {
  int cmp(Object? a, Object? b) =>
      (a is num && b is num) ? a.compareTo(b) : fsStr(a).toLowerCase().compareTo(fsStr(b).toLowerCase());
  l.sort(desc ? (a, b) => cmp(b, a) : cmp);
}

void fsListReverse(List<dynamic> l) {
  final r = l.reversed.toList();
  l
    ..clear()
    ..addAll(r);
}

Object? fsListRandom(List<dynamic> l) => l.isEmpty ? '' : l[_rnd.nextInt(l.length)];

num fsListSum(List<dynamic> l) => l.fold<num>(0, (a, e) => a + fsNum(e));

num fsListMinMax(List<dynamic> l, String fn) {
  if (l.isEmpty) return 0;
  return l.map(fsNum).reduce((a, b) => fn == 'max' ? math.max(a, b) : math.min(a, b));
}

void fsListRemoveValue(List<dynamic> l, Object? v) {
  final i = l.indexWhere((e) => fsEq(e, v));
  if (i >= 0) l.removeAt(i);
}

Object? fsFirstLast(List<dynamic> l, String which) => l.isEmpty ? '' : (which == 'last' ? l.last : l.first);

String fsRgb(Object? r, Object? g, Object? b) {
  String h(Object? v) => fsNum(v).round().clamp(0, 255).toRadixString(16).padLeft(2, '0').toUpperCase();
  return '#${h(r)}${h(g)}${h(b)}';
}

String fsRepeat(Object? text, Object? n) => fsStr(text) * fsNum(n).toInt().clamp(0, 10000);

String fsCharAt(Object? text, Object? n) {
  final s = fsStr(text);
  final i = fsNum(n).toInt() - 1;
  return i >= 0 && i < s.length ? s[i] : '';
}

num fsConst(String c) => switch (c) {
  'pi' => math.pi,
  'e' => math.e,
  _ => _rnd.nextDouble(),
};

String fsDate(DateTime t) =>
    '${t.day.toString().padLeft(2, '0')}.${t.month.toString().padLeft(2, '0')}.${t.year}';

String fsTime(int hour, int minute) => '${hour.toString().padLeft(2, '0')}:${minute.toString().padLeft(2, '0')}';

/// Eksport qilinadigan ilova uchun manba matni.
const fsRuntimeSource = r'''
// FlutterSketch tomonidan generatsiya qilingan yordamchi funksiyalar.
// ignore_for_file: type=lint
import 'dart:convert';
import 'dart:math' as math;

final _rnd = math.Random();

num fsNum(Object? v) {
  if (v is num) return v;
  if (v is bool) return v ? 1 : 0;
  if (v is String) return num.tryParse(v.trim()) ?? 0;
  if (v is List) return v.length;
  return 0;
}

String fsStr(Object? v) {
  if (v == null) return '';
  if (v is double) {
    if (v.isFinite && v == v.truncateToDouble()) return v.toInt().toString();
    return v.toString();
  }
  if (v is List) return '[${v.map(fsStr).join(', ')}]';
  return v.toString();
}

bool fsBool(Object? v) {
  if (v is bool) return v;
  if (v is num) return v != 0;
  if (v is String) return v.isNotEmpty && v != 'false' && v != '0';
  if (v is List) return v.isNotEmpty;
  return false;
}

List<dynamic> fsList(Object? v) {
  if (v is List) return v;
  if (v == null || v == '') return [];
  if (v is String && v.trimLeft().startsWith('[')) {
    try {
      final d = jsonDecode(v);
      if (d is List) return d;
    } catch (_) {}
  }
  return [v];
}

bool fsEq(Object? a, Object? b) {
  if (a is num && b is num) return a == b;
  final na = a is String ? num.tryParse(a.trim()) : (a is num ? a : null);
  final nb = b is String ? num.tryParse(b.trim()) : (b is num ? b : null);
  if (na != null && nb != null) return na == nb;
  return fsStr(a) == fsStr(b);
}

num fsLen(Object? v) => v is List ? v.length : fsStr(v).length;

num fsRandom(Object? a, Object? b) {
  var lo = fsNum(a).toInt();
  var hi = fsNum(b).toInt();
  if (lo > hi) {
    final t = lo;
    lo = hi;
    hi = t;
  }
  return lo + _rnd.nextInt(hi - lo + 1);
}

num fsMath(String fn, Object? v) {
  final x = fsNum(v);
  switch (fn) {
    case 'round':
      return x.round();
    case 'floor':
      return x.floor();
    case 'ceil':
      return x.ceil();
    case 'abs':
      return x.abs();
    case 'sqrt':
      return math.sqrt(x);
    case 'sin':
      return _clean(math.sin(x * math.pi / 180));
    case 'cos':
      return _clean(math.cos(x * math.pi / 180));
    case 'tan':
      return _clean(math.tan(x * math.pi / 180));
    case 'log10':
      return math.log(x) / math.ln10;
    case 'ln':
      return math.log(x);
  }
  return x;
}

/// sin(180°) kabi juda kichik xatoliklarni yaxlitlaydi.
num _clean(double v) {
  final r = (v * 1e10).roundToDouble() / 1e10;
  return r == r.truncateToDouble() ? r.toInt() : r;
}

Object? fsListGet(List<dynamic> l, Object? index) {
  final i = fsNum(index).toInt() - 1;
  if (i < 0 || i >= l.length) return '';
  return l[i];
}

void fsListRemoveAt(List<dynamic> l, Object? index) {
  final i = fsNum(index).toInt() - 1;
  if (i >= 0 && i < l.length) l.removeAt(i);
}

bool fsContains(List<dynamic> l, Object? v) => l.any((e) => fsEq(e, v));
String fsTextFunc(String fn, Object? v) {
  final s = fsStr(v);
  switch (fn) {
    case 'upper':
      return s.toUpperCase();
    case 'lower':
      return s.toLowerCase();
    case 'trim':
      return s.trim();
    case 'reverse':
      return String.fromCharCodes(s.runes.toList().reversed);
    case 'capitalize':
      return s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);
  }
  return s;
}

List<dynamic> fsSplit(Object? text, Object? sep) {
  final s = fsStr(text);
  if (s.isEmpty) return <dynamic>[];
  final d = fsStr(sep);
  return d.isEmpty ? s.split('').cast<dynamic>().toList() : s.split(d).cast<dynamic>().toList();
}

String fsToFixed(Object? v, Object? places) => fsNum(v).toStringAsFixed(fsNum(places).toInt().clamp(0, 10));

/// [places] xonagacha yaxlitlaydi va son qaytaradi (3.50 emas, 3.5; butun bo'lsa butun).
num fsRoundTo(Object? v, Object? places) {
  final p = fsNum(places).toInt().clamp(0, 10);
  final f = math.pow(10, p);
  final r = (fsNum(v) * f).round() / f;
  return r == r.truncateToDouble() ? r.toInt() : r;
}

/// JSON dan qiymat olish. Yo'l: "data.items.0.name" (ro'yxat indeksi 0 dan; bo'sh — butun JSON).
/// Matn berilsa avval JSON sifatida o'qiladi. Topilmasa — bo'sh matn.
Object? fsJsonGet(Object? json, Object? path) {
  Object? cur = json;
  if (cur is String) {
    try {
      cur = jsonDecode(cur);
    } catch (_) {
      return '';
    }
  }
  final p = fsStr(path).trim();
  if (p.isEmpty) return cur ?? '';
  for (final k in p.split('.')) {
    if (cur is Map) {
      cur = cur[k];
    } else if (cur is List) {
      final i = int.tryParse(k);
      if (i == null || i < 0 || i >= cur.length) return '';
      cur = cur[i];
    } else {
      return '';
    }
  }
  return cur ?? '';
}

/// Qiymatni JSON matnga aylantiradi (ro'yxat, son, matn ...).
String fsJsonEncode(Object? v) {
  try {
    return jsonEncode(v);
  } catch (_) {
    return jsonEncode(fsStr(v));
  }
}

/// JSON obyektga kalit qo'yadi va yangi JSON matn qaytaradi ("{}" dan boshlang).
/// Qiymat JSON obyekt/ro'yxat matni bo'lsa — ichma-ich joylanadi.
/// Sorts a list of JSON objects (or plain values) by a field; numbers compare as numbers.
void fsListSortBy(List<dynamic> list, Object? key, bool desc) {
  final k = fsStr(key).trim();
  Object? field(Object? e) => k.isEmpty ? e : fsJsonGet(e, k);
  int cmp(Object? a, Object? b) {
    final x = field(a);
    final y = field(b);
    final nx = num.tryParse(fsStr(x));
    final ny = num.tryParse(fsStr(y));
    final r = nx != null && ny != null ? nx.compareTo(ny) : fsStr(x).toLowerCase().compareTo(fsStr(y).toLowerCase());
    return desc ? -r : r;
  }

  list.sort(cmp);
}

DateTime? _fsDate(Object? v) => DateTime.tryParse(fsStr(v).trim());

String _fsYmd(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// "2026-11-29" + days → "2026-12-04" (empty date = today).
String fsDateAdd(Object? date, Object? days) {
  final d = fsStr(date).trim().isEmpty ? DateTime.now() : _fsDate(date);
  if (d == null) return '';
  return _fsYmd(DateTime(d.year, d.month, d.day + fsNum(days).round()));
}

/// Whole days from a to b (b − a); an empty date means today.
num fsDateDiff(Object? a, Object? b) {
  final now = DateTime.now();
  final x = fsStr(a).trim().isEmpty ? now : _fsDate(a);
  final y = fsStr(b).trim().isEmpty ? now : _fsDate(b);
  if (x == null || y == null) return 0;
  return DateTime(y.year, y.month, y.day).difference(DateTime(x.year, x.month, x.day)).inDays;
}

const _fsMonths = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const _fsWeekdays = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/// Formats a date: "dd.MM.yyyy", "d MMM", "d MMM yyyy", "EEE, d MMM", "HH:mm", "yyyy-MM-dd".
String fsDateFormat(Object? date, Object? pattern) {
  final d = fsStr(date).trim().isEmpty ? DateTime.now() : _fsDate(date);
  if (d == null) return fsStr(date);
  String two(int v) => v.toString().padLeft(2, '0');
  return switch (fsStr(pattern)) {
    'dd.MM.yyyy' => '${two(d.day)}.${two(d.month)}.${d.year}',
    'd MMM' => '${d.day} ${_fsMonths[d.month - 1]}',
    'd MMM yyyy' => '${d.day} ${_fsMonths[d.month - 1]} ${d.year}',
    'EEE, d MMM' => '${_fsWeekdays[d.weekday - 1]}, ${d.day} ${_fsMonths[d.month - 1]}',
    'HH:mm' => '${two(d.hour)}:${two(d.minute)}',
    _ => _fsYmd(d),
  };
}

/// App translations: source text → {language: text}. The default language shows the source text.
final Map<String, Map<String, String>> fsL10n = {};
String fsDefaultLang = '';
String fsLang = '';

/// Called after the language changes (the app rebuilds).
void Function()? fsOnLangChanged;

/// A text in the current language ({var} templates are translated before they are filled).
String fsTr(String s) {
  if (fsLang.isEmpty || fsLang == fsDefaultLang) return s;
  final t = fsL10n[s]?[fsLang];
  return t == null || t.isEmpty ? s : t;
}

/// Fills {name} and {name.field} placeholders of a (translated) template.
String fsTpl(String template, Map<String, Object?> vars) =>
    template.replaceAllMapped(RegExp(r'\{([a-zA-Z][a-zA-Z0-9_]*(?:\.[A-Za-z0-9_.]+)?)\}'), (m) {
      final token = m[1]!;
      final dot = token.indexOf('.');
      if (dot > 0) {
        final base = token.substring(0, dot);
        if (!vars.containsKey(base)) return m[0]!;
        return fsStr(fsJsonGet(vars[base], token.substring(dot + 1)));
      }
      if (!vars.containsKey(token)) return m[0]!;
      final v = vars[token];
      return v is List ? '${v.length}' : fsStr(v);
    });

/// Filters a list by search query and/or category (empty or All/Hammasi/Barchasi skips).
List<dynamic> fsFilterList(List<dynamic> items, Object? query, Object? category) {
  final q = fsStr(query).trim().toLowerCase();
  final c = fsStr(category).trim().toLowerCase();
  final skipCat = c.isEmpty || c == 'all' || c == 'hammasi' || c == 'barchasi';
  if (q.isEmpty && skipCat) return items;
  return [
    for (final it in items)
      if ((q.isEmpty || fsStr(it).toLowerCase().contains(q)) && (skipCat || _fsCatMatch(it, c))) it,
  ];
}

bool _fsCatMatch(Object? it, String c) {
  final cat = fsStr(fsJsonGet(it, 'category')).trim().toLowerCase();
  if (cat.isNotEmpty) return cat == c;
  return fsStr(it).toLowerCase().contains(c);
}

void fsSetLang(Object? lang) {
  final l = fsStr(lang).trim();
  if (l.isEmpty || l == fsLang) return;
  fsLang = l;
  fsOnLangChanged?.call();
}

/// Text for the device store: lists and maps as JSON (load_data gives the list back), others as text.
String fsStoreText(Object? v) => v is List || v is Map ? jsonEncode(v) : fsStr(v);

/// A JSON object from form values (form_data block).
String fsJsonOf(Map<String, Object?> m) => jsonEncode(m);

/// Form field check: null when the value passes [rule], else the message.
/// Rules: none | required | email | phone | number | minlen.
String? fsValidate(String rule, String value, Object? minLen, String message) {
  final v = value.trim();
  String? fail(String def) => message.isNotEmpty ? message : def;
  switch (rule) {
    case 'required':
      return v.isEmpty ? fail("To'ldirish majburiy") : null;
    case 'email':
      return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]{2,}$').hasMatch(v) ? null : fail("Email noto'g'ri");
    case 'phone':
      final digits = v.replaceAll(RegExp(r'[\s()+-]'), '');
      return RegExp(r'^\d{9,15}$').hasMatch(digits) ? null : fail("Telefon raqami noto'g'ri");
    case 'number':
      return num.tryParse(v.replaceAll(',', '.')) == null ? fail('Raqam kiriting') : null;
    case 'minlen':
      final n = minLen is num ? minLen.toInt() : int.tryParse('$minLen') ?? 6;
      return v.length < n ? fail('Kamida $n ta belgi') : null;
    default:
      return null;
  }
}

/// Column-shaped JSON ({"time": [..], "temp": [..]}, e.g. open-meteo "hourly") → a list of
/// row objects as JSON text: [{"time": .., "temp": ..}, ..]. A list of objects is returned as is.
List<dynamic> fsJsonRows(Object? json, Object? path) {
  Object? cur = json;
  if (cur is String) {
    try {
      cur = jsonDecode(cur);
    } catch (_) {
      return [];
    }
  }
  for (final k in fsStr(path).split('.').where((e) => e.trim().isNotEmpty)) {
    if (cur is Map) {
      cur = cur[k.trim()];
    } else if (cur is List) {
      final i = int.tryParse(k.trim());
      cur = i != null && i >= 0 && i < cur.length ? cur[i] : null;
    } else {
      return [];
    }
  }
  if (cur is List) return [for (final e in cur) e is Map || e is List ? jsonEncode(e) : e];
  if (cur is! Map) return [];
  final cols = cur.entries.where((e) => e.value is List).toList();
  if (cols.isEmpty) return [jsonEncode(cur)];
  final n = cols.map((e) => (e.value as List).length).reduce((a, b) => a < b ? a : b);
  return [
    for (var i = 0; i < n; i++) jsonEncode({for (final c in cols) '${c.key}': (c.value as List)[i]}),
  ];
}

String fsJsonSet(Object? json, Object? key, Object? value) {
  Object? cur = json;
  if (cur is String) {
    try {
      cur = cur.trim().isEmpty ? <String, dynamic>{} : jsonDecode(cur);
    } catch (_) {
      cur = <String, dynamic>{};
    }
  }
  final m = cur is Map ? Map<String, dynamic>.from(cur) : <String, dynamic>{};
  Object? v = value;
  if (v is String) {
    final t = v.trim();
    if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
      try {
        v = jsonDecode(t);
      } catch (_) {}
    }
  }
  m[fsStr(key)] = v;
  return fsJsonEncode(m);
}

void fsListSet(List<dynamic> l, Object? index, Object? v) {
  final i = fsNum(index).toInt() - 1;
  if (i >= 0 && i < l.length) l[i] = v;
}

Object fsNow(String kind) {
  final t = DateTime.now();
  String two(int n) => n.toString().padLeft(2, '0');
  final time = '${two(t.hour)}:${two(t.minute)}';
  final date = '${two(t.day)}.${two(t.month)}.${t.year}';
  switch (kind) {
    case 'date':
      return date;
    case 'datetime':
      return '$date $time';
    case 'millis':
      return t.millisecondsSinceEpoch;
    case 'seconds':
      return '$time:${two(t.second)}';
  }
  return time;
}

num fsPow(Object? a, Object? b) {
  final r = math.pow(fsNum(a), fsNum(b));
  return r is double && r == r.truncateToDouble() && r.abs() < 1e15 ? r.toInt() : r;
}

num fsMinMax(String fn, Object? a, Object? b) => fn == 'max' ? math.max(fsNum(a), fsNum(b)) : math.min(fsNum(a), fsNum(b));

bool fsCheck(Object? v, String what) {
  final x = fsNum(v);
  switch (what) {
    case 'even':
      return x == x.truncate() && x.toInt().isEven;
    case 'odd':
      return x == x.truncate() && x.toInt().isOdd;
    case 'positive':
      return x > 0;
    case 'negative':
      return x < 0;
    case 'whole':
      return x == x.truncate();
  }
  return false;
}

/// 1 dan boshlanuvchi o'rin, topilmasa 0.
num fsIndexOf(Object? text, Object? part) => fsStr(text).indexOf(fsStr(part)) + 1;

/// [from]..[to] (1 dan, ikkalasi ham kiradi).
String fsSubstring(Object? text, Object? from, Object? to) {
  final s = fsStr(text);
  final a = (fsNum(from).toInt() - 1).clamp(0, s.length);
  final b = fsNum(to).toInt().clamp(a, s.length);
  return s.substring(a, b);
}

void fsListInsert(List<dynamic> l, Object? index, Object? v) {
  final i = (fsNum(index).toInt() - 1).clamp(0, l.length);
  l.insert(i, v);
}

num fsListIndexOf(List<dynamic> l, Object? v) => l.indexWhere((e) => fsEq(e, v)) + 1;

void fsListSort(List<dynamic> l, bool desc) {
  int cmp(Object? a, Object? b) =>
      (a is num && b is num) ? a.compareTo(b) : fsStr(a).toLowerCase().compareTo(fsStr(b).toLowerCase());
  l.sort(desc ? (a, b) => cmp(b, a) : cmp);
}

void fsListReverse(List<dynamic> l) {
  final r = l.reversed.toList();
  l
    ..clear()
    ..addAll(r);
}

Object? fsListRandom(List<dynamic> l) => l.isEmpty ? '' : l[_rnd.nextInt(l.length)];

num fsListSum(List<dynamic> l) => l.fold<num>(0, (a, e) => a + fsNum(e));

num fsListMinMax(List<dynamic> l, String fn) {
  if (l.isEmpty) return 0;
  return l.map(fsNum).reduce((a, b) => fn == 'max' ? math.max(a, b) : math.min(a, b));
}

void fsListRemoveValue(List<dynamic> l, Object? v) {
  final i = l.indexWhere((e) => fsEq(e, v));
  if (i >= 0) l.removeAt(i);
}

Object? fsFirstLast(List<dynamic> l, String which) => l.isEmpty ? '' : (which == 'last' ? l.last : l.first);

String fsRgb(Object? r, Object? g, Object? b) {
  String h(Object? v) => fsNum(v).round().clamp(0, 255).toRadixString(16).padLeft(2, '0').toUpperCase();
  return '#${h(r)}${h(g)}${h(b)}';
}

String fsRepeat(Object? text, Object? n) => fsStr(text) * fsNum(n).toInt().clamp(0, 10000);

String fsCharAt(Object? text, Object? n) {
  final s = fsStr(text);
  final i = fsNum(n).toInt() - 1;
  return i >= 0 && i < s.length ? s[i] : '';
}

num fsConst(String c) => switch (c) {
  'pi' => math.pi,
  'e' => math.e,
  _ => _rnd.nextDouble(),
};

String fsDate(DateTime t) =>
    '${t.day.toString().padLeft(2, '0')}.${t.month.toString().padLeft(2, '0')}.${t.year}';

String fsTime(int hour, int minute) => '${hour.toString().padLeft(2, '0')}:${minute.toString().padLeft(2, '0')}';''';

/// O'zgaruvchining boshlang'ich qiymati.
Object? initialValue(String type, String initial) {
  switch (type) {
    case 'number':
      return num.tryParse(initial.trim()) ?? 0;
    case 'bool':
      return initial.trim() == 'true';
    case 'list':
      final t = initial.trim();
      if (t.isEmpty) return <dynamic>[];
      // A JSON array ("[{...}, ...]"): objects stay JSON text, like json_set produces.
      if (t.startsWith('[') && t.endsWith(']')) {
        try {
          final items = jsonDecode(t);
          if (items is List) return [for (final e in items) e is Map || e is List ? jsonEncode(e) : e];
        } catch (_) {}
      }
      return t.split(',').map((e) {
        final s = e.trim();
        return num.tryParse(s) ?? s;
      }).toList();
    default:
      return initial;
  }
}

/// `{nom}` va `{nom.maydon}` shablonlarini o'zgaruvchi qiymatlari bilan almashtiradi.
String interpolate(String template, Object? Function(String name) lookup) {
  return template.replaceAllMapped(RegExp(r'\{([a-zA-Z][a-zA-Z0-9_]*(?:\.[A-Za-z0-9_.]+)?)\}'), (m) {
    final token = m[1]!;
    final dot = token.indexOf('.');
    if (dot > 0) {
      final v = lookup(token.substring(0, dot));
      if (v == _missing) return m[0]!;
      return fsStr(fsJsonGet(v, token.substring(dot + 1)));
    }
    final v = lookup(token);
    if (v is List) return '${v.length}';
    return v == _missing ? m[0]! : fsStr(v);
  });
}

const Object _missing = Object();
Object get missingVar => _missing;
