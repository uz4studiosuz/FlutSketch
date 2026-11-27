import 'dart:io';
import 'dart:typed_data';

import 'package:file_selector/file_selector.dart';

Future<bool> saveBytes(String name, Uint8List bytes, String mime) async {
  final ext = name.contains('.') ? name.split('.').last : '';
  final loc = await getSaveLocation(
    suggestedName: name,
    acceptedTypeGroups: [
      XTypeGroup(label: ext.toUpperCase(), extensions: [if (ext.isNotEmpty) ext]),
    ],
  );
  if (loc == null) return false;
  await File(loc.path).writeAsBytes(bytes);
  return true;
}
