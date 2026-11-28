// Eksport qilinadigan fayl — fs_app_theme.dart bilan bir xil (testda tekshiriladi).
const fsAppThemeSource = r'''
// FlutterSketch: ilova temasi (rang, qorong'i rejim, burchaklar, shrift).
// Eksport qilingan ilovadagi lib/fs_app_theme.dart aynan shu fayl (fs_app_theme_source.dart).
import 'package:flutter/material.dart';

/// [radius] — tugma, karta va maydonlar burchagi (manfiy — Material standarti).
/// [font] — matn temasini shriftga moslaydi (masalan Google Fonts).
ThemeData fsAppTheme({
  required Color seed,
  required bool dark,
  int radius = -1,
  TextTheme Function(TextTheme base)? font,
}) {
  final base = ThemeData(
    colorScheme: ColorScheme.fromSeed(seedColor: seed, brightness: dark ? Brightness.dark : Brightness.light),
    useMaterial3: true,
  );
  final r = radius < 0 ? null : BorderRadius.circular(radius.toDouble());
  final shape = r == null ? null : RoundedRectangleBorder(borderRadius: r);
  return base.copyWith(
    textTheme: font?.call(base.textTheme),
    filledButtonTheme: shape == null ? null : FilledButtonThemeData(style: FilledButton.styleFrom(shape: shape)),
    elevatedButtonTheme: shape == null ? null : ElevatedButtonThemeData(style: ElevatedButton.styleFrom(shape: shape)),
    outlinedButtonTheme: shape == null ? null : OutlinedButtonThemeData(style: OutlinedButton.styleFrom(shape: shape)),
    textButtonTheme: shape == null ? null : TextButtonThemeData(style: TextButton.styleFrom(shape: shape)),
    cardTheme: shape == null ? null : CardThemeData(shape: shape),
    inputDecorationTheme: r == null ? null : InputDecorationTheme(border: OutlineInputBorder(borderRadius: r)),
  );
}
''';
