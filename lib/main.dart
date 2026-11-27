import 'package:flutter/material.dart';

import 'home/home_page.dart';
import 'storage/project_store.dart';

void main() {
  runApp(const FlutSketchApp());
}

class FlutSketchApp extends StatefulWidget {
  const FlutSketchApp({super.key});

  @override
  State<FlutSketchApp> createState() => _FlutSketchAppState();
}

class _FlutSketchAppState extends State<FlutSketchApp> {
  final store = ProjectStore();
  ThemeMode mode = ThemeMode.light;

  @override
  void initState() {
    super.initState();
    store.getSetting('theme').then((v) {
      if (v == 'dark' && mounted) setState(() => mode = ThemeMode.dark);
    });
  }

  void _toggle() {
    setState(() => mode = mode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark);
    store.setSetting('theme', mode == ThemeMode.dark ? 'dark' : 'light');
  }

  ThemeData _theme(Brightness b) => ThemeData(
    colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF4C5FD5), brightness: b),
    useMaterial3: true,
    visualDensity: VisualDensity.compact,
  );

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'FlutSketch',
      debugShowCheckedModeBanner: false,
      theme: _theme(Brightness.light),
      darkTheme: _theme(Brightness.dark),
      themeMode: mode,
      home: HomePage(store: store, onToggleTheme: _toggle, dark: mode == ThemeMode.dark),
    );
  }
}
