import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/runtime/net.dart';
import 'package:flutsketch/runtime/runtime_screen.dart';
import 'package:flutsketch/runtime/store.dart';
import 'package:flutsketch/player/live_bridge.dart';
import 'package:flutsketch/player/player_main.dart';

String encode(Map<String, dynamic> json) =>
    '2.${base64Url.encode(ZLibEncoder(raw: true).convert(utf8.encode(jsonEncode(json)))).replaceAll('=', '')}';

void main() {
  test('Live links from the studio QR / deep link', () {
    expect(parseLiveLink('flutsketch://live/K7QX2M?h=http://192.168.1.5:3000'), ('http://192.168.1.5:3000', 'K7QX2M'));
    expect(parseLiveLink('https://flutsketch.vercel.app/live/k7qx2m'), ('https://flutsketch.vercel.app', 'K7QX2M'));
    expect(parseLiveLink('/K7QX2M'), (kDefaultHost, 'K7QX2M'));
    expect(parseLiveLink('/'), isNull);
  });

  test('Live bridge: syncs a new version, skips unchanged polls, sends console lines', () async {
    final project = sampleCounterProject().toJson();
    var version = 'a1';
    final logs = <Object?>[];
    var codeDownloads = 0;
    final client = MockClient((req) async {
      if (req.url.path == '/api/live/K7QX2M/log') {
        logs.addAll(jsonDecode(req.body) as List);
        return http.Response('{"ok":true}', 200);
      }
      expect(req.url.path, '/api/live/K7QX2M');
      if (req.url.queryParameters['v'] == version) return http.Response(jsonEncode({'v': version}), 200);
      codeDownloads++;
      return http.Response(jsonEncode({'v': version, 'code': encode(project)}), 200);
    });
    final bridge = LiveBridge(host: 'https://x.test', id: 'K7QX2M', client: client);
    final got = <Map<String, dynamic>>[];
    bridge.listen(got.add);
    await bridge.check();
    await bridge.check();
    expect(got.length, 1);
    expect(got.first['type'], 'sync');
    expect(got.first['mode'], 'run');
    expect((got.first['project'] as Map)['name'], project['name']);
    version = 'a2';
    await bridge.check();
    expect(got.length, 2);
    expect(got.last['runKey'], 2);
    expect(codeDownloads, 2);
    bridge.send({'type': 'console', 'text': 'salom', 'error': false});
    bridge.dispose();
    await Future<void>.delayed(const Duration(milliseconds: 50));
    expect(logs, [
      {'text': 'salom', 'error': false},
    ]);
  });

  test('Offline data sources: the saved answer is shown when the network is gone', () async {
    final json = sampleCounterProject().toJson();
    json['dataSources'] = [
      {'name': 'posts', 'url': 'https://x.test/posts', 'path': 'items'},
    ];
    final p = Project.fromJson(jsonDecode(jsonEncode(json)) as Map<String, dynamic>);
    var online = true;
    fsHttpClient = () => MockClient((req) async {
      if (!online) throw const SocketException('no network');
      return http.Response('{"items":[{"t":"A"},{"t":"B"}]}', 200);
    });
    final errors = <String>[];
    await loadRuntimeSource(p, 'posts', onError: errors.add);
    expect((runtimeGlobals['posts'] as List).length, 2);
    expect(runtimeSourceStatus['posts'], 'live');
    expect(PreviewStore.get('fs.src.posts'), isNotEmpty);
    // Next start without internet: the cache comes back.
    runtimeGlobals.clear();
    runtimeSourceStatus.clear();
    online = false;
    await loadRuntimeSource(p, 'posts', onError: errors.add);
    expect((runtimeGlobals['posts'] as List).length, 2);
    expect(runtimeSourceStatus['posts'], 'cached');
    expect(errors.single, contains('showing saved data'));
    fsHttpClient = http.Client.new;
  });
}
