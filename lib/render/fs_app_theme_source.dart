// Exported file — identical to fs_app_theme.dart (checked by a test).
const fsAppThemeSource = r'''
// FlutterSketch: app theme (colours, dark mode, shapes, font, components).
// The exported app's lib/fs_app_theme.dart is exactly this file (fs_app_theme_source.dart).
import 'package:flutter/material.dart';

/// Builds the app theme from the Theme Manager settings.
///
/// [radius] — corner radius of buttons, cards and fields (negative — Material default).
/// [font] — adapts the text theme to a font (e.g. Google Fonts).
/// [input] — outlined | filled | underline. [density] — compact | standard | comfortable.
ThemeData fsAppTheme({
  required Color seed,
  required bool dark,
  int radius = -1,
  TextTheme Function(TextTheme base)? font,
  Color? secondary,
  Color? tertiary,
  Color? surface,
  Color? error,
  double textScale = 1,
  String input = 'outlined',
  bool pillButtons = false,
  double cardElevation = -1,
  bool centerTitle = false,
  bool coloredAppBar = false,
  double appBarElevation = -1,
  String density = 'standard',
}) {
  final scheme = ColorScheme.fromSeed(
    seedColor: seed,
    brightness: dark ? Brightness.dark : Brightness.light,
    secondary: secondary,
    tertiary: tertiary,
    surface: surface,
    error: error,
  );
  final base = ThemeData(
    colorScheme: scheme,
    useMaterial3: true,
    visualDensity: switch (density) {
      'compact' => VisualDensity.compact,
      'comfortable' => VisualDensity.comfortable,
      _ => VisualDensity.standard,
    },
  );
  final r = radius < 0 ? null : BorderRadius.circular(radius.toDouble());
  final shape = r == null ? null : RoundedRectangleBorder(borderRadius: r);
  final buttonShape = pillButtons ? const StadiumBorder() : shape;
  var text = font?.call(base.textTheme) ?? base.textTheme;
  if (textScale != 1) text = text.apply(fontSizeFactor: textScale);
  final InputBorder border = switch (input) {
    'underline' => const UnderlineInputBorder(),
    'filled' => OutlineInputBorder(borderRadius: r ?? BorderRadius.circular(12), borderSide: BorderSide.none),
    _ => OutlineInputBorder(borderRadius: r ?? BorderRadius.circular(4)),
  };
  return base.copyWith(
    textTheme: text,
    filledButtonTheme: buttonShape == null ? null : FilledButtonThemeData(style: FilledButton.styleFrom(shape: buttonShape)),
    elevatedButtonTheme: buttonShape == null ? null : ElevatedButtonThemeData(style: ElevatedButton.styleFrom(shape: buttonShape)),
    outlinedButtonTheme: buttonShape == null ? null : OutlinedButtonThemeData(style: OutlinedButton.styleFrom(shape: buttonShape)),
    textButtonTheme: buttonShape == null ? null : TextButtonThemeData(style: TextButton.styleFrom(shape: buttonShape)),
    cardTheme: shape == null && cardElevation < 0 ? null : CardThemeData(shape: shape, elevation: cardElevation < 0 ? null : cardElevation),
    inputDecorationTheme: InputDecorationTheme(
      border: border,
      filled: input == 'filled',
      fillColor: input == 'filled' ? scheme.surfaceContainerHighest : null,
    ),
    appBarTheme: AppBarTheme(
      centerTitle: centerTitle,
      elevation: appBarElevation < 0 ? null : appBarElevation,
      scrolledUnderElevation: appBarElevation < 0 ? null : appBarElevation,
      backgroundColor: coloredAppBar ? scheme.primary : null,
      foregroundColor: coloredAppBar ? scheme.onPrimary : null,
    ),
  );
}
''';
