// Eksport qilinadigan lib/fs_scanner.dart — scanner.dart bilan bir xil (testda tekshiriladi).
const fsScannerSource = r'''
// FlutterSketch: QR / barcode scanner ("scanQr" block).
import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

/// Opens a full-screen camera scanner and returns the code (QR, EAN, Code128 …), or null if closed.
Future<String?> fsScanQr(BuildContext context) => Navigator.of(context).push<String>(
  MaterialPageRoute(fullscreenDialog: true, builder: (_) => const FsQrScanner()),
);

class FsQrScanner extends StatefulWidget {
  const FsQrScanner({super.key});

  @override
  State<FsQrScanner> createState() => _FsQrScannerState();
}

class _FsQrScannerState extends State<FsQrScanner> {
  final _controller = MobileScannerController();
  bool _done = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _finish(String? code) {
    if (_done || code == null || code.trim().isEmpty) return;
    _done = true;
    Navigator.of(context).pop(code.trim());
  }

  /// No camera (desktop browser, permission denied): type the code instead.
  Future<void> _manual() async {
    final c = TextEditingController();
    final code = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Kodni kiriting'),
        content: TextField(controller: c, autofocus: true, decoration: const InputDecoration(hintText: 'QR / shtrix-kod')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Bekor')),
          FilledButton(onPressed: () => Navigator.pop(ctx, c.text), child: const Text('OK')),
        ],
      ),
    );
    _finish(code);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: const Text('QR / shtrix-kod'),
        actions: [
          IconButton(icon: const Icon(Icons.flash_on), onPressed: () => _controller.toggleTorch()),
          IconButton(icon: const Icon(Icons.cameraswitch), onPressed: () => _controller.switchCamera()),
        ],
      ),
      body: Stack(
        children: [
          Positioned.fill(
            child: MobileScanner(
              controller: _controller,
              onDetect: (capture) {
                for (final b in capture.barcodes) {
                  _finish(b.rawValue);
                }
              },
              errorBuilder: (context, error) => Center(
                child: Padding(
                  padding: const EdgeInsets.all(32),
                  child: Text(
                    "Kamera ochilmadi (${error.errorCode.name}). Ruxsat bering yoki kodni qo'lda kiriting.",
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white70),
                  ),
                ),
              ),
            ),
          ),
          Center(
            child: IgnorePointer(
              child: Container(
                width: 250,
                height: 250,
                decoration: BoxDecoration(
                  border: Border.all(color: Colors.white, width: 3),
                  borderRadius: BorderRadius.circular(28),
                ),
              ),
            ),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 40,
            child: Column(
              children: [
                const Text("Kodni ramka ichiga tuting", style: TextStyle(color: Colors.white, fontSize: 15)),
                const SizedBox(height: 12),
                TextButton.icon(
                  onPressed: _manual,
                  icon: const Icon(Icons.keyboard, color: Colors.white70),
                  label: const Text("Qo'lda kiritish", style: TextStyle(color: Colors.white70)),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
''';
