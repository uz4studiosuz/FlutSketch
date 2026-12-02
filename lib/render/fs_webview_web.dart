import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

/// Web implementation of FsWebViewWidget: renders a live iframe in Run mode and a clean card in Design mode.
class FsWebViewWidget extends StatelessWidget {
  const FsWebViewWidget({
    super.key,
    required this.url,
    this.height = 400,
    this.radius = 12,
    this.design = false,
  });

  final String url;
  final double height;
  final double radius;
  final bool design;

  @override
  Widget build(BuildContext context) {
    final uri = Uri.tryParse(url);
    final valid = uri != null && (uri.scheme == 'http' || uri.scheme == 'https');
    if (design || !valid) {
      return Container(
        height: height,
        decoration: BoxDecoration(
          color: Colors.grey.withValues(alpha: 0.08),
          border: Border.all(color: Colors.grey.withValues(alpha: 0.35)),
          borderRadius: BorderRadius.circular(radius),
        ),
        alignment: Alignment.center,
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.language_rounded, size: 34, color: Colors.grey),
            const SizedBox(height: 8),
            Text(
              url.isEmpty ? 'https://example.com' : url,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: Colors.grey, fontSize: 13),
            ),
            const SizedBox(height: 4),
            const Text('WebView (Run / Player da jonli ochiladi)', style: TextStyle(fontSize: 11, color: Colors.grey)),
          ],
        ),
      );
    }
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: SizedBox(
        height: height,
        child: HtmlElementView.fromTagName(
          key: ValueKey('fs-iframe-$url'),
          tagName: 'iframe',
          onElementCreated: (Object el) {
            final iframe = el as web.HTMLIFrameElement;
            iframe.src = url;
            iframe.style
              ..border = 'none'
              ..width = '100%'
              ..height = '100%';
            iframe.setAttribute(
              'allow',
              'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen',
            );
            iframe.setAttribute('allowfullscreen', 'true');
          },
        ),
      ),
    );
  }
}
