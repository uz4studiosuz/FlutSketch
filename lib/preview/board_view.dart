import 'dart:math' as math;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../model/project.dart';
import 'design_view.dart';
import 'preview_state.dart';

/// Default frame size (iPhone 15/16 Pro) for screens without a board size.
const kFrameW = 393.0;
const kFrameH = 852.0;
const _gap = 120.0;
const _origin = 50000.0;

/// Extra read-only frames showing a screen at other sizes (responsive check), right of the frame.
List<(ScreenModel, Rect)> boardMirrors(Project p, List<(ScreenModel, Rect)> frames) {
  final out = <(ScreenModel, Rect)>[];
  for (final (s, r) in frames) {
    final list = s.board['mirrors'];
    if (list is! List) continue;
    var x = r.right + 60;
    for (final m in list) {
      if (m is! Map) continue;
      final w = (m['w'] as num?)?.toDouble().clamp(120, 4000) ?? kFrameW;
      final h = (m['h'] as num?)?.toDouble().clamp(120, 4000) ?? kFrameH;
      out.add((s, Rect.fromLTWH(x, r.top, w.toDouble(), h.toDouble())));
      x += w + 60;
    }
  }
  return out;
}

/// Frame geometry of every screen on the board: auto-placed left to right unless moved.
List<(ScreenModel, Rect)> boardFrames(Project p) {
  final out = <(ScreenModel, Rect)>[];
  var autoX = 0.0;
  for (final s in p.screens) {
    final b = s.board;
    final w = (b['w'] as num?)?.toDouble().clamp(40, 4000) ?? (s.isComponent ? 360 : kFrameW);
    final h = (b['h'] as num?)?.toDouble().clamp(40, 4000) ?? (s.isComponent ? 240 : kFrameH);
    final x = (b['x'] as num?)?.toDouble() ?? autoX;
    final y = (b['y'] as num?)?.toDouble() ?? 0;
    out.add((s, Rect.fromLTWH(x, y, w.toDouble(), h.toDouble())));
    // Mirrors take room to the right of the frame.
    var extra = 0.0;
    final mirrors = b['mirrors'];
    if (mirrors is List) {
      for (final m in mirrors) {
        if (m is Map) extra += ((m['w'] as num?)?.toDouble() ?? kFrameW) + 60;
      }
    }
    autoX = math.max(autoX, x + w + extra + _gap);
  }
  return out;
}

/// Designer mode: an infinite canvas (Figma / Framer style) with every screen as a frame.
/// Wheel pans, Ctrl/⌘ + wheel or pinch zooms, drag the empty canvas to pan,
/// drag a frame's title to move it.
class BoardView extends StatefulWidget {
  const BoardView({super.key});

  @override
  State<BoardView> createState() => _BoardViewState();
}

class _BoardViewState extends State<BoardView> {
  static const _accent = Color(0xFFEB5424);
  late PreviewState _state;
  Offset _pan = Offset.zero;
  double _zoom = 1;
  Size _viewport = Size.zero;
  bool _fitted = false;
  int _lastCmd = 0;

  final _sceneKey = GlobalKey();

  /// Prototype arrows in scene coordinates: from a widget to the target frame.
  List<(Rect, Rect, Rect)> _links = const [];

  void _measureLinks(Project p, List<(ScreenModel, Rect)> frames) {
    if (!mounted) return;
    final scene = _sceneKey.currentContext?.findRenderObject() as RenderBox?;
    if (scene == null) return;
    final rects = {for (final (s, r) in frames) s.id: r.shift(const Offset(_origin, _origin))};
    final out = <(Rect, Rect, Rect)>[];
    for (final s in p.screens) {
      for (final n in s.root.walk()) {
        final target = n.props['stLink']?.toString() ?? '';
        final to = rects[target];
        final box = _state.linkKeys[n.id]?.currentContext?.findRenderObject() as RenderBox?;
        if (to == null || box == null || !box.attached || !box.hasSize) continue;
        final from = box.localToGlobal(Offset.zero, ancestor: scene) & box.size;
        out.add((from, to, rects[s.id] ?? from));
      }
    }
    final changed = out.length != _links.length || [for (var i = 0; i < out.length; i++) out[i] != _links[i]].any((x) => x);
    if (changed) setState(() => _links = out);
  }

  /// Live position of a frame while its title is dragged.
  final Map<String, Offset> _moving = {};

  // touch pinch
  double _startZoom = 1;
  Offset _startFocal = Offset.zero;
  Offset _startPan = Offset.zero;

  @override
  void initState() {
    super.initState();
    _state = PreviewScope.read(context);
    _state.boardCommand.addListener(_onCommand);
  }

  @override
  void dispose() {
    _state.boardCommand.removeListener(_onCommand);
    super.dispose();
  }

  Offset _toScene(Offset viewport) => (viewport - _pan) / _zoom;

  void _setView(Offset pan, double zoom) {
    setState(() {
      _zoom = zoom.clamp(0.05, 4).toDouble();
      _pan = pan;
    });
    _state.boardZoom(_zoom);
  }

  void _zoomAt(Offset focal, double factor) {
    final scene = _toScene(focal);
    final z = (_zoom * factor).clamp(0.05, 4).toDouble();
    _setView(focal - scene * z, z);
  }

  bool _lastSolo = false;
  String _lastSoloScreen = '';

  List<(ScreenModel, Rect)> _visibleFrames(Project p) {
    final all = boardFrames(p);
    if (!_state.boardSolo) return all;
    final cur = _state.screenId;
    final filtered = [for (final f in all) if (f.$1.id == cur || f.$1.variantOf == cur) f];
    return filtered.isEmpty ? all : filtered;
  }

  void _fit([Rect? only]) {
    final p = _state.project;
    if (p == null || _viewport.isEmpty) return;
    Rect? box = only;
    if (box == null) {
      final frames = _visibleFrames(p);
      for (final (_, r) in [...frames, ...boardMirrors(p, frames)]) {
        box = box == null ? r : box.expandToInclude(r);
      }
    }
    if (box == null) return;
    box = box.inflate(60).translate(0, -20);
    final z = math
        .min(_viewport.width / box.width, _viewport.height / box.height)
        .clamp(0.05, 1.0)
        .toDouble();
    final pan =
        Offset(_viewport.width / 2, _viewport.height / 2) - box.center * z;
    _setView(pan, z);
  }

  void _onCommand() {
    final (action, screenId, n) = _state.boardCommand.value;
    if (n == _lastCmd) return;
    _lastCmd = n;
    final center = Offset(_viewport.width / 2, _viewport.height / 2);
    switch (action) {
      case 'in':
        _zoomAt(center, 1.25);
      case 'out':
        _zoomAt(center, 0.8);
      case 'reset':
        _zoomAt(center, 1 / _zoom);
      case 'fit':
        _fit();
      case 'focus':
        final p = _state.project;
        if (p == null) return;
        for (final (s, r) in boardFrames(p)) {
          if (s.id == screenId) _fit(r);
        }
    }
  }

  void _onSignal(PointerSignalEvent e) {
    if (e is PointerScrollEvent) {
      final keys = HardwareKeyboard.instance;
      if (keys.isControlPressed || keys.isMetaPressed) {
        _zoomAt(e.localPosition, math.exp(-e.scrollDelta.dy / 300));
      } else {
        final d = keys.isShiftPressed && e.scrollDelta.dx == 0
            ? Offset(e.scrollDelta.dy, 0)
            : e.scrollDelta;
        _setView(_pan - d, _zoom);
      }
    } else if (e is PointerScaleEvent) {
      _zoomAt(e.localPosition, e.scale);
    }
  }

  @override
  Widget build(BuildContext context) {
    _state = PreviewScope.of(context);
    final p = _state.project!;
    final frames = _visibleFrames(p);
    final dark = _state.boardDark;
    final bg = dark ? const Color(0xFF0E0E12) : const Color(0xFFF2F2F5);
    final dot = dark ? const Color(0xFF26262E) : const Color(0xFFD3D3DB);
    final label = dark ? const Color(0xFFA1A1AA) : const Color(0xFF52525B);

    return LayoutBuilder(
      builder: (context, c) {
        _viewport = c.biggest;
        final soloChanged = _state.boardSolo != _lastSolo || (_state.boardSolo && _state.screenId != _lastSoloScreen);
        if ((!_fitted || soloChanged) && !_viewport.isEmpty) {
          _fitted = true;
          _lastSolo = _state.boardSolo;
          _lastSoloScreen = _state.screenId;
          WidgetsBinding.instance.addPostFrameCallback((_) => _fit());
        }
        if (_state.boardLinks) WidgetsBinding.instance.addPostFrameCallback((_) => _measureLinks(p, frames));
        // A big, finite scene (origin in the middle) so frames anywhere are hit-testable.
        final scene = SizedBox(
          key: _sceneKey,
          width: _origin * 2,
          height: _origin * 2,
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              if (_state.boardLinks && _links.isNotEmpty)
                Positioned.fill(
                  child: IgnorePointer(child: CustomPaint(painter: _LinkPainter(_links, 1 / _zoom))),
                ),
              for (final (s, r0) in frames)
                _frame(
                  p,
                  s,
                  _moving[s.id] == null ? r0 : _moving[s.id]! & r0.size,
                  label,
                ),
              for (final (s, r) in boardMirrors(p, [
                for (final (s, r0) in frames) (s, _moving[s.id] == null ? r0 : _moving[s.id]! & r0.size),
              ]))
                _mirror(s, r, label),
            ],
          ),
        );
        return Material(
          type: MaterialType.transparency,
          child: Listener(
            onPointerSignal: _onSignal,
            // Middle mouse button drag pans anywhere.
            onPointerMove: (e) {
              if (e.buttons == kMiddleMouseButton) {
                _setView(_pan + e.delta, _zoom);
              }
            },
            child: GestureDetector(
              // Touch: one finger pans, two fingers zoom — anywhere on the board.
              supportedDevices: const {PointerDeviceKind.touch},
              onScaleStart: (d) {
                _startZoom = _zoom;
                _startFocal = d.localFocalPoint;
                _startPan = _pan;
              },
              onScaleUpdate: (d) {
                final z = (_startZoom * d.scale).clamp(0.05, 4).toDouble();
                final scenePt = (_startFocal - _startPan) / _startZoom;
                _setView(d.localFocalPoint - scenePt * z, z);
              },
              child: ColoredBox(
                color: bg,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    // Empty canvas: drag (mouse) pans, tap clears the selection.
                    GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      supportedDevices: const {
                        PointerDeviceKind.mouse,
                        PointerDeviceKind.stylus,
                      },
                      onPanUpdate: (d) => _setView(_pan + d.delta, _zoom),
                      onTap: () => _state.select(null),
                      child: CustomPaint(painter: _Dots(_pan, _zoom, dot)),
                    ),
                    Positioned(
                      left: 0,
                      top: 0,
                      child: Transform(
                        transform: Matrix4.identity()
                          ..translateByDouble(_pan.dx, _pan.dy, 0, 1)
                          ..scaleByDouble(_zoom, _zoom, 1, 1)
                          ..translateByDouble(-_origin, -_origin, 0, 1),
                        child: scene,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  /// The same screen at another size (read-only): checks responsive layouts side by side.
  Widget _mirror(ScreenModel s, Rect r, Color ink) {
    final inv = 1 / _zoom;
    final mq = MediaQuery.of(context);
    return Positioned(
      left: _origin + r.left,
      top: _origin + r.top - 24 * inv,
      width: r.width,
      height: r.height + 24 * inv,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: 24 * inv,
            child: Align(
              alignment: Alignment.bottomLeft,
              child: Padding(
                padding: EdgeInsets.only(bottom: 6 * inv),
                child: Text(
                  '⧉ ${s.name}  ${r.width.round()}×${r.height.round()}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 12 * inv, color: ink.withValues(alpha: 0.7)),
                ),
              ),
            ),
          ),
          Container(
            width: r.width,
            height: r.height,
            decoration: BoxDecoration(
              boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.12), blurRadius: 24 * inv, offset: Offset(0, 8 * inv))],
            ),
            child: ClipRect(
              child: IgnorePointer(
                child: MediaQuery(
                  data: mq.copyWith(size: r.size, padding: EdgeInsets.zero, viewPadding: EdgeInsets.zero, viewInsets: EdgeInsets.zero),
                  child: DesignView(key: ValueKey('${s.id}@${r.width}x${r.height}'), screenId: s.id, mirror: true),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _frame(Project p, ScreenModel s, Rect r, Color ink) {
    final current = s.id == _state.screenId;
    final inv = 1 / _zoom;
    final mq = MediaQuery.of(context);
    final autoH = s.isComponent && ((s.board['h'] as num?)?.toDouble() ?? 0) <= 0;
    final title = GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => _state.frameSelected(s.id),
      onPanStart: (_) => setState(() => _moving[s.id] = r.topLeft),
      onPanUpdate: (d) => setState(
        () => _moving[s.id] = (_moving[s.id] ?? r.topLeft) + d.delta,
      ),
      onPanEnd: (_) {
        final pos = _moving[s.id];
        // The live position stays until the studio echoes the move back.
        if (pos != null) _state.frameMoved(s.id, pos);
      },
      child: MouseRegion(
        cursor: SystemMouseCursors.move,
        child: Padding(
          padding: EdgeInsets.only(bottom: 6 * inv),
          child: Text(
            '${s.isComponent ? '◆ ' : ''}${s.variantOf.isNotEmpty ? '${p.screenById(s.variantOf)?.name ?? ''} / ${s.variantName}' : s.name}  ${r.width.round()}×${autoH ? 'auto' : r.height.round()}',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 12 * inv,
              color: current || s.isComponent ? _accent : ink,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ),
    );
    return Positioned(
      left: _origin + r.left,
      top: _origin + r.top - 24 * inv,
      width: r.width,
      height: autoH ? null : r.height + 24 * inv,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            height: 24 * inv,
            child: Align(alignment: Alignment.bottomLeft, child: title),
          ),
          Container(
            width: r.width,
            height: autoH ? null : r.height,
            foregroundDecoration: BoxDecoration(
              border: Border.all(
                color: current ? _accent : Colors.transparent,
                width: 2 * inv,
              ),
            ),
            decoration: BoxDecoration(
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.12),
                  blurRadius: 24 * inv,
                  offset: Offset(0, 8 * inv),
                ),
              ],
            ),
            child: ClipRect(
              child: MediaQuery(
                data: mq.copyWith(
                  size: r.size,
                  padding: EdgeInsets.zero,
                  viewPadding: EdgeInsets.zero,
                  viewInsets: EdgeInsets.zero,
                ),
                child: RepaintBoundary(
                  key: _state.frameKeys.putIfAbsent(s.id, GlobalKey.new),
                  child: DesignView(key: ValueKey(s.id), screenId: s.id),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Drop live drag positions once the project has the saved position.
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final p = PreviewScope.read(context).project;
    if (p == null) return;
    _moving.removeWhere((id, pos) {
      final s = p.screenById(id);
      if (s == null) return true;
      return (s.board['x'] as num?)?.round() == pos.dx.round() &&
          (s.board['y'] as num?)?.round() == pos.dy.round();
    });
  }
}

class _Dots extends CustomPainter {
  _Dots(this.pan, this.zoom, this.color);
  final Offset pan;
  final double zoom;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    var step = 24 * zoom;
    while (step < 10) {
      step *= 2;
    }
    final paint = Paint()..color = color;
    final r = math.max(0.8, math.min(1.4, zoom));
    final ox = pan.dx % step;
    final oy = pan.dy % step;
    for (var x = ox; x < size.width; x += step) {
      for (var y = oy; y < size.height; y += step) {
        canvas.drawCircle(Offset(x, y), r, paint);
      }
    }
  }

  @override
  bool shouldRepaint(_Dots old) =>
      old.pan != pan || old.zoom != zoom || old.color != color;
}

/// Prototype link arrows: a curve from the widget's right edge to the target frame's left edge.
/// Prototype connections like Figma: the hotspot is outlined, the line leaves its frame, curves
/// to the destination frame and ends in an arrow on its edge (a white halo keeps it readable).
class _LinkPainter extends CustomPainter {
  _LinkPainter(this.links, this.inv);
  final List<(Rect, Rect, Rect)> links;
  final double inv;

  @override
  void paint(Canvas canvas, Size size) {
    const color = Color(0xFF2F80ED);
    final halo = Paint()
      ..color = const Color(0xFFFFFFFF)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 5 * inv;
    final line = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 2 * inv;
    final fill = Paint()..color = color;
    final outline = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5 * inv;
    for (final (from, to, frame) in links) {
      // The hotspot (widget that opens the screen).
      canvas.drawRRect(RRect.fromRectAndRadius(from.inflate(2 * inv), Radius.circular(4 * inv)), outline);
      final backwards = to.center.dx < frame.center.dx;
      final gap = 28 * inv;
      final a = backwards ? from.centerLeft : from.centerRight;
      // Leave the source frame horizontally, then curve to the destination edge (kept level when possible).
      final exitX = backwards ? frame.left - gap : frame.right + gap;
      final y = a.dy.clamp(to.top + 24 * inv, math.max(to.top + 24 * inv, to.bottom - 24 * inv)).toDouble();
      final b = backwards ? Offset(to.right, y) : Offset(to.left, y);
      final enterX = backwards ? b.dx + gap : b.dx - gap;
      final span = (enterX - exitX).abs();
      final bend = math.max(40 * inv, span * 0.45) * (backwards ? -1 : 1);
      final path = Path()
        ..moveTo(a.dx, a.dy)
        ..lineTo(exitX, a.dy)
        ..cubicTo(exitX + bend, a.dy, enterX - bend, b.dy, enterX, b.dy)
        ..lineTo(b.dx, b.dy);
      canvas.drawPath(path, halo);
      canvas.drawPath(path, line);
      canvas.drawCircle(a, 4.5 * inv, Paint()..color = const Color(0xFFFFFFFF));
      canvas.drawCircle(a, 3.5 * inv, fill);
      final dir = backwards ? 1.0 : -1.0;
      final head = Path()
        ..moveTo(b.dx, b.dy)
        ..lineTo(b.dx + dir * 12 * inv, b.dy - 7 * inv)
        ..lineTo(b.dx + dir * 12 * inv, b.dy + 7 * inv)
        ..close();
      canvas.drawPath(head, fill);
    }
  }

  @override
  bool shouldRepaint(_LinkPainter old) => old.links != links || old.inv != inv;
}

