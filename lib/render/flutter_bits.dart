import 'dart:convert';

import 'package:flutter/material.dart';

import '../model/widget_catalog.dart';

/// Ikonka nomi -> IconData. [kIconNames] bilan bir xil bo'lishi kerak.
const Map<String, IconData> kIcons = {
  'star': Icons.star,
  'favorite': Icons.favorite,
  'home': Icons.home,
  'settings': Icons.settings,
  'person': Icons.person,
  'search': Icons.search,
  'add': Icons.add,
  'remove': Icons.remove,
  'delete': Icons.delete,
  'edit': Icons.edit,
  'check': Icons.check,
  'close': Icons.close,
  'menu': Icons.menu,
  'info': Icons.info,
  'warning': Icons.warning,
  'email': Icons.email,
  'phone': Icons.phone,
  'lock': Icons.lock,
  'shopping_cart': Icons.shopping_cart,
  'notifications': Icons.notifications,
  'camera_alt': Icons.camera_alt,
  'image': Icons.image,
  'map': Icons.map,
  'location_on': Icons.location_on,
  'share': Icons.share,
  'send': Icons.send,
  'arrow_back': Icons.arrow_back,
  'arrow_forward': Icons.arrow_forward,
  'refresh': Icons.refresh,
  'play_arrow': Icons.play_arrow,
  'pause': Icons.pause,
  'music_note': Icons.music_note,
  'calendar_today': Icons.calendar_today,
  'access_time': Icons.access_time,
  'thumb_up': Icons.thumb_up,
  'chat': Icons.chat,
  'language': Icons.language,
  'school': Icons.school,
  'work': Icons.work,
  'flutter_dash': Icons.flutter_dash,
  'chevron_right': Icons.chevron_right,
  'more_vert': Icons.more_vert,
  'favorite_border': Icons.favorite_border,
  'star_border': Icons.star_border,
  'bookmark': Icons.bookmark,
  'cloud': Icons.cloud,
  'download': Icons.download,
  'upload': Icons.upload,
  'visibility': Icons.visibility,
  'visibility_off': Icons.visibility_off,
  'login': Icons.login,
  'logout': Icons.logout,
  'dashboard': Icons.dashboard,
  'list': Icons.list,
  'grid_view': Icons.grid_view,
  'shopping_bag': Icons.shopping_bag,
  'payment': Icons.payment,
  'directions_car': Icons.directions_car,
  'restaurant': Icons.restaurant,
  'local_cafe': Icons.local_cafe,
  'sports_soccer': Icons.sports_soccer,
  'pets': Icons.pets,
  'wb_sunny': Icons.wb_sunny,
  'nightlight': Icons.nightlight,
  'help': Icons.help,
  'check_circle': Icons.check_circle,
  'cancel': Icons.cancel,
  'attach_file': Icons.attach_file,
  'mic': Icons.mic,
  'videocam': Icons.videocam,
  'qr_code': Icons.qr_code,
  'filter_list': Icons.filter_list,
  'sort': Icons.sort,
  'account_circle': Icons.account_circle,
  'group': Icons.group,
  'emoji_events': Icons.emoji_events,
  'bolt': Icons.bolt,
  'lightbulb': Icons.lightbulb,
  'timer': Icons.timer,
  'alarm': Icons.alarm,
  'event': Icons.event,
  'call': Icons.call,
  'message': Icons.message,
  'thumb_down': Icons.thumb_down,
};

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
