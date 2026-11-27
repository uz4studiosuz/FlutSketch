import 'dart:convert';
import 'dart:io';

import 'package:flutsketch/codegen/dart_generator.dart';
import 'package:flutsketch/model/project.dart';
import 'package:flutsketch/model/samples.dart';
import 'package:flutsketch/runtime/values.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('loyiha JSON orqali yo\'qotishsiz saqlanadi', () {
    final p = sampleCounterProject();
    final back = Project.fromJson(jsonDecode(jsonEncode(p.toJson())) as Map<String, dynamic>);
    expect(jsonEncode(back.toJson()), jsonEncode(p.toJson()));
  });

  test('qiymat semantikasi', () {
    expect(fsStr(3.0), '3');
    expect(fsNum(' 42 '), 42);
    expect(fsEq('5', 5), isTrue);
    expect(fsBool('0'), isFalse);
    expect(interpolate('Hisob: {count} {x}', (n) => n == 'count' ? 7 : missingVar), 'Hisob: 7 {x}');
  });

  test('namuna loyihadan kod generatsiya qilinadi va diskka yoziladi', () {
    final result = DartGenerator(sampleCounterProject()).generate();
    expect(result.warnings, isEmpty);
    final out = Platform.environment['FS_GEN_OUT'];
    if (out != null) {
      for (final f in result.files) {
        final file = File('$out/${f.path}');
        file.parent.createSync(recursive: true);
        file.writeAsStringSync(f.content);
      }
    }
    final main = result.files.firstWhere((f) => f.path == 'lib/screens/main_screen.dart').content;
    expect(main, contains('class MainScreen extends StatefulWidget'));
    expect(main, contains("'Hisob: \${fsStr(count)}'"));
  });
}
