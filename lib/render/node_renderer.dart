import 'package:flutter/material.dart';

import '../model/project.dart';
import '../model/widget_catalog.dart';
import '../model/tree_ops.dart';
import '../runtime/values.dart' show fsStr;
import 'flutter_bits.dart';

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

  /// "setColor" bloki bilan o'zgartirilgan rang.
  Color? colorOf(WidgetNode n, Color? base) => base;
}

ThemeData projectTheme(Project p) => ThemeData(
  colorScheme: ColorScheme.fromSeed(
    seedColor: parseHexColor(p.primaryColor) ?? Colors.indigo,
    brightness: p.dark ? Brightness.dark : Brightness.light,
  ),
  useMaterial3: true,
);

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
  'centerLeft' => Alignment.centerLeft,
  'bottomCenter' => Alignment.bottomCenter,
  _ => null,
};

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

  Widget buildBody() {
    final root = build(screen.root, null);
    return screen.scrollable ? SingleChildScrollView(child: root) : root;
  }

  Widget build(WidgetNode n, WidgetNode? parent) {
    final spec = specOf(n.type);
    Widget w = _core(n);

    final hasVisible = spec.props.any((p) => p.key == 'visible');
    if (hasVisible) {
      if (host.design) {
        if (n.props['visible'] == false) w = Opacity(opacity: 0.35, child: w);
      } else {
        w = Visibility(visible: host.visibleOf(n), child: w);
      }
    }

    if (!host.design && spec.events.any((e) => e.key == 'tap') && host.hasEvent(n, 'tap')) {
      w = GestureDetector(onTap: () => host.fire(n, 'tap'), child: w);
    }

    w = host.decorate(n, w, parent);

    if (n.type == 'expanded' && expandedAllowed(screen, parent)) {
      w = Expanded(flex: (numProp(n.props, 'flex') ?? 1).toInt().clamp(1, 99), child: w);
    }
    return w;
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
    return host.design ? _placeholder(n) : null;
  }

  Widget _core(WidgetNode n) {
    final p = n.props;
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
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(numProp(p, 'radius') ?? 0),
          ),
          child: _single(n),
        );

      case 'card':
        final pad = numProp(p, 'padding') ?? 0;
        return Card(
          elevation: numProp(p, 'elevation') ?? 1,
          color: color,
          child: Padding(padding: EdgeInsets.all(pad), child: _single(n)),
        );

      case 'expanded':
        return _single(n) ?? const SizedBox.shrink();

      case 'spacer':
        return SizedBox(width: numProp(p, 'width'), height: numProp(p, 'height'));

      case 'divider':
        return Divider(thickness: numProp(p, 'thickness') ?? 1, color: color);

      case 'text':
        return Text(
          host.textOf(n, p['text']?.toString() ?? ''),
          textAlign: textAlignOf(p['align']),
          style: TextStyle(
            fontSize: numProp(p, 'fontSize') ?? 16,
            color: color,
            fontWeight: p['bold'] == true ? FontWeight.bold : null,
          ),
        );

      case 'button':
        final label = Text(host.textOf(n, p['text']?.toString() ?? ''));
        void onPressed() {
          if (!host.design) host.fire(n, 'pressed');
        }
        switch (p['style']) {
          case 'elevated':
            return ElevatedButton(
              onPressed: onPressed,
              style: color == null
                  ? null
                  : ElevatedButton.styleFrom(backgroundColor: color, foregroundColor: Colors.white),
              child: label,
            );
          case 'outlined':
            return OutlinedButton(
              onPressed: onPressed,
              style: color == null ? null : OutlinedButton.styleFrom(foregroundColor: color),
              child: label,
            );
          case 'text':
            return TextButton(
              onPressed: onPressed,
              style: color == null ? null : TextButton.styleFrom(foregroundColor: color),
              child: label,
            );
          default:
            return FilledButton(
              onPressed: onPressed,
              style: color == null
                  ? null
                  : FilledButton.styleFrom(backgroundColor: color, foregroundColor: Colors.white),
              child: label,
            );
        }

      case 'textfield':
        final label = p['label']?.toString() ?? '';
        final hint = p['hint']?.toString() ?? '';
        return TextField(
          controller: host.controllerOf(n),
          obscureText: p['obscure'] == true,
          keyboardType: keyboardOf(p['keyboard']),
          decoration: InputDecoration(
            labelText: label.isEmpty ? null : label,
            hintText: hint.isEmpty ? null : hint,
            border: const OutlineInputBorder(),
          ),
          onChanged: (_) => host.fire(n, 'changed'),
          onSubmitted: (_) => host.fire(n, 'submitted'),
        );

      case 'image':
        // setImageUrl bloki va {o'zgaruvchi} shabloni ham ishlaydi.
        final url = host.textOf(n, p['url']?.toString() ?? '');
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
              : Image.network(
                  url,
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
        void change(bool nv) {
          if (host.design) return;
          host.setToggle(n, nv);
          host.fire(n, 'changed');
        }
        return GestureDetector(
          onTap: () => change(!v),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              n.type == 'switch'
                  ? Switch(value: v, onChanged: change)
                  : Checkbox(value: v, onChanged: (x) => change(x ?? false)),
              const SizedBox(width: 8),
              Text(p['label']?.toString() ?? ''),
            ],
          ),
        );

      case 'progress':
        return p['style'] == 'linear'
            ? LinearProgressIndicator(color: color)
            : Center(child: CircularProgressIndicator(color: color));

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
        final items = host.listOf(n);
        final height = numProp(p, 'height');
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
        return Slider(
          value: v,
          min: min,
          max: hi,
          divisions: div != null && div > 0 ? div : null,
          label: p['showLabel'] == false
              ? null
              : fsStr(v.roundToDouble() == v ? v.toInt() : v.toStringAsFixed(1)),
          onChanged: (nv) {
            if (host.design) return;
            host.setValue(n, nv);
            host.fire(n, 'changed');
          },
        );

      case 'avatar':
        final url = p['url']?.toString() ?? '';
        return Align(
          alignment: Alignment.centerLeft,
          widthFactor: 1,
          child: CircleAvatar(
            radius: numProp(p, 'radius') ?? 28,
            backgroundColor: color,
            backgroundImage: url.isEmpty ? null : NetworkImage(url),
            child: url.isEmpty ? Text(host.textOf(n, p['text']?.toString() ?? '')) : null,
          ),
        );
    }
    return const SizedBox.shrink();
  }
}

/// Ekran Scaffold'i: dizayn va preview uchun bir xil.
Widget buildScreenScaffold(ScreenModel s, RenderHost host) {
  return Scaffold(
    backgroundColor: parseHexColor(s.bgColor),
    appBar: s.showAppBar ? AppBar(title: Text(s.title), automaticallyImplyLeading: !host.design) : null,
    body: SafeArea(child: NodeRenderer(s, host).buildBody()),
  );
}
