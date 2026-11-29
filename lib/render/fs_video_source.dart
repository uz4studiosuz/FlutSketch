// Generated copy of fs_video.dart for exported apps (keep in sync).
const fsVideoSource = r'''
import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

/// Video from a URL: tap to play / pause.
class FsVideo extends StatefulWidget {
  const FsVideo({super.key, required this.url, this.height = 220, this.autoplay = false, this.loop = false, this.radius = 16});
  final String url;
  final double height;
  final bool autoplay;
  final bool loop;
  final double radius;

  @override
  State<FsVideo> createState() => _FsVideoState();
}

class _FsVideoState extends State<FsVideo> {
  VideoPlayerController? _c;
  bool _failed = false;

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
    }
  }

  void _open() {
    _failed = false;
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
        c.setVolume(0);
        c.play();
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

  @override
  void dispose() {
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
            ? const Icon(Icons.videocam_off_outlined, color: Colors.white54, size: 40)
            : !ready
            ? const CircularProgressIndicator(color: Colors.white54)
            : GestureDetector(
                onTap: () => c.value.isPlaying ? c.pause() : c.play(),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    AspectRatio(aspectRatio: c.value.aspectRatio, child: VideoPlayer(c)),
                    if (!c.value.isPlaying)
                      Container(
                        decoration: const BoxDecoration(color: Colors.black45, shape: BoxShape.circle),
                        padding: const EdgeInsets.all(10),
                        child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 40),
                      ),
                    Positioned(
                      left: 0,
                      right: 0,
                      bottom: 0,
                      child: VideoProgressIndicator(c, allowScrubbing: true),
                    ),
                  ],
                ),
              ),
      ),
    );
  }
}
''';
