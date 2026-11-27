// .flutsketch.json loyihadan Flutter loyihasini generatsiya qiladi.
//
//   dart run tool/gen_from_json.dart loyiha.flutsketch.json chiqish_papkasi
//
// Keyin: cd chiqish_papkasi && flutter pub get && flutter analyze
import 'dart:convert';
import 'dart:io';

import 'package:flutsketch/codegen/dart_generator.dart';
import 'package:flutsketch/model/project.dart';

void main(List<String> args) {
  if (args.length < 2) {
    stderr.writeln('Foydalanish: dart run tool/gen_from_json.dart <loyiha.json> <papka>');
    exit(64);
  }
  final project = Project.fromJson(jsonDecode(File(args[0]).readAsStringSync()) as Map<String, dynamic>);
  final result = DartGenerator(project).generate();
  for (final f in result.files) {
    final file = File('${args[1]}/${f.path}')..parent.createSync(recursive: true);
    file.writeAsStringSync(f.content);
  }
  stdout.writeln('${result.files.length} ta fayl yozildi: ${args[1]}');
  for (final w in result.warnings) {
    stdout.writeln('Ogohlantirish: $w');
  }
}
