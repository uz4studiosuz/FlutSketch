import 'package:flutter/material.dart';

import '../runtime/runtime_screen.dart';
import 'design_canvas.dart';
import 'editor_controller.dart';

/// Jonli preview: bloklar interpretator orqali darhol ishlaydi.
class RunPanel extends StatelessWidget {
  const RunPanel({super.key, required this.c, required this.device, this.showConsole = true});
  final EditorController c;
  final DeviceKind device;
  final bool showConsole;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Column(
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          color: t.colorScheme.surfaceContainer,
          child: Row(
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: const BoxDecoration(color: Colors.green, shape: BoxShape.circle),
              ),
              const SizedBox(width: 8),
              const Text('Jonli preview', style: TextStyle(fontWeight: FontWeight.w600)),
              const Spacer(),
              IconButton(
                tooltip: 'Qayta ishga tushirish (F5)',
                icon: const Icon(Icons.restart_alt),
                onPressed: c.restartRun,
              ),
            ],
          ),
        ),
        Expanded(
          child: DeviceFrame(
            device: device,
            child: RunPreviewApp(c: c),
          ),
        ),
        if (showConsole) SizedBox(height: 150, child: ConsoleView(c: c)),
      ],
    );
  }
}

class ConsoleView extends StatelessWidget {
  const ConsoleView({super.key, required this.c});
  final EditorController c;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: const Color(0xFF1E1F22),
      child: Column(
        children: [
          Container(
            color: const Color(0xFF2B2D30),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            child: Row(
              children: [
                const Icon(Icons.terminal, size: 14, color: Colors.white54),
                const SizedBox(width: 6),
                const Text('Konsol', style: TextStyle(color: Colors.white70, fontSize: 12)),
                const Spacer(),
                InkWell(
                  onTap: () => c.console.value = [],
                  child: const Text('tozalash', style: TextStyle(color: Colors.white38, fontSize: 12)),
                ),
              ],
            ),
          ),
          Expanded(
            child: ValueListenableBuilder<List<ConsoleLine>>(
              valueListenable: c.console,
              builder: (context, lines, _) => lines.isEmpty
                  ? const Center(
                      child: Text(
                        '"konsolga yoz" bloki natijalari shu yerda',
                        style: TextStyle(color: Colors.white24, fontSize: 12),
                      ),
                    )
                  : ListView.builder(
                      reverse: true,
                      padding: const EdgeInsets.all(8),
                      itemCount: lines.length,
                      itemBuilder: (_, i) {
                        final l = lines[lines.length - 1 - i];
                        final ts =
                            '${l.time.hour.toString().padLeft(2, '0')}:'
                            '${l.time.minute.toString().padLeft(2, '0')}:'
                            '${l.time.second.toString().padLeft(2, '0')}';
                        return Text(
                          '$ts  ${l.text}',
                          style: TextStyle(
                            fontFamily: 'monospace',
                            fontFamilyFallback: const ['Consolas', 'Menlo'],
                            fontSize: 12,
                            color: l.error ? const Color(0xFFFF6B68) : const Color(0xFFBCBEC4),
                          ),
                        );
                      },
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
