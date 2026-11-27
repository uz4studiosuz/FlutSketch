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
};

Color? parseHexColor(dynamic v) {
  final n = parseHexArgb(v);
  return n == null ? null : Color(n);
}
