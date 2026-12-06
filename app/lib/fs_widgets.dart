// FlutterSketch: shared helper widgets.
import 'dart:convert';

import 'package:flutter/widgets.dart';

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

/// Balandlikni to'ldiradi; cheklanmagan joyda o'z balandligida qoladi.
class FsFillH extends StatelessWidget {
  const FsFillH({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) => SizedBox(height: c.hasBoundedHeight ? double.infinity : null, child: child),
  );
}

/// Rasm manbasi: `asset:` (ilova fayli), `data:` URL yoki internet manzili.
ImageProvider fsImageProvider(String url) {
  if (url.startsWith('asset:')) return AssetImage('assets/${url.substring(6).trim()}');
  if (url.startsWith('data:')) {
    final i = url.indexOf('base64,');
    return MemoryImage(base64Decode(i < 0 ? '' : url.substring(i + 7)));
  }
  return NetworkImage(url);
}

/// Kenglikni to'ldiradi; cheklanmagan joyda (gorizontal scroll) o'z kengligida qoladi.
class FsFill extends StatelessWidget {
  const FsFill({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) => SizedBox(width: c.hasBoundedWidth ? double.infinity : null, child: child),
  );
}
