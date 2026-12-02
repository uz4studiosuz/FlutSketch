import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:flutsketch/codegen/dart_generator.dart';
import 'package:flutsketch/model/block_catalog.dart';
import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/runtime/net.dart';
import 'package:flutsketch/runtime/store.dart';
import 'package:flutsketch/runtime/supabase.dart';

void main() {
  setUp(() {
    fsSbUrl = 'https://demo.supabase.co';
    fsSbKey = 'anon-key-123';
    fsSbToken = '';
    fsSbRefreshToken = '';
    fsSbExpiresAt = 0;
    fsSbEmail = '';
    fsSbUserId = '';
    fsSbError = '';
    PreviewStore.useProject('sb_test_${DateTime.now().microsecondsSinceEpoch}');
  });

  tearDown(() {
    fsHttpClient = () => http.Client();
  });

  test('Supabase sign-in persists session and restores across reloads', () async {
    fsHttpClient = () => MockClient((req) async {
      if (req.url.path == '/auth/v1/token' && req.url.queryParameters['grant_type'] == 'password') {
        return http.Response(
          jsonEncode({
            'access_token': 'tok_initial',
            'refresh_token': 'ref_initial',
            'expires_in': 3600,
            'user': {'id': 'uid-42', 'email': 'ali@example.com'},
          }),
          200,
        );
      }
      return http.Response('not found', 404);
    });

    final err = await fsSbSignIn('ali@example.com', 'secret123');
    expect(err, isEmpty);
    expect(fsSbIsSignedIn, isTrue);
    expect(fsSbEmail, 'ali@example.com');
    expect(fsSbUserId, 'uid-42');
    expect(fsSbRefreshToken, 'ref_initial');

    // Simulate app restart (RAM cleared, persisted session stays in PreviewStore).
    fsSbToken = '';
    fsSbRefreshToken = '';
    fsSbExpiresAt = 0;
    fsSbEmail = '';
    fsSbUserId = '';

    final restored = await fsSbRestore();
    expect(restored, isTrue);
    expect(fsSbToken, 'tok_initial');
    expect(fsSbEmail, 'ali@example.com');
    expect(fsSbUserId, 'uid-42');
  });

  test('Supabase auto-refreshes token on 401 and retries request', () async {
    fsSbToken = 'expired_tok';
    fsSbRefreshToken = 'ref_1';
    fsSbExpiresAt = DateTime.now().millisecondsSinceEpoch ~/ 1000 + 600;
    var selectAttempts = 0;

    fsHttpClient = () => MockClient((req) async {
      if (req.url.path == '/rest/v1/notes') {
        selectAttempts++;
        if (req.headers['Authorization'] == 'Bearer expired_tok') {
          return http.Response(jsonEncode({'message': 'JWT expired'}), 401);
        }
        if (req.headers['Authorization'] == 'Bearer fresh_tok') {
          return http.Response(jsonEncode([{'id': 1, 'text': 'Salom'}]), 200);
        }
      }
      if (req.url.path == '/auth/v1/token' && req.url.queryParameters['grant_type'] == 'refresh_token') {
        return http.Response(
          jsonEncode({
            'access_token': 'fresh_tok',
            'refresh_token': 'ref_2',
            'expires_in': 3600,
            'user': {'id': 'uid-42', 'email': 'ali@example.com'},
          }),
          200,
        );
      }
      return http.Response('unexpected', 500);
    });

    final rows = await fsSbSelect('notes', '');
    expect(selectAttempts, 2);
    expect(fsSbError, isEmpty);
    expect(fsSbToken, 'fresh_tok');
    expect(fsSbRefreshToken, 'ref_2');
    expect(rows.length, 1);
    expect((rows.first as Map)['text'], 'Salom');
  });

  test('Supabase upload decodes data URL and returns public URL', () async {
    fsSbToken = 'tok_ok';
    String? sentType;
    Uint8List? sentBytes;

    fsHttpClient = () => MockClient((req) async {
      if (req.url.path == '/storage/v1/object/photos/avatars/me.png') {
        sentType = req.headers['Content-Type'];
        sentBytes = req.bodyBytes;
        return http.Response(jsonEncode({'Key': 'photos/avatars/me.png'}), 200);
      }
      return http.Response('bad path: ${req.url.path}', 404);
    });

    final b64 = base64Encode([137, 80, 78, 71]);
    final url = await fsSbUpload('photos', 'avatars/me.png', 'data:image/png;base64,$b64');
    expect(fsSbError, isEmpty);
    expect(sentType, 'image/png');
    expect(sentBytes, [137, 80, 78, 71]);
    expect(url, 'https://demo.supabase.co/storage/v1/object/public/photos/avatars/me.png');
  });

  test('DartGenerator wires fsSbRestore, shared_preferences, and sb_upload', () {
    final p = sampleCounterProject()
      ..supabaseUrl = 'https://demo.supabase.co'
      ..supabaseKey = 'anon-key';
    final s = p.screens.first;
    s.variables.add(VariableDef(name: 'url', type: 'text'));
    s.events[screenInitEvent] = [
      Block(id: 'b1', type: 'sb_restore'),
      Block(
        id: 'b2',
        type: 'sb_upload',
        fields: {'var': 'url', 'bucket': 'photos', 'path': 'pic.png'},
        inputs: {
          'data': Block(id: 'b5', type: 'sb_user_id'),
        },
      ),
    ];

    final res = DartGenerator(p).generate();
    final mainDart = res.files.firstWhere((f) => f.path == 'lib/main.dart').content;
    final pubspec = res.files.firstWhere((f) => f.path == 'pubspec.yaml').content;
    final screenDart = res.files.firstWhere((f) => f.path.startsWith('lib/screens/')).content;
    final sbDart = res.files.firstWhere((f) => f.path == 'lib/fs_supabase.dart').content;

    expect(pubspec, contains('shared_preferences:'));
    expect(mainDart, contains("import 'fs_supabase.dart';"));
    expect(mainDart, contains('await fsSbRestore();'));
    expect(screenDart, contains('await fsSbRestore();'));
    expect(screenDart, contains("url = await fsSbUpload('photos', 'pic.png', fsSbUserId);"));
    expect(sbDart, contains('Future<String> fsSbUpload('));
    expect(sbDart, contains('Future<bool> fsSbRefresh()'));
  });
}
