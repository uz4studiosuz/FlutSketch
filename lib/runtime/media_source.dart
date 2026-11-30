// Eksport qilinadigan lib/fs_media.dart — media.dart bilan bir xil (testda tekshiriladi).
const fsMediaSource = r'''
// FlutterSketch: photos from the camera or the gallery ("pickImage" block).
import 'dart:convert';

import 'package:image_picker/image_picker.dart';

/// Opens the phone camera (or the gallery) and returns the photo as a data URL
/// (JPEG, at most 1280 px) — show it in an Image widget, save it or send it. Null if cancelled.
Future<String?> fsPickImage(bool camera) async {
  try {
    final x = await ImagePicker().pickImage(
      source: camera ? ImageSource.camera : ImageSource.gallery,
      maxWidth: 1280,
      maxHeight: 1280,
      imageQuality: 75,
    );
    if (x == null) return null;
    final bytes = await x.readAsBytes();
    final mime = x.mimeType ?? (x.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
    return 'data:$mime;base64,${base64Encode(bytes)}';
  } catch (_) {
    return null;
  }
}
''';
