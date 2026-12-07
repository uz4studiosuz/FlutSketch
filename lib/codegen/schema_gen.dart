import '../model/project.dart';

/// lib/data_types.dart: the project's data schema as plain Dart — an enum for every enum and a
/// class with fromJson / toJson / copyWith for every data type.
String dataTypesSource(Project p) {
  final types = {for (final t in p.dataTypes) '${t['name']}'};
  final enums = {for (final e in p.enums) '${e['name']}': [for (final v in (e['values'] as List? ?? const [])) '$v']};
  final sb = StringBuffer()
    ..writeln('// Data types and enums from the FlutterSketch data schema.')
    ..writeln('// ignore_for_file: prefer_const_constructors, use_null_aware_elements')
    ..writeln()
    ..writeln("import 'package:flutter/material.dart';")
    ..writeln();

  for (final e in p.enums) {
    final values = enums['${e['name']}']!.where(_ident).toList();
    if (!_ident('${e['name']}') || values.isEmpty) continue;
    sb.writeln('enum ${e['name']} { ${values.join(', ')} }');
    sb.writeln();
  }

  for (final t in p.dataTypes) {
    final name = '${t['name']}';
    if (!_ident(name)) continue;
    final fields = [
      for (final f in (t['fields'] as List? ?? const []))
        if (f is Map && _ident('${f['name']}')) _Field('${f['name']}', '${f['type'] ?? 'String'}', f['list'] == true, f['nullable'] == true, types, enums),
    ];
    sb.writeln('class $name {');
    if (fields.isEmpty) {
      sb.writeln('  const $name();');
    } else {
      sb.writeln('  const $name({');
      for (final f in fields) {
        sb.writeln(f.optional ? '    this.${f.name},' : '    this.${f.name} = ${f.defaultValue},');
      }
      sb.writeln('  });');
    }
    sb.writeln();
    for (final f in fields) {
      sb.writeln('  final ${f.dartType} ${f.name};');
    }
    if (fields.isNotEmpty) sb.writeln();
    // fromJson
    sb.writeln('  factory $name.fromJson(Map<String, dynamic> json) => $name(');
    for (final f in fields) {
      sb.writeln("    ${f.name}: ${f.decode("json['${f.name}']")},");
    }
    sb.writeln('  );');
    sb.writeln();
    // toJson
    sb.writeln('  Map<String, dynamic> toJson() => {');
    for (final f in fields) {
      sb.writeln(f.optional ? "    if (${f.name} != null) '${f.name}': ${f.encode('${f.name}!')}," : "    '${f.name}': ${f.encode(f.name)},");
    }
    sb.writeln('  };');
    sb.writeln();
    // copyWith
    if (fields.isEmpty) {
      sb.writeln('  $name copyWith() => const $name();');
    } else {
      sb.writeln('  $name copyWith({${fields.map((f) => '${f.baseType}? ${f.name}').join(', ')}}) => $name(');
      for (final f in fields) {
        sb.writeln('    ${f.name}: ${f.name} ?? this.${f.name},');
      }
      sb.writeln('  );');
    }
    sb.writeln('}');
    sb.writeln();
  }
  return sb.toString();
}

bool _ident(String s) => RegExp(r'^[A-Za-z_][A-Za-z0-9_]*$').hasMatch(s);

class _Field {
  _Field(this.name, this.type, this.list, bool nullable, this.types, this.enums)
    : optional = !list && (nullable || type == 'DateTime' || type == 'Color' || types.contains(type));

  final String name;
  final String type;
  final bool list;
  final bool optional;
  final Set<String> types;
  final Map<String, List<String>> enums;

  bool get isEnum => enums.containsKey(type) && enums[type]!.isNotEmpty;
  bool get isType => types.contains(type);

  String get scalar => switch (type) {
    'String' || 'ImagePath' => 'String',
    'int' => 'int',
    'double' => 'double',
    'bool' => 'bool',
    'DateTime' => 'DateTime',
    'Color' => 'Color',
    'JSON' => 'Map<String, dynamic>',
    _ => isType || isEnum ? type : 'String',
  };

  /// The type without `?` (for copyWith).
  String get baseType => list ? 'List<$scalar>' : scalar;
  String get dartType => optional ? '$baseType?' : baseType;

  String get defaultValue {
    if (list) return 'const []';
    if (isEnum) return '$type.${enums[type]!.first}';
    return switch (scalar) {
      'String' => "''",
      'int' => '0',
      'double' => '0',
      'bool' => 'false',
      'Map<String, dynamic>' => 'const {}',
      _ => 'null',
    };
  }

  /// One JSON value [v] (dynamic) → the scalar type, or null when it does not fit.
  String _one(String v) {
    // A loop variable is promoted by `is`; a map lookup needs the cast.
    final local = v == 'e';
    if (isType) return '$v is Map ? $type.fromJson(Map<String, dynamic>.from(${local ? v : '$v as Map'})) : null';
    if (isEnum) return '$type.values.asNameMap()[$v]';
    return switch (scalar) {
      'String' => '$v?.toString()',
      'int' => '($v as num?)?.toInt()',
      'double' => '($v as num?)?.toDouble()',
      'bool' => '$v as bool?',
      'DateTime' => 'DateTime.tryParse($v?.toString() ?? \'\')',
      'Color' => '$v is int ? Color(${local ? v : '$v as int'}) : null',
      'Map<String, dynamic>' => '$v is Map ? Map<String, dynamic>.from(${local ? v : '$v as Map'}) : null',
      _ => '$v?.toString()',
    };
  }

  String decode(String v) {
    if (list) return "[for (final e in ($v as List? ?? const [])) ?${_paren(_one('e'))}]";
    if (optional) return _one(v);
    return '${_paren(_one(v))} ?? $defaultValue';
  }

  String _paren(String s) => s.contains(' ') ? '($s)' : s;

  String _encOne(String v) {
    if (isType) return '$v.toJson()';
    if (isEnum) return '$v.name';
    return switch (scalar) {
      'DateTime' => '$v.toIso8601String()',
      'Color' => '$v.toARGB32()',
      _ => v,
    };
  }

  String encode(String v) {
    if (list) {
      final one = _encOne('e');
      return one == 'e' ? v : '[for (final e in $v) $one]';
    }
    return _encOne(v);
  }
}
