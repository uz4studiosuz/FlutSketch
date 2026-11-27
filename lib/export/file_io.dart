import 'dart:convert';
import 'dart:typed_data';

import 'package:archive/archive.dart';
import 'package:file_selector/file_selector.dart';

import '../codegen/dart_generator.dart';
import '../model/project.dart';
import 'save_file_io.dart' if (dart.library.js_interop) 'save_file_web.dart' as saver;

/// Fayl saqlash (web: yuklab olish, desktop: saqlash oynasi).
Future<bool> saveBytes(String name, Uint8List bytes, String mime) => saver.saveBytes(name, bytes, mime);

Uint8List buildZip(Project p) {
  final result = DartGenerator(p).generate();
  final archive = Archive();
  final root = p.dartPackage;
  for (final f in result.files) {
    archive.addFile(ArchiveFile.string('$root/${f.path}', f.content));
  }
  archive.addFile(
    ArchiveFile.string(
      '$root/${p.dartPackage}.flutsketch.json',
      const JsonEncoder.withIndent('  ').convert(p.toJson()),
    ),
  );
  return ZipEncoder().encodeBytes(archive);
}

Future<bool> exportZip(Project p) => saveBytes('${p.dartPackage}.zip', buildZip(p), 'application/zip');

Future<bool> exportProjectJson(Project p) => saveBytes(
  '${p.dartPackage}.flutsketch.json',
  Uint8List.fromList(utf8.encode(const JsonEncoder.withIndent('  ').convert(p.toJson()))),
  'application/json',
);

/// `.flutsketch.json` faylini ochish. Yangi id beriladi.
Future<Project?> importProjectJson() async {
  final file = await openFile(
    acceptedTypeGroups: const [
      XTypeGroup(label: 'FlutSketch loyiha', extensions: ['json'], mimeTypes: ['application/json']),
    ],
  );
  if (file == null) return null;
  final text = await file.readAsString();
  final json = jsonDecode(text);
  if (json is! Map<String, dynamic> || json['format'] != 'flutsketch') {
    throw const FormatException('Bu FlutSketch loyiha fayli emas');
  }
  final p = Project.fromJson(json);
  p.id = newId();
  return p;
}
