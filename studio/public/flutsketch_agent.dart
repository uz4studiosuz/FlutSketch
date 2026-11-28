// FlutterSketch agent — saytdagi studiyaga kompyuteringizdagi Flutter bilan
// APK yig'ish imkonini beradi.
//
// Ishga tushirish (Flutter o'rnatilgan bo'lsa, Dart ham bor):
//
//     dart run flutsketch_agent.dart
//
// So'ng https://flutsketch.vercel.app da "APK yig'ish -> Kompyuterda".
//
// Xavfsizlik:
//  * faqat 127.0.0.1 da tinglaydi (tarmoqdan kira olmaydi);
//  * faqat ruxsat etilgan saytlardan (Origin) so'rov qabul qilinadi;
//  * faqat lib/*.dart fayllar yoziladi, pubspec.yaml agent tomonidan tuziladi;
//  * buyruqlar qat'iy tekshirilgan argumentlar bilan ishga tushiriladi.
//
// Qo'shimcha sayt: dart run flutsketch_agent.dart --origin https://mening-saytim.uz
import 'dart:convert';
import 'dart:io';
import 'dart:math';

const port = 7457;
const version = '1.5.0';

final allowedOrigins = <String>{
  'https://flutsketch.vercel.app',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
};

final _pkgRe = RegExp(r'^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$');
final _nameRe = RegExp(r'^[a-z][a-z0-9_]*$');
final _pathRe = RegExp(r'^lib/(?:[a-z0-9_]+/)*[a-z0-9_]+\.dart$');
final _argRe = RegExp(r'^[\w.\-/]+$');
final _rnd = Random.secure();

class Job {
  Job(this.dir);
  final String dir;
  String state = 'running';
  String step = 'Fayllar yozilmoqda';
  final log = <String>[];
  String? apk;
  /// Output files: 'app' or ABI name -> path (split-per-abi gives several APKs).
  final outputs = <String, String>{};
  final started = DateTime.now();

  void add(String line) {
    log.add(line);
    if (log.length > 400) log.removeRange(0, log.length - 400);
  }
}

final jobs = <String, Job>{};
String? flutterVersion;
bool flutterChecked = false;

/// `flutter` buyrug'i: PATH dagi yoki shu Dart SDK yonidagi (flutter/bin/cache/dart-sdk).
String flutterCmd = 'flutter';

Future<void> main(List<String> args) async {
  for (var i = 0; i < args.length - 1; i++) {
    if (args[i] == '--origin') allowedOrigins.add(args[i + 1].replaceAll(RegExp(r'/$'), ''));
  }
  stdout.writeln('FlutterSketch agent $version');
  // Port darhol ochiladi — sayt agentni darhol ko'radi. Flutter fonda tekshiriladi:
  // birinchi ishga tushishda `flutter --version` bir necha daqiqa olishi mumkin.
  final HttpServer server;
  try {
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, port);
  } on SocketException {
    stderr.writeln('Port $port band — agent boshqa oynada allaqachon ishlayapti. O\'sha oynani yoping yoki undan foydalaning.');
    exit(1);
  }
  stdout.writeln('Port ochildi: http://localhost:$port');
  stdout.writeln('Flutter tekshirilmoqda (birinchi marta biroz vaqt olishi mumkin)...');
  _flutterVersion().then((v) {
    flutterVersion = v;
    flutterChecked = true;
    if (v == null) {
      stderr.writeln('Flutter topilmadi: `flutter` buyrug\'i PATH da bo\'lishi kerak.');
      return;
    }
    stdout.writeln(v);
    stdout.writeln('Tayyor! Saytda "APK yig\'ish -> Kompyuterda" ni oching. To\'xtatish: Ctrl+C');
  });
  await for (final req in server) {
    _handle(req).catchError((Object e) {
      try {
        _json(req, 500, {'error': '$e'});
      } catch (_) {}
    });
  }
}

Future<void> _handle(HttpRequest req) async {
  final origin = req.headers.value('origin');
  final res = req.response;
  if (origin != null) {
    if (!allowedOrigins.contains(origin)) return _json(req, 403, {'error': 'Bu saytga ruxsat yo\'q: $origin'});
    res.headers
      ..set('Access-Control-Allow-Origin', origin)
      ..set('Vary', 'Origin')
      ..set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      ..set('Access-Control-Allow-Headers', 'content-type')
      // Chrome: ommaviy sayt -> localhost so'rovlari uchun.
      ..set('Access-Control-Allow-Private-Network', 'true');
  }
  if (req.method == 'OPTIONS') {
    res.statusCode = 204;
    return res.close();
  }

  final parts = req.uri.pathSegments.where((s) => s.isNotEmpty).toList();

  // GET /  -> holat
  if (req.method == 'GET' && parts.isEmpty) {
    return _json(req, 200, {'enabled': true, 'flutter': flutterVersion, 'checking': !flutterChecked, 'agent': version});
  }

  // POST /  -> yig'ishni boshlash (faqat ruxsat etilgan saytdan, JSON bilan)
  if (req.method == 'POST' && parts.isEmpty) {
    if (flutterVersion == null) return _json(req, 503, {'error': 'Flutter hali tayyor emas'});
    if (origin == null || req.headers.contentType?.mimeType != 'application/json') {
      return _json(req, 403, {'error': 'Ruxsat yo\'q'});
    }
    final body = jsonDecode(await utf8.decodeStream(req));
    final error = _validate(body);
    if (error != null) return _json(req, 400, {'error': error});
    if (jobs.values.any((j) => j.state == 'running')) {
      return _json(req, 409, {'error': 'Boshqa yig\'ish hali tugamagan'});
    }
    final id = 'l${List.generate(16, (_) => _rnd.nextInt(16).toRadixString(16)).join()}';
    final dir = '${Directory.systemTemp.path}${Platform.pathSeparator}flutsketch-builds${Platform.pathSeparator}$id';
    final job = Job(dir);
    jobs[id] = job;
    _build(job, body as Map<String, dynamic>);
    return _json(req, 200, {'id': id});
  }

  final job = parts.isNotEmpty ? jobs[parts.first] : null;
  if (job == null) return _json(req, 404, {'error': 'Yig\'ish topilmadi'});

  // GET /<id>  -> holat va log
  if (req.method == 'GET' && parts.length == 1) {
    return _json(req, 200, {
      'state': job.state,
      'step': job.step,
      'log': job.log.length > 60 ? job.log.sublist(job.log.length - 60) : job.log,
      'apk': job.apk != null,
      'outputs': job.outputs.keys.toList(),
      'dir': job.dir,
      'elapsed': DateTime.now().difference(job.started).inMilliseconds,
    });
  }

  // GET /<id>/apk  -> fayl (id tasodifiy va taxmin qilib bo'lmaydi)
  if (req.method == 'GET' && parts.length == 2 && parts[1] == 'apk' && job.apk != null) {
    final name = (req.uri.queryParameters['name'] ?? 'app').replaceAll(RegExp(r'[^a-zA-Z0-9_]'), '');
    final abi = req.uri.queryParameters['abi'];
    final path = (abi != null ? job.outputs[abi] : null) ?? job.apk!;
    final file = File(path);
    final ext = path.endsWith('.aab') ? 'aab' : path.endsWith('.zip') ? 'zip' : 'apk';
    final suffix = abi != null && abi != 'app' ? '-$abi' : '';
    res.headers
      ..contentType = ext == 'apk' ? ContentType('application', 'vnd.android.package-archive') : ContentType.binary
      ..set('Content-Disposition', 'attachment; filename="${name.isEmpty ? 'app' : name}$suffix-release.$ext"')
      ..contentLength = await file.length();
    await res.addStream(file.openRead());
    return res.close();
  }
  return _json(req, 404, {'error': 'Topilmadi'});
}

String? _validate(Object? body) {
  if (body is! Map) return 'Noto\'g\'ri so\'rov';
  final pkg = body['packageId'];
  if (pkg is! String || !_pkgRe.hasMatch(pkg)) return 'Paket nomi noto\'g\'ri';
  final name = body['appName'];
  if (name is! String || name.length > 60) return 'Ilova nomi noto\'g\'ri';
  final files = body['files'];
  if (files is! List || files.isEmpty || files.length > 200) return 'Fayllar ro\'yxati noto\'g\'ri';
  var total = 0;
  for (final f in files) {
    if (f is! Map || f['path'] is! String || f['content'] is! String) return 'Fayl noto\'g\'ri';
    if (!_pathRe.hasMatch(f['path'] as String)) return 'Ruxsat etilmagan fayl: ${f['path']}';
    total += (f['content'] as String).length;
  }
  if (total > 2000000) return 'Loyiha juda katta';
  if (!files.any((f) => f['path'] == 'lib/main.dart')) return 'lib/main.dart topilmadi';
  return null;
}

// ---------------------------------------------------------------- Android
// Ruxsatlar ro'yxati studiyadagi `src/lib/android.ts` bilan bir xil.
const _permissions = {
  'INTERNET', 'ACCESS_NETWORK_STATE', 'CAMERA', 'RECORD_AUDIO', 'ACCESS_FINE_LOCATION', //
  'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS', 'VIBRATE', 'READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO',
  'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'CALL_PHONE', 'READ_CONTACTS', 'SEND_SMS',
  'BLUETOOTH_CONNECT', 'USE_BIOMETRIC', 'WAKE_LOCK', 'RECEIVE_BOOT_COMPLETED', 'FOREGROUND_SERVICE',
};
const _densities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];

/// Versiya, ruxsatlar, ilova nomi va ikonkalar (yo'q yoki noto'g'ri bo'lsa — standart).
class _Android {
  _Android(Object? raw, String appName) {
    final a = raw is Map ? raw : const {};
    final v = a['version'];
    if (v is String && RegExp(r'^\d{1,4}\.\d{1,4}\.\d{1,4}$').hasMatch(v)) version = v;
    final b = a['buildNumber'];
    if (b is int && b >= 1 && b <= 2100000000) build = b;
    final p = a['permissions'];
    permissions = p is List ? p.whereType<String>().where(_permissions.contains).toSet().toList() : ['INTERNET'];
    final l = a['label'];
    label = (l is String ? l : appName).replaceAll(RegExp(r'[\x00-\x1f]'), '').trim();
    if (label.length > 50) label = label.substring(0, 50);
    final i = a['icons'];
    if (i is Map) {
      for (final d in _densities) {
        final x = i[d];
        if (x is String && x.length < 400000 && x.startsWith('iVBORw0KGgo')) {
          try {
            icons[d] = base64Decode(x);
          } catch (_) {}
        }
      }
    }
  }

  String version = '1.0.0';
  int build = 1;
  List<String> permissions = const [];
  String label = '';
  final Map<String, List<int>> icons = {};

  Future<void> apply(String dir) async {
    final m = File('$dir/android/app/src/main/AndroidManifest.xml');
    var x = await m.readAsString();
    final add = permissions
        .where((p) => !x.contains('android.permission.$p"'))
        .map((p) => '    <uses-permission android:name="android.permission.$p"/>\n')
        .join();
    x = x.contains('    <application') ? x.replaceFirst('    <application', '$add    <application') : x.replaceFirst('<application', '$add<application');
    if (label.isNotEmpty) {
      final esc = label.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
      x = x.replaceFirst(RegExp(r'android:label="[^"]*"'), 'android:label="$esc"');
    }
    await m.writeAsString(x);
    for (final e in icons.entries) {
      await File('$dir/android/app/src/main/res/mipmap-${e.key}/ic_launcher.png').writeAsBytes(e.value);
    }
  }
}

/// Extra pub.dev packages sent by the studio (strictly validated).
String _extraPackages(Object? raw) {
  if (raw is! Map) return '';
  final name = RegExp(r'^[a-z][a-z0-9_]{0,63}$');
  final ver = RegExp(r'^(any|[\^~]?\d+\.\d+\.\d+([+-][\w.]+)?)$');
  final out = StringBuffer();
  for (final e in raw.entries.take(30)) {
    final v = '${e.value}'.trim();
    if (name.hasMatch('${e.key}') && ver.hasMatch(v)) out.write('  ${e.key}: $v\n');
  }
  return out.toString();
}

String _pubspec(String name, String appName, bool store, bool launcher, [String version = '1.0.0+1', bool http = false, bool fonts = false, String extra = '']) {
  final desc = appName.replaceAll(RegExp(r'''["\\\n]'''), '').trim();
  return '''
name: $name
description: "${desc.isEmpty ? 'FlutterSketch app' : desc}"
publish_to: 'none'
version: $version

environment:
  sdk: ^3.6.0

dependencies:
  flutter:
    sdk: flutter
${store ? '  shared_preferences: ^2.5.0\n' : ''}${launcher ? '  url_launcher: ^6.3.0\n' : ''}${http ? '  http: ^1.2.0\n' : ''}${fonts ? '  google_fonts: ^6.2.1\n' : ''}$extra
flutter:
  uses-material-design: true
''';
}

Future<void> _build(Job job, Map<String, dynamic> body) async {
  try {
    final pkg = body['packageId'] as String;
    var name = pkg.split('.').last.replaceAll(RegExp(r'[^a-z0-9_]'), '_');
    if (!_nameRe.hasMatch(name)) name = 'app_$name';
    final org = pkg.substring(0, pkg.lastIndexOf('.'));
    final files = (body['files'] as List).cast<Map>();

    for (final f in files) {
      final file = File('${job.dir}/${f['path']}');
      await file.parent.create(recursive: true);
      await file.writeAsString(f['content'] as String);
    }
    final store = files.any((f) => f['path'] == 'lib/fs_store.dart');
    final launcher = files.any((f) => (f['content'] as String).contains('package:url_launcher/'));
    final usesHttp = files.any((f) => (f['content'] as String).contains('package:http/'));
    final usesFonts = files.any((f) => (f['content'] as String).contains('package:google_fonts/'));
    final android = _Android(body['android'], body['appName'] as String);
    await File('${job.dir}/pubspec.yaml').writeAsString(
      _pubspec(name, body['appName'] as String, store, launcher, '${android.version}+${android.build}', usesHttp, usesFonts, _extraPackages(body['packages'])),
    );

    final relEarly = body['release'] is Map ? body['release'] as Map : const {};
    final platform = '${relEarly['format'] ?? 'apk'}';
    if (const ['web', 'windows', 'macos', 'linux'].contains(platform)) {
      await _buildOther(job, org, name, platform);
      return;
    }

    job.step = 'Creating the Android project';
    if (await _run(['create', '--org', org, '--project-name', name, '--platforms', 'android', '.'], job) != 0) {
      throw 'flutter create failed';
    }

    await android.apply(job.dir);

    // Flutter shabloni Gradle ga 8 GB beradi — xotira kam kompyuterlarda daemon o'chib qoladi.
    final props = File('${job.dir}/android/gradle.properties');
    if (await props.exists()) {
      final text = await props.readAsString();
      await props.writeAsString(
        text
            .replaceAll(RegExp(r'-Xmx\d+[gGmM]'), '-Xmx3G')
            .replaceAll(RegExp(r'-XX:MaxMetaspaceSize=\d+[gGmM]'), '-XX:MaxMetaspaceSize=1G'),
      );
    }

    final rel = body['release'] is Map ? body['release'] as Map : const {};
    final aab = rel['format'] == 'aab';
    final split = !aab && rel['split'] == true;
    if (rel['sign'] == 'upload') {
      job.step = 'Signing with your upload key';
      await _applySigning(job.dir, await _ensureKeystore(body['packageId'] as String, job));
    } else if (rel['sign'] == 'custom') {
      job.step = 'Signing with your keystore';
      await _applySigning(job.dir, await _customKeystore(rel['keystore'], job));
    }

    job.step = aab ? 'Building the Play Store bundle (AAB)' : 'Building the APK (3–6 min the first time)';
    final args = ['build', aab ? 'appbundle' : 'apk', '--release', if (split) '--split-per-abi'];
    if (await _run(args, job) != 0) throw 'flutter build failed';

    final out = '${job.dir}/build/app/outputs';
    if (aab) {
      job.outputs['app'] = '$out/bundle/release/app-release.aab';
    } else if (split) {
      for (final abi in ['arm64-v8a', 'armeabi-v7a', 'x86_64']) {
        final f = '$out/flutter-apk/app-$abi-release.apk';
        if (await File(f).exists()) job.outputs[abi] = f;
      }
    } else {
      job.outputs['app'] = '$out/flutter-apk/app-release.apk';
    }
    final apk = job.outputs.values.firstWhere((f) => File(f).existsSync(), orElse: () => '');
    if (apk.isEmpty) throw 'Output file not found';
    job.apk = job.outputs['arm64-v8a'] ?? apk;
    job.step = 'Tayyor';
    job.state = 'success';
    stdout.writeln('APK tayyor: $apk');
  } catch (e) {
    job.add('$e');
    job.step = 'Xato';
    job.state = 'failed';
    stderr.writeln('Yig\'ish xatosi: $e');
  }
}

Future<int> _run(List<String> args, Job job) async {
  if (!args.every(_argRe.hasMatch)) {
    job.add('Ruxsat etilmagan argument: ${args.join(' ')}');
    return -1;
  }
  job.add('> flutter ${args.join(' ')}');
  final p = await Process.start(flutterCmd, args, workingDirectory: job.dir, runInShell: Platform.isWindows);
  void feed(Stream<List<int>> s) =>
      s.transform(utf8.decoder).transform(const LineSplitter()).where((l) => l.trim().isNotEmpty).listen(job.add);
  feed(p.stdout);
  feed(p.stderr);
  return p.exitCode;
}

Future<String?> _flutterVersion() async {
  // `dart run` Flutter ichidagi Dart bilan ishga tushgan bo'lsa — o'sha Flutter.
  final exe = File(Platform.resolvedExecutable);
  final sdkBin = exe.parent; // .../flutter/bin/cache/dart-sdk/bin
  final flutterBin = sdkBin.parent.parent.parent;
  final local = File('${flutterBin.path}${Platform.pathSeparator}${Platform.isWindows ? 'flutter.bat' : 'flutter'}');
  for (final cmd in ['flutter', if (local.existsSync()) local.path]) {
    final v = await _tryVersion(cmd);
    if (v != null) {
      flutterCmd = cmd;
      return v;
    }
  }
  return null;
}

Future<String?> _tryVersion(String cmd) async {
  try {
    final r = await Process.run(
      cmd,
      ['--version', '--suppress-analytics'],
      runInShell: Platform.isWindows,
      stdoutEncoding: utf8,
      stderrEncoding: utf8,
    );
    if (r.exitCode != 0) return null;
    return (r.stdout as String).split('\n').firstWhere((l) => l.startsWith('Flutter'), orElse: () => 'Flutter').trim();
  } catch (_) {
    return null;
  }
}

void _json(HttpRequest req, int status, Object body) {
  req.response
    ..statusCode = status
    ..headers.contentType = ContentType.json
    ..write(jsonEncode(body))
    ..close();
}

// ---------------------------------------------------------------- Play Store signing
// One upload key per package, kept in ~/.fluttersketch/keys (BACK IT UP — Google Play
// needs the same key for every update).

String get _home => Platform.environment['USERPROFILE'] ?? Platform.environment['HOME'] ?? Directory.systemTemp.path;

Future<String?> _findKeytool() async {
  final exe = Platform.isWindows ? 'keytool.exe' : 'keytool';
  try {
    final r = await Process.run(exe, ['-help'], runInShell: Platform.isWindows);
    if (r.exitCode == 0) return exe;
  } catch (_) {}
  final candidates = <String>[
    r'C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool',
    '$_home/android-studio/jbr/bin/keytool',
    '/opt/android-studio/jbr/bin/keytool',
  ];
  try {
    final d = await Process.run(flutterCmd, ['doctor', '-v'], runInShell: Platform.isWindows, stdoutEncoding: utf8);
    final m = RegExp(r'Java binary at:\s*(.+?)java(?:\.exe)?\s*$', multiLine: true).firstMatch('${d.stdout}');
    if (m != null) candidates.insert(0, '${m.group(1)!.trim()}$exe');
  } catch (_) {}
  for (final c in candidates) {
    if (File(c).existsSync()) return c;
  }
  return null;
}

Future<Map<String, String>> _ensureKeystore(String pkg, Job job) async {
  final dir = Directory('$_home/.fluttersketch/keys')..createSync(recursive: true);
  final file = File('${dir.path}/$pkg.jks');
  final meta = File('${dir.path}/$pkg.json');
  if (file.existsSync() && meta.existsSync()) {
    job.add('Upload key: ${file.path}');
    return {...(jsonDecode(meta.readAsStringSync()) as Map).cast<String, String>(), 'file': file.path};
  }
  final keytool = await _findKeytool();
  if (keytool == null) throw 'keytool not found — install Android Studio (it ships a JDK) or add a JDK to PATH';
  final pass = base64Url.encode(List.generate(18, (_) => _rnd.nextInt(256))).replaceAll('=', '');
  final r = await Process.run(keytool, [
    '-genkeypair', '-v', '-keystore', file.path, '-storetype', 'JKS', '-keyalg', 'RSA', '-keysize', '2048', //
    '-validity', '10000', '-alias', 'upload', '-storepass', pass, '-keypass', pass, '-dname', 'CN=$pkg, O=FlutterSketch',
  ], runInShell: Platform.isWindows);
  if (r.exitCode != 0) throw 'keytool failed: ${r.stderr}';
  final k = {'password': pass, 'alias': 'upload'};
  meta.writeAsStringSync(jsonEncode(k));
  job.add('New upload key: ${file.path} — BACK IT UP.');
  stdout.writeln('New Play Store upload key: ${file.path} (back it up!)');
  return {...k, 'file': file.path};
}

Future<void> _applySigning(String dir, Map<String, String> k) async {
  final path = k['file']!.replaceAll(r'\', '/');
  final kts = File('$dir/android/app/build.gradle.kts');
  final groovy = File('$dir/android/app/build.gradle');
  if (kts.existsSync()) {
    var s = await kts.readAsString();
    s = s.replaceFirst('\n    buildTypes {', '''

    signingConfigs {
        create("upload") {
            storeFile = file("$path")
            storePassword = "${k['password']}"
            keyAlias = "${k['alias']}"
            keyPassword = "${k['keyPassword'] ?? k['password']}"
        }
    }

    buildTypes {''').replaceFirst('signingConfigs.getByName("debug")', 'signingConfigs.getByName("upload")');
    await kts.writeAsString(s);
  } else if (groovy.existsSync()) {
    var s = await groovy.readAsString();
    s = s.replaceFirst('\n    buildTypes {', '''

    signingConfigs {
        upload {
            storeFile file("$path")
            storePassword "${k['password']}"
            keyAlias "${k['alias']}"
            keyPassword "${k['keyPassword'] ?? k['password']}"
        }
    }

    buildTypes {''').replaceFirst('signingConfig signingConfigs.debug', 'signingConfig signingConfigs.upload');
    await groovy.writeAsString(s);
  } else {
    throw 'android/app/build.gradle not found';
  }
}

/// A keystore the user uploaded in the studio (base64 .jks + passwords).
Future<Map<String, String>> _customKeystore(Object? raw, Job job) async {
  if (raw is! Map) throw 'Keystore missing';
  final b64 = raw['data'];
  final safe = RegExp(r'^[^"\\$\n]{1,128}$');
  if (b64 is! String || b64.length > 300000) throw 'Keystore file is missing or too large';
  for (final k in ['storePassword', 'keyPassword', 'alias']) {
    if (raw[k] is! String || !safe.hasMatch(raw[k] as String)) throw 'Keystore $k is invalid';
  }
  final file = File('${job.dir}/upload-keystore.jks');
  await file.writeAsBytes(base64Decode(b64));
  job.add('Using your keystore (alias ${raw['alias']})');
  return {'file': file.path, 'password': raw['storePassword'] as String, 'keyPassword': raw['keyPassword'] as String, 'alias': raw['alias'] as String};
}

/// Web and desktop builds: the output folder is zipped for download.
Future<void> _buildOther(Job job, String org, String name, String platform) async {
  final host = Platform.isWindows ? 'windows' : Platform.isMacOS ? 'macos' : 'linux';
  if (platform != 'web' && platform != host) throw 'A $platform app can only be built on $platform (this computer is $host).';
  job.step = 'Creating the $platform project';
  if (await _run(['create', '--org', org, '--project-name', name, '--platforms', platform, '.'], job) != 0) throw 'flutter create failed';
  job.step = 'Building for $platform';
  if (await _run(['build', platform, '--release'], job) != 0) throw 'flutter build $platform failed';
  final out = switch (platform) {
    'web' => '${job.dir}/build/web',
    'windows' => '${job.dir}/build/windows/x64/runner/Release',
    'macos' => '${job.dir}/build/macos/Build/Products/Release',
    _ => '${job.dir}/build/linux/x64/release/bundle',
  };
  if (!Directory(out).existsSync()) throw 'Output folder not found: $out';
  job.step = 'Packing ZIP';
  final zip = '${job.dir}/$name-$platform.zip';
  final r = Platform.isWindows
      ? await Process.run('powershell', ['-NoProfile', '-Command', "Compress-Archive -Path '$out\\*' -DestinationPath '$zip' -Force"])
      : await Process.run('zip', ['-r', '-q', zip, '.'], workingDirectory: out);
  if (r.exitCode != 0 || !File(zip).existsSync()) throw 'Could not create the ZIP: ${r.stderr}';
  job.outputs['app'] = zip;
  job.apk = zip;
  job.step = 'Done';
  job.state = 'success';
  stdout.writeln('Ready: $zip');
}
