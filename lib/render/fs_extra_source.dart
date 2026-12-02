// Eksport qilinadigan lib/fs_extra.dart (fs_extra.dart bilan bir xil).
const fsExtraSource = r'''
// FlutterSketch: qo'shimcha widgetlar (TabBar, PageView, grafik, reyting).
// Eksport qilingan ilovadagi lib/fs_extra.dart aynan shu fayl (fs_extra_source.dart).
import 'dart:math' as math;

import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';

/// Yorliqlar (TabBar) va tanlangan yorliq sahifasi (Material va iOS Cupertino).
class FsTabs extends StatelessWidget {
  const FsTabs({super.key, required this.labels, required this.index, required this.onChanged, required this.children, this.interactive = true});
  final List<String> labels;
  final int index;

  /// False in the designer: the tab bar shows the page being edited and does not switch.
  final bool interactive;
  final ValueChanged<int> onChanged;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    if (labels.isEmpty) return const SizedBox.shrink();
    final i = index.clamp(0, labels.length - 1);
    final isIos = Theme.of(context).platform == TargetPlatform.iOS;
    final Widget body = i < children.length
        ? Padding(padding: const EdgeInsets.only(top: 12), child: children[i])
        : !interactive
        ? Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Container(
              constraints: const BoxConstraints(minHeight: 56),
              alignment: Alignment.center,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.grey.withValues(alpha: 0.08),
                border: Border.all(color: Colors.grey.withValues(alpha: 0.4)),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                '${labels[i]}: widget tashlang',
                style: const TextStyle(fontSize: 11.5, color: Colors.grey),
                textAlign: TextAlign.center,
              ),
            ),
          )
        : const SizedBox.shrink();

    if (isIos) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          IgnorePointer(
            ignoring: !interactive,
            child: CupertinoSlidingSegmentedControl<int>(
              groupValue: i,
              children: {
                for (var k = 0; k < labels.length; k++)
                  k: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    child: Text(labels[k], maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
              },
              onValueChanged: (v) {
                if (v != null) onChanged(v);
              },
            ),
          ),
          body,
        ],
      );
    }

    return DefaultTabController(
      key: ValueKey('${labels.length}:$i'),
      length: labels.length,
      initialIndex: i,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          IgnorePointer(
            ignoring: !interactive,
            child: TabBar(
              isScrollable: labels.length > 4,
              tabs: [for (final l in labels) Tab(text: l)],
              onTap: onChanged,
            ),
          ),
          body,
        ],
      ),
    );
  }
}

/// iOS Cupertino dropdown: bosilganda pastdan CupertinoPicker ochiladi.
class FsCupertinoDropdown extends StatelessWidget {
  const FsCupertinoDropdown({
    super.key,
    required this.options,
    required this.value,
    required this.onChanged,
    this.hint = '',
    this.enabled = true,
  });

  final List<String> options;
  final String? value;
  final ValueChanged<String?> onChanged;
  final String hint;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final shown = value != null && options.contains(value) ? value! : (hint.isEmpty ? (options.isEmpty ? '—' : options.first) : hint);
    final muted = value == null || !options.contains(value);
    return GestureDetector(
      onTap: !enabled || options.isEmpty
          ? null
          : () {
              var picked = options.indexOf(value ?? '').clamp(0, options.length - 1);
              showCupertinoModalPopup<void>(
                context: context,
                builder: (ctx) => Container(
                  height: 260,
                  color: CupertinoColors.systemBackground.resolveFrom(ctx),
                  child: SafeArea(
                    top: false,
                    child: Column(
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.end,
                          children: [
                            CupertinoButton(
                              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                              onPressed: () {
                                Navigator.pop(ctx);
                                onChanged(options[picked]);
                              },
                              child: const Text('Tayyor', style: TextStyle(fontWeight: FontWeight.w600)),
                            ),
                          ],
                        ),
                        Expanded(
                          child: CupertinoPicker(
                            scrollController: FixedExtentScrollController(initialItem: picked),
                            itemExtent: 36,
                            onSelectedItemChanged: (idx) => picked = idx,
                            children: [for (final o in options) Center(child: Text(o))],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: dark ? const Color(0xFF1C1C1E) : const Color(0xFFEFEFF4),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(
          children: [
            Expanded(
              child: Text(
                shown,
                style: TextStyle(
                  fontSize: 15,
                  color: muted ? CupertinoColors.systemGrey : theme.colorScheme.onSurface,
                ),
                overflow: TextOverflow.ellipsis,
              ),
            ),
            const Icon(CupertinoIcons.chevron_up_chevron_down, size: 16, color: CupertinoColors.systemGrey),
          ],
        ),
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
    this.interactive = true,
  });

  /// Joriy sahifa (0 dan).
  final int page;
  final double height;
  final bool dots;
  final ValueChanged<int> onChanged;
  final List<Widget> children;
  final bool interactive;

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
            physics: widget.interactive ? null : const NeverScrollableScrollPhysics(),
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

/// Boy matn: **qalin**, _kursiv_, ~~o'chirilgan~~, {#RRGGBB}rangli{/}.
class FsRichText extends StatelessWidget {
  const FsRichText(this.text, {super.key, this.style, this.align = TextAlign.start});
  final String text;
  final TextStyle? style;
  final TextAlign align;

  static final RegExp _re = RegExp(r'\*\*(.+?)\*\*|_(.+?)_|~~(.+?)~~|\{#([0-9a-fA-F]{6,8})\}(.+?)\{/\}');

  static List<TextSpan> spans(String text) {
    final out = <TextSpan>[];
    var i = 0;
    for (final m in _re.allMatches(text)) {
      if (m.start > i) out.add(TextSpan(text: text.substring(i, m.start)));
      if (m[1] != null) {
        out.add(TextSpan(text: m[1], style: const TextStyle(fontWeight: FontWeight.w700)));
      } else if (m[2] != null) {
        out.add(TextSpan(text: m[2], style: const TextStyle(fontStyle: FontStyle.italic)));
      } else if (m[3] != null) {
        out.add(TextSpan(text: m[3], style: const TextStyle(decoration: TextDecoration.lineThrough)));
      } else {
        var h = m[4]!;
        if (h.length == 6) h = 'FF$h';
        out.add(TextSpan(text: m[5], style: TextStyle(color: Color(int.parse(h, radix: 16)))));
      }
      i = m.end;
    }
    if (i < text.length) out.add(TextSpan(text: text.substring(i)));
    return out;
  }

  @override
  Widget build(BuildContext context) => Text.rich(TextSpan(style: style, children: spans(text)), textAlign: align);
}

/// Yuklanish skeleti: miltillab turadigan kulrang bloklar.
class FsSkeleton extends StatefulWidget {
  const FsSkeleton({super.key, this.width, this.height = 16, this.radius = 8, this.lines = 1, this.gap = 8});
  final double? width;
  final double height;
  final double radius;
  final int lines;
  final double gap;

  @override
  State<FsSkeleton> createState() => _FsSkeletonState();
}

class _FsSkeletonState extends State<FsSkeleton> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100))
    ..repeat(reverse: true);

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final base = Theme.of(context).colorScheme.onSurface;
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) {
        final color = base.withValues(alpha: 0.06 + 0.08 * _c.value);
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < widget.lines; i++)
              Padding(
                padding: EdgeInsets.only(bottom: i == widget.lines - 1 ? 0 : widget.gap),
                child: FractionallySizedBox(
                  widthFactor: widget.width == null && widget.lines > 1 && i == widget.lines - 1 ? 0.6 : 1,
                  child: Container(
                    width: widget.width,
                    height: widget.height,
                    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(widget.radius)),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

/// Ro'yxatdan jadval: columns — "Sarlavha:kalit, ..." (kalitsiz — element o'zi).
class FsTable extends StatelessWidget {
  const FsTable({super.key, required this.columns, required this.rows, this.color, this.striped = true});
  final List<String> columns;
  final List<List<String>> rows;
  final Color? color;
  final bool striped;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final head = color ?? theme.colorScheme.primary;
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: DataTable(
        headingRowColor: WidgetStatePropertyAll(head.withValues(alpha: 0.1)),
        headingTextStyle: TextStyle(fontWeight: FontWeight.w700, color: head),
        columns: [for (final c in columns) DataColumn(label: Text(c))],
        rows: [
          for (var i = 0; i < rows.length; i++)
            DataRow(
              color: striped && i.isOdd ? WidgetStatePropertyAll(theme.colorScheme.onSurface.withValues(alpha: 0.03)) : null,
              cells: [for (var c = 0; c < columns.length; c++) DataCell(Text(c < rows[i].length ? rows[i][c] : ''))],
            ),
        ],
      ),
    );
  }
}

/// "Sarlavha:kalit" juftlari.
List<(String, String)> fsTableColumns(String spec) => [
  for (final part in spec.split(','))
    if (part.trim().isNotEmpty)
      part.contains(':') ? (part.split(':').first.trim(), part.split(':').skip(1).join(':').trim()) : (part.trim(), ''),
];

/// Sana tanlash maydoni: bosilganda kalendar ochiladi, qiymat "yyyy-mm-dd".
class FsDateField extends StatelessWidget {
  const FsDateField({super.key, required this.value, required this.onChanged, this.label = '', this.icon = Icons.calendar_today_outlined, this.enabled = true});
  final String? value;
  final ValueChanged<String> onChanged;
  final String label;
  final IconData icon;
  final bool enabled;

  static String fmt(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    final v = value ?? '';
    final theme = Theme.of(context);
    final isIos = theme.platform == TargetPlatform.iOS;
    if (isIos) {
      final dark = theme.brightness == Brightness.dark;
      return GestureDetector(
        onTap: !enabled
            ? null
            : () {
                var picked = DateTime.tryParse(v) ?? DateTime.now();
                showCupertinoModalPopup<void>(
                  context: context,
                  builder: (ctx) => Container(
                    height: 260,
                    color: CupertinoColors.systemBackground.resolveFrom(ctx),
                    child: SafeArea(
                      top: false,
                      child: Column(
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              CupertinoButton(
                                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                                onPressed: () {
                                  Navigator.pop(ctx);
                                  onChanged(fmt(picked));
                                },
                                child: const Text('Tayyor', style: TextStyle(fontWeight: FontWeight.w600)),
                              ),
                            ],
                          ),
                          Expanded(
                            child: CupertinoDatePicker(
                              mode: CupertinoDatePickerMode.date,
                              initialDateTime: picked,
                              minimumDate: DateTime(1900),
                              maximumDate: DateTime(2200),
                              onDateTimeChanged: (d) => picked = d,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            color: dark ? const Color(0xFF1C1C1E) : const Color(0xFFEFEFF4),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Row(
            children: [
              if (label.isNotEmpty) ...[
                Text(label, style: const TextStyle(color: CupertinoColors.systemGrey, fontSize: 14)),
                const SizedBox(width: 8),
              ],
              Expanded(
                child: Text(
                  v.isEmpty ? '—' : v,
                  textAlign: label.isEmpty ? TextAlign.start : TextAlign.end,
                  style: TextStyle(fontSize: 15, color: theme.colorScheme.onSurface),
                ),
              ),
              const SizedBox(width: 6),
              Icon(icon, size: 18, color: CupertinoColors.systemGrey),
            ],
          ),
        ),
      );
    }
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: !enabled
          ? null
          : () async {
              final now = DateTime.now();
              final d = await showDatePicker(
                context: context,
                initialDate: DateTime.tryParse(v) ?? now,
                firstDate: DateTime(1900),
                lastDate: DateTime(2200),
              );
              if (d != null) onChanged(fmt(d));
            },
      child: InputDecorator(
        decoration: InputDecoration(
          labelText: label.isEmpty ? null : label,
          suffixIcon: Icon(icon),
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
        ),
        child: Text(v.isEmpty ? '—' : v),
      ),
    );
  }
}

/// Chip tanlov: Wrap ichidagi ChoiceChip'lar (iOS da toza kapsula pilllar).
class FsChoiceChips extends StatelessWidget {
  const FsChoiceChips({super.key, required this.options, required this.value, required this.onChanged, this.color});
  final List<String> options;
  final String? value;
  final ValueChanged<String?> onChanged;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (theme.platform == TargetPlatform.iOS) {
      final accent = color ?? theme.colorScheme.primary;
      final dark = theme.brightness == Brightness.dark;
      return Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final o in options)
            GestureDetector(
              onTap: () => onChanged(o == value ? null : o),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                decoration: BoxDecoration(
                  color: o == value ? accent : (dark ? const Color(0xFF1C1C1E) : const Color(0xFFEFEFF4)),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  o,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w500,
                    color: o == value ? Colors.white : theme.colorScheme.onSurface,
                  ),
                ),
              ),
            ),
        ],
      );
    }
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final o in options)
          ChoiceChip(
            label: Text(o),
            selected: o == value,
            selectedColor: color?.withValues(alpha: 0.2),
            onSelected: (s) => onChanged(s ? o : null),
          ),
      ],
    );
  }
}

/// Foiz halqasi: 0–100, o'rtada foiz yozuvi.
class FsRing extends StatelessWidget {
  const FsRing({super.key, required this.value, this.size = 120, this.thickness = 12, this.color, this.label = true});
  final num value;
  final double size;
  final double thickness;
  final Color? color;
  final bool label;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = color ?? theme.colorScheme.primary;
    final v = value.clamp(0, 100).toDouble();
    return SizedBox(
      width: size,
      height: size,
      child: Stack(
        alignment: Alignment.center,
        children: [
          SizedBox.expand(
            child: CircularProgressIndicator(
              value: v / 100,
              strokeWidth: thickness,
              strokeCap: StrokeCap.round,
              color: c,
              backgroundColor: c.withValues(alpha: 0.15),
            ),
          ),
          if (label)
            Text(
              '${v.round()}%',
              style: TextStyle(fontSize: size * 0.22, fontWeight: FontWeight.w700, fontFeatures: const [FontFeature.tabularFigures()]),
            ),
        ],
      ),
    );
  }
}

/// PIN / OTP kiritish: N ta katak (raqamlar).
class FsPinField extends StatefulWidget {
  const FsPinField({super.key, this.length = 4, this.onChanged, this.onCompleted, this.obscure = false, this.color, this.enabled = true});
  final int length;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onCompleted;
  final bool obscure;
  final Color? color;
  final bool enabled;

  @override
  State<FsPinField> createState() => _FsPinFieldState();
}

class _FsPinFieldState extends State<FsPinField> {
  final _c = TextEditingController();
  final _focus = FocusNode();

  @override
  void dispose() {
    _c.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final accent = widget.color ?? theme.colorScheme.primary;
    final text = _c.text;
    return Stack(
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 0; i < widget.length; i++)
              Container(
                width: 48,
                height: 56,
                margin: EdgeInsets.only(right: i == widget.length - 1 ? 0 : 10),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: i == text.length && _focus.hasFocus ? accent : theme.colorScheme.outlineVariant,
                    width: i == text.length && _focus.hasFocus ? 2 : 1,
                  ),
                ),
                child: Text(
                  i < text.length ? (widget.obscure ? '•' : text[i]) : '',
                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w600),
                ),
              ),
          ],
        ),
        Positioned.fill(
          child: Opacity(
            opacity: 0,
            child: TextField(
              controller: _c,
              focusNode: _focus,
              enabled: widget.enabled,
              keyboardType: TextInputType.number,
              maxLength: widget.length,
              showCursor: false,
              decoration: const InputDecoration(counterText: '', border: InputBorder.none),
              onTap: () => setState(() {}),
              onChanged: (v) {
                setState(() {});
                widget.onChanged?.call(v);
                if (v.length == widget.length) widget.onCompleted?.call(v);
              },
            ),
          ),
        ),
      ],
    );
  }
}

/// Month calendar: tap a day to select it ("yyyy-mm-dd"); marked days get a dot.
class FsCalendar extends StatefulWidget {
  const FsCalendar({super.key, this.value, this.marked = const [], this.onChanged, this.color});
  final String? value;
  final List<dynamic> marked;
  final ValueChanged<String>? onChanged;
  final Color? color;

  @override
  State<FsCalendar> createState() => _FsCalendarState();
}

class _FsCalendarState extends State<FsCalendar> {
  late DateTime _month = _start();

  DateTime _start() {
    final d = DateTime.tryParse(widget.value ?? '') ?? DateTime.now();
    return DateTime(d.year, d.month);
  }

  static String _ymd(DateTime d) =>
      '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  static const _months = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final accent = widget.color ?? theme.colorScheme.primary;
    final marked = {for (final m in widget.marked) '$m'.length >= 10 ? '$m'.substring(0, 10) : '$m'};
    final today = _ymd(DateTime.now());
    final first = DateTime(_month.year, _month.month);
    final lead = first.weekday - 1;
    final days = DateTime(_month.year, _month.month + 1, 0).day;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          children: [
            IconButton(onPressed: () => setState(() => _month = DateTime(_month.year, _month.month - 1)), icon: const Icon(Icons.chevron_left)),
            Expanded(
              child: Text('${_months[_month.month - 1]} ${_month.year}', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w600)),
            ),
            IconButton(onPressed: () => setState(() => _month = DateTime(_month.year, _month.month + 1)), icon: const Icon(Icons.chevron_right)),
          ],
        ),
        Row(
          children: [
            for (final w in const ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'])
              Expanded(child: Text(w, textAlign: TextAlign.center, style: TextStyle(fontSize: 12, color: theme.hintColor))),
          ],
        ),
        const SizedBox(height: 4),
        GridView.count(
          crossAxisCount: 7,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          children: [
            for (var i = 0; i < lead; i++) const SizedBox.shrink(),
            for (var d = 1; d <= days; d++)
              Builder(
                builder: (context) {
                  final key = _ymd(DateTime(_month.year, _month.month, d));
                  final sel = key == widget.value;
                  return InkWell(
                    customBorder: const CircleBorder(),
                    onTap: widget.onChanged == null ? null : () => widget.onChanged!(key),
                    child: Container(
                      margin: const EdgeInsets.all(3),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: sel ? accent : null,
                        border: key == today && !sel ? Border.all(color: accent) : null,
                      ),
                      child: Stack(
                        alignment: Alignment.center,
                        children: [
                          Text('$d', style: TextStyle(color: sel ? Colors.white : null, fontWeight: sel ? FontWeight.w700 : null)),
                          if (marked.contains(key))
                            Positioned(
                              bottom: 4,
                              child: Container(
                                width: 5,
                                height: 5,
                                decoration: BoxDecoration(color: sel ? Colors.white : accent, shape: BoxShape.circle),
                              ),
                            ),
                        ],
                      ),
                    ),
                  );
                },
              ),
          ],
        ),
      ],
    );
  }
}

/// Chat message bubble: mine (right, accent) or theirs (left, grey), optional time.
class FsBubble extends StatelessWidget {
  const FsBubble({super.key, required this.text, this.mine = false, this.time = '', this.color});
  final String text;
  final bool mine;
  final String time;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final bg = mine ? (color ?? theme.colorScheme.primary) : theme.colorScheme.surfaceContainerHighest;
    final fg = mine ? Colors.white : theme.colorScheme.onSurface;
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 300),
        child: Container(
          padding: const EdgeInsets.fromLTRB(14, 9, 14, 8),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.only(
              topLeft: const Radius.circular(18),
              topRight: const Radius.circular(18),
              bottomLeft: Radius.circular(mine ? 18 : 4),
              bottomRight: Radius.circular(mine ? 4 : 18),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(text, style: TextStyle(color: fg, fontSize: 15)),
              if (time.isNotEmpty) Text(time, style: TextStyle(color: fg.withValues(alpha: 0.7), fontSize: 11)),
            ],
          ),
        ),
      ),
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

/// Splash screen: background, logo and title for [ms] milliseconds, then [next] (fade).
class FsSplash extends StatefulWidget {
  const FsSplash({super.key, required this.color, this.logo, this.title = '', this.titleColor, this.ms = 1500, required this.next});
  final Color color;
  final Widget? logo;
  final String title;
  final Color? titleColor;
  final int ms;
  final Widget next;

  @override
  State<FsSplash> createState() => _FsSplashState();
}

class _FsSplashState extends State<FsSplash> {
  @override
  void initState() {
    super.initState();
    Future<void>.delayed(Duration(milliseconds: widget.ms.clamp(300, 10000)), () {
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        PageRouteBuilder<void>(
          transitionDuration: const Duration(milliseconds: 450),
          pageBuilder: (context, a, _) => FadeTransition(opacity: a, child: widget.next),
        ),
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final fg = widget.titleColor ?? (widget.color.computeLuminance() > 0.5 ? Colors.black87 : Colors.white);
    return Scaffold(
      backgroundColor: widget.color,
      body: Center(
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: 0.85, end: 1),
          duration: const Duration(milliseconds: 700),
          curve: Curves.easeOutBack,
          builder: (context, k, child) => Opacity(opacity: ((k - 0.85) / 0.15).clamp(0, 1), child: Transform.scale(scale: k, child: child)),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (widget.logo != null) SizedBox(width: 112, height: 112, child: widget.logo),
              if (widget.logo != null && widget.title.isNotEmpty) const SizedBox(height: 20),
              if (widget.title.isNotEmpty)
                Text(widget.title, textAlign: TextAlign.center, style: TextStyle(color: fg, fontSize: 26, fontWeight: FontWeight.w800)),
            ],
          ),
        ),
      ),
    );
  }
}
''';
