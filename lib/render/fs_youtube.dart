import 'package:flutter/material.dart';

import 'fs_webview.dart';

/// Extracts the 11-character YouTube video ID from any standard YouTube URL or raw ID.
String fsYoutubeId(String input) {
  final s = input.trim();
  if (s.isEmpty) return '';
  if (RegExp(r'^[A-Za-z0-9_-]{11}$').hasMatch(s)) return s;
  final uri = Uri.tryParse(s);
  if (uri == null) return '';
  final host = uri.host.toLowerCase().replaceFirst(RegExp(r'^www\.'), '');
  if (host == 'youtu.be' && uri.pathSegments.isNotEmpty) {
    return uri.pathSegments.first;
  }
  if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    final v = uri.queryParameters['v'];
    if (v != null && v.isNotEmpty) return v;
    if (uri.pathSegments.length >= 2 && const {'embed', 'shorts', 'live', 'v'}.contains(uri.pathSegments.first)) {
      return uri.pathSegments[1];
    }
  }
  return '';
}

/// YouTube video player: thumbnail card in design mode, live YouTube embed player in run/Player mode.
class FsYouTube extends StatelessWidget {
  const FsYouTube({
    super.key,
    required this.url,
    this.height = 220,
    this.autoplay = false,
    this.controls = true,
    this.loop = false,
    this.mute = false,
    this.radius = 14,
    this.design = false,
  });

  final String url;
  final double height;
  final bool autoplay;
  final bool controls;
  final bool loop;
  final bool mute;
  final double radius;
  final bool design;

  String _embedUrl(String id) {
    final params = <String>[
      'playsinline=1',
      'rel=0',
      'modestbranding=1',
      'controls=${controls ? 1 : 0}',
      if (autoplay) 'autoplay=1',
      if (mute || autoplay) 'mute=1',
      if (loop) 'loop=1&playlist=$id',
    ];
    return 'https://www.youtube.com/embed/$id?${params.join('&')}';
  }

  @override
  Widget build(BuildContext context) {
    final id = fsYoutubeId(url);
    if (!design && id.isNotEmpty) {
      return FsWebViewWidget(url: _embedUrl(id), height: height, radius: radius, design: false);
    }
    final thumb = id.isEmpty ? null : 'https://img.youtube.com/vi/$id/hqdefault.jpg';
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: Container(
        height: height,
        color: const Color(0xFF0F0F12),
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (thumb != null)
              Image.network(
                thumb,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => const SizedBox.shrink(),
              ),
            Container(color: Colors.black.withValues(alpha: 0.35)),
            Center(
              child: Container(
                width: 64,
                height: 44,
                decoration: BoxDecoration(
                  color: const Color(0xFFFF0000),
                  borderRadius: BorderRadius.circular(12),
                  boxShadow: const [BoxShadow(color: Color(0x55000000), blurRadius: 12)],
                ),
                child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 30),
              ),
            ),
            Positioned(
              left: 12,
              right: 12,
              bottom: 10,
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(6)),
                    child: Text(
                      id.isEmpty ? 'YouTube URL kiriting' : 'YouTube · $id',
                      style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w500),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
