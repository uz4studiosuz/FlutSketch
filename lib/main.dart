import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'preview/bridge.dart';
import 'preview/board_view.dart';
import 'preview/design_view.dart';
import 'preview/preview_state.dart';
import 'render/node_renderer.dart';
import 'runtime/store.dart';
import 'runtime/runtime_screen.dart';

/// FlutterSketch preview engine: Next.js studiyasi ichida iframe'da ishlaydi.
/// Loyihani haqiqiy Flutter widgetlari bilan chizadi (dizayn rejimi) va
/// bloklarni interpretator orqali bajaradi (ishga tushirish rejimi).
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await PreviewStore.init();
  // O'ng tugma menyusini studiya chizadi — brauzer menyusi chiqmasin.
  if (kIsWeb) BrowserContextMenu.disableContextMenu();
  final state = PreviewState(Bridge.platform());
  runApp(PreviewRoot(state: state));
  await state.start();
}

class PreviewRoot extends StatelessWidget {
  const PreviewRoot({super.key, required this.state});
  final PreviewState state;

  @override
  Widget build(BuildContext context) {
    return PreviewScope(
      state: state,
      // RepaintBoundary: "capture" messages render the screen to PNG (store screenshots).
      child: RepaintBoundary(
        key: PreviewState.captureKey,
        child: ListenableBuilder(
          listenable: state,
          builder: (context, _) {
            final project = state.project;
            if (project == null || state.screen == null) {
              return const Directionality(
                textDirection: TextDirection.ltr,
                child: ColoredBox(color: Color(0xFFF7F7FA)),
              );
            }
            if (state.mode == 'run') return RunPreviewApp(state: state);
            if (state.board) {
              return MaterialApp(
                key: const ValueKey('board'),
                debugShowCheckedModeBanner: false,
                theme: projectTheme(project),
                home: const BoardView(),
              );
            }
            return MaterialApp(
              key: const ValueKey('design'),
              debugShowCheckedModeBanner: false,
              theme: projectTheme(project),
              builder: applyDeviceInsets,
              home: const DesignView(),
            );
          },
        ),
      ),
    );
  }
}
