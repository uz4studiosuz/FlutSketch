import 'dart:convert' show base64Decode;
import 'dart:typed_data' show ByteData;
import 'dart:ui' show ImageFilter;

import 'package:flutter/services.dart' show FontLoader;

import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../model/block_catalog.dart' show screenFabEvent;
import '../model/project.dart';
import '../model/widget_catalog.dart';
import '../model/tree_ops.dart';
import '../runtime/values.dart' show fsFilterList, fsJsonGet, fsNum, fsStr, fsTr, initialValue, interpolate;
import 'flutter_bits.dart';
import 'fs_app_theme.dart';
import 'fs_extra.dart';
import 'fs_video.dart';
import 'fs_webview.dart';
import 'fs_youtube.dart';

import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:lottie/lottie.dart' hide Marker;
import 'package:qr_flutter/qr_flutter.dart';

/// Renderer qayerda ishlayotganiga qarab qiymat va hodisalarni beradi:
/// dizayn kanvasi yoki ishga tushirilgan preview.
abstract class RenderHost {
  bool get design;
  String textOf(WidgetNode n, String template);
  bool visibleOf(WidgetNode n);
  TextEditingController controllerOf(WidgetNode n);
  bool toggleOf(WidgetNode n);
  void setToggle(WidgetNode n, bool v);
  bool hasEvent(WidgetNode n, String event);
  void fire(WidgetNode n, String event);

  /// Dizayn rejimida tanlash/drag uchun o'rash.
  Widget decorate(WidgetNode n, Widget w, WidgetNode? parent) => w;

  /// Slider (num) va Dropdown (String?) qiymati.
  Object? valueOf(WidgetNode n) => initialWidgetValue(n);
  void setValue(WidgetNode n, Object? v) {}

  /// ListView manbasi (ro'yxat o'zgaruvchisi).
  List<dynamic> listOf(WidgetNode n) => const [];

  /// ListView elementi bosilganda (indeks 1 dan).
  void listTap(WidgetNode n, int position, Object? item) {}

  /// A list item was long-pressed (delete, menu …).
  void listLongPress(WidgetNode n, int position, Object? item) {}

  /// "setColor" bloki bilan o'zgartirilgan rang.
  Color? colorOf(WidgetNode n, Color? base) => base;

  /// Ekran foni ("Screen setBackground" bloki).
  Color? bgOf(ScreenModel s) => parseHexColor(s.bgColor);

  /// "setEnabled" bloki: nofaol widget bosilmaydi.
  bool enabledOf(WidgetNode n) => true;

  /// "setTitle" bloki bilan o'zgartirilgan sarlavha.
  String titleOf(ScreenModel s) => s.title;

  /// Ekran darajasidagi hodisa (FAB).
  void screenEvent(String key) {}

  /// Pastki navigatsiya: boshqa ekranga (orqaga qaytmasdan) o'tish.
  void navTo(String screenId) {}

  /// Looks up a screen (component instances render their component).
  ScreenModel? screenById(String id) => null;

  /// Live offset of a free-canvas child being dragged in the designer.
  Offset canvasOffset(WidgetNode child) => Offset.zero;

  /// Designer overlay over a free canvas (snap guides while dragging).
  Widget? canvasOverlay(WidgetNode canvas) => null;

  /// Prototype link: opens a screen (pushes it).
  void openScreen(String screenId) {}

  /// Ro'yxat shablonidagi element bosilishidan oldin: "clicked item/position" bloklari uchun.
  void setListItem(WidgetNode list, int position, Object? item) {}

  /// Form check message under a text field (form_valid block).
  String? errorOf(WidgetNode n) => null;

  /// Designer: a screen part was tapped ('__appbar', '__fab', '__nav', '__drawer').
  void selectPart(String part) {}

  /// Designer: is that screen part selected (outlined)?
  bool partSelected(String part) => false;

  /// Designer: double-tap on a screen part (e.g. AppBar) opens inline title editing.
  void inlineEditPart(String part, Rect rect) {}
}

const _partAccent = Color(0xFF2B59FF);

String _partLabel(String id) => switch (id) {
  '__appbar' => 'AppBar',
  '__fab' => 'FAB',
  '__nav' => 'BottomNav',
  '__drawer' => 'Drawer',
  _ => 'Screen',
};

/// Designer only: a screen part (AppBar, FAB, bottom bar) shows hover & selection outlines and selects itself.
Widget designPart(RenderHost host, String id, Widget child) {
  if (!host.design) return child;
  return _DesignPartWrap(host: host, id: id, child: child);
}

class _DesignPartWrap extends StatefulWidget {
  const _DesignPartWrap({required this.host, required this.id, required this.child});
  final RenderHost host;
  final String id;
  final Widget child;

  @override
  State<_DesignPartWrap> createState() => _DesignPartWrapState();
}

class _DesignPartWrapState extends State<_DesignPartWrap> {
  bool _hover = false;
  DateTime? _lastTap;

  @override
  Widget build(BuildContext context) {
    final sel = widget.host.partSelected(widget.id);
    final show = sel || _hover;
    final label = _partLabel(widget.id);
    return MouseRegion(
      cursor: SystemMouseCursors.click,
      onEnter: (_) => setState(() => _hover = true),
      onExit: (_) => setState(() => _hover = false),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          widget.host.selectPart(widget.id);
          if (widget.id == '__appbar') {
            final now = DateTime.now();
            if (_lastTap != null && now.difference(_lastTap!) < const Duration(milliseconds: 350)) {
              _lastTap = null;
              final box = context.findRenderObject() as RenderBox?;
              if (box != null && box.hasSize) {
                final tl = box.localToGlobal(Offset.zero);
                widget.host.inlineEditPart(widget.id, Rect.fromLTWH(tl.dx, tl.dy, box.size.width, box.size.height));
              }
            } else {
              _lastTap = now;
            }
          }
        },
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            AbsorbPointer(child: widget.child),
            if (show)
              Positioned.fill(
                child: IgnorePointer(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: sel ? _partAccent.withValues(alpha: 0.06) : _partAccent.withValues(alpha: 0.03),
                      border: Border.all(
                        color: sel ? _partAccent : _partAccent.withValues(alpha: 0.65),
                        width: sel ? 2 : 1,
                      ),
                    ),
                  ),
                ),
              ),
            if (show)
              Positioned(
                left: 6,
                bottom: widget.id == '__appbar' ? 4 : null,
                top: widget.id == '__appbar' ? null : 4,
                child: IgnorePointer(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: sel ? _partAccent : _partAccent.withValues(alpha: 0.88),
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: Text(
                      label,
                      style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w600, decoration: TextDecoration.none),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}



final _loadedFonts = <String>{};

/// Registers an uploaded font (asset manager, data URL) once; returns its family name.
String? loadAssetFont(String fontFamily) {
  final family = assetFontFamily(fontFamily);
  final data = kAssets[fontFamily.substring(6).trim()];
  if (family == null || data == null || !_loadedFonts.add(family)) return family;
  final i = data.indexOf('base64,');
  if (i < 0) return family;
  try {
    final bytes = base64Decode(data.substring(i + 7));
    FontLoader(family)
      ..addFont(Future.value(ByteData.sublistView(bytes)))
      ..load();
  } catch (_) {}
  return family;
}

/// The studio's light / dark preview toggle (null — the project's own setting).
bool? fsPreviewDark;

ThemeData projectTheme(Project p, {bool? dark}) {
  final t = p.theme;
  double n(String k, double d) => (t[k] is num) ? (t[k] as num).toDouble() : d;
  final theme = fsAppTheme(
    seed: parseHexColor(p.primaryColor) ?? Colors.indigo,
    dark: dark ?? fsPreviewDark ?? p.dark,
    radius: p.radius,
    font: kFonts.contains(p.fontFamily)
        ? (t) => GoogleFonts.getTextTheme(p.fontFamily, t)
        : assetFontFamily(p.fontFamily) != null
        ? (t) => t.apply(fontFamily: loadAssetFont(p.fontFamily))
        : null,
    secondary: parseHexColor(t['secondary']),
    tertiary: parseHexColor(t['tertiary']),
    surface: parseHexColor(t['surface']),
    error: parseHexColor(t['error']),
    textScale: n('textScale', 1),
    input: t['input'] is String ? t['input'] as String : 'outlined',
    pillButtons: t['pillButtons'] == true,
    cardElevation: n('cardElevation', -1),
    centerTitle: t['centerTitle'] == true,
    coloredAppBar: t['coloredAppBar'] == true,
    appBarElevation: n('appBarElevation', -1),
    density: t['density'] is String ? t['density'] as String : 'standard',
  );
  if (!p.isIos) return theme;
  // iOS: Cupertino page transitions, bounce scrolling, adaptive widgets; grouped grey background.
  return theme.copyWith(
    platform: TargetPlatform.iOS,
    cupertinoOverrideTheme: CupertinoThemeData(
      brightness: theme.brightness,
      primaryColor: theme.colorScheme.primary,
    ),
    scaffoldBackgroundColor: t['surface'] == null ? (theme.brightness == Brightness.dark ? const Color(0xFF000000) : const Color(0xFFF2F2F7)) : null,
  );
}

MainAxisAlignment mainAxisOf(dynamic v) => switch (v) {
  'center' => MainAxisAlignment.center,
  'end' => MainAxisAlignment.end,
  'spaceBetween' => MainAxisAlignment.spaceBetween,
  'spaceAround' => MainAxisAlignment.spaceAround,
  'spaceEvenly' => MainAxisAlignment.spaceEvenly,
  _ => MainAxisAlignment.start,
};

CrossAxisAlignment crossAxisOf(dynamic v) => switch (v) {
  'start' => CrossAxisAlignment.start,
  'end' => CrossAxisAlignment.end,
  'stretch' => CrossAxisAlignment.stretch,
  _ => CrossAxisAlignment.center,
};

Alignment? alignmentOf(dynamic v) => switch (v) {
  'center' => Alignment.center,
  'topLeft' => Alignment.topLeft,
  'topCenter' => Alignment.topCenter,
  'topRight' => Alignment.topRight,
  'centerLeft' => Alignment.centerLeft,
  'centerRight' => Alignment.centerRight,
  'bottomLeft' => Alignment.bottomLeft,
  'bottomCenter' => Alignment.bottomCenter,
  'bottomRight' => Alignment.bottomRight,
  _ => null,
};

FontWeight fontWeightFrom(String w) => switch (w) {
  'w300' => FontWeight.w300,
  'w500' => FontWeight.w500,
  'w600' => FontWeight.w600,
  'w700' => FontWeight.w700,
  'w900' => FontWeight.w900,
  _ => FontWeight.w400,
};

TextDecoration? textDecorationOf(dynamic v) => switch (v) {
  'underline' => TextDecoration.underline,
  'lineThrough' => TextDecoration.lineThrough,
  _ => null,
};

/// Figma uslubidagi umumiy bezak: o'lcham, chekkalar, fon, burchaklar, chegara, soya.
Widget applyFsStyle(FsStyle st, Widget w) {
  if (st.needsContainer) {
    final shadow = st.shadow;
    final bg = st.bg;
    final bg2 = st.bg2;
    w = Container(
      width: st.width,
      height: st.height,
      alignment: alignmentOf(st.align),
      padding: st.hasPadding ? EdgeInsets.fromLTRB(st.padL, st.padT, st.padR, st.padB) : null,
      margin: st.hasMargin ? EdgeInsets.fromLTRB(st.marL, st.marT, st.marR, st.marB) : null,
      clipBehavior: st.hasRadius ? Clip.antiAlias : Clip.none,
      decoration: st.hasDecoration
          ? BoxDecoration(
              color: bg2 == null && bg != null ? Color(bg) : null,
              gradient: bg != null && bg2 != null
                  ? LinearGradient(
                      begin: alignmentOf(gradientEnds(st.gradient).$1)!,
                      end: alignmentOf(gradientEnds(st.gradient).$2)!,
                      colors: [Color(bg), Color(bg2)],
                    )
                  : null,
              borderRadius: st.hasRadius
                  ? BorderRadius.only(
                      topLeft: Radius.circular(st.radTL),
                      topRight: Radius.circular(st.radTR),
                      bottomRight: Radius.circular(st.radBR),
                      bottomLeft: Radius.circular(st.radBL),
                    )
                  : null,
              border: st.borderW > 0 ? Border.all(color: Color(st.borderColor), width: st.borderW) : null,
              boxShadow: shadow == null
                  ? null
                  : [BoxShadow(color: Color(shadow.$3), blurRadius: shadow.$1, offset: Offset(0, shadow.$2))],
            )
          : null,
      child: w,
    );
  }
  if (st.blur > 0) {
    w = ClipRRect(
      borderRadius: BorderRadius.only(
        topLeft: Radius.circular(st.radTL),
        topRight: Radius.circular(st.radTR),
        bottomRight: Radius.circular(st.radBR),
        bottomLeft: Radius.circular(st.radBL),
      ),
      child: BackdropFilter(filter: ImageFilter.blur(sigmaX: st.blur, sigmaY: st.blur), child: w),
    );
  }
  if (st.opacity < 100) w = Opacity(opacity: st.opacity / 100, child: w);
  return w;
}

BoxFit fitOf(dynamic v) => switch (v) {
  'contain' => BoxFit.contain,
  'fill' => BoxFit.fill,
  _ => BoxFit.cover,
};

TextInputType keyboardOf(dynamic v) => switch (v) {
  'number' => TextInputType.number,
  'email' => TextInputType.emailAddress,
  'phone' => TextInputType.phone,
  _ => TextInputType.text,
};

WrapAlignment wrapAlignmentOf(dynamic v) => switch (v) {
  'center' => WrapAlignment.center,
  'end' => WrapAlignment.end,
  _ => WrapAlignment.start,
};

TextAlign textAlignOf(dynamic v) => switch (v) {
  'center' => TextAlign.center,
  'end' => TextAlign.end,
  _ => TextAlign.start,
};

class NodeRenderer {
  NodeRenderer(this.screen, this.host);

  final ScreenModel screen;
  final RenderHost host;

  /// Nesting of component instances (guards against a component containing itself).
  int _depth = 0;

  /// Ro'yxat shablonini chizish paytida: joriy element va o'rni (1 dan).
  (Object?, int)? _scope;

  /// {item}, {item.field} and {index} of a list item filled in (other {names} are left for the host).
  String _itemTokens(String tpl, (Object?, int) scope) => tpl.replaceAllMapped(kItemToken, (m) {
    final key = m[1]!;
    if (key == 'index') return '${scope.$2}';
    return fsStr(key == 'item' ? scope.$1 : fsJsonGet(scope.$1, key.substring(5)));
  });

  /// Matn shabloni: avval ro'yxat elementi belgilari, keyin o'zgaruvchilar.
  String _text(WidgetNode n, String tpl) {
    tpl = fsTr(tpl);
    final scope = _scope;
    if (scope != null && tpl.contains('{')) {
      tpl = tpl.replaceAllMapped(kItemToken, (m) {
        final key = m[1]!;
        if (key == 'index') return '${scope.$2}';
        final v = key == 'item' ? scope.$1 : fsJsonGet(scope.$1, key.substring(5));
        final s = fsStr(v);
        return s.isEmpty && host.design ? m[0]! : s;
      });
    }
    return host.textOf(n, tpl);
  }

  /// Shablonni bitta element uchun chizadi.
  Widget _templateItem(WidgetNode list, WidgetNode tpl, Object? item, int position) {
    final prev = _scope;
    _scope = (item, position);
    try {
      Widget w = build(tpl, list);
      if (!host.design) {
        w = Listener(onPointerDown: (_) => host.setListItem(list, position, item), child: w);
        final tap = host.hasEvent(list, 'itemTap');
        final long = host.hasEvent(list, 'itemLongPress');
        if (tap || long) {
          w = InkWell(
            onTap: tap ? () => host.listTap(list, position, item) : null,
            onLongPress: long ? () => host.listLongPress(list, position, item) : null,
            child: w,
          );
        }
      }
      return w;
    } finally {
      _scope = prev;
    }
  }

  Widget buildBody() {
    final root = build(screen.root, null);
    return screen.scrollable ? SingleChildScrollView(child: root) : root;
  }

  Widget build(WidgetNode n, WidgetNode? parent) {
    // Responsive overrides: resolved with the width of the screen this widget is drawn in
    // (each board frame has its own), keeping the list item it belongs to.
    if (hasResponsive(n)) {
      final scope = _scope;
      return Builder(
        builder: (context) {
          final prev = _scope;
          _scope = scope;
          try {
            return _build(atWidth(n, MediaQuery.sizeOf(context).width), parent);
          } finally {
            _scope = prev;
          }
        },
      );
    }
    return _build(n, parent);
  }

  Widget _build(WidgetNode n, WidgetNode? parent) {
    final spec = specOf(n.type);
    Widget w = _core(n);

    // A component's root is styleable (its card background, padding, radius ...).
    final st = n.id == screen.root.id && !screen.isComponent ? null : FsStyle.of(n);
    final fillRow = st != null && st.fill && parent?.type == 'row';
    if (st != null) {
      // ListTile to'lqin effekti fon ustida ko'rinishi uchun shaffof Material kerak.
      if (n.type == 'listtile' && st.hasDecoration) w = Material(type: MaterialType.transparency, child: w);
      w = applyFsStyle(st, w);
      if (st.anim.isNotEmpty) w = FsAnimIn(kind: st.anim, ms: st.animMs, delay: st.animDelay, child: w);
      if (st.fill && !fillRow && !underIntrinsic(screen, n)) w = FsFill(child: w);
    }
    final fillCol = st != null && st.fillH && parent?.type == 'column' && expandedAllowed(screen, parent);
    if (st != null && st.fillH && !fillCol && parent?.type != 'row' && !underIntrinsic(screen, n)) w = FsFillH(child: w);

    final hasVisible = spec.props.any((p) => p.key == 'visible');
    if (hasVisible) {
      if (host.design) {
        if (n.props['visible'] == false) w = Opacity(opacity: 0.35, child: w);
      } else {
        w = Visibility(visible: host.visibleOf(n), child: w);
      }
    }

    if (!host.design && n.type != 'listtile' && spec.events.any((e) => e.key == 'tap') && host.hasEvent(n, 'tap')) {
      w = GestureDetector(onTap: () => host.fire(n, 'tap'), child: w);
    }
    final hide = hiddenOn(n);
    if (hide.isNotEmpty) {
      final inner = w;
      w = Builder(
        builder: (context) {
          final hidden = hide.contains(sizeClassOf(MediaQuery.sizeOf(context).width));
          if (!hidden) return inner;
          // The designer keeps it faintly visible (still selectable); the app hides it.
          return host.design ? Opacity(opacity: 0.2, child: inner) : const SizedBox.shrink();
        },
      );
    }
    final link = p0(n, 'stLink');
    if (!host.design && link.isNotEmpty) {
      w = GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => host.openScreen(link), child: w);
    }

    w = host.decorate(n, w, parent);

    // Inside a stretched Column (tight width), align outside decorate so the selection outline hugs the Fixed width.
    if (st != null && st.width != null && st.width!.isFinite) {
      final inner = w;
      final align = alignmentOf(st.align) ?? Alignment.centerLeft;
      w = LayoutBuilder(
        builder: (_, c) => c.maxWidth.isFinite && c.minWidth == c.maxWidth ? Align(alignment: align, child: inner) : inner,
      );
    }

    if (n.type == 'expanded' && expandedAllowed(screen, parent)) {
      w = Expanded(flex: (numProp(n.props, 'flex') ?? 1).toInt().clamp(1, 99), child: w);
    } else if (fillRow || fillCol) {
      w = Expanded(child: w);
    } else if (flexibleInRow(n, parent)) {
      w = Flexible(child: w);
    }
    return w;
  }

  /// Ikonka nomi (bo'sh — yo'q).
  IconData? _icon(dynamic name) => name is String && name.isNotEmpty ? kIcons[name] : null;

  /// Hodisa chaqiruvchi (dizaynda yoki nofaol bo'lsa — bosilsa ham hech narsa qilmaydi).
  VoidCallback? _press(WidgetNode n, String event) {
    if (!host.enabledOf(n)) return null;
    return () {
      if (!host.design) host.fire(n, event);
    };
  }

  Widget _rotated(WidgetNode c, Widget w) {
    final deg = (numProp(c.props, 'stRot') ?? 0).toDouble();
    return deg == 0 ? w : Transform.rotate(angle: deg * 3.141592653589793 / 180, child: w);
  }

  List<Widget> _children(WidgetNode n) {
    final children = n.children.map((c) => build(c, n)).toList();
    if (host.design && children.isEmpty) children.add(_placeholder(n));
    return children;
  }

  List<dynamic> _filteredItems(WidgetNode n, List<dynamic> items) {
    if (host.design) return items;
    final fId = p0(n, 'filterBy');
    final cId = p0(n, 'categoryBy');
    if (fId.isEmpty && cId.isEmpty) return items;
    final fn = fId.isEmpty ? null : screen.findNode(fId);
    final cn = cId.isEmpty ? null : screen.findNode(cId);
    final q = fn == null ? '' : host.controllerOf(fn).text;
    final cat = cn == null ? '' : host.valueOf(cn);
    return fsFilterList(items, q, cat);
  }

  /// When `source` is bound to a CMS/API/list variable, repeats the first child template for every item.
  List<Widget> _sourceChildren(WidgetNode n) {
    final src = p0(n, 'source');
    if (src.isNotEmpty && n.children.isNotEmpty) {
      final items = _filteredItems(n, host.listOf(n));
      final tpl = n.children.first;
      final shown = host.design ? items.take(4).toList() : items;
      return [for (var i = 0; i < shown.length; i++) _templateItem(n, tpl, shown[i], i + 1)];
    }
    return _children(n);
  }

  Widget _placeholder(WidgetNode n) => Container(
    constraints: const BoxConstraints(minHeight: 44, minWidth: 44),
    alignment: Alignment.center,
    padding: const EdgeInsets.all(6),
    decoration: BoxDecoration(
      color: Colors.grey.withValues(alpha: 0.08),
      border: Border.all(color: Colors.grey.withValues(alpha: 0.5)),
      borderRadius: BorderRadius.circular(6),
    ),
    child: Text(
      '${n.name}: widget tashlang',
      style: const TextStyle(fontSize: 11, color: Colors.grey),
      textAlign: TextAlign.center,
    ),
  );

  Widget? _single(WidgetNode n) {
    if (n.children.isNotEmpty) return build(n.children.first, n);
    // Shapes drawn on a free canvas are complete on their own — no "drop here" hint.
    final onCanvas = n.props.containsKey('stX') || n.props.containsKey('stY');
    return host.design && !onCanvas ? _placeholder(n) : null;
  }

  Widget _core(WidgetNode n) {
    final p = withTextStyle(n);
    final color = host.colorOf(n, parseHexColor(p['color']));
    switch (n.type) {
      case 'column':
      case 'row':
        final children = n.children.map((c) => build(c, n)).toList();
        if (host.design && children.isEmpty) children.add(_placeholder(n));
        final cross = crossAxisOf(p['crossAxis']);
        final spacing = numProp(p, 'spacing') ?? 0;
        Widget flex = n.type == 'column'
            ? Column(
                mainAxisAlignment: mainAxisOf(p['mainAxis']),
                crossAxisAlignment: cross,
                spacing: spacing,
                children: children,
              )
            : Row(
                mainAxisAlignment: mainAxisOf(p['mainAxis']),
                crossAxisAlignment: cross,
                spacing: spacing,
                children: children,
              );
        if (n.type == 'row' && cross == CrossAxisAlignment.stretch) {
          flex = IntrinsicHeight(child: flex);
        }
        final pad = numProp(p, 'padding') ?? 0;
        return pad > 0 ? Padding(padding: EdgeInsets.all(pad), child: flex) : flex;

      case 'container':
        final pad = numProp(p, 'padding') ?? 0;
        final margin = numProp(p, 'margin') ?? 0;
        return Container(
          width: numProp(p, 'width'),
          height: numProp(p, 'height'),
          padding: pad > 0 ? EdgeInsets.all(pad) : null,
          margin: margin > 0 ? EdgeInsets.all(margin) : null,
          alignment: alignmentOf(p['alignment']),
          decoration: p['shape'] == 'circle'
              ? BoxDecoration(color: color, shape: BoxShape.circle)
              : BoxDecoration(color: color, borderRadius: BorderRadius.circular(numProp(p, 'radius') ?? 0)),
          child: _single(n),
        );

      case 'card':
        final pad = numProp(p, 'padding') ?? 0;
        final r = numProp(p, 'radius');
        final styledBg = p['stBg'] is String && (p['stBg'] as String).isNotEmpty;
        if (kIos) {
          return Builder(
            builder: (context) {
              final dark = Theme.of(context).brightness == Brightness.dark;
              return Container(
                padding: EdgeInsets.all(pad),
                decoration: BoxDecoration(
                  color: styledBg ? Colors.transparent : (color ?? (dark ? const Color(0xFF1C1C1E) : Colors.white)),
                  borderRadius: BorderRadius.circular(r ?? 12),
                ),
                child: _single(n),
              );
            },
          );
        }
        return Card(
          elevation: styledBg ? 0 : numProp(p, 'elevation') ?? 1,
          color: styledBg ? Colors.transparent : color,
          margin: styledBg ? EdgeInsets.zero : null,
          shape: r == null ? null : RoundedRectangleBorder(borderRadius: BorderRadius.circular(r)),
          child: Padding(padding: EdgeInsets.all(pad), child: _single(n)),
        );

      case 'expanded':
        return _single(n) ?? const SizedBox.shrink();

      case 'gesture':
        final child = _single(n) ?? const SizedBox.shrink();
        if (host.design) return child;
        final en = host.enabledOf(n);
        final onTap = en && host.hasEvent(n, 'tap') ? () => host.fire(n, 'tap') : null;
        final onDoubleTap = en && host.hasEvent(n, 'doubleTap') ? () => host.fire(n, 'doubleTap') : null;
        final onLongPress = en && host.hasEvent(n, 'longPress') ? () => host.fire(n, 'longPress') : null;
        if (p['ripple'] == true) {
          final r = numProp(p, 'radius') ?? 8;
          return Material(
            type: MaterialType.transparency,
            child: InkWell(
              borderRadius: BorderRadius.circular(r),
              onTap: onTap,
              onDoubleTap: onDoubleTap,
              onLongPress: onLongPress,
              child: child,
            ),
          );
        }
        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onTap,
          onDoubleTap: onDoubleTap,
          onLongPress: onLongPress,
          child: child,
        );

      case 'spacer':
        return SizedBox(width: numProp(p, 'width'), height: numProp(p, 'height'));

      case 'divider':
        return Divider(thickness: numProp(p, 'thickness') ?? 1, color: color);

      case 'text':
        final maxLines = numProp(p, 'maxLines')?.toInt();
        return Text(
          _text(n, p['text']?.toString() ?? ''),
          textAlign: textAlignOf(p['align']),
          maxLines: maxLines != null && maxLines > 0 ? maxLines : null,
          overflow: maxLines != null && maxLines > 0 ? TextOverflow.ellipsis : null,
          style: TextStyle(
            fontSize: numProp(p, 'fontSize') ?? 16,
            color: color,
            fontWeight: fontWeightOf(p) == 'w400' ? null : fontWeightFrom(fontWeightOf(p)),
            fontStyle: p['italic'] == true ? FontStyle.italic : null,
            decoration: textDecorationOf(p['decoration']),
            letterSpacing: numProp(p, 'letterSpacing'),
            height: numProp(p, 'lineHeight'),
          ),
        );

      case 'button':
        final text = Text(_text(n, p['text']?.toString() ?? ''), maxLines: 1, softWrap: false);
        final icon = _icon(p['icon']);
        final onPressed = _press(n, 'pressed');
        final style = p['style']?.toString() ?? 'filled';
        final solid = style == 'filled' || style == 'elevated';
        final fg = parseHexColor(p['textColor']) ?? (color != null ? (solid ? Colors.white : color) : null);
        final r = numProp(p, 'radius');
        final h = numProp(p, 'height');
        final fs = numProp(p, 'fontSize');
        final shape = r == null ? null : RoundedRectangleBorder(borderRadius: BorderRadius.circular(r));
        // Yumaloq/kichik tugmalarda matn sig'ishi uchun ichki chekka kichikroq.
        final pad = r == null ? null : const EdgeInsets.symmetric(horizontal: 8);
        final size = h == null ? null : Size(64, h);
        final ts = fs == null ? null : TextStyle(fontSize: fs);
        // The icon follows the text size (smaller button → smaller icon).
        final iconSize = buttonIconSize(fs);
        final side = style == 'outlined' && color != null ? BorderSide(color: color) : null;
        final bg = solid ? color : null;
        if (kIos) {
          // iOS: CupertinoButton — filled for primary actions, plain (tinted text) otherwise.
          final label = Text(_text(n, p['text']?.toString() ?? ''), maxLines: 1, softWrap: false, style: TextStyle(color: fg, fontSize: fs?.toDouble()));
          final child = icon == null ? label : Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: iconSize ?? 20, color: fg), const SizedBox(width: 6), label]);
          final radius = r == null ? null : BorderRadius.circular(r.toDouble());
          final Widget b = solid
              ? (color == null
                    ? CupertinoButton.filled(onPressed: onPressed, borderRadius: radius, child: child)
                    : CupertinoButton(onPressed: onPressed, color: color, borderRadius: radius, child: child))
              : style == 'outlined'
              ? CupertinoButton.tinted(onPressed: onPressed, borderRadius: radius, child: child)
              : CupertinoButton(onPressed: onPressed, child: child);
          return h == null ? b : SizedBox(height: h.toDouble(), child: b);
        }
        switch (style) {
          case 'elevated':
            final s = ElevatedButton.styleFrom(
              backgroundColor: bg,
              foregroundColor: fg,
              shape: shape,
              padding: pad,
              minimumSize: size,
              textStyle: ts,
            );
            return icon == null
                ? ElevatedButton(onPressed: onPressed, style: s, child: text)
                : ElevatedButton.icon(onPressed: onPressed, style: s, icon: Icon(icon, size: iconSize), label: text);
          case 'outlined':
            final s = OutlinedButton.styleFrom(
              foregroundColor: fg,
              shape: shape,
              padding: pad,
              minimumSize: size,
              textStyle: ts,
              side: side,
            );
            return icon == null
                ? OutlinedButton(onPressed: onPressed, style: s, child: text)
                : OutlinedButton.icon(onPressed: onPressed, style: s, icon: Icon(icon, size: iconSize), label: text);
          case 'text':
            final s = TextButton.styleFrom(foregroundColor: fg, shape: shape, padding: pad, minimumSize: size, textStyle: ts);
            return icon == null
                ? TextButton(onPressed: onPressed, style: s, child: text)
                : TextButton.icon(onPressed: onPressed, style: s, icon: Icon(icon, size: iconSize), label: text);
          default:
            final s = FilledButton.styleFrom(
              backgroundColor: bg,
              foregroundColor: fg,
              shape: shape,
              padding: pad,
              minimumSize: size,
              textStyle: ts,
            );
            return icon == null
                ? FilledButton(onPressed: onPressed, style: s, child: text)
                : FilledButton.icon(onPressed: onPressed, style: s, icon: Icon(icon, size: iconSize), label: text);
        }

      case 'textfield':
        final label = fsTr(p['label']?.toString() ?? '');
        final hint = fsTr(p['hint']?.toString() ?? '');
        final obscure = p['obscure'] == true;
        final lines = obscure ? 1 : (numProp(p, 'lines')?.toInt() ?? 1).clamp(1, 20);
        final maxLength = numProp(p, 'maxLength')?.toInt();
        final r = numProp(p, 'radius');
        final variant = p['variant']?.toString() ?? 'outlined';
        final radius = BorderRadius.circular(r ?? 4);
        final fill = parseHexColor(p['fillColor']);
        final prefix = _icon(p['prefixIcon']);
        if (kIos) {
          if (variant == 'search') {
            return CupertinoSearchTextField(
              controller: host.controllerOf(n),
              enabled: host.enabledOf(n),
              placeholder: hint.isNotEmpty ? hint : (label.isEmpty ? null : label),
              onChanged: (_) => host.fire(n, 'changed'),
              onSubmitted: (_) => host.fire(n, 'submitted'),
            );
          }
          final err = host.errorOf(n);
          final field = CupertinoTextField(
            controller: host.controllerOf(n),
            enabled: host.enabledOf(n),
            placeholder: hint.isNotEmpty ? hint : (label.isEmpty ? null : label),
            obscureText: obscure,
            maxLines: lines,
            minLines: lines > 1 ? lines : null,
            maxLength: maxLength != null && maxLength > 0 ? maxLength : null,
            keyboardType: lines > 1 ? TextInputType.multiline : keyboardOf(p['keyboard']),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
            prefix: prefix == null ? null : Padding(padding: const EdgeInsets.only(left: 10), child: Icon(prefix, size: 20, color: CupertinoColors.systemGrey)),
            decoration: BoxDecoration(
              color: fill ?? CupertinoColors.tertiarySystemFill,
              borderRadius: BorderRadius.circular(r ?? 10),
              border: err == null ? null : Border.all(color: CupertinoColors.systemRed),
            ),
            onChanged: (_) => host.fire(n, 'changed'),
            onSubmitted: (_) => host.fire(n, 'submitted'),
          );
          if ((label.isEmpty || hint.isEmpty) && err == null) return field;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (label.isNotEmpty && hint.isNotEmpty)
                Padding(padding: const EdgeInsets.only(left: 4, bottom: 6), child: Text(label, style: const TextStyle(fontSize: 13, color: CupertinoColors.systemGrey))),
              field,
              if (err != null) Padding(padding: const EdgeInsets.only(left: 4, top: 4), child: Text(err, style: const TextStyle(fontSize: 12, color: CupertinoColors.systemRed))),
            ],
          );
        }
        if (variant == 'search') {
          return SearchBar(
            controller: host.controllerOf(n),
            enabled: host.enabledOf(n),
            hintText: hint.isNotEmpty ? hint : (label.isEmpty ? null : label),
            leading: Icon(prefix ?? Icons.search),
            elevation: const WidgetStatePropertyAll(0),
            backgroundColor: fill == null ? null : WidgetStatePropertyAll(fill),
            onChanged: (_) => host.fire(n, 'changed'),
            onSubmitted: (_) => host.fire(n, 'submitted'),
          );
        }
        return TextField(
          controller: host.controllerOf(n),
          enabled: host.enabledOf(n),
          obscureText: obscure,
          maxLines: lines,
          minLines: lines > 1 ? lines : null,
          maxLength: maxLength != null && maxLength > 0 ? maxLength : null,
          keyboardType: lines > 1 ? TextInputType.multiline : keyboardOf(p['keyboard']),
          decoration: InputDecoration(
            labelText: label.isEmpty ? null : label,
            hintText: hint.isEmpty ? null : hint,
            errorText: host.errorOf(n),
            prefixIcon: prefix == null ? null : Icon(prefix),
            filled: variant == 'filled' || fill != null ? true : null,
            fillColor: fill,
            border: switch (variant) {
              'underline' => const UnderlineInputBorder(),
              'filled' => OutlineInputBorder(borderRadius: radius, borderSide: BorderSide.none),
              _ => OutlineInputBorder(borderRadius: radius),
            },
          ),
          onChanged: (_) => host.fire(n, 'changed'),
          onSubmitted: (_) => host.fire(n, 'submitted'),
        );

      case 'image':
        // setImageUrl bloki va {o'zgaruvchi} shabloni ham ishlaydi.
        final url = _text(n, p['url']?.toString() ?? '');
        final w = numProp(p, 'width');
        final h = numProp(p, 'height');
        Widget broken() => Container(
          width: w,
          height: h ?? 120,
          color: Colors.grey.withValues(alpha: 0.2),
          alignment: Alignment.center,
          child: const Icon(Icons.broken_image_outlined, color: Colors.grey),
        );
        return ClipRRect(
          borderRadius: BorderRadius.circular(numProp(p, 'radius') ?? 0),
          child: url.isEmpty
              ? broken()
              : fsImageProvider(url) == null
              ? broken()
              : Image(
                  image: fsImageProvider(url)!,
                  width: w,
                  height: h,
                  fit: fitOf(p['fit']),
                  errorBuilder: (context, error, stackTrace) => broken(),
                ),
        );

      case 'icon':
        return Icon(kIcons[p['icon']] ?? Icons.star, size: numProp(p, 'size') ?? 24, color: color);

      case 'switch':
      case 'checkbox':
        final v = host.toggleOf(n);
        final enabled = host.enabledOf(n);
        void change(bool nv) {
          if (host.design) return;
          host.setToggle(n, nv);
          host.fire(n, 'changed');
        }
        return GestureDetector(
          onTap: enabled ? () => change(!v) : null,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              n.type == 'switch'
                  ? Switch.adaptive(value: v, onChanged: enabled ? change : null)
                  : Checkbox.adaptive(value: v, onChanged: enabled ? (x) => change(x ?? false) : null),
              const SizedBox(width: 8),
              Text(p['label']?.toString() ?? ''),
            ],
          ),
        );

      case 'progress':
        final v = host.valueOf(n) as num?;
        final value = v == null ? null : (v / 100).clamp(0, 1).toDouble();
        return p['style'] == 'linear'
            ? LinearProgressIndicator(color: color, value: value)
            : Center(child: CircularProgressIndicator.adaptive(valueColor: color == null ? null : AlwaysStoppedAnimation(color), value: value));

      case 'center':
        return Center(child: _single(n));

      case 'wrap':
        final children = n.children.map((c) => build(c, n)).toList();
        if (host.design && children.isEmpty) children.add(_placeholder(n));
        final wrap = Wrap(
          spacing: numProp(p, 'spacing') ?? 0,
          runSpacing: numProp(p, 'runSpacing') ?? 0,
          alignment: wrapAlignmentOf(p['alignment']),
          children: children,
        );
        final pad = numProp(p, 'padding') ?? 0;
        return pad > 0 ? Padding(padding: EdgeInsets.all(pad), child: wrap) : wrap;

      case 'listview':
        final items = _filteredItems(n, host.listOf(n));
        final height = numProp(p, 'height');
        if (n.children.isNotEmpty) {
          // Shablon: har bir element uchun bola widget daraxti chiziladi.
          final tpl = n.children.first;
          final shown = host.design ? items.take(3).toList() : items;
          final cols = (numProp(p, 'columns') ?? 1).toInt().clamp(1, 6);
          final gap = numProp(p, 'gap') ?? 8;
          final cells = [for (var i = 0; i < shown.length; i++) _templateItem(n, tpl, shown[i], i + 1)];
          final Widget body = FsGrid(columns: cols, gap: gap.toDouble(), children: cells);
          return height == null ? body : SizedBox(height: height, child: SingleChildScrollView(child: body));
        }
        final icon = p['showIcon'] == true ? Icon(kIcons[p['icon']] ?? Icons.check) : null;
        final list = ListView.separated(
          shrinkWrap: true,
          physics: height == null ? const NeverScrollableScrollPhysics() : null,
          itemCount: items.length,
          separatorBuilder: (context, i) =>
              p['dividers'] == false ? const SizedBox.shrink() : const Divider(height: 1),
          itemBuilder: (context, i) => ListTile(
            leading: icon,
            title: Text(fsStr(items[i])),
            onTap: host.design ? null : () => host.listTap(n, i + 1, items[i]),
          ),
        );
        return height == null ? list : SizedBox(height: height, child: list);

      case 'dropdown':
        final options = dropdownOptions(n);
        final value = host.valueOf(n) as String?;
        final hint = p['hint']?.toString() ?? '';
        if (kIos) {
          return FsCupertinoDropdown(
            options: options,
            value: value,
            hint: hint,
            enabled: !host.design && host.enabledOf(n),
            onChanged: (v) {
              if (host.design) return;
              host.setValue(n, v);
              host.fire(n, 'changed');
            },
          );
        }
        return DropdownButton<String>(
          isExpanded: true,
          value: options.contains(value) ? value : null,
          hint: hint.isEmpty ? null : Text(hint),
          items: [for (final o in options) DropdownMenuItem(value: o, child: Text(o))],
          onChanged: (v) {
            if (host.design) return;
            host.setValue(n, v);
            host.fire(n, 'changed');
          },
        );

      case 'chip':
        if (kIos) {
          final sel = host.toggleOf(n);
          return Builder(
            builder: (context) {
              final theme = Theme.of(context);
              final dark = theme.brightness == Brightness.dark;
              final accent = color ?? theme.colorScheme.primary;
              return Align(
                alignment: Alignment.centerLeft,
                widthFactor: 1,
                child: GestureDetector(
                  onTap: () {
                    if (host.design) return;
                    host.setToggle(n, !sel);
                    host.fire(n, 'changed');
                  },
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                    decoration: BoxDecoration(
                      color: sel ? accent : (dark ? const Color(0xFF1C1C1E) : const Color(0xFFEFEFF4)),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      p['label']?.toString() ?? '',
                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500, color: sel ? Colors.white : theme.colorScheme.onSurface),
                    ),
                  ),
                ),
              );
            },
          );
        }
        return Align(
          alignment: Alignment.centerLeft,
          widthFactor: 1,
          child: FilterChip(
            label: Text(p['label']?.toString() ?? ''),
            selected: host.toggleOf(n),
            onSelected: (v) {
              if (host.design) return;
              host.setToggle(n, v);
              host.fire(n, 'changed');
            },
          ),
        );

      case 'slider':
        final min = numProp(p, 'min') ?? 0;
        final max = numProp(p, 'max') ?? 100;
        final hi = max <= min ? min + 1 : max;
        final v = (host.valueOf(n) as num? ?? min).clamp(min, hi).toDouble();
        final div = numProp(p, 'divisions')?.toInt();
        return Slider.adaptive(
          value: v,
          min: min,
          max: hi,
          divisions: div != null && div > 0 ? div : null,
          label: p['showLabel'] == false
              ? null
              : fsStr(v.roundToDouble() == v ? v.toInt() : v.toStringAsFixed(1)),
          onChanged: host.enabledOf(n)
              ? (nv) {
                  if (host.design) return;
                  host.setValue(n, nv);
                  host.fire(n, 'changed');
                }
              : null,
        );

      case 'avatar':
        final url = _text(n, p['url']?.toString() ?? '');
        final radius = numProp(p, 'radius') ?? 28;
        return Align(
          alignment: Alignment.centerLeft,
          widthFactor: 1,
          child: CircleAvatar(
            radius: radius,
            backgroundColor: color,
            backgroundImage: fsImageProvider(url),
            // Long text (e.g. a whole name) shrinks to fit inside the circle instead of spilling out.
            child: url.isEmpty
                ? Padding(
                    padding: EdgeInsets.all(radius * 0.3),
                    child: FittedBox(fit: BoxFit.scaleDown, child: Text(_text(n, p['text']?.toString() ?? ''), maxLines: 1, softWrap: false)),
                  )
                : null,
          ),
        );

      case 'stack':
        return Stack(alignment: alignmentOf(p['alignment']) ?? Alignment.center, children: _children(n));

      case 'canvas':
        final r = numProp(p, 'radius') ?? 0;
        return Container(
          width: numProp(p, 'width') ?? 320,
          height: numProp(p, 'height') ?? 200,
          clipBehavior: p['clip'] == false ? Clip.none : Clip.antiAlias,
          decoration: BoxDecoration(color: parseHexColor(p['color']), borderRadius: r > 0 ? BorderRadius.circular(r) : null),
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              for (final c in n.children)
                Positioned(
                  left: (numProp(c.props, 'stX') ?? 0).toDouble() + host.canvasOffset(c).dx,
                  top: (numProp(c.props, 'stY') ?? 0).toDouble() + host.canvasOffset(c).dy,
                  child: _rotated(c, build(c, n)),
                ),
              if (host.design && n.children.isEmpty) Positioned.fill(child: _placeholder(n)),
              ?host.canvasOverlay(n),
            ],
          ),
        );

      case 'align':
        return Align(alignment: alignmentOf(p['alignment']) ?? Alignment.center, child: _single(n));

      case 'hscroll':
        final pad = numProp(p, 'padding') ?? 0;
        return SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: pad > 0 ? EdgeInsets.all(pad) : null,
          child: Row(
            crossAxisAlignment: crossAxisOf(p['crossAxis']),
            spacing: numProp(p, 'spacing') ?? 0,
            children: _sourceChildren(n),
          ),
        );

      case 'grid':
        final spacing = numProp(p, 'spacing') ?? 0;
        final aspect = numProp(p, 'aspect') ?? 1;
        final pad = numProp(p, 'padding') ?? 0;
        final cellH = numProp(p, 'cellHeight');
        final sizing = gridSizing(p);
        final kids = _sourceChildren(n);
        if (sizing == 'auto') {
          // Kataklar kontent balandligida: qatorlar IntrinsicHeight + teng kenglikdagi ustunlar.
          final cols = (numProp(p, 'columns') ?? 2).toInt().clamp(1, 12);
          final rows = <Widget>[
            for (var i = 0; i < kids.length; i += cols)
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: spacing,
                  children: [
                    for (var j = i; j < i + cols; j++) Expanded(child: j < kids.length ? kids[j] : const SizedBox.shrink()),
                  ],
                ),
              ),
          ];
          final col = Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: spacing, children: rows);
          return pad > 0 ? Padding(padding: EdgeInsets.all(pad), child: col) : col;
        }
        return GridView(
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: (numProp(p, 'columns') ?? 2).toInt().clamp(1, 12),
            mainAxisSpacing: spacing,
            crossAxisSpacing: spacing,
            childAspectRatio: aspect > 0 ? aspect : 1,
            mainAxisExtent: sizing == 'fixed' && cellH != null && cellH > 0 ? cellH : null,
          ),
          padding: EdgeInsets.all(pad),
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          children: kids,
        );

      case 'listtile':
        final lead = _icon(p['leading']);
        final trail = _icon(p['trailing']);
        final sub = _text(n, p['subtitle']?.toString() ?? '');
        if (kIos) {
          final tap = !host.design && host.hasEvent(n, 'tap');
          return CupertinoListTile(
            leading: lead == null ? null : Icon(lead, color: color),
            title: Text(_text(n, p['text']?.toString() ?? '')),
            subtitle: sub.isEmpty ? null : Text(sub),
            trailing: trail != null ? Icon(trail, color: CupertinoColors.systemGrey) : (host.hasEvent(n, 'tap') ? const CupertinoListTileChevron() : null),
            onTap: tap ? () => host.fire(n, 'tap') : null,
          );
        }
        return ListTile(
          leading: lead == null ? null : Icon(lead, color: color),
          title: Text(_text(n, p['text']?.toString() ?? '')),
          subtitle: sub.isEmpty ? null : Text(sub),
          trailing: trail == null ? null : Icon(trail),
          // ListTile o'zi bosilishni qabul qiladi (umumiy GestureDetector ishlatilmaydi).
          onTap: !host.design && host.hasEvent(n, 'tap') ? () => host.fire(n, 'tap') : null,
        );

      case 'iconbutton':
        final icData = _icon(p['icon']) ?? Icons.favorite;
        final labelText = host.textOf(n, p['text']?.toString() ?? '').trim();
        final size = numProp(p, 'size');
        final onPressed = _press(n, 'pressed');
        final stBtn = FsStyle.of(n);
        final stW = stBtn?.width;
        final stH = stBtn?.height;
        final hasBox = stW != null || stH != null;
        final style = p['style']?.toString() ?? 'standard';
        if (kIos) {
          return Builder(
            builder: (context) {
              final accent = color ?? Theme.of(context).colorScheme.primary;
              final filled = style == 'filled';
              final tonal = style == 'tonal';
              final outlined = style == 'outlined';
              final fg = filled ? Colors.white : accent;
              final pill = labelText.isNotEmpty || hasBox;
              return CupertinoButton(
                padding: pill ? EdgeInsets.zero : const EdgeInsets.all(8),
                minimumSize: Size(stW != null && stW.isFinite ? stW : 36, stH != null && stH.isFinite ? stH : 36),
                onPressed: onPressed,
                child: Container(
                  width: stW,
                  height: stH,
                  alignment: pill ? Alignment.center : null,
                  padding: pill
                      ? const EdgeInsets.symmetric(horizontal: 14, vertical: 8)
                      : (filled || tonal || outlined ? const EdgeInsets.all(8) : EdgeInsets.zero),
                  decoration: filled || tonal || outlined
                      ? BoxDecoration(
                          shape: pill ? BoxShape.rectangle : BoxShape.circle,
                          borderRadius: pill ? BorderRadius.circular(12) : null,
                          color: filled ? accent : (tonal ? accent.withValues(alpha: 0.14) : null),
                          border: outlined ? Border.all(color: accent, width: 1.2) : null,
                        )
                      : null,
                  child: labelText.isNotEmpty
                      ? Row(
                          mainAxisSize: MainAxisSize.min,
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(icData, size: size ?? 20, color: fg),
                            const SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                labelText,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(color: fg, fontSize: 15, fontWeight: FontWeight.w600),
                              ),
                            ),
                          ],
                        )
                      : Icon(icData, size: size ?? 22, color: fg),
                ),
              );
            },
          );
        }
        final ic = Icon(icData, size: size);
        final minSz = hasBox ? Size(stW != null && stW.isFinite ? stW : 0, stH != null && stH.isFinite ? stH : 0) : null;
        if (labelText.isNotEmpty) {
          final lbl = Text(labelText);
          final bStyle = ButtonStyle(
            minimumSize: minSz != null ? WidgetStatePropertyAll(minSz) : null,
            backgroundColor: style == 'filled' && color != null ? WidgetStatePropertyAll(color) : null,
            foregroundColor: style != 'filled' && color != null ? WidgetStatePropertyAll(color) : null,
          );
          switch (style) {
            case 'filled':
              return FilledButton.icon(onPressed: onPressed, style: bStyle, icon: ic, label: lbl);
            case 'tonal':
              return FilledButton.tonalIcon(onPressed: onPressed, style: bStyle, icon: ic, label: lbl);
            case 'outlined':
              return OutlinedButton.icon(onPressed: onPressed, style: bStyle, icon: ic, label: lbl);
            default:
              return TextButton.icon(onPressed: onPressed, style: bStyle, icon: ic, label: lbl);
          }
        }
        final icStyle = (color != null && style == 'filled') || minSz != null
            ? IconButton.styleFrom(
                backgroundColor: style == 'filled' ? color : null,
                minimumSize: minSz,
                shape: minSz != null ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)) : null,
              )
            : null;
        switch (style) {
          case 'filled':
            return IconButton.filled(onPressed: onPressed, iconSize: size, style: icStyle, icon: ic);
          case 'tonal':
            return IconButton.filledTonal(onPressed: onPressed, iconSize: size, color: color, style: icStyle, icon: ic);
          case 'outlined':
            return IconButton.outlined(onPressed: onPressed, iconSize: size, color: color, style: icStyle, icon: ic);
          default:
            return IconButton(onPressed: onPressed, iconSize: size, color: color, style: icStyle, icon: ic);
        }

      case 'tabs':
        final labels = dropdownOptions(n);
        final cur = host.valueOf(n) as String?;
        return FsTabs(
          labels: labels,
          interactive: !host.design,
          index: host.design
              ? (numProp(p, 'designTab')?.toInt() ?? 0)
              : cur == null
              ? 0
              : labels.indexOf(cur).clamp(0, labels.length),
          onChanged: (i) {
            if (host.design) return;
            host.setValue(n, labels[i]);
            host.fire(n, 'changed');
          },
          children: _children(n),
        );

      case 'pageview':
        final kids = _children(n);
        final page = host.design ? (numProp(p, 'designPage')?.toInt() ?? 0) : fsNum(host.valueOf(n)).toInt() - 1;
        return FsPager(
          page: page.clamp(0, kids.isEmpty ? 0 : kids.length - 1),
          height: numProp(p, 'height') ?? 200,
          dots: p['dots'] != false,
          interactive: !host.design,
          onChanged: (i) {
            if (host.design) return;
            host.setValue(n, i + 1);
            host.fire(n, 'changed');
          },
          children: kids,
        );

      case 'expansion':
        final lead = _icon(p['leading']);
        final titleText = _text(n, p['text']?.toString() ?? '');
        if (host.design) {
          // In design mode keep expanded and non-toggling so tapping the header selects the widget instead of collapsing.
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              IgnorePointer(
                child: ListTile(
                  leading: lead == null ? null : Icon(lead, color: color),
                  title: Text(titleText),
                  trailing: Icon(kIos ? CupertinoIcons.chevron_up : Icons.expand_less),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: _children(n)),
              ),
            ],
          );
        }
        return Material(
          type: MaterialType.transparency,
          child: ExpansionTile(
            initiallyExpanded: p['expanded'] == true,
            shape: kIos ? const Border() : null,
            collapsedShape: kIos ? const Border() : null,
            leading: lead == null ? null : Icon(lead, color: color),
            title: Text(titleText),
            childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
            children: _children(n),
          ),
        );

      case 'badge':
        final label = _text(n, p['text']?.toString() ?? '');
        return Align(
          alignment: Alignment.centerLeft,
          widthFactor: 1,
          child: Badge(
            isLabelVisible: label.isNotEmpty && label != '0',
            label: Text(label),
            backgroundColor: color,
            child: _single(n) ?? const Icon(Icons.notifications),
          ),
        );

      case 'chart':
        final items = host.listOf(n);
        final vk = p['valueKey']?.toString().trim() ?? '';
        final lk = p['labelKey']?.toString().trim() ?? '';
        return FsChart(
          values: [for (final it in items) fsNum(vk.isEmpty ? it : fsJsonGet(it, vk))],
          labels: [for (final it in items) lk.isEmpty ? '' : fsStr(fsJsonGet(it, lk))],
          line: p['kind'] == 'line',
          height: numProp(p, 'height') ?? 180,
          color: color,
        );

      case 'calendar':
        final markVar = p['marked']?.toString() ?? '';
        return FsCalendar(
          value: host.valueOf(n) as String?,
          marked: markVar.isEmpty ? const [] : host.listOf(WidgetNode(id: '${n.id}-m', type: 'listview', name: '_', props: {'source': markVar})),
          color: color,
          onChanged: host.design
              ? null
              : (v) {
                  host.setValue(n, v);
                  host.fire(n, 'changed');
                },
        );

      case 'bubble':
        return FsBubble(text: _text(n, p['text']?.toString() ?? ''), mine: p['mine'] == true, time: _text(n, p['time']?.toString() ?? ''), color: color);

      case 'stepper':
        final steps = dropdownOptions(n);
        if (steps.isEmpty) return host.design ? _placeholder(n) : const SizedBox.shrink();
        final cur = host.design
            ? (numProp(p, 'designStep')?.toInt() ?? (fsNum(host.valueOf(n)).toInt() - 1)).clamp(0, steps.length - 1)
            : (fsNum(host.valueOf(n)).toInt() - 1).clamp(0, steps.length - 1);
        final contLbl = fsTr((p['continueLabel']?.toString().trim().isNotEmpty ?? false) ? p['continueLabel'].toString() : 'Davom');
        final finLbl = fsTr((p['finishLabel']?.toString().trim().isNotEmpty ?? false) ? p['finishLabel'].toString() : 'Tugatish');
        final backLbl = fsTr((p['cancelLabel']?.toString().trim().isNotEmpty ?? false) ? p['cancelLabel'].toString() : 'Orqaga');
        if (host.design) {
          // Non-clickable headers in design mode so tapping selects the Stepper; active step's children stay editable.
          final activeBody = cur < n.children.length ? build(n.children[cur], n) : _placeholder(n);
          return Builder(
            builder: (context) {
              final accent = Theme.of(context).colorScheme.primary;
              final muted = Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.45);
              if (p['horizontal'] == true) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IgnorePointer(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        child: Row(
                          children: [
                            for (var i = 0; i < steps.length; i++) ...[
                              if (i > 0) Expanded(child: Container(height: 1.5, margin: const EdgeInsets.symmetric(horizontal: 6), color: muted.withValues(alpha: 0.35))),
                              CircleAvatar(
                                radius: 12,
                                backgroundColor: i <= cur ? accent : muted.withValues(alpha: 0.25),
                                child: i < cur
                                    ? const Icon(Icons.check, size: 14, color: Colors.white)
                                    : Text('${i + 1}', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: i <= cur ? Colors.white : muted)),
                              ),
                              const SizedBox(width: 6),
                              Flexible(
                                child: Text(
                                  steps[i],
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontSize: 12.5, fontWeight: i == cur ? FontWeight.w600 : FontWeight.w400),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                    Padding(padding: const EdgeInsets.only(top: 8), child: activeBody),
                  ],
                );
              }
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (var i = 0; i < steps.length; i++) ...[
                    IgnorePointer(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Row(
                          children: [
                            CircleAvatar(
                              radius: 13,
                              backgroundColor: i <= cur ? accent : muted.withValues(alpha: 0.25),
                              child: i < cur
                                  ? const Icon(Icons.check, size: 15, color: Colors.white)
                                  : Text('${i + 1}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: i <= cur ? Colors.white : muted)),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                steps[i],
                                style: TextStyle(fontSize: 14, fontWeight: i == cur ? FontWeight.w600 : FontWeight.w400),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    if (i == cur)
                      Padding(
                        padding: const EdgeInsets.only(left: 24, top: 4, bottom: 8),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            activeBody,
                            const SizedBox(height: 8),
                            IgnorePointer(
                              child: Row(
                                children: [
                                  FilledButton(onPressed: null, child: Text(cur == steps.length - 1 ? finLbl : contLbl)),
                                  if (cur > 0) ...[
                                    const SizedBox(width: 8),
                                    TextButton(onPressed: null, child: Text(backLbl)),
                                  ],
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ],
              );
            },
          );
        }
        void go(int i) {
          host.setValue(n, i + 1);
          host.fire(n, 'changed');
        }
        return Stepper(
          type: p['horizontal'] == true ? StepperType.horizontal : StepperType.vertical,
          physics: const NeverScrollableScrollPhysics(),
          currentStep: cur,
          onStepTapped: go,
          onStepCancel: cur <= 0 ? null : () => go(cur - 1),
          onStepContinue: () {
            if (cur < steps.length - 1) {
              go(cur + 1);
            } else {
              host.fire(n, 'finished');
            }
          },
          controlsBuilder: (_, details) => Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Row(
              children: [
                FilledButton(
                  onPressed: details.onStepContinue,
                  child: Text(cur == steps.length - 1 ? finLbl : contLbl),
                ),
                if (cur > 0) ...[
                  const SizedBox(width: 8),
                  TextButton(onPressed: details.onStepCancel, child: Text(backLbl)),
                ],
              ],
            ),
          ),
          steps: [
            for (var i = 0; i < steps.length; i++)
              Step(
                title: Text(steps[i]),
                isActive: i <= cur,
                state: i < cur ? StepState.complete : StepState.indexed,
                content: i < n.children.length ? build(n.children[i], n) : const SizedBox.shrink(),
              ),
          ],
        );

      case 'dismissible':
        final child = _single(n) ?? const SizedBox.shrink();
        if (host.design) return child;
        if (host.valueOf(n) == true) return const SizedBox.shrink();
        return Dismissible(
          key: ValueKey('dismiss-${n.id}'),
          direction: DismissDirection.endToStart,
          background: Container(
            alignment: Alignment.centerRight,
            padding: const EdgeInsets.only(right: 20),
            decoration: BoxDecoration(color: color ?? Colors.red, borderRadius: BorderRadius.circular(12)),
            child: Icon(_icon(p['icon']) ?? Icons.delete_outline, color: Colors.white),
          ),
          onDismissed: (_) {
            host.setValue(n, true);
            host.fire(n, 'dismissed');
          },
          child: child,
        );

      case 'pinfield':
        return Align(
          alignment: Alignment.centerLeft,
          widthFactor: 1,
          child: FsPinField(
            length: (numProp(p, 'length') ?? 4).toInt().clamp(1, 8),
            obscure: p['obscure'] == true,
            color: color,
            enabled: !host.design && host.enabledOf(n),
            onChanged: (v) {
              host.setValue(n, v);
              host.fire(n, 'changed');
            },
            onCompleted: (_) => host.fire(n, 'completed'),
          ),
        );

      case 'ring':
        return Align(
          alignment: Alignment.centerLeft,
          widthFactor: 1,
          child: FsRing(
            value: fsNum(host.valueOf(n)),
            size: numProp(p, 'size') ?? 120,
            thickness: numProp(p, 'thickness') ?? 12,
            label: p['label'] != false,
            color: color,
          ),
        );

      case 'qr':
        final data = _text(n, p['data']?.toString() ?? '');
        final qc = color ?? Colors.black;
        return Align(
          alignment: Alignment.centerLeft,
          widthFactor: 1,
          child: QrImageView(
            data: data.isEmpty ? ' ' : data,
            size: numProp(p, 'size') ?? 180,
            padding: EdgeInsets.zero,
            eyeStyle: QrEyeStyle(eyeShape: QrEyeShape.square, color: qc),
            dataModuleStyle: QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: qc),
          ),
        );

      case 'lottie':
        final ls = numProp(p, 'size') ?? 200;
        return Lottie.network(
          _text(n, p['url']?.toString() ?? ''),
          width: ls,
          height: ls,
          repeat: p['repeat'] != false,
          errorBuilder: (context, e, st) => SizedBox(width: ls, height: ls, child: const Icon(Icons.animation, color: Colors.grey)),
        );

      case 'map':
        final pt = LatLng((numProp(p, 'lat') ?? 41.3111).toDouble(), (numProp(p, 'lng') ?? 69.2797).toDouble());
        return ClipRRect(
          borderRadius: BorderRadius.circular(numProp(p, 'radius') ?? 16),
          child: SizedBox(
            height: numProp(p, 'height') ?? 240,
            child: FlutterMap(
              key: ValueKey('map-${pt.latitude}-${pt.longitude}-${p['zoom']}'),
              options: MapOptions(initialCenter: pt, initialZoom: (numProp(p, 'zoom') ?? 13).toDouble()),
              children: [
                TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'uz.flutsketch.preview'),
                if (p['marker'] != false)
                  MarkerLayer(
                    markers: [
                      Marker(
                        point: pt,
                        width: 40,
                        height: 40,
                        alignment: Alignment.topCenter,
                        child: const Icon(Icons.location_pin, color: Colors.red, size: 40),
                      ),
                    ],
                  ),
              ],
            ),
          ),
        );

      case 'video':
        return FsVideo(
          url: _text(n, p['url']?.toString() ?? ''),
          height: numProp(p, 'height') ?? 220,
          controls: p['controls'] != false,
          autoplay: p['autoplay'] == true && !host.design,
          loop: p['loop'] == true,
          radius: numProp(p, 'radius') ?? 16,
        );

      case 'youtube':
        return FsYouTube(
          url: _text(n, p['url']?.toString() ?? ''),
          height: numProp(p, 'height') ?? 220,
          autoplay: p['autoplay'] == true && !host.design,
          controls: p['controls'] != false,
          loop: p['loop'] == true,
          mute: p['mute'] == true,
          radius: numProp(p, 'radius') ?? 14,
          design: host.design,
        );

      case 'webview':
        return FsWebViewWidget(
          url: _text(n, p['url']?.toString() ?? ''),
          height: numProp(p, 'height') ?? 400,
          design: host.design,
        );

      case 'component':
        final c = host.screenById(instanceTarget(n)) ?? host.screenById(p['ref']?.toString() ?? '');
        if (c == null || !c.isComponent || _depth > 6) {
          return host.design ? _placeholder(n) : const SizedBox.shrink();
        }
        // Inside a list template, parameters like {item.name} take the current item's values.
        final scope = _scope;
        final inst = scope == null
            ? n
            : WidgetNode(
                id: n.id,
                type: n.type,
                name: n.name,
                props: {for (final e in n.props.entries) e.key: e.key.startsWith('p_') && e.value is String ? _itemTokens(e.value as String, scope) : e.value},
                children: n.children,
              );
        final inner = NodeRenderer(c, InstanceHost(host, c, inst)).._depth = _depth + 1;
        return inner.build(c.root, null);

      case 'code':
        final orig = n.children.isEmpty ? null : build(n.children.first, n);
        final src = (p['code']?.toString() ?? '').trim();
        if (orig != null) {
          if (!host.design) return orig;
          return Stack(
            clipBehavior: Clip.none,
            children: [
              orig,
              Positioned(
                top: -6,
                right: -6,
                child: IgnorePointer(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                    decoration: BoxDecoration(color: const Color(0xFF1F6FEB), borderRadius: BorderRadius.circular(6)),
                    child: const Text('</>', style: TextStyle(fontSize: 10, color: Colors.white, fontWeight: FontWeight.w700)),
                  ),
                ),
              ),
            ],
          );
        }
        return Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0xFF0D1117),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Text(
            src.isEmpty ? '</> Dart' : src,
            maxLines: 6,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontFamily: 'monospace', fontSize: 11, color: Color(0xFFE6EDF3)),
          ),
        );

      case 'richtext':
        return FsRichText(
          _text(n, p['text']?.toString() ?? ''),
          align: textAlignOf(p['align']),
          style: TextStyle(fontSize: numProp(p, 'fontSize') ?? 16, color: color),
        );

      case 'choicechips':
        return FsChoiceChips(
          options: dropdownOptions(n),
          value: host.valueOf(n) as String?,
          color: color,
          onChanged: (v) {
            if (host.design) return;
            host.setValue(n, v);
            host.fire(n, 'changed');
          },
        );

      case 'datefield':
        return FsDateField(
          value: host.valueOf(n) as String?,
          label: p['label']?.toString() ?? '',
          enabled: host.enabledOf(n) && !host.design,
          onChanged: (v) {
            host.setValue(n, v);
            host.fire(n, 'changed');
          },
        );

      case 'skeleton':
        return FsSkeleton(
          lines: (numProp(p, 'lines') ?? 3).toInt().clamp(1, 20),
          height: numProp(p, 'height') ?? 14,
          width: numProp(p, 'width'),
          radius: numProp(p, 'radius') ?? 8,
        );

      case 'tooltip':
        return Tooltip(message: _text(n, p['message']?.toString() ?? ''), child: _single(n));

      case 'table':
        final rowsSrc = host.listOf(n);
        final cols = fsTableColumns(p['columns']?.toString() ?? '');
        final sample = host.design && rowsSrc.isEmpty;
        return FsTable(
          columns: [for (final c in cols) c.$1],
          rows: sample
              ? [for (var r = 1; r <= 3; r++) [for (final c in cols) '${c.$1} $r']]
              : [for (final it in rowsSrc) [for (final c in cols) fsStr(c.$2.isEmpty ? it : fsJsonGet(it, c.$2))]],
          striped: p['striped'] != false,
          color: color,
        );

      case 'carousel':
        final kids = _sourceChildren(n);
        final r = numProp(p, 'radius') ?? 20;
        return SizedBox(
          height: numProp(p, 'height') ?? 200,
          child: CarouselView(
            itemExtent: numProp(p, 'itemWidth') ?? 280,
            shrinkExtent: 120,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(r)),
            children: kids,
          ),
        );

      case 'heatmap':
        final cells = host.listOf(n);
        final hk = p['valueKey']?.toString().trim() ?? '';
        final hl = p['labelKey']?.toString().trim() ?? '';
        return FsHeatmap(
          values: [for (final it in cells) fsNum(hk.isEmpty ? it : fsJsonGet(it, hk))],
          labels: [for (final it in cells) hl.isEmpty ? '' : fsStr(fsJsonGet(it, hl))],
          cell: numProp(p, 'cell') ?? 12,
          gap: numProp(p, 'gap') ?? 3,
          legend: p['legend'] != false,
          color: color,
        );

      case 'rating':
        final max = (numProp(p, 'max') ?? 5).toInt().clamp(1, 10);
        return Align(
          alignment: Alignment.centerLeft,
          widthFactor: 1,
          child: FsRating(
            value: fsNum(host.valueOf(n)),
            max: max,
            size: numProp(p, 'size') ?? 28,
            color: color,
            onChanged: host.design || p['editable'] == false
                ? null
                : (v) {
                    host.setValue(n, v);
                    host.fire(n, 'changed');
                  },
          ),
        );

      case 'radio':
        final opts = dropdownOptions(n);
        final curVal = host.valueOf(n) as String?;
        if (kIos) {
          return Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final o in opts)
                CupertinoListTile(
                  title: Text(o),
                  trailing: curVal == o ? const Icon(CupertinoIcons.check_mark, size: 18) : null,
                  onTap: host.design
                      ? null
                      : () {
                          host.setValue(n, o);
                          host.fire(n, 'changed');
                        },
                ),
            ],
          );
        }
        return RadioGroup<String>(
          groupValue: curVal,
          onChanged: (v) {
            if (host.design) return;
            host.setValue(n, v);
            host.fire(n, 'changed');
          },
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final o in opts)
                RadioListTile<String>(value: o, title: Text(o), contentPadding: EdgeInsets.zero, dense: true),
            ],
          ),
        );

      case 'segmented':
        final options = dropdownOptions(n);
        if (options.isEmpty) return host.design ? _placeholder(n) : const SizedBox.shrink();
        final value = host.valueOf(n) as String?;
        if (kIos) {
          return CupertinoSlidingSegmentedControl<String>(
            groupValue: value,
            children: {for (final o in options) o: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), child: Text(o))},
            onValueChanged: (v) {
              if (host.design) return;
              host.setValue(n, v);
              host.fire(n, 'changed');
            },
          );
        }
        return SegmentedButton<String>(
          emptySelectionAllowed: true,
          showSelectedIcon: false,
          segments: [for (final o in options) ButtonSegment(value: o, label: Text(o))],
          selected: value == null ? <String>{} : {value},
          onSelectionChanged: (v) {
            if (host.design) return;
            host.setValue(n, v.isEmpty ? null : v.first);
            host.fire(n, 'changed');
          },
        );
    }
    return const SizedBox.shrink();
  }
}

/// Ekran Scaffold'i: dizayn va preview uchun bir xil.
/// Preview status bar ikonkalari: true — oq (qorong'i fon ustida). Studiyaga yuboriladi.
final ValueNotifier<bool> statusBarLight = ValueNotifier(false);

/// Ekran status bar ikonkalari oq bo'lishi kerakmi (statusBar: auto | light | dark).
bool screenStatusLight(ScreenModel s, ThemeData theme, Color? bg) {
  if (s.statusBar == 'light') return true;
  if (s.statusBar == 'dark') return false;
  if (s.showAppBar && !s.edgeToEdge) {
    return !isLightColor(theme.appBarTheme.backgroundColor ?? theme.colorScheme.surface);
  }
  if (s.bgImage.isNotEmpty) return true;
  return !isLightColor(bg ?? theme.scaffoldBackgroundColor);
}

Widget buildScreenScaffold(ScreenModel s, RenderHost host, Project p) {
  kIos = p.isIos;
  return Builder(
    builder: (context) {
      final theme = Theme.of(context);
      final bg = host.bgOf(s);
      final light = screenStatusLight(s, theme, bg);
      WidgetsBinding.instance.addPostFrameCallback((_) => statusBarLight.value = light);
      return _screenScaffold(s, host, p, context, bg);
    },
  );
}

/// The AppBar, selectable in the designer (keeps its preferred size).
PreferredSizeWidget? _designBar(RenderHost host, PreferredSizeWidget? bar) {
  if (bar == null || !host.design) return bar;
  return PreferredSize(preferredSize: bar.preferredSize, child: designPart(host, '__appbar', bar));
}

Widget _screenScaffold(ScreenModel s, RenderHost host, Project p, BuildContext context, Color? bg) {
  final nav = p.navFor(s);
  final drawer = p.drawerFor(s);
  final image = fsImageProvider(s.bgImage);
  final navIndex = nav.indexWhere((i) => i.screen == s.id);
  final fabIcon = kIcons[s.fabIcon];
  void onFab() {
    if (host.design) return host.selectPart('__fab');
    host.screenEvent(screenFabEvent);
  }

  final edge = s.edgeToEdge && s.showAppBar;
  final scaffold = Scaffold(
    backgroundColor: image != null ? Colors.transparent : bg,
    extendBodyBehindAppBar: edge,
    appBar: _designBar(host, s.showAppBar && kIos
        ? CupertinoNavigationBar(
            middle: Text(fsTr(host.titleOf(s))),
            leading: drawer.isNotEmpty
                ? Builder(
                    builder: (c) => CupertinoButton(
                      padding: EdgeInsets.zero,
                      onPressed: host.design ? null : () => Scaffold.of(c).openDrawer(),
                      child: const Icon(CupertinoIcons.bars, size: 22),
                    ),
                  )
                : null,
            automaticallyImplyLeading: !host.design && drawer.isEmpty,
            backgroundColor: edge ? const Color(0x00000000) : null,
            border: edge ? null : const Border(bottom: BorderSide(color: Color(0x4D000000), width: 0)),
          )
        : s.showAppBar
        ? AppBar(
            title: Text(fsTr(host.titleOf(s))),
            automaticallyImplyLeading: !host.design || drawer.isNotEmpty,
            backgroundColor: edge ? Colors.transparent : null,
            elevation: edge ? 0 : null,
            scrolledUnderElevation: edge ? 0 : null,
          )
        : null),
    drawer: drawer.isEmpty
        ? null
        : NavigationDrawer(
            selectedIndex: drawer.indexWhere((i) => i.screen == s.id).clamp(0, drawer.length - 1),
            onDestinationSelected: (i) {
              Navigator.of(context).pop();
              if (!host.design && drawer[i].screen != s.id) host.navTo(drawer[i].screen);
            },
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(28, 20, 16, 12),
                child: Text(
                  p.drawerTitle.isEmpty ? p.name : p.drawerTitle,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ),
              for (final i in drawer)
                NavigationDrawerDestination(icon: Icon(kIcons[i.icon] ?? Icons.circle), label: Text(fsTr(i.label))),
            ],
          ),
    body: SafeArea(child: NodeRenderer(s, host).buildBody()),
    floatingActionButton: fabIcon == null
        ? null
        : designPart(
            host,
            '__fab',
            kIos
                ? _iosFab(context, fabIcon, s.fabLabel, onFab)
                : s.fabLabel.isEmpty
                ? FloatingActionButton(onPressed: onFab, child: Icon(fabIcon))
                : FloatingActionButton.extended(onPressed: onFab, icon: Icon(fabIcon), label: Text(s.fabLabel)),
          ),
    bottomNavigationBar: nav.isEmpty
        ? null
        : host.design
        ? designPart(host, '__nav', _bottomBar(nav, navIndex, host, s))
        : _bottomBar(nav, navIndex, host, s),
  );
  return _withBgImage(scaffold, image, bg, s, context);
}

Widget _iosFab(BuildContext context, IconData icon, String label, VoidCallback onPressed) {
  final primary = Theme.of(context).colorScheme.primary;
  return Container(
    decoration: BoxDecoration(
      color: primary,
      borderRadius: BorderRadius.circular(28),
      boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 14, offset: Offset(0, 6))],
    ),
    child: CupertinoButton(
      padding: label.isEmpty ? const EdgeInsets.all(15) : const EdgeInsets.symmetric(horizontal: 18, vertical: 13),
      minimumSize: const Size(52, 52),
      borderRadius: BorderRadius.circular(28),
      onPressed: onPressed,
      child: label.isEmpty
          ? Icon(icon, color: Colors.white, size: 24)
          : Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, color: Colors.white, size: 20),
                const SizedBox(width: 8),
                Text(label, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600)),
              ],
            ),
    ),
  );
}

Widget _bottomBar(List<NavItem> nav, int navIndex, RenderHost host, ScreenModel s) {
  return kIos
        ? CupertinoTabBar(
            currentIndex: navIndex < 0 ? 0 : navIndex,
            onTap: (i) {
              if (!host.design && nav[i].screen != s.id) host.navTo(nav[i].screen);
            },
            items: [
              for (final i in nav) BottomNavigationBarItem(icon: Icon(kIcons[i.icon] ?? Icons.circle), label: fsTr(i.label)),
            ],
          )
        : NavigationBar(
            selectedIndex: navIndex < 0 ? 0 : navIndex,
            onDestinationSelected: (i) {
              if (!host.design && nav[i].screen != s.id) host.navTo(nav[i].screen);
            },
            destinations: [
              for (final i in nav) NavigationDestination(icon: Icon(kIcons[i.icon] ?? Icons.circle), label: fsTr(i.label)),
            ],
          );
}

Widget _withBgImage(Widget scaffold, ImageProvider? image, Color? bg, ScreenModel s, BuildContext context) {
  if (image == null) return scaffold;
  // Fon rasmi butun ekranni (status bar ostini ham) qoplaydi.
  return DecoratedBox(
    decoration: BoxDecoration(
      color: bg ?? Theme.of(context).scaffoldBackgroundColor,
      image: DecorationImage(
        image: image,
        fit: BoxFit.cover,
        onError: (error, stack) {},
        colorFilter: s.bgDim > 0
            ? ColorFilter.mode(Colors.black.withValues(alpha: s.bgDim.clamp(0, 90) / 100), BlendMode.darken)
            : null,
      ),
    ),
    child: scaffold,
  );
}

/// Renders a component instance: parameters come from the instance, the rest from the
/// outer host. Inside an instance nothing is selectable and blocks do not run.
class InstanceHost extends RenderHost {
  InstanceHost(this.outer, this.component, this.instance);
  final RenderHost outer;
  final ScreenModel component;
  final WidgetNode instance;

  @override
  bool get design => outer.design;

  Object? _param(String name) {
    for (final v in component.variables) {
      if (v.name != name) continue;
      final o = instanceParam(instance, name);
      return initialValue(v.type, o == null ? v.initial : outer.textOf(instance, o));
    }
    return null;
  }

  @override
  String textOf(WidgetNode n, String template) => interpolate(template, (name) => _param(name) ?? '{$name}');

  @override
  bool visibleOf(WidgetNode n) => n.props['visible'] != false;

  @override
  TextEditingController controllerOf(WidgetNode n) => outer.controllerOf(n);

  @override
  bool toggleOf(WidgetNode n) => n.props['value'] == true;

  @override
  void setToggle(WidgetNode n, bool v) {}

  @override
  bool hasEvent(WidgetNode n, String event) => false;

  @override
  void fire(WidgetNode n, String event) {}

  @override
  List<dynamic> listOf(WidgetNode n) {
    final name = n.props['source']?.toString() ?? '';
    for (final v in component.variables) {
      if (v.name == name) {
        final init = initialValue(v.type, v.initial);
        if (init is List) return init;
      }
    }
    return const [];
  }

  @override
  ScreenModel? screenById(String id) => outer.screenById(id);
}

String p0(WidgetNode n, String k) => n.props[k]?.toString() ?? '';
