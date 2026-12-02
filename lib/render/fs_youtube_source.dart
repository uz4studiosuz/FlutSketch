// Exported app helper: lib/fs_youtube.dart (uses webview_flutter).
const fsYouTubeSource = r'''
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

String fsYoutubeId(String input) {
  final s = input.trim();
  if (s.isEmpty) return '';
  if (RegExp(r'^[A-Za-z0-9_-]{11}$').hasMatch(s)) return s;
  final uri = Uri.tryParse(s);
  if (uri == null) return '';
  final host = uri.host.toLowerCase().replaceFirst(RegExp(r'^www\.'), '');
  if (host == 'youtu.be' && uri.pathSegments.isNotEmpty) return uri.pathSegments.first;
  if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    final v = uri.queryParameters['v'];
    if (v != null && v.isNotEmpty) return v;
    if (uri.pathSegments.length >= 2 && const {'embed', 'shorts', 'live', 'v'}.contains(uri.pathSegments.first)) {
      return uri.pathSegments[1];
    }
  }
  return '';
}

class FsYouTube extends StatefulWidget {
  const FsYouTube({
    super.key,
    required this.url,
    this.height = 220,
    this.autoplay = false,
    this.controls = true,
    this.loop = false,
    this.mute = false,
    this.radius = 14,
  });

  final String url;
  final double height;
  final bool autoplay;
  final bool controls;
  final bool loop;
  final bool mute;
  final double radius;

  @override
  State<FsYouTube> createState() => _FsYouTubeState();
}

class _FsYouTubeState extends State<FsYouTube> {
  WebViewController? _c;

  String _embedUrl(String id) {
    final params = <String>[
      'playsinline=1',
      'rel=0',
      'modestbranding=1',
      'controls=${widget.controls ? 1 : 0}',
      if (widget.autoplay) 'autoplay=1',
      if (widget.mute || widget.autoplay) 'mute=1',
      if (widget.loop) 'loop=1&playlist=$id',
    ];
    return 'https://www.youtube.com/embed/$id?${params.join('&')}';
  }

  void _load() {
    final id = fsYoutubeId(widget.url);
    if (id.isEmpty) {
      _c = null;
      return;
    }
    _c = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF000000))
      ..loadRequest(Uri.parse(_embedUrl(id)));
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(FsYouTube old) {
    super.didUpdateWidget(old);
    if (old.url != widget.url) {
      setState(_load);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = _c;
    return ClipRRect(
      borderRadius: BorderRadius.circular(widget.radius),
      child: Container(
        height: widget.height,
        color: Colors.black,
        alignment: Alignment.center,
        child: c == null
            ? const Icon(Icons.play_circle_outline_rounded, color: Colors.white54, size: 42)
            : WebViewWidget(controller: c),
      ),
    );
  }
}
''';
