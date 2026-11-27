// Bloklar uchun qiymat semantikasi. Generatsiya qilingan `fs_runtime.dart`
// fayli ([fsRuntimeSource]) aynan shu funksiyalarni o'z ichiga oladi, shuning
// uchun preview va eksport qilingan ilova bir xil ishlaydi.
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
  }
  return x;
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

/// Eksport qilinadigan ilova uchun manba matni.
const fsRuntimeSource = r'''
// FlutSketch tomonidan generatsiya qilingan yordamchi funksiyalar.
// ignore_for_file: type=lint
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
  }
  return x;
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
''';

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
      return t.split(',').map((e) {
        final s = e.trim();
        return num.tryParse(s) ?? s;
      }).toList();
    default:
      return initial;
  }
}

/// `{nom}` shablonlarini o'zgaruvchi qiymatlari bilan almashtiradi.
String interpolate(String template, Object? Function(String name) lookup) {
  return template.replaceAllMapped(RegExp(r'\{([a-zA-Z][a-zA-Z0-9_]*)\}'), (m) {
    final v = lookup(m[1]!);
    return v == _missing ? m[0]! : fsStr(v);
  });
}

const Object _missing = Object();
Object get missingVar => _missing;
