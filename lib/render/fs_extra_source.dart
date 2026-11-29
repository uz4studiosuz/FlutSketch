// Eksport qilinadigan lib/fs_extra.dart — fs_extra.dart bilan bir xil (testda tekshiriladi).
// ignore_for_file: prefer_single_quotes
const fsExtraSource = r'''
// FlutterSketch: qo'shimcha widgetlar (TabBar, PageView, grafik, reyting).
// Eksport qilingan ilovadagi lib/fs_extra.dart aynan shu fayl (fs_extra_source.dart).
import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Yorliqlar (TabBar) va tanlangan yorliq sahifasi.
class FsTabs extends StatelessWidget {
  const FsTabs({super.key, required this.labels, required this.index, required this.onChanged, required this.children});
  final List<String> labels;
  final int index;
  final ValueChanged<int> onChanged;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    if (labels.isEmpty) return const SizedBox.shrink();
    final i = index.clamp(0, labels.length - 1);
    return DefaultTabController(
      key: ValueKey('${labels.length}:$i'),
      length: labels.length,
      initialIndex: i,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          TabBar(
            isScrollable: labels.length > 4,
            tabs: [for (final l in labels) Tab(text: l)],
            onTap: onChanged,
          ),
          if (i < children.length) Padding(padding: const EdgeInsets.only(top: 12), child: children[i]),
        ],
      ),
    );
  }
}

/// Sahifalab suriladigan karusel (PageView) va nuqtali ko'rsatkich.
class FsPager extends StatefulWidget {
  const FsPager({
    super.key,
    required this.page,
    required this.height,
    required this.dots,
    required this.onChanged,
    required this.children,
  });

  /// Joriy sahifa (0 dan).
  final int page;
  final double height;
  final bool dots;
  final ValueChanged<int> onChanged;
  final List<Widget> children;

  @override
  State<FsPager> createState() => _FsPagerState();
}

class _FsPagerState extends State<FsPager> {
  late final PageController _ctl = PageController(initialPage: widget.page);
  int _shown = 0;

  @override
  void initState() {
    super.initState();
    _shown = widget.page;
  }

  @override
  void didUpdateWidget(FsPager old) {
    super.didUpdateWidget(old);
    if (widget.page != _shown && _ctl.hasClients) {
      _shown = widget.page;
      _ctl.animateToPage(widget.page, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
    }
  }

  @override
  void dispose() {
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final n = widget.children.length;
    final color = Theme.of(context).colorScheme.primary;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox(
          height: widget.height,
          child: PageView(
            controller: _ctl,
            onPageChanged: (i) {
              _shown = i;
              widget.onChanged(i);
            },
            children: widget.children,
          ),
        ),
        if (widget.dots && n > 1)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              spacing: 6,
              children: [
                for (var i = 0; i < n; i++)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 200),
                    width: i == widget.page ? 18 : 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: i == widget.page ? color : color.withValues(alpha: 0.25),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}

/// GitHub-style activity heatmap: one cell per day (oldest → newest), weeks as columns of 7.
/// Values are completion percents (0–100) mapped to 5 levels; tap a cell for its label.
class FsHeatmap extends StatelessWidget {
  const FsHeatmap({super.key, required this.values, required this.labels, this.color, this.cell = 12, this.gap = 3, this.legend = true});
  final List<num> values;
  final List<String> labels;
  final Color? color;
  final double cell;
  final double gap;
  final bool legend;

  /// 0: none, 1: 1–25%, 2: 26–50%, 3: 51–80%, 4: 81–100%.
  static int level(num v) => v <= 0 ? 0 : (v <= 25 ? 1 : (v <= 50 ? 2 : (v <= 80 ? 3 : 4)));

  String _tip(int i) {
    final pct = '${values[i].round()}%';
    final l = i < labels.length ? labels[i] : '';
    return l.isEmpty ? pct : '$l — $pct';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final base = color ?? theme.colorScheme.primary;
    final shades = [
      theme.colorScheme.onSurface.withValues(alpha: 0.08),
      base.withValues(alpha: 0.3),
      base.withValues(alpha: 0.5),
      base.withValues(alpha: 0.75),
      base,
    ];
    final weeks = (values.length / 7).ceil();
    Widget box(Color c) => Container(
      width: cell,
      height: cell,
      decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(cell / 5)),
    );
    final grid = SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      reverse: true, // the newest days are visible first
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var w = 0; w < weeks; w++)
            Padding(
              padding: EdgeInsets.only(right: w == weeks - 1 ? 0 : gap),
              child: Column(
                children: [
                  for (var d = 0; d < 7; d++)
                    Padding(
                      padding: EdgeInsets.only(bottom: d == 6 ? 0 : gap),
                      child: w * 7 + d >= values.length
                          ? SizedBox(width: cell, height: cell)
                          : Tooltip(
                              triggerMode: TooltipTriggerMode.tap,
                              message: _tip(w * 7 + d),
                              child: box(shades[level(values[w * 7 + d])]),
                            ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
    if (!legend) return grid;
    final ink = theme.textTheme.bodySmall?.color ?? Colors.grey;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        grid,
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            Text('0%', style: TextStyle(fontSize: 10, color: ink)),
            const SizedBox(width: 4),
            for (final c in shades) Padding(padding: const EdgeInsets.symmetric(horizontal: 1.5), child: box(c)),
            const SizedBox(width: 4),
            Text('100%', style: TextStyle(fontSize: 10, color: ink)),
          ],
        ),
      ],
    );
  }
}

/// Ustunli yoki chiziqli grafik.
class FsChart extends StatelessWidget {
  const FsChart({super.key, required this.values, required this.labels, required this.line, required this.height, this.color});
  final List<num> values;
  final List<String> labels;
  final bool line;
  final double height;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SizedBox(
      height: height,
      child: CustomPaint(
        painter: _FsChartPainter(
          values,
          labels,
          line,
          color ?? theme.colorScheme.primary,
          theme.textTheme.bodySmall?.color ?? Colors.grey,
        ),
        size: Size.infinite,
      ),
    );
  }
}

class _FsChartPainter extends CustomPainter {
  _FsChartPainter(this.values, this.labels, this.line, this.color, this.ink);
  final List<num> values;
  final List<String> labels;
  final bool line;
  final Color color;
  final Color ink;

  @override
  void paint(Canvas canvas, Size size) {
    if (values.isEmpty) return;
    final hasLabels = labels.any((l) => l.isNotEmpty);
    final bottom = hasLabels ? 18.0 : 0.0;
    final h = size.height - bottom - 14;
    final maxV = values.map((v) => v.toDouble()).fold<double>(0, math.max);
    final top = maxV <= 0 ? 1.0 : maxV;
    final n = values.length;
    final slot = size.width / n;
    final grid = Paint()
      ..color = ink.withValues(alpha: 0.15)
      ..strokeWidth = 1;
    for (var g = 0; g <= 4; g++) {
      final y = 14 + h * g / 4;
      canvas.drawLine(Offset(0, y), Offset(size.width, y), grid);
    }
    Offset point(int i) => Offset(slot * i + slot / 2, 14 + h - h * (values[i].toDouble().clamp(0, top) / top));
    if (line) {
      final path = Path()..moveTo(point(0).dx, point(0).dy);
      for (var i = 1; i < n; i++) {
        path.lineTo(point(i).dx, point(i).dy);
      }
      canvas.drawPath(
        path,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3
          ..strokeJoin = StrokeJoin.round,
      );
      for (var i = 0; i < n; i++) {
        canvas.drawCircle(point(i), 4, Paint()..color = color);
      }
    } else {
      final w = math.min(slot * 0.6, 48.0);
      for (var i = 0; i < n; i++) {
        final p = point(i);
        canvas.drawRRect(
          RRect.fromRectAndCorners(
            Rect.fromLTRB(p.dx - w / 2, p.dy, p.dx + w / 2, 14 + h),
            topLeft: const Radius.circular(6),
            topRight: const Radius.circular(6),
          ),
          Paint()..color = color,
        );
      }
    }
    for (var i = 0; i < n; i++) {
      final v = values[i];
      final text = v == v.roundToDouble() ? '${v.round()}' : v.toStringAsFixed(1);
      _label(canvas, text, Offset(point(i).dx, point(i).dy - 13), 10);
      if (hasLabels && i < labels.length) _label(canvas, labels[i], Offset(point(i).dx, size.height - 15), 11);
    }
  }

  void _label(Canvas canvas, String text, Offset at, double size) {
    final tp = TextPainter(
      text: TextSpan(text: text, style: TextStyle(color: ink, fontSize: size)),
      textDirection: TextDirection.ltr,
      maxLines: 1,
      ellipsis: '…',
    )..layout(maxWidth: 80);
    tp.paint(canvas, Offset(at.dx - tp.width / 2, at.dy));
  }

  @override
  bool shouldRepaint(_FsChartPainter old) =>
      old.values != values || old.labels != labels || old.line != line || old.color != color;
}

/// Yulduzcha reyting.
class FsRating extends StatelessWidget {
  const FsRating({super.key, required this.value, required this.max, required this.size, this.color, this.onChanged});
  final num value;
  final int max;
  final double size;
  final Color? color;
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) {
    final c = color ?? const Color(0xFFFFB300);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 1; i <= max; i++)
          GestureDetector(
            onTap: onChanged == null ? null : () => onChanged!(i),
            child: Icon(
              value >= i ? Icons.star_rounded : (value >= i - 0.5 ? Icons.star_half_rounded : Icons.star_outline_rounded),
              color: c,
              size: size,
            ),
          ),
      ],
    );
  }
}

/// Paydo bo'lish animatsiyasi: fade | slideUp | slideLeft | scale | bounce.
class FsAnimIn extends StatefulWidget {
  const FsAnimIn({super.key, required this.kind, required this.ms, this.delay = 0, required this.child});
  final String kind;
  final int ms;
  final int delay;
  final Widget child;

  @override
  State<FsAnimIn> createState() => _FsAnimInState();
}

class _FsAnimInState extends State<FsAnimIn> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: Duration(milliseconds: widget.ms.clamp(50, 5000)));

  @override
  void initState() {
    super.initState();
    if (widget.delay > 0) {
      Future<void>.delayed(Duration(milliseconds: widget.delay), () {
        if (mounted) _c.forward();
      });
    } else {
      _c.forward();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final curve = CurvedAnimation(parent: _c, curve: widget.kind == 'bounce' ? Curves.elasticOut : Curves.easeOutCubic);
    final fade = CurvedAnimation(parent: _c, curve: Curves.easeOut);
    return AnimatedBuilder(
      animation: _c,
      child: widget.child,
      builder: (context, child) {
        final t = curve.value;
        Widget w = child!;
        switch (widget.kind) {
          case 'slideUp':
            w = Transform.translate(offset: Offset(0, 40 * (1 - t)), child: w);
          case 'slideLeft':
            w = Transform.translate(offset: Offset(60 * (1 - t), 0), child: w);
          case 'scale':
          case 'bounce':
            w = Transform.scale(scale: 0.6 + 0.4 * t, child: w);
        }
        return Opacity(opacity: fade.value.clamp(0.0, 1.0), child: w);
      },
    );
  }
}

/// Ekranlar orasidagi o'tish: material | fade | slide | up | none.
Route<void> fsRoute(Widget page, String kind) {
  if (kind == 'material' || kind.isEmpty) return MaterialPageRoute<void>(builder: (_) => page);
  return PageRouteBuilder<void>(
    pageBuilder: (context, a, b) => page,
    transitionDuration: Duration(milliseconds: kind == 'none' ? 0 : 320),
    reverseTransitionDuration: Duration(milliseconds: kind == 'none' ? 0 : 260),
    transitionsBuilder: (context, a, b, child) {
      final c = CurvedAnimation(parent: a, curve: Curves.easeOutCubic);
      switch (kind) {
        case 'fade':
          return FadeTransition(opacity: c, child: child);
        case 'slide':
          return SlideTransition(position: Tween(begin: const Offset(1, 0), end: Offset.zero).animate(c), child: child);
        case 'up':
          return SlideTransition(
            position: Tween(begin: const Offset(0, 0.25), end: Offset.zero).animate(c),
            child: FadeTransition(opacity: c, child: child),
          );
      }
      return child;
    },
  );
}
''';
