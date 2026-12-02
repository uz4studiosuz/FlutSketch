import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Native WebView (Android/iOS in FlutSketch Player) with design-mode and desktop-test fallback.
class FsWebViewWidget extends StatefulWidget {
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
  State<FsWebViewWidget> createState() => _FsWebViewWidgetState();
}

class _FsWebViewWidgetState extends State<FsWebViewWidget> {
  WebViewController? _controller;
  bool _loading = true;
  String? _error;

  bool get _supported =>
      !widget.design &&
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);

  @override
  void initState() {
    super.initState();
    _initController();
  }

  @override
  void didUpdateWidget(FsWebViewWidget old) {
    super.didUpdateWidget(old);
    if (old.design != widget.design || old.url != widget.url) {
      if (_supported) {
        if (_controller == null) {
          _initController();
        } else {
          final uri = Uri.tryParse(widget.url);
          if (uri != null && uri.hasScheme) {
            setState(() {
              _loading = true;
              _error = null;
            });
            _controller!.loadRequest(uri);
          }
        }
      } else {
        _controller = null;
      }
    }
  }

  void _initController() {
    if (!_supported) return;
    final uri = Uri.tryParse(widget.url);
    if (uri == null || !uri.hasScheme) {
      _error = 'Noto\'g\'ri URL';
      _loading = false;
      return;
    }
    try {
      final c = WebViewController()
        ..setJavaScriptMode(JavaScriptMode.unrestricted)
        ..setBackgroundColor(Colors.transparent)
        ..setNavigationDelegate(
          NavigationDelegate(
            onPageStarted: (_) {
              if (mounted) setState(() => _loading = true);
            },
            onPageFinished: (_) {
              if (mounted) setState(() => _loading = false);
            },
            onWebResourceError: (err) {
              if (mounted && err.isForMainFrame != false) {
                setState(() {
                  _loading = false;
                  _error = err.description;
                });
              }
            },
          ),
        )
        ..loadRequest(uri);
      _controller = c;
    } catch (e) {
      _controller = null;
      _error = '$e';
      _loading = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_controller != null && _error == null) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(widget.radius),
        child: SizedBox(
          height: widget.height,
          child: Stack(
            children: [
              WebViewWidget(controller: _controller!),
              if (_loading)
                const Positioned(
                  left: 0,
                  right: 0,
                  top: 0,
                  child: LinearProgressIndicator(minHeight: 2.5),
                ),
            ],
          ),
        ),
      );
    }
    return Container(
      height: widget.height,
      decoration: BoxDecoration(
        color: Colors.grey.withValues(alpha: 0.08),
        border: Border.all(color: Colors.grey.withValues(alpha: 0.35)),
        borderRadius: BorderRadius.circular(widget.radius),
      ),
      alignment: Alignment.center,
      padding: const EdgeInsets.all(16),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(_error != null ? Icons.public_off_outlined : Icons.language_rounded, size: 34, color: Colors.grey),
          const SizedBox(height: 8),
          Text(
            widget.url.isEmpty ? 'https://example.com' : widget.url,
            textAlign: TextAlign.center,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(color: Colors.grey, fontSize: 13),
          ),
          if (_error != null) ...[
            const SizedBox(height: 4),
            Text(_error!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, color: Colors.redAccent)),
          ] else if (widget.design) ...[
            const SizedBox(height: 4),
            const Text('WebView (Run / Player da jonli ochiladi)', style: TextStyle(fontSize: 11, color: Colors.grey)),
          ],
        ],
      ),
    );
  }
}
