// Exported app helper: lib/fs_video.dart (identical to fs_video.dart).
const fsVideoSource = r'''
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

/// Video player with interactive controls: play/pause, ±10s seek, scrubber, timestamps, mute, speed, fullscreen.
class FsVideo extends StatefulWidget {
  const FsVideo({
    super.key,
    required this.url,
    this.height = 220,
    this.autoplay = false,
    this.loop = false,
    this.radius = 16,
    this.controls = true,
  });

  final String url;
  final double height;
  final bool autoplay;
  final bool loop;
  final double radius;
  final bool controls;

  @override
  State<FsVideo> createState() => _FsVideoState();
}

class _FsVideoState extends State<FsVideo> {
  VideoPlayerController? _c;
  bool _failed = false;
  bool _showControls = true;
  bool _muted = false;
  double _speed = 1.0;
  Timer? _hideTimer;

  static const _speeds = [0.5, 1.0, 1.5, 2.0];

  @override
  void initState() {
    super.initState();
    _open();
  }

  @override
  void didUpdateWidget(FsVideo old) {
    super.didUpdateWidget(old);
    if (old.url != widget.url) {
      _c?.dispose();
      _open();
    } else if (old.loop != widget.loop) {
      _c?.setLooping(widget.loop);
    }
  }

  void _open() {
    _failed = false;
    _hideTimer?.cancel();
    _showControls = true;
    final uri = Uri.tryParse(widget.url);
    if (uri == null || !uri.hasScheme) {
      _c = null;
      _failed = true;
      return;
    }
    final c = _c = VideoPlayerController.networkUrl(uri);
    c.setLooping(widget.loop);
    c.initialize().then((_) {
      if (!mounted || _c != c) return;
      if (widget.autoplay) {
        _muted = true;
        c.setVolume(0);
        c.play();
        _scheduleHide();
      }
      setState(() {});
    }).catchError((Object e) {
      debugPrint('FsVideo: $e');
      if (mounted) setState(() => _failed = true);
    });
    c.addListener(() {
      if (mounted) setState(() {});
    });
  }

  void _scheduleHide() {
    _hideTimer?.cancel();
    if (_c?.value.isPlaying ?? false) {
      _hideTimer = Timer(const Duration(seconds: 3), () {
        if (mounted && (_c?.value.isPlaying ?? false)) {
          setState(() => _showControls = false);
        }
      });
    }
  }

  void _toggleControls() {
    setState(() => _showControls = !_showControls);
    if (_showControls) _scheduleHide();
  }

  void _togglePlay() {
    final c = _c;
    if (c == null) return;
    if (c.value.isPlaying) {
      c.pause();
      _hideTimer?.cancel();
      setState(() => _showControls = true);
    } else {
      c.play();
      _scheduleHide();
      setState(() {});
    }
  }

  void _seekRelative(int seconds) {
    final c = _c;
    if (c == null || !c.value.isInitialized) return;
    final dur = c.value.duration;
    final target = c.value.position + Duration(seconds: seconds);
    final clamped = target < Duration.zero ? Duration.zero : (target > dur ? dur : target);
    c.seekTo(clamped);
    _scheduleHide();
  }

  void _toggleMute() {
    final c = _c;
    if (c == null) return;
    setState(() {
      _muted = !_muted;
      c.setVolume(_muted ? 0 : 1);
    });
    _scheduleHide();
  }

  void _cycleSpeed() {
    final c = _c;
    if (c == null) return;
    final next = _speeds[(_speeds.indexOf(_speed) + 1) % _speeds.length];
    setState(() {
      _speed = next;
      c.setPlaybackSpeed(_speed);
    });
    _scheduleHide();
  }

  Future<void> _openFullscreen() async {
    final c = _c;
    if (c == null || !c.value.isInitialized) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => _FsVideoFullscreen(
          controller: c,
          muted: _muted,
          speed: _speed,
          onToggleMute: _toggleMute,
          onCycleSpeed: _cycleSpeed,
        ),
      ),
    );
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _hideTimer?.cancel();
    _c?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = _c;
    final ready = c != null && c.value.isInitialized;
    return ClipRRect(
      borderRadius: BorderRadius.circular(widget.radius),
      child: Container(
        height: widget.height,
        color: Colors.black,
        alignment: Alignment.center,
        child: _failed
            ? const Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.videocam_off_outlined, color: Colors.white54, size: 36),
                  SizedBox(height: 6),
                  Text('Video yuklanmadi', style: TextStyle(color: Colors.white54, fontSize: 12)),
                ],
              )
            : !ready
            ? const CircularProgressIndicator(color: Colors.white54, strokeWidth: 2.5)
            : _VideoSurface(
                controller: c,
                showControls: widget.controls && (_showControls || !c.value.isPlaying),
                muted: _muted,
                speed: _speed,
                fullscreen: false,
                onTapSurface: widget.controls ? _toggleControls : _togglePlay,
                onTogglePlay: _togglePlay,
                onSeekRelative: _seekRelative,
                onToggleMute: _toggleMute,
                onCycleSpeed: _cycleSpeed,
                onToggleFullscreen: _openFullscreen,
                onInteract: _scheduleHide,
              ),
      ),
    );
  }
}

class _VideoSurface extends StatelessWidget {
  const _VideoSurface({
    required this.controller,
    required this.showControls,
    required this.muted,
    required this.speed,
    required this.fullscreen,
    required this.onTapSurface,
    required this.onTogglePlay,
    required this.onSeekRelative,
    required this.onToggleMute,
    required this.onCycleSpeed,
    required this.onToggleFullscreen,
    required this.onInteract,
  });

  final VideoPlayerController controller;
  final bool showControls;
  final bool muted;
  final double speed;
  final bool fullscreen;
  final VoidCallback onTapSurface;
  final VoidCallback onTogglePlay;
  final ValueChanged<int> onSeekRelative;
  final VoidCallback onToggleMute;
  final VoidCallback onCycleSpeed;
  final VoidCallback onToggleFullscreen;
  final VoidCallback onInteract;

  static String _fmt(Duration d) {
    final total = d.inSeconds;
    final m = (total ~/ 60).toString();
    final s = (total % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  @override
  Widget build(BuildContext context) {
    final v = controller.value;
    final durMs = v.duration.inMilliseconds.clamp(1, 1 << 30);
    final posMs = v.position.inMilliseconds.clamp(0, durMs);

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTapSurface,
      child: Stack(
        alignment: Alignment.center,
        children: [
          Center(child: AspectRatio(aspectRatio: v.aspectRatio == 0 ? 16 / 9 : v.aspectRatio, child: VideoPlayer(controller))),
          if (v.isBuffering)
            const CircularProgressIndicator(color: Colors.white70, strokeWidth: 2.5),
          AnimatedOpacity(
            opacity: showControls ? 1 : 0,
            duration: const Duration(milliseconds: 180),
            child: IgnorePointer(
              ignoring: !showControls,
              child: Stack(
                children: [
                  Positioned.fill(
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            Colors.black.withValues(alpha: 0.35),
                            Colors.transparent,
                            Colors.black.withValues(alpha: 0.72),
                          ],
                          stops: const [0.0, 0.45, 1.0],
                        ),
                      ),
                    ),
                  ),
                  // Center transport buttons
                  Center(
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          onPressed: () => onSeekRelative(-10),
                          icon: const Icon(Icons.replay_10_rounded, color: Colors.white, size: 28),
                        ),
                        const SizedBox(width: 8),
                        Material(
                          color: Colors.black54,
                          shape: const CircleBorder(),
                          child: InkWell(
                            customBorder: const CircleBorder(),
                            onTap: onTogglePlay,
                            child: Padding(
                              padding: const EdgeInsets.all(10),
                              child: Icon(
                                v.isPlaying ? Icons.pause_rounded : Icons.play_arrow_rounded,
                                color: Colors.white,
                                size: 34,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        IconButton(
                          onPressed: () => onSeekRelative(10),
                          icon: const Icon(Icons.forward_10_rounded, color: Colors.white, size: 28),
                        ),
                      ],
                    ),
                  ),
                  // Bottom controls bar
                  Positioned(
                    left: 8,
                    right: 8,
                    bottom: 4,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        SliderTheme(
                          data: SliderTheme.of(context).copyWith(
                            trackHeight: 3,
                            thumbShape: const RoundSliderThumbShape(enabledThumbRadius: 6),
                            overlayShape: const RoundSliderOverlayShape(overlayRadius: 12),
                            activeTrackColor: Colors.white,
                            inactiveTrackColor: Colors.white30,
                            thumbColor: Colors.white,
                          ),
                          child: Slider(
                            value: posMs.toDouble(),
                            min: 0,
                            max: durMs.toDouble(),
                            onChanged: (ms) {
                              controller.seekTo(Duration(milliseconds: ms.round()));
                              onInteract();
                            },
                          ),
                        ),
                        Row(
                          children: [
                            InkWell(
                              onTap: onTogglePlay,
                              child: Padding(
                                padding: const EdgeInsets.all(4),
                                child: Icon(
                                  v.isPlaying ? Icons.pause_rounded : Icons.play_arrow_rounded,
                                  color: Colors.white,
                                  size: 20,
                                ),
                              ),
                            ),
                            const SizedBox(width: 4),
                            Text(
                              '${_fmt(v.position)} / ${_fmt(v.duration)}',
                              style: const TextStyle(color: Colors.white, fontSize: 11, fontFeatures: [FontFeature.tabularFigures()]),
                            ),
                            const Spacer(),
                            InkWell(
                              onTap: onCycleSpeed,
                              borderRadius: BorderRadius.circular(4),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                                child: Text(
                                  '${speed == speed.roundToDouble() ? speed.toInt() : speed}x',
                                  style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600),
                                ),
                              ),
                            ),
                            InkWell(
                              onTap: onToggleMute,
                              child: Padding(
                                padding: const EdgeInsets.all(4),
                                child: Icon(
                                  muted ? Icons.volume_off_rounded : Icons.volume_up_rounded,
                                  color: Colors.white,
                                  size: 19,
                                ),
                              ),
                            ),
                            InkWell(
                              onTap: onToggleFullscreen,
                              child: Padding(
                                padding: const EdgeInsets.all(4),
                                child: Icon(
                                  fullscreen ? Icons.fullscreen_exit_rounded : Icons.fullscreen_rounded,
                                  color: Colors.white,
                                  size: 20,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FsVideoFullscreen extends StatefulWidget {
  const _FsVideoFullscreen({
    required this.controller,
    required this.muted,
    required this.speed,
    required this.onToggleMute,
    required this.onCycleSpeed,
  });

  final VideoPlayerController controller;
  final bool muted;
  final double speed;
  final VoidCallback onToggleMute;
  final VoidCallback onCycleSpeed;

  @override
  State<_FsVideoFullscreen> createState() => _FsVideoFullscreenState();
}

class _FsVideoFullscreenState extends State<_FsVideoFullscreen> {
  bool _show = true;
  late bool _muted = widget.muted;
  late double _speed = widget.speed;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onTick);
  }

  void _onTick() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onTick);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    return Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        child: _VideoSurface(
          controller: c,
          showControls: _show || !c.value.isPlaying,
          muted: _muted,
          speed: _speed,
          fullscreen: true,
          onTapSurface: () => setState(() => _show = !_show),
          onTogglePlay: () {
            c.value.isPlaying ? c.pause() : c.play();
            setState(() {});
          },
          onSeekRelative: (sec) {
            final dur = c.value.duration;
            final t = c.value.position + Duration(seconds: sec);
            c.seekTo(t < Duration.zero ? Duration.zero : (t > dur ? dur : t));
          },
          onToggleMute: () {
            widget.onToggleMute();
            setState(() => _muted = !_muted);
          },
          onCycleSpeed: () {
            widget.onCycleSpeed();
            setState(() => _speed = c.value.playbackSpeed);
          },
          onToggleFullscreen: () => Navigator.of(context).pop(),
          onInteract: () {},
        ),
      ),
    );
  }
}
''';
