import 'dart:convert';

import 'package:flutter/material.dart';

import '../model/project.dart' show kAssets;

import '../model/widget_catalog.dart';
import 'icon_map.dart';

/// Icon name -> IconData (full Material library, see tool/gen_icons.py).
const Map<String, IconData> kIcons = kAllIcons;

Color? parseHexColor(dynamic v) {
  final n = parseHexArgb(v);
  return n == null ? null : Color(n);
}

/// Kenglikni to'ldiradi, lekin cheklanmagan joyda (gorizontal scroll, Row)
/// xatoga olib kelmaydi. Generatsiya qilingan `fs_widgets.dart` dagi bilan bir xil.
class FsFill extends StatelessWidget {
  const FsFill({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) => SizedBox(width: c.hasBoundedWidth ? double.infinity : null, child: child),
  );
}

/// Balandlikni to'ldiradi (cheklangan joyda); cheklanmagan joyda o'z balandligida qoladi.
class FsFillH extends StatelessWidget {
  const FsFillH({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) => SizedBox(height: c.hasBoundedHeight ? double.infinity : null, child: child),
  );
}

/// Rasm manbasi: `data:` URL (yuklangan fayl) yoki internet manzili.
ImageProvider? fsImageProvider(String url) {
  if (url.isEmpty) return null;
  // "asset:logo.png" — a file from the project's asset manager.
  if (url.startsWith('asset:')) {
    final data = kAssets[url.substring(6).trim()];
    return data == null ? null : fsImageProvider(data);
  }
  if (url.startsWith('data:')) {
    final i = url.indexOf('base64,');
    if (i < 0) return null;
    try {
      return MemoryImage(base64Decode(url.substring(i + 7)));
    } catch (_) {
      return null;
    }
  }
  return NetworkImage(url);
}

/// Rang yorug'mi (status bar ikonkalari qora bo'lishi kerak).
bool isLightColor(Color c) => c.computeLuminance() > 0.5;

/// Ro'yxat shabloni: 1 ustun — oddiy ustun, ko'p ustun — balandligi tenglashgan qatorlar.
class FsGrid extends StatelessWidget {
  const FsGrid({super.key, required this.columns, required this.gap, required this.children});
  final int columns;
  final double gap;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    if (columns <= 1) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        spacing: gap,
        children: children,
      );
    }
    return Column(
      mainAxisSize: MainAxisSize.min,
      spacing: gap,
      children: [
        for (var r = 0; r < children.length; r += columns)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: gap,
              children: [
                for (var c = 0; c < columns; c++)
                  Expanded(child: r + c < children.length ? children[r + c] : const SizedBox.shrink()),
              ],
            ),
          ),
      ],
    );
  }
}
