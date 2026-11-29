// The FsWebView helper written into exported apps (webview_flutter has no web preview).
const fsWebViewSource = r'''
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// A web page inside the app.
class FsWebView extends StatefulWidget {
  const FsWebView({super.key, required this.url, this.height = 400});
  final String url;
  final double height;

  @override
  State<FsWebView> createState() => _FsWebViewState();
}

class _FsWebViewState extends State<FsWebView> {
  late final WebViewController _c = WebViewController()
    ..setJavaScriptMode(JavaScriptMode.unrestricted)
    ..loadRequest(Uri.parse(widget.url));

  @override
  void didUpdateWidget(FsWebView old) {
    super.didUpdateWidget(old);
    if (old.url != widget.url) _c.loadRequest(Uri.parse(widget.url));
  }

  @override
  Widget build(BuildContext context) => SizedBox(height: widget.height, child: WebViewWidget(controller: _c));
}
''';
