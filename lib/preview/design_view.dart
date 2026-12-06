import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../model/project.dart';
import '../model/tree_ops.dart';
import '../model/widget_catalog.dart';
import '../render/flutter_bits.dart';
import '../render/node_renderer.dart';
import '../runtime/values.dart';
import 'preview_state.dart';

/// Dizayn rejimi: tanlash, ramka, ichki drag & drop. O'zgarishlarni o'zi
/// qilmaydi — studiyaga "niyat" yuboradi, studiya loyihani yangilaydi.
class DesignView extends StatefulWidget {
  const DesignView({super.key, this.screenId, this.mirror = false});

  /// A read-only copy of a frame at another size (board responsive check).
  final bool mirror;

  /// Board frames draw a given screen; null — the studio's current screen.
  final String? screenId;

  @override
  State<DesignView> createState() => _DesignViewState();
}

class _DesignViewState extends State<DesignView> implements RenderHost {
  final Map<String, TextEditingController> _controllers = {};

  /// The widget under the mouse (hover outline); a notifier so hovering does not rebuild the page.
  final _hoverId = ValueNotifier<String?>(null);
  final _badgeTick = ValueNotifier<int>(0);
  final _rootKey = GlobalKey();
  final Map<String, Set<BuildContext>> _anchors = {};
  bool _badgeScheduled = false;
  String? _lastTapId;
  DateTime? _lastTapAt;
  String? _lastSelectedId;
  late PreviewState _state;

  void _scrollToSelected(String id) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final set = _anchors[id];
      if (set == null || set.isEmpty) return;
      for (final ctx in set) {
        if (!ctx.mounted) continue;
        Scrollable.ensureVisible(
          ctx,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
          alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
        ).then((_) {
          if (mounted) _scheduleBadge();
        });
        break;
      }
    });
  }

  ScreenModel get screen => (widget.screenId == null ? null : _state.project!.screenById(widget.screenId!)) ?? _state.screen!;

  void _scheduleBadge() {
    if (_badgeScheduled || !mounted) return;
    _badgeScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _badgeScheduled = false;
      if (mounted) _badgeTick.value++;
    });
  }

  @override
  void initState() {
    super.initState();
    _hoverId.addListener(_scheduleBadge);
  }

  @override
  void dispose() {
    _hoverId.removeListener(_scheduleBadge);
    _hoverId.dispose();
    _badgeTick.dispose();
    for (final c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  bool get design => true;

  @override
  String? errorOf(WidgetNode n) => null;

  @override
  void listLongPress(WidgetNode n, int position, Object? item) {}

  @override
  void selectPart(String part) => _state.select(part, inScreen: widget.screenId);

  @override
  bool partSelected(String part) => _state.selectedId == part;

  @override
  void inlineEditPart(String part, Rect rect) {
    if (part == '__appbar') {
      _state.inlineEdit('__appbar', 'title', screen.title, rect, inScreen: widget.screenId);
    }
  }

  static WidgetNode? _parentOf(WidgetNode root, String targetId) {
    for (final c in root.children) {
      if (c.id == targetId) return root;
      final found = _parentOf(c, targetId);
      if (found != null) return found;
    }
    return null;
  }

  static String? _inlineTextProp(WidgetNode n) => switch (n.type) {
    'text' || 'button' || 'richtext' || 'listtile' || 'expansion' || 'bubble' => 'text',
    'chip' || 'switch' || 'checkbox' || 'textfield' => 'label',
    _ => null,
  };

  @override
  String textOf(WidgetNode n, String template) => interpolate(template, (name) {
    final v = _state.project!.varFor(screen, name);
    if (v == null) return missingVar;
    final init = initialValue(v.type, v.initial);
    if (init is String && init.isEmpty && _state.sampleData) {
      final sample = _initSamples()[name];
      if (sample != null) return sample;
    }
    return init;
  });

  /// A detail screen fills its variables on open from the picked row (`dTitle = json_get(selected, "title")`).
  /// In design nothing is picked, so show the values of a sample row of the matching collection.
  Map<String, String> _initSamples() {
    final exprs = <String, Block>{};
    void scan(List<Block> blocks) {
      for (final b in blocks) {
        final value = b.inputs['value'];
        if (b.type == 'set_var' && value != null) exprs['${b.fields['var']}'] = value;
        for (final st in b.stacks.values) {
          scan(st);
        }
      }
    }
    scan(screen.events['screen:init'] ?? const []);
    final paths = <String>{};
    void paths_(Block b) {
      if (b.type == 'json_get') paths.add('${b.fields['path']}');
      for (final i in b.inputs.values) {
        paths_(i);
      }
    }
    exprs.values.forEach(paths_);
    Map? row;
    var best = 0;
    for (final g in _state.project!.globals) {
      if (g.type != 'list') continue;
      final rows = initialValue(g.type, g.initial);
      if (rows is! List || rows.isEmpty) continue;
      Object? first = rows.first;
      if (first is String && first.startsWith('{')) {
        try {
          first = jsonDecode(first);
        } catch (_) {}
      }
      if (first is! Map) continue;
      final score = paths.where(first.containsKey).length;
      if (score > best) {
        best = score;
        row = first;
      }
    }
    final out = <String, String>{};
    final r = row;
    if (r != null && best * 2 >= paths.length) {
      String eval(Block b) {
        switch (b.type) {
          case 'json_get':
            return fsStr(r['${b.fields['path']}']);
          case 'join':
            final a = b.inputs['a'];
            final c = b.inputs['b'];
            return '${a == null ? '' : eval(a)}${c != null ? eval(c) : b.fields['b'] ?? ''}';
          default:
            return '';
        }
      }
      exprs.forEach((name, e) {
        final v = eval(e);
        if (v.isNotEmpty) out[name] = v;
      });
    }
    return out;
  }

  @override
  bool visibleOf(WidgetNode n) => true;

  @override
  TextEditingController controllerOf(WidgetNode n) {
    final text = n.props['initial']?.toString() ?? '';
    final c = _controllers.putIfAbsent(n.id, () => TextEditingController(text: text));
    if (c.text != text) c.text = text;
    return c;
  }

  @override
  bool toggleOf(WidgetNode n) => n.props['value'] == true;

  @override
  void setToggle(WidgetNode n, bool v) {}

  @override
  bool hasEvent(WidgetNode n, String event) => false;

  @override
  void fire(WidgetNode n, String event) {}

  @override
  Object? valueOf(WidgetNode n) => initialWidgetValue(n);

  @override
  void setValue(WidgetNode n, Object? v) {}

  /// Dizaynda: o'zgaruvchining boshlang'ich qiymati yoki namuna elementlar.
  @override
  List<dynamic> listOf(WidgetNode n) {
    final v = _state.project!.varFor(screen, n.props['source']?.toString() ?? '');
    final init = v == null ? null : initialValue(v.type, v.initial);
    if (n.type == 'chart' && (init is! List || init.isEmpty)) return const [4, 7, 3, 8, 5];
    // Heatmap sample: 16 weeks of varied completion so the design shows all 5 levels.
    if (n.type == 'heatmap' && (init is! List || init.isEmpty)) return [for (var i = 0; i < 112; i++) (i * 37 + i * i * 13) % 101];
    // "Empty state" preview: lists stay empty so the screen shows what a new user sees.
    if (!_state.sampleData && n.type == 'listview') return const [];
    if (init is List && init.isNotEmpty) return init;
    // A list filled by blocks at runtime (e.g. "filtered" built from a collection in screen init):
    // show the collection whose fields the item template uses, so the design looks like the app.
    final sample = _sampleRowsFor(n);
    return sample ?? const ['Element 1', 'Element 2', 'Element 3'];
  }

  /// Rows of the global list (CMS collection, data source …) that best matches the `{item.x}` keys
  /// used inside [n]'s item template; null when nothing matches.
  List<dynamic>? _sampleRowsFor(WidgetNode n) {
    if (n.children.isEmpty) return null;
    final keys = <String>{};
    final re = RegExp(r'\{item\.([A-Za-z_][A-Za-z0-9_]*)');
    void scan(WidgetNode w) {
      for (final v in w.props.values) {
        if (v is String) {
          for (final m in re.allMatches(v)) {
            keys.add(m.group(1)!);
          }
        }
      }
      w.children.forEach(scan);
    }
    scan(n.children.first);
    if (keys.isEmpty) return null;
    List<dynamic>? best;
    var bestScore = 0;
    for (final g in _state.project!.globals) {
      if (g.type != 'list') continue;
      final rows = initialValue(g.type, g.initial);
      if (rows is! List || rows.isEmpty) continue;
      // List rows keep objects as JSON text (like json_set produces).
      Object? first = rows.first;
      if (first is String && first.startsWith('{')) {
        try {
          first = jsonDecode(first);
        } catch (_) {}
      }
      if (first is! Map) continue;
      final score = keys.where(first.containsKey).length;
      if (score > bestScore) {
        bestScore = score;
        best = rows;
      }
    }
    return bestScore * 2 >= keys.length ? best : null;
  }

  @override
  void listTap(WidgetNode n, int position, Object? item) {}

  @override
  void setListItem(WidgetNode list, int position, Object? item) {}

  @override
  Color? colorOf(WidgetNode n, Color? base) => base;

  @override
  Color? bgOf(ScreenModel s) => parseHexColor(s.bgColor);

  @override
  bool enabledOf(WidgetNode n) => true;

  @override
  String titleOf(ScreenModel s) => s.title;

  @override
  void screenEvent(String key) {}

  @override
  void navTo(String screenId) {}

  @override
  ScreenModel? screenById(String id) => _state.project!.screenById(id);

  /// Studiya aksent rangi (tanlash va tashlash ko'rsatkichi).
  static const _accent = Color(0xFF2B59FF);

  @override
  Widget decorate(WidgetNode n, Widget w, WidgetNode? parent) {
    if (widget.mirror) return w;
    final isRoot = n.id == screen.root.id;
    final selected = _state.selectedId == n.id || _state.multi.contains(n.id);
    final hover = _state.hover?.id == n.id ? _state.hover : null;
    final horizontal = isHorizontalParent(parent?.type);
    final Widget content = specOf(n.type).isContainer ? w : IgnorePointer(child: w);

    final inside = hover?.pos == DropPos.inside;
    final isComp = n.type == 'component';
    final outlineColor = isComp ? _compAccent : _accent;
    final tag = isRoot
        ? (screen.title.isNotEmpty ? screen.title : screen.name)
        : isComp
            ? '◆ ${n.name}'
            : _typeTag(n);
    Widget inner = DecoratedBox(
      position: DecorationPosition.foreground,
      decoration: BoxDecoration(
        color: inside ? outlineColor.withValues(alpha: 0.08) : null,
        borderRadius: BorderRadius.circular(2),
        border: Border.all(color: inside || selected ? outlineColor : Colors.transparent, width: inside ? 2 : 1.5),
      ),
      child: content,
    );

    final line = hover != null && hover.pos != DropPos.inside;
    // Always a Stack: adding it only while a drop line / selection shows would rebuild the subtree,
    // and a child being dragged out of this widget would lose its drag (stuck line, no drop).
    {
      inner = Stack(
        fit: StackFit.passthrough,
        clipBehavior: Clip.none,
        children: [
          inner,
          if (line) _insertLine(hover.pos == DropPos.before, horizontal),
          // Hover (mouse): crisp outline on desktop (floating tag is drawn in top-level overlay).
          if (!selected && !_state.touch)
            Positioned.fill(
              child: IgnorePointer(
                child: ValueListenableBuilder<String?>(
                  valueListenable: _hoverId,
                  builder: (context, h, _) => h != n.id
                      ? const SizedBox.shrink()
                      : DecoratedBox(
                          decoration: BoxDecoration(
                            color: outlineColor.withValues(alpha: 0.03),
                            border: Border.all(color: outlineColor.withValues(alpha: 0.7), width: 1),
                          ),
                        ),
                ),
              ),
            ),
        ],
      );
      inner = _BadgeAnchor(id: n.id, registry: _anchors, child: inner);
    }

    if (!_state.touch) {
      inner = MouseRegion(
        cursor: SystemMouseCursors.click,
        onEnter: (_) => _hoverId.value = n.id,
        onExit: (_) {
          if (_hoverId.value == n.id) _hoverId.value = parent?.id;
        },
        child: inner,
      );
    }
    final editProp = isRoot ? null : _inlineTextProp(n);
    final wrappedInner = inner;
    inner = Builder(
      builder: (itemCtx) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          final add = HardwareKeyboard.instance.isShiftPressed && !isRoot;
          final now = DateTime.now();
          final rapid = !add && _lastTapId == n.id && _lastTapAt != null && now.difference(_lastTapAt!) < const Duration(milliseconds: 420);
          if (rapid && editProp != null && _state.selectedId == n.id) {
            _lastTapId = null;
            _lastTapAt = null;
            final box = itemCtx.findRenderObject() as RenderBox?;
            if (box != null && box.hasSize) {
              final tl = box.localToGlobal(Offset.zero);
              final rect = Rect.fromLTWH(tl.dx, tl.dy, box.size.width, box.size.height);
              _state.inlineEdit(n.id, editProp, n.props[editProp]?.toString() ?? '', rect, inScreen: widget.screenId);
            }
            return;
          }
          if (rapid && editProp == null) {
            final curId = _state.selectedId ?? n.id;
            final up = _parentOf(screen.root, curId);
            if (up != null) {
              _state.select(up.id, inScreen: widget.screenId);
              _lastTapAt = now;
              return;
            }
          }
          _state.select(n.id, inScreen: widget.screenId, add: add);
          _lastTapId = n.id;
          _lastTapAt = now;
        },
        onSecondaryTapUp: (d) => _state.contextMenu(n.id, d.globalPosition, inScreen: widget.screenId),
        child: wrappedInner,
      ),
    );
    // Children of a free canvas move by dragging (with snapping), not through the tree.
    if (parent?.type == 'canvas' && !_state.touch) {
      final key = _state.canvasKeys.putIfAbsent(n.id, GlobalKey.new);
      return MetaData(
        metaData: NodeMeta(n.id, widget.screenId),
        behavior: HitTestBehavior.translucent,
        child: KeyedSubtree(
          key: key,
          child: MouseRegion(
            cursor: SystemMouseCursors.move,
            child: GestureDetector(
              onPanStart: (_) {
                final inMulti = _state.multi.isNotEmpty && (_state.selectedId == n.id || _state.multi.contains(n.id));
                if (!inMulti) _state.select(n.id, inScreen: widget.screenId);
                _dragStart = Offset((numProp(n.props, 'stX') ?? 0).toDouble(), (numProp(n.props, 'stY') ?? 0).toDouble());
                _dragDelta = Offset.zero;
                _dragStarts = {};
                if (inMulti) {
                  final sel = <String>{?_state.selectedId, ..._state.multi};
                  for (final c in parent!.children) {
                    if (sel.contains(c.id)) {
                      _dragStarts[c.id] = Offset((numProp(c.props, 'stX') ?? 0).toDouble(), (numProp(c.props, 'stY') ?? 0).toDouble());
                    }
                  }
                } else {
                  _dragStarts[n.id] = _dragStart;
                }
              },
              onPanUpdate: (d) {
                _dragDelta += d.delta;
                final snapped = _snap(n, parent!, _dragStart + _dragDelta);
                final delta = snapped - _dragStart;
                for (final id in _dragStarts.keys) {
                  _state.canvasDrag[id] = delta;
                }
                setState(() {});
              },
              onPanEnd: (_) {
                final moves = <(String, Offset)>[];
                for (final e in _dragStarts.entries) {
                  final o = _state.canvasDrag.remove(e.key) ?? Offset.zero;
                  if (o != Offset.zero) moves.add((e.key, e.value + o));
                }
                _dragStarts = {};
                _state.guides = null;
                setState(() {});
                if (moves.isNotEmpty) _state.canvasMoved(moves);
              },
              child: inner,
            ),
          ),
        ),
      );
    }
    if (!isRoot) {
      final multiCount = selected && _state.multi.isNotEmpty ? _state.multi.length + 1 : 1;
      final feedback = Material(
        elevation: 6,
        borderRadius: BorderRadius.circular(8),
        color: _accent,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          child: Text(
            multiCount > 1 ? '$tag (+${multiCount - 1})' : tag,
            style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600),
          ),
        ),
      );
      // Telefonda: uzoq bosib sudrash (oddiy surish — sahifani scroll qiladi).
      inner = _state.touch
          ? LongPressDraggable<String>(
              data: n.id,
              delay: const Duration(milliseconds: 380),
              hapticFeedbackOnStart: false,
              dragAnchorStrategy: (d, c, p) => const Offset(20, 64),
              onDragStarted: () {
                _state.select(n.id, inScreen: widget.screenId);
                _state.haptic('pick');
              },
              onDragUpdate: (d) => _state.internalDragUpdate(d.globalPosition, n.id),
              onDragEnd: (_) => _state.internalDragEnd(n.id),
              feedback: feedback,
              childWhenDragging: Opacity(opacity: 0.35, child: inner),
              child: inner,
            )
          : Draggable<String>(
              data: n.id,
              dragAnchorStrategy: pointerDragAnchorStrategy,
              onDragUpdate: (d) => _state.internalDragUpdate(d.globalPosition, n.id),
              onDragEnd: (_) => _state.internalDragEnd(n.id),
              feedback: feedback,
              childWhenDragging: Opacity(opacity: 0.35, child: inner),
              child: inner,
            );
    }
    if (widget.screenId != null && (n.props['stLink']?.toString() ?? '').isNotEmpty) {
      inner = KeyedSubtree(key: _state.linkKeys.putIfAbsent(n.id, GlobalKey.new), child: inner);
    }
    return MetaData(metaData: NodeMeta(n.id, widget.screenId), behavior: HitTestBehavior.translucent, child: inner);
  }

  Offset _dragStart = Offset.zero;
  Offset _dragDelta = Offset.zero;
  Map<String, Offset> _dragStarts = {};

  @override
  void openScreen(String screenId) {}

  @override
  Offset canvasOffset(WidgetNode child) => _state.canvasDrag[child.id] ?? Offset.zero;

  Size _sizeOf(String id) => (_state.canvasKeys[id]?.currentContext?.findRenderObject() as RenderBox?)?.size ?? Size.zero;

  Offset _posOf(WidgetNode c) => Offset((numProp(c.props, 'stX') ?? 0).toDouble(), (numProp(c.props, 'stY') ?? 0).toDouble());

  /// Snaps a dragged child's top-left to the canvas and sibling edges / centers (6 px), else to a 4 px grid.
  Offset _snap(WidgetNode n, WidgetNode canvas, Offset raw) {
    const t = 6.0;
    final size = _sizeOf(n.id);
    final cw = (numProp(canvas.props, 'width') ?? 320).toDouble();
    final ch = (numProp(canvas.props, 'height') ?? 200).toDouble();
    final xs = <double>[0, cw / 2, cw];
    final ys = <double>[0, ch / 2, ch];
    for (final c in canvas.children) {
      if (c.id == n.id) continue;
      final p = _posOf(c);
      final s = _sizeOf(c.id);
      xs.addAll([p.dx, p.dx + s.width / 2, p.dx + s.width]);
      ys.addAll([p.dy, p.dy + s.height / 2, p.dy + s.height]);
    }
    double? best(List<double> lines, List<double> mine, List<double> hit) {
      double? off;
      var dist = t;
      for (final l in lines) {
        for (final m in mine) {
          if ((l - m).abs() < dist) {
            dist = (l - m).abs();
            off = l - m;
            hit
              ..clear()
              ..add(l);
          }
        }
      }
      return off;
    }

    final gv = <double>[];
    final gh = <double>[];
    final dx = best(xs, [raw.dx, raw.dx + size.width / 2, raw.dx + size.width], gv);
    final dy = best(ys, [raw.dy, raw.dy + size.height / 2, raw.dy + size.height], gh);
    _state.guides = (canvas.id, gv, gh);
    return Offset(
      dx == null ? (raw.dx / 4).round() * 4 : raw.dx + dx,
      dy == null ? (raw.dy / 4).round() * 4 : raw.dy + dy,
    );
  }

  @override
  Widget? canvasOverlay(WidgetNode canvas) {
    final g = _state.guides;
    if (g == null || g.$1 != canvas.id) return null;
    return Positioned.fill(
      child: IgnorePointer(
        child: CustomPaint(painter: _GuidePainter(g.$2, g.$3, _accent)),
      ),
    );
  }

  /// Align / distribute the given free-canvas children (studio multi-select bar).
  void _align(String how, List<String> ids) {
    final nodes = [for (final id in ids) screen.findNode(id)].whereType<WidgetNode>().toList();
    if (nodes.length < 2) return;
    final parent = screen.parentOf(nodes.first.id);
    if (parent == null || parent.type != 'canvas' || nodes.any((x) => screen.parentOf(x.id)?.id != parent.id)) return;
    final rects = {for (final x in nodes) x.id: _posOf(x) & _sizeOf(x.id)};
    final all = rects.values.reduce((a, b) => a.expandToInclude(b));
    final moves = <(String, Offset)>[];
    if (how == 'hdist' || how == 'vdist') {
      final h = how == 'hdist';
      final sorted = [...nodes]..sort((a, b) => h ? rects[a.id]!.left.compareTo(rects[b.id]!.left) : rects[a.id]!.top.compareTo(rects[b.id]!.top));
      final total = sorted.fold<double>(0, (s, x) => s + (h ? rects[x.id]!.width : rects[x.id]!.height));
      final gap = ((h ? all.width : all.height) - total) / (sorted.length - 1);
      var cur = h ? all.left : all.top;
      for (final x in sorted) {
        final r = rects[x.id]!;
        moves.add((x.id, h ? Offset(cur, r.top) : Offset(r.left, cur)));
        cur += (h ? r.width : r.height) + gap;
      }
    } else {
      for (final x in nodes) {
        final r = rects[x.id]!;
        final o = switch (how) {
          'hcenter' => Offset(all.center.dx - r.width / 2, r.top),
          'right' => Offset(all.right - r.width, r.top),
          'top' => Offset(r.left, all.top),
          'vcenter' => Offset(r.left, all.center.dy - r.height / 2),
          'bottom' => Offset(r.left, all.bottom - r.height),
          _ => Offset(all.left, r.top),
        };
        moves.add((x.id, o));
      }
    }
    _state.canvasMoved(moves);
  }

  /// "Shu yerga tushadi" chizig'i: oldida/keyinida, Row ichida vertikal.
  Widget _insertLine(bool before, bool horizontal) {
    const t = 3.0;
    final bar = IgnorePointer(
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: _accent,
          borderRadius: BorderRadius.circular(2),
          boxShadow: [BoxShadow(color: _accent.withValues(alpha: 0.35), blurRadius: 6)],
        ),
      ),
    );
    return horizontal
        ? Positioned(
            top: 0,
            bottom: 0,
            width: t,
            left: before ? -t : null,
            right: before ? null : -t,
            child: bar,
          )
        : Positioned(
            left: 0,
            right: 0,
            height: t,
            top: before ? -t : null,
            bottom: before ? null : -t,
            child: bar,
          );
  }

  Rect? _rectFor(String id) {
    final rootBox = _rootKey.currentContext?.findRenderObject() as RenderBox?;
    if (rootBox == null || !rootBox.hasSize) return null;
    final set = _anchors[id];
    if (set == null || set.isEmpty) return null;
    for (final ctx in set) {
      if (!ctx.mounted) continue;
      final box = ctx.findRenderObject() as RenderBox?;
      if (box == null || !box.hasSize || !box.attached) continue;
      final tl = box.localToGlobal(Offset.zero, ancestor: rootBox);
      return tl & box.size;
    }
    return null;
  }

  static const _compAccent = Color(0xFF9333EA);

  /// The selection tag: plain names in Simple mode, Flutter class names otherwise.
  String _typeTag(WidgetNode n) {
    if (_state.simple) {
      if (n.type == 'text' && (numProp(n.props, 'fontSize') ?? 16) >= 20) return _state.simpleLabels['heading'] ?? 'Heading';
      final l = _state.simpleLabels[n.type];
      if (l != null) return l;
    }
    return kFlutterNames[n.type] ?? n.type;
  }

  /// Simple mode: round "+" buttons before / after the selected element (left / right inside a Row).
  List<Widget> _plusButtons(String id) {
    final rect = _rectFor(id);
    final parent = screen.parentOf(id);
    if (rect == null || parent == null) return const [];
    final horizontal = isHorizontalParent(parent.type);
    Widget plus(String pos, Offset c) => Positioned(
      left: c.dx - 11,
      top: c.dy - 11,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapUp: (d) => _state.bridge.send({
            'type': 'insertAt',
            'id': id,
            'pos': pos,
            'x': d.globalPosition.dx,
            'y': d.globalPosition.dy,
          }),
          child: Container(
            width: 22,
            height: 22,
            decoration: BoxDecoration(
              color: _accent,
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 2),
              boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 4, offset: Offset(0, 1))],
            ),
            child: const Icon(Icons.add, size: 14, color: Colors.white),
          ),
        ),
      ),
    );
    // Small elements: push the two buttons apart so they never overlap.
    final gap = ((28 - (horizontal ? rect.width : rect.height)) / 2).clamp(0.0, 14.0);
    return horizontal
        ? [plus('before', rect.centerLeft - Offset(gap, 0)), plus('after', rect.centerRight + Offset(gap, 0))]
        : [plus('before', rect.topCenter - Offset(0, gap)), plus('after', rect.bottomCenter + Offset(0, gap))];
  }

  Widget _badgePill(String id, bool isSelected) {
    final rootBox = _rootKey.currentContext?.findRenderObject() as RenderBox?;
    final rect = _rectFor(id);
    if (rootBox == null || rect == null) return const SizedBox.shrink();
    final isRoot = id == screen.root.id;
    final node = isRoot ? screen.root : screen.findNode(id);
    if (node == null) return const SizedBox.shrink();
    final isComp = node.type == 'component';
    final compScreen = isComp ? _state.project?.screenById(node.props['ref']?.toString() ?? '') : null;
    final tag = isRoot
        ? (screen.title.isNotEmpty ? screen.title : screen.name)
        : isComp
            ? '◆ ${node.name}${compScreen != null && !node.name.toLowerCase().startsWith(compScreen.name.toLowerCase()) ? ' · ${compScreen.name}' : ''}'
            : _typeTag(node);
    final pillColor = isComp ? _compAccent : _accent;
    final minTop = screen.isComponent ? 4.0 : (_state.safeTop + 4.0);
    final maxTop = (rootBox.size.height - 24.0).clamp(minTop, double.infinity);
    // Sit cleanly above the widget; clamp into the visible viewport when scrolled or near AppBar.
    final rawTop = isRoot ? rect.top + 4.0 : rect.top - 20.0;
    final top = rawTop.clamp(minTop, maxTop);
    final maxLeft = (rootBox.size.width - 96.0).clamp(4.0, double.infinity);
    final left = rect.left.clamp(4.0, maxLeft);
    return Positioned(
      left: left,
      top: top,
      child: IgnorePointer(
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
          decoration: BoxDecoration(
            color: isSelected ? pillColor : pillColor.withValues(alpha: 0.9),
            borderRadius: BorderRadius.circular(4),
            boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 4, offset: Offset(0, 1))],
          ),
          child: Text(
            tag,
            style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w600, decoration: TextDecoration.none),
          ),
        ),
      ),
    );
  }

  Widget _buildFloatingBadges() {
    return Positioned.fill(
      child: IgnorePointer(
        child: ValueListenableBuilder<int>(
          valueListenable: _badgeTick,
          builder: (_, _, _) {
            final sel = _state.selectedId;
            final hov = _state.touch ? null : _hoverId.value;
            final showSel = sel != null && !sel.startsWith('__');
            final showHov = hov != null && hov != sel && !hov.startsWith('__');
            if (!showSel && !showHov) return const SizedBox.shrink();
            return Stack(
              clipBehavior: Clip.none,
              children: [
                if (showHov) _badgePill(hov, false),
                if (showSel) _badgePill(sel, true),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _buildPlusButtons() {
    return Positioned.fill(
      child: ValueListenableBuilder<int>(
        valueListenable: _badgeTick,
        builder: (_, _, _) {
          final sel = _state.selectedId;
          if (sel == null || sel.startsWith('__') || sel == screen.root.id) return const SizedBox.shrink();
          return Stack(clipBehavior: Clip.none, children: _plusButtons(sel));
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    _state = PreviewScope.of(context);
    if (_state.project != null) kIos = _state.project!.isIos;
    if (!widget.mirror && (widget.screenId == null || widget.screenId == _state.screenId)) _state.onAlign = _align;
    if (_state.screen == null) return const SizedBox.shrink();
    if (!widget.mirror && _state.selectedId != _lastSelectedId) {
      _lastSelectedId = _state.selectedId;
      final sel = _lastSelectedId;
      if (sel != null && !sel.startsWith('__') && sel != screen.root.id) {
        _scrollToSelected(sel);
      }
    }
    _scheduleBadge();
    final content = screen.isComponent
        ? Material(
            type: MaterialType.transparency,
            child: Align(
              alignment: Alignment.topLeft,
              heightFactor: 1,
              child: NodeRenderer(screen, this).build(screen.root, null),
            ),
          )
        : buildScreenScaffold(screen, this, _state.project!);
    if (widget.mirror) return content;
    return KeyedSubtree(
      key: _rootKey,
      child: NotificationListener<ScrollNotification>(
        onNotification: (_) {
          _scheduleBadge();
          return false;
        },
        child: Stack(
          clipBehavior: Clip.none,
          children: [content, _buildFloatingBadges(), if (_state.simple && !screen.isComponent) _buildPlusButtons()],
        ),
      ),
    );
  }
}

/// Registers a node's BuildContext without GlobalKey (safe even when a ListView template repeats a node).
class _BadgeAnchor extends StatefulWidget {
  const _BadgeAnchor({required this.id, required this.registry, required this.child});
  final String id;
  final Map<String, Set<BuildContext>> registry;
  final Widget child;

  @override
  State<_BadgeAnchor> createState() => _BadgeAnchorState();
}

class _BadgeAnchorState extends State<_BadgeAnchor> {
  void _reg(String id) => widget.registry.putIfAbsent(id, () => {}).add(context);
  void _unreg(String id) {
    final s = widget.registry[id];
    s?.remove(context);
    if (s != null && s.isEmpty) widget.registry.remove(id);
  }

  @override
  void initState() {
    super.initState();
    _reg(widget.id);
  }

  @override
  void didUpdateWidget(covariant _BadgeAnchor oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.id != widget.id) {
      _unreg(oldWidget.id);
      _reg(widget.id);
    }
  }

  @override
  void dispose() {
    _unreg(widget.id);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

class _GuidePainter extends CustomPainter {
  _GuidePainter(this.v, this.h, this.color);
  final List<double> v;
  final List<double> h;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = color
      ..strokeWidth = 1;
    for (final x in v) {
      canvas.drawLine(Offset(x, -8), Offset(x, size.height + 8), p);
    }
    for (final y in h) {
      canvas.drawLine(Offset(-8, y), Offset(size.width + 8, y), p);
    }
  }

  @override
  bool shouldRepaint(_GuidePainter old) => true;
}
