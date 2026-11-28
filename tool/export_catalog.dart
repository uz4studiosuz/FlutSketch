// Widget/blok kataloglari va namuna loyihani Next.js studiyasi uchun JSON
// ga eksport qiladi. Dart — yagona manba; studiya shu faylni o'qiydi.
//
//   dart run tool/export_catalog.dart studio/src/generated/catalog.json
import 'dart:convert';
import 'dart:io';

import 'package:flutsketch/model/block_catalog.dart';
import 'package:flutsketch/model/icon_names.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/model/widget_catalog.dart';

void main(List<String> args) {
  final out = args.isNotEmpty ? args.first : 'studio/src/generated/catalog.json';
  final json = {
    'widgets': [
      for (final w in widgetCatalog)
        {
          'type': w.type,
          'label': w.label,
          'icon': w.icon,
          'category': w.category,
          'namePrefix': w.namePrefix,
          'maxChildren': w.maxChildren,
          'props': [
            for (final p in w.props)
              {
                'key': p.key,
                'label': p.label,
                'type': p.type.name,
                'def': p.def,
                'choices': p.choices,
                'choiceLabels': p.choiceLabels,
                'group': p.group,
              },
          ],
          'events': [
            for (final e in w.events) {'key': e.key, 'label': e.label},
          ],
        },
    ],
    'blockCategories': [
      for (final c in blockCategories)
        {
          'key': c.key,
          'label': c.label,
          'color': '#${(c.color & 0xFFFFFF).toRadixString(16).padLeft(6, '0').toUpperCase()}',
          'icon': c.icon,
        },
    ],
    'blocks': [
      for (final b in blockCatalog)
        {
          'type': b.type,
          'category': b.category,
          'shape': b.shape.name,
          'output': b.output,
          'help': b.help,
          'parts': [
            for (final p in b.parts)
              {
                'kind': p.kind.name,
                'name': p.name,
                'text': p.text,
                'valueKind': p.valueKind,
                'def': p.def,
                'fieldKind': p.fieldKind,
                'filter': p.filter,
                'options': p.options,
                'optionLabels': p.optionLabels,
              },
          ],
        },
    ],
    'icons': kIconNames,
    'allIcons': kAllIconNames,
    'fonts': kFonts,
    'samples': [
      {
        'key': 'counter',
        'title': 'Hisoblagich',
        'description': 'Tugmalar, o\'zgaruvchi, dialog va ikkinchi ekran',
        'icon': 'exposure_plus_1',
        'project': sampleCounterProject().toJson(),
      },
      {
        'key': 'todo',
        'title': 'Vazifalar',
        'description': 'ListView, ro\'yxat va saqlash (SharedPreferences)',
        'icon': 'checklist',
        'project': sampleTodoProject().toJson(),
      },
      {
        'key': 'showcase',
        'title': 'Widgetlar ko\'rgazmasi',
        'description': 'Slider, Dropdown, Chip, Avatar, setColor, for each',
        'icon': 'interests',
        'project': sampleShowcaseProject().toJson(),
      },
      {
        'key': 'design',
        'title': 'Dizayn (Figma uslubi)',
        'description': 'Gradient, soya, radius, Grid, Stack, ListTile va yangi bloklar',
        'icon': 'palette',
        'project': sampleDesignProject().toJson(),
      },
      {
        'key': 'shop',
        'title': "Do'kon",
        'description': "Ro'yxat shabloni (kartochkalar), global savat, tafsilotlar ekrani",
        'icon': 'storefront',
        'project': sampleShopProject().toJson(),
      },
      {
        'key': 'extras',
        'title': 'Yangi widgetlar',
        'description': 'TabBar, karusel, grafik, reyting, radio, animatsiya va shrift',
        'icon': 'auto_awesome',
        'project': sampleExtrasProject().toJson(),
      },
      {
        'key': 'responsive',
        'title': 'Moslashuvchan dashboard',
        'description': "Wrap kartochkalari har qanday ekranga moslashadi, grafik",
        'icon': 'dashboard',
        'project': sampleResponsiveProject().toJson(),
      },
      {
        'key': 'login',
        'title': 'Kirish ekrani',
        'description': "Email/parol, tekshiruv (agar/aks holda) va bosh ekran",
        'icon': 'login',
        'project': sampleLoginProject().toJson(),
      },
      {
        'key': 'weather',
        'title': 'Ob-havo (API)',
        'description': "HTTP so'rov, JSON va jonli ma'lumot",
        'icon': 'wb_sunny',
        'project': sampleWeatherProject().toJson(),
      },
    ],
  };
  final file = File(out)..parent.createSync(recursive: true);
  file.writeAsStringSync(const JsonEncoder.withIndent('  ').convert(json));
  stdout.writeln('Katalog yozildi: ${file.path}');
}
