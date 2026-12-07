import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../model/project.dart';
import '../model/widget_catalog.dart' show dropdownOptions, initialWidgetValue, kValueWidgets, numProp;
import '../render/flutter_bits.dart' show parseHexColor;
import 'media.dart';
import 'scanner.dart';
import 'net.dart';
import 'supabase.dart';
import 'runtime_screen.dart' show loadRuntimeSource, runtimeDark, runtimeGlobals, runtimeSourceStatus;
import 'store.dart';
import 'values.dart';

class StopSignal implements Exception {}

class RuntimeError implements Exception {
  RuntimeError(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Interpretator ishlatadigan ekran holati.
abstract class RuntimeScope {
  ScreenModel get screen;
  Project get project;
  BuildContext get context;
  bool get mounted;
  Map<String, Object?> get vars;
  Map<String, String> get textOverride;
  Map<String, bool> get visibleOverride;
  Map<String, bool> get toggles;
  TextEditingController controllerById(String nodeId);
  void refresh();
  void log(String text, {bool error = false});
  void navigate(String screenId);

  /// Slider/Dropdown qiymatlari.
  Map<String, Object?> get values;

  /// ListView: oxirgi bosilgan (o'rni 1 dan, element).
  Map<String, (int, Object?)> get lastTap;

  /// setColor bloki bilan berilgan ranglar (null — asl rang).
  Map<String, Color?> get colorOverride;

  /// Taymerlar (ekran yopilganda bekor qilinadi).
  List<Timer> get timers;

  /// Taymer kabi alohida, kutmasdan bajariladigan bloklar.
  void runDetached(List<Block> stack);

  /// Telefonda tebranish.
  void vibrate();

  /// setEnabled bloki (yo'q — faol).
  Map<String, bool> get enabledOverride;

  /// Form check errors under text fields (form_valid).
  Map<String, String> get fieldErrors;

  /// setTitle bloki.
  set titleOverride(String? v);

  /// "Screen setBackground" bloki (#RRGGBB, bo'sh — asl rang).
  set bgOverride(String? v);

  /// Debugger: called before every statement (may pause until the studio continues).
  Future<void> beforeStatement(Block b);
}

/// Bloklarni to'g'ridan-to'g'ri bajaradi — kompilyatsiyasiz jonli preview.
class Interpreter {
  Interpreter(this.s);

  final RuntimeScope s;
  int _steps = 0;
  static const maxSteps = 200000;

  Future<void> runStack(List<Block> stack) async {
    for (final b in List<Block>.of(stack)) {
      await exec(b);
    }
  }

  void _tick() {
    if (++_steps > maxSteps) {
      throw RuntimeError('Juda ko\'p qadam ($maxSteps) — cheksiz sikl bo\'lishi mumkin');
    }
  }

  Object? input(Block b, String name, String kind) {
    final child = b.inputs[name];
    if (child != null) return eval(child);
    final lit = b.fields[name];
    switch (kind) {
      case 'num':
        return fsNum(lit);
      case 'bool':
        return fsBool(lit);
      case 'text':
        return lit?.toString() ?? '';
      default:
        final t = lit?.toString() ?? '';
        return num.tryParse(t.trim()) ?? t;
    }
  }

  String _var(Block b) {
    final name = b.fields['var'] as String?;
    if (name == null || !s.vars.containsKey(name)) {
      throw RuntimeError('Blokda o\'zgaruvchi tanlanmagan');
    }
    return name;
  }

  List<dynamic> _list(Block b) {
    final v = s.vars[_var(b)];
    if (v is List) return v;
    throw RuntimeError('"${_var(b)}" ro\'yxat emas');
  }

  /// The widgets of a form: everything inside the chosen widget (or the whole screen).
  Iterable<WidgetNode> _formFields(Block b) {
    final id = b.fields['widget'] as String?;
    final root = (id == null ? null : s.screen.findNode(id)) ?? s.screen.root;
    return root.walk();
  }

  WidgetNode _widget(Block b) {
    final id = b.fields['widget'] as String?;
    final n = id == null ? null : s.screen.findNode(id);
    if (n == null) throw RuntimeError('Blokda widget tanlanmagan');
    return n;
  }

  void _sbConfig() {
    fsSbUrl = s.project.supabaseUrl;
    fsSbKey = s.project.supabaseKey;
  }

  void _sbLog() {
    if (fsSbError.isNotEmpty) s.log('Supabase: $fsSbError', error: true);
  }

  /// O'zgaruvchiga uning turiga moslab yozish.
  void _assign(String name, Object? v) {
    final def = s.project.varFor(s.screen, name)!;
    s.vars[name] = switch (def.type) {
      'number' => fsNum(v),
      'bool' => fsBool(v),
      'list' => fsList(v),
      _ => fsStr(v),
    };
  }

  Future<void> _guard() async {
    if (!s.mounted) throw StopSignal();
  }

  /// Dart kod bloklari haqida ogohlantirish bir marta chiqadi.
  final _warned = <String>{};

  void _skipCode(String what) {
    if (_warned.add(what)) {
      s.log('ℹ $what: Dart code does not run in the preview — it runs in the APK / exported app');
      _deviceBanner('$what — runs in the installed app (APK)');
    }
  }

  /// A small "device only" notice on the preview screen (once per block type).
  void _deviceBanner(String text) {
    if (!s.mounted || !s.context.mounted) return;
    ScaffoldMessenger.maybeOf(s.context)
      ?..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          behavior: SnackBarBehavior.floating,
          duration: const Duration(seconds: 3),
          content: Row(
            children: [
              const Icon(Icons.phone_android, color: Colors.white, size: 18),
              const SizedBox(width: 10),
              Expanded(child: Text(text)),
            ],
          ),
        ),
      );
  }

  Future<void> exec(Block b) async {
    await s.beforeStatement(b);
    if (!s.mounted || !s.context.mounted) return;
    _tick();
    final custom = s.project.customBlock(b.type);
    if (custom != null || b.type == 'dart_code') {
      _skipCode(custom?.label ?? 'Dart code');
      return;
    }
    switch (b.type) {
      case 'refresh_source':
        final name = b.fields['var']?.toString() ?? '';
        await loadRuntimeSource(s.project, name, onError: (e) => s.log(e, error: true));
        if (s.project.globals.any((g) => g.name == name)) s.vars[name] = runtimeGlobals[name];
      case 'set_language':
        fsSetLang(input(b, 'lang', 'text'));
        PreviewStore.set('fs.lang', fsLang);
      case 'form_clear':
        for (final n in _formFields(b)) {
          if (n.type == 'textfield') s.controllerById(n.id).clear();
          s.fieldErrors.remove(n.id);
        }
        s.refresh();
      case 'set_text':
        final n = _widget(b);
        final v = fsStr(input(b, 'value', 'text'));
        if (n.type == 'textfield') {
          s.controllerById(n.id).text = v;
        } else {
          s.textOverride[n.id] = v;
        }
      case 'set_visible':
        s.visibleOverride[_widget(b).id] = fsBool(input(b, 'value', 'bool'));
      case 'set_switch':
        s.toggles[_widget(b).id] = fsBool(input(b, 'value', 'bool'));
      case 'set_var':
        _assign(_var(b), input(b, 'value', 'any'));
      case 'change_var':
        final name = _var(b);
        s.vars[name] = fsNum(s.vars[name]) + fsNum(input(b, 'value', 'num'));
      case 'list_add':
        _list(b).add(input(b, 'value', 'any'));
      case 'list_remove_at':
        fsListRemoveAt(_list(b), input(b, 'index', 'num'));
      case 'list_clear':
        _list(b).clear();
      case 'if':
        if (fsBool(input(b, 'cond', 'bool'))) await runStack(b.stacks['do'] ?? []);
      case 'if_else':
        if (fsBool(input(b, 'cond', 'bool'))) {
          await runStack(b.stacks['do'] ?? []);
        } else {
          await runStack(b.stacks['else'] ?? []);
        }
      case 'repeat':
        final n = fsNum(input(b, 'times', 'num'));
        for (var i = 0; i < n; i++) {
          _tick();
          await runStack(b.stacks['do'] ?? []);
        }
      case 'while':
        while (fsBool(input(b, 'cond', 'bool'))) {
          _tick();
          await runStack(b.stacks['do'] ?? []);
        }
      case 'delay':
        s.refresh();
        await Future<void>.delayed(
          Duration(milliseconds: fsNum(input(b, 'ms', 'num')).toInt().clamp(0, 600000)),
        );
        await _guard();
      case 'stop':
        throw StopSignal();
      case 'try_catch':
        try {
          await runStack(b.stacks['do'] ?? const []);
        } on StopSignal {
          rethrow;
        } catch (e) {
          s.log('⚠ try: $e');
          await _guard();
          await runStack(b.stacks['catch'] ?? const []);
        }
      case 'snackbar':
        // Yangi xabar oldingisini darhol almashtiradi (navbatda kutmaydi).
        ScaffoldMessenger.of(s.context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text(fsStr(input(b, 'text', 'text')))));
      case 'dialog':
        final title = fsStr(input(b, 'title', 'text'));
        final text = fsStr(input(b, 'text', 'text'));
        s.refresh();
        await showDialog<void>(
          context: s.context,
          builder: (c) => AlertDialog.adaptive(
            title: Text(title),
            content: Text(text),
            actions: [TextButton(onPressed: () => Navigator.pop(c), child: const Text('OK'))],
          ),
        );
        await _guard();
      case 'navigate':
        final id = b.fields['screen'] as String?;
        if (id == null || s.project.screenById(id) == null) {
          throw RuntimeError('Ekran tanlanmagan');
        }
        s.navigate(id);
      case 'go_back':
        Navigator.of(s.context).maybePop();
      case 'print':
        s.log(fsStr(input(b, 'value', 'any')));
      case 'set_value':
        final n = _widget(b);
        final v = input(b, 'value', 'any');
        if (n.type == 'slider') {
          s.values[n.id] = fsNum(v).toDouble();
        } else if (n.type == 'progress') {
          s.values[n.id] = fsNum(v).clamp(0, 100).toDouble();
        } else if (n.type == 'pageview') {
          s.values[n.id] = fsNum(v).toInt().clamp(1, n.children.isEmpty ? 1 : n.children.length);
        } else if (n.type == 'rating') {
          s.values[n.id] = fsNum(v).clamp(0, (numProp(n.props, 'max') ?? 5).clamp(1, 10));
        } else if (n.type == 'stepper') {
          final steps = dropdownOptions(n).length;
          s.values[n.id] = fsNum(v).toInt().clamp(1, steps < 1 ? 1 : steps);
        } else if (n.type == 'ring') {
          s.values[n.id] = fsNum(v).clamp(0, 100);
        } else if (n.type == 'pinfield') {
          s.values[n.id] = fsStr(v);
        } else if (n.type == 'datefield' || n.type == 'calendar') {
          final str = fsStr(v).trim();
          s.values[n.id] = DateTime.tryParse(str) == null ? null : str;
        } else {
          final str = fsStr(v);
          s.values[n.id] = dropdownOptions(n).contains(str) ? str : null;
        }
      case 'set_color':
        final str = fsStr(input(b, 'value', 'text')).trim();
        s.colorOverride[_widget(b).id] = str.isEmpty ? null : parseHexColor(str);
      case 'list_sort_by':
        fsListSortBy(_list(b), input(b, 'key', 'text'), b.fields['order'] == 'desc');
      case 'list_set':
        fsListSet(_list(b), input(b, 'index', 'num'), input(b, 'value', 'any'));
      case 'for_each':
        final target = b.fields['item'] as String?;
        if (target == null || !s.vars.containsKey(target)) {
          throw RuntimeError('"for each" da o\'zgaruvchi tanlanmagan');
        }
        for (final e in List<dynamic>.of(_list(b))) {
          _tick();
          _assign(target, e);
          await runStack(b.stacks['do'] ?? []);
        }
      case 'list_insert':
        fsListInsert(_list(b), input(b, 'index', 'num'), input(b, 'value', 'any'));
      case 'list_sort':
        fsListSort(_list(b), b.fields['order'] == 'desc');
      case 'list_reverse':
        fsListReverse(_list(b));
      case 'list_shuffle':
        _list(b).shuffle();
      case 'toggle_var':
        final name = _var(b);
        s.vars[name] = !fsBool(s.vars[name]);
      case 'set_image':
        s.textOverride[_widget(b).id] = fsStr(input(b, 'value', 'text'));
      case 'timer_after':
        final stack = b.stacks['do'] ?? const <Block>[];
        final ms = fsNum(input(b, 'ms', 'num')).toInt().clamp(1, 86400000);
        late final Timer t;
        t = Timer(Duration(milliseconds: ms), () {
          s.timers.remove(t);
          s.runDetached(stack);
        });
        s.timers.add(t);
      case 'timer_every':
        final stack = b.stacks['do'] ?? const <Block>[];
        final ms = fsNum(input(b, 'ms', 'num')).toInt().clamp(1, 86400000);
        s.timers.add(Timer.periodic(Duration(milliseconds: ms), (_) => s.runDetached(stack)));
      case 'timer_cancel':
        for (final t in s.timers) {
          t.cancel();
        }
        s.timers.clear();
      case 'confirm':
        final title = fsStr(input(b, 'title', 'text'));
        final text = fsStr(input(b, 'text', 'text'));
        s.refresh();
        final ok = await showDialog<bool>(
          context: s.context,
          builder: (c) => AlertDialog.adaptive(
            title: Text(title),
            content: Text(text),
            actions: [
              TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Yo\'q')),
              FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Ha')),
            ],
          ),
        );
        await _guard();
        await runStack(b.stacks[ok == true ? 'yes' : 'no'] ?? const []);
      case 'open_url':
        final url = Uri.tryParse(fsStr(input(b, 'url', 'text')).trim());
        if (url == null || !url.hasScheme) throw RuntimeError('Noto\'g\'ri havola');
        await launchUrl(url, mode: LaunchMode.externalApplication);
        await _guard();
      case 'vibrate':
        s.vibrate();
        if (_warned.add('vibrate')) _deviceBanner('Vibration — felt on a real phone');
      case 'save_data':
        PreviewStore.set(fsStr(input(b, 'key', 'text')), fsStoreText(input(b, 'value', 'any')));
      case 'remove_data':
        PreviewStore.remove(fsStr(input(b, 'key', 'text')));
      case 'copy_clipboard':
        await Clipboard.setData(ClipboardData(text: fsStr(input(b, 'text', 'text'))));
        await _guard();
      case 'share':
        // The preview has no share sheet: the text goes to the clipboard instead.
        await Clipboard.setData(ClipboardData(text: fsStr(input(b, 'text', 'text'))));
        await _guard();
        if (_warned.add('share')) _deviceBanner('Share — copied here; a phone opens the share sheet');
      case 'set_enabled':
        s.enabledOverride[_widget(b).id] = fsBool(input(b, 'value', 'bool'));
      case 'set_title':
        s.titleOverride = fsStr(input(b, 'value', 'text'));
      case 'scan_qr':
        final name = _var(b);
        if (!s.context.mounted) return;
        final code = await fsScanQr(s.context);
        await _guard();
        // Closed without a code → empty text (so "if text_is_empty" means cancelled).
        _assign(name, code ?? '');
      case 'pick_image':
        final name = _var(b);
        final img = await fsPickImage(b.fields['source'] != 'gallery');
        await _guard();
        _assign(name, img ?? '');
      case 'http_request':
        final name = _var(b);
        final method = b.fields['method']?.toString() ?? 'GET';
        final url = fsStr(input(b, 'url', 'text'));
        final res = await fsHttp(method, url, fsStr(input(b, 'body', 'text')));
        await _guard();
        if (fsHttpStatus == 0) {
          s.log('HTTP $method $url: $res (preview brauzerda ishlaydi — server CORS ga ruxsat bermasa so\'rov bloklanadi)', error: true);
        }
        _assign(name, res);
      case 'sb_sign_up':
      case 'sb_sign_in':
        _sbConfig();
        final name = _var(b);
        final email = fsStr(input(b, 'email', 'text'));
        final pass = fsStr(input(b, 'password', 'text'));
        final err = b.type == 'sb_sign_up' ? await fsSbSignUp(email, pass) : await fsSbSignIn(email, pass);
        await _guard();
        _assign(name, err);
      case 'sb_sign_out':
        _sbConfig();
        await fsSbSignOut();
        await _guard();
      case 'sb_restore':
        _sbConfig();
        await fsSbRestore();
        await _guard();
      case 'sb_select':
        _sbConfig();
        final name = _var(b);
        final rows = await fsSbSelect(fsStr(input(b, 'table', 'text')), fsStr(input(b, 'query', 'text')));
        await _guard();
        _sbLog();
        _assign(name, rows);
      case 'sb_insert':
        _sbConfig();
        await fsSbInsert(fsStr(input(b, 'table', 'text')), fsStr(input(b, 'json', 'text')));
        await _guard();
        _sbLog();
      case 'sb_update':
        _sbConfig();
        await fsSbUpdate(fsStr(input(b, 'table', 'text')), fsStr(input(b, 'json', 'text')), fsStr(input(b, 'filter', 'text')));
        await _guard();
        _sbLog();
      case 'sb_delete':
        _sbConfig();
        await fsSbDelete(fsStr(input(b, 'table', 'text')), fsStr(input(b, 'filter', 'text')));
        await _guard();
        _sbLog();
      case 'sb_upload':
        _sbConfig();
        final name = _var(b);
        final url = await fsSbUpload(
          fsStr(input(b, 'bucket', 'text')),
          fsStr(input(b, 'path', 'text')),
          fsStr(input(b, 'data', 'text')),
        );
        await _guard();
        _sbLog();
        _assign(name, url);
      case 'set_theme':
        final mode = b.fields['mode']?.toString() ?? 'toggle';
        final cur = runtimeDark.value ?? s.project.dark;
        runtimeDark.value = mode == 'toggle' ? !cur : mode == 'dark';
      case 'set_bg_color':
        final v = fsStr(input(b, 'value', 'text')).trim();
        s.bgOverride = v.isEmpty ? null : v;
      case 'hide_keyboard':
        FocusManager.instance.primaryFocus?.unfocus();
      case 'bottom_sheet':
        final title = fsStr(input(b, 'title', 'text'));
        final text = fsStr(input(b, 'text', 'text'));
        s.refresh();
        await showModalBottomSheet<void>(
          context: s.context,
          showDragHandle: true,
          builder: (c) => Padding(
            padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                Text(title, style: Theme.of(c).textTheme.titleLarge),
                Text(text),
                FilledButton(onPressed: () => Navigator.pop(c), child: const Text('OK')),
              ],
            ),
          ),
        );
        await _guard();
      case 'list_remove_value':
        fsListRemoveValue(_list(b), input(b, 'value', 'any'));
      case 'for_range':
        final name = _var(b);
        final from = fsNum(input(b, 'from', 'num')).toInt();
        final to = fsNum(input(b, 'to', 'num')).toInt();
        final step = from <= to ? 1 : -1;
        for (var i = from; step > 0 ? i <= to : i >= to; i += step) {
          _tick();
          s.vars[name] = i;
          await runStack(b.stacks['do'] ?? []);
        }
      case 'input_dialog':
        final name = _var(b);
        final title = fsStr(input(b, 'title', 'text'));
        final hint = fsStr(input(b, 'hint', 'text'));
        s.refresh();
        final ctl = TextEditingController();
        final res = await showDialog<String>(
          context: s.context,
          builder: (c) => AlertDialog.adaptive(
            title: Text(title),
            content: TextField(
              controller: ctl,
              autofocus: true,
              decoration: InputDecoration(hintText: hint),
              onSubmitted: (v) => Navigator.pop(c, v),
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(c), child: const Text('Bekor')),
              FilledButton(onPressed: () => Navigator.pop(c, ctl.text), child: const Text('OK')),
            ],
          ),
        );
        ctl.dispose();
        await _guard();
        _assign(name, res ?? '');
      case 'date_picker':
        final name = _var(b);
        s.refresh();
        final now = DateTime.now();
        final d = await showDatePicker(
          context: s.context,
          initialDate: now,
          firstDate: DateTime(1900),
          lastDate: DateTime(2100),
        );
        await _guard();
        if (d != null) _assign(name, fsDate(d));
      case 'time_picker':
        final name = _var(b);
        s.refresh();
        final t = await showTimePicker(context: s.context, initialTime: TimeOfDay.now());
        await _guard();
        if (t != null) _assign(name, fsTime(t.hour, t.minute));
      default:
        throw RuntimeError('Noma\'lum blok: ${b.type}');
    }
  }

  Object? eval(Block b) {
    _tick();
    final custom = s.project.customBlock(b.type);
    if (custom != null || b.type == 'dart_expr') {
      _skipCode(custom?.label ?? 'Dart');
      final out = custom?.shape == 'boolean' ? 'bool' : custom?.output;
      return switch (out) {
        'num' => 0,
        'bool' => false,
        _ => '',
      };
    }
    switch (b.type) {
      case 'get_var':
        return s.vars[_var(b)];
      case 'get_text':
        return s.controllerById(_widget(b).id).text;
      case 'get_switch':
        final n = _widget(b);
        return s.toggles[n.id] ?? (n.props['value'] == true);
      case 'form_valid':
        var ok = true;
        for (final n in _formFields(b)) {
          if (n.type != 'textfield') continue;
          final e = fsValidate(
            n.props['validate']?.toString() ?? 'none',
            s.controllerById(n.id).text,
            n.props['minLen'],
            n.props['errorText']?.toString() ?? '',
          );
          if (e == null) {
            s.fieldErrors.remove(n.id);
          } else {
            s.fieldErrors[n.id] = e;
            ok = false;
          }
        }
        s.refresh();
        return ok;
      case 'current_language':
        return fsLang;
      case 'source_status':
        return runtimeSourceStatus[b.fields['var']?.toString() ?? ''] ?? 'loading';
      case 'form_data':
        final data = <String, Object?>{};
        for (final n in _formFields(b)) {
          if (n.type == 'textfield') {
            data[n.name] = s.controllerById(n.id).text;
          } else if (n.type == 'switch' || n.type == 'checkbox') {
            data[n.name] = s.toggles[n.id] ?? (n.props['value'] == true);
          } else if (kValueWidgets.contains(n.type) && n.type != 'progress') {
            data[n.name] = s.values.containsKey(n.id) ? s.values[n.id] : initialWidgetValue(n);
          }
        }
        return jsonEncode(data);
      case 'list_get':
        return fsListGet(_list(b), input(b, 'index', 'num'));
      case 'list_length':
        return _list(b).length;
      case 'list_contains':
        return fsContains(_list(b), input(b, 'value', 'any'));
      case 'math':
        final a = fsNum(input(b, 'a', 'num'));
        final c = fsNum(input(b, 'b', 'num'));
        switch (b.fields['op']) {
          case '-':
            return a - c;
          case '*':
            return a * c;
          case '/':
            return a / c;
          case '%':
            if (c == 0) throw RuntimeError('Nolga bo\'lish (qoldiq)');
            return a % c;
          case '^':
            return fsPow(a, c);
          default:
            return a + c;
        }
      case 'compare':
        final a = input(b, 'a', 'any');
        final c = input(b, 'b', 'any');
        switch (b.fields['op']) {
          case '!=':
            return !fsEq(a, c);
          case '<':
            return fsNum(a) < fsNum(c);
          case '>':
            return fsNum(a) > fsNum(c);
          case '<=':
            return fsNum(a) <= fsNum(c);
          case '>=':
            return fsNum(a) >= fsNum(c);
          default:
            return fsEq(a, c);
        }
      case 'logic':
        final a = fsBool(input(b, 'a', 'bool'));
        if (b.fields['op'] == '||') return a || fsBool(input(b, 'b', 'bool'));
        return a && fsBool(input(b, 'b', 'bool'));
      case 'not':
        return !fsBool(input(b, 'a', 'bool'));
      case 'bool_lit':
        return b.fields['value'] == 'true';
      case 'join':
        return fsStr(input(b, 'a', 'text')) + fsStr(input(b, 'b', 'text'));
      case 'length':
        return fsLen(input(b, 'a', 'text'));
      case 'to_number':
        return fsNum(input(b, 'a', 'text'));
      case 'random':
        return fsRandom(input(b, 'a', 'num'), input(b, 'b', 'num'));
      case 'math_func':
        return fsMath(b.fields['fn']?.toString() ?? 'round', input(b, 'a', 'num'));
      case 'get_value':
        final n = _widget(b);
        return s.values.containsKey(n.id) ? s.values[n.id] : initialWidgetValue(n);
      case 'list_tapped':
        final tap = s.lastTap[_widget(b).id];
        return b.fields['what'] == 'position' ? (tap?.$1 ?? 0) : (tap?.$2 ?? '');
      case 'list_join':
        return _list(b).map(fsStr).join(fsStr(input(b, 'sep', 'text')));
      case 'text_func':
        return fsTextFunc(b.fields['fn']?.toString() ?? 'upper', input(b, 'a', 'text'));
      case 'text_contains':
        return fsStr(input(b, 'a', 'text')).contains(fsStr(input(b, 'b', 'text')));
      case 'text_replace':
        return fsStr(
          input(b, 'a', 'text'),
        ).replaceAll(fsStr(input(b, 'from', 'text')), fsStr(input(b, 'to', 'text')));
      case 'text_split':
        return fsSplit(input(b, 'a', 'text'), input(b, 'sep', 'text'));
      case 'to_fixed':
        return fsToFixed(input(b, 'a', 'num'), input(b, 'places', 'num'));
      case 'round_to':
        return fsRoundTo(input(b, 'a', 'num'), input(b, 'places', 'num'));
      case 'now':
        return fsNow(b.fields['kind']?.toString() ?? 'time');
      case 'math_minmax':
        return fsMinMax(b.fields['fn']?.toString() ?? 'min', input(b, 'a', 'num'), input(b, 'b', 'num'));
      case 'math_check':
        return fsCheck(input(b, 'a', 'num'), b.fields['what']?.toString() ?? 'even');
      case 'text_index_of':
        return fsIndexOf(input(b, 'a', 'text'), input(b, 'b', 'text'));
      case 'text_sub':
        return fsSubstring(input(b, 'a', 'text'), input(b, 'from', 'num'), input(b, 'to', 'num'));
      case 'text_starts':
        final a = fsStr(input(b, 'a', 'text'));
        final x = fsStr(input(b, 'b', 'text'));
        return b.fields['fn'] == 'ends' ? a.endsWith(x) : a.startsWith(x);
      case 'text_is_empty':
        return fsStr(input(b, 'a', 'text')).isEmpty;
      case 'list_index_of':
        return fsListIndexOf(_list(b), input(b, 'value', 'any'));
      case 'list_random':
        return fsListRandom(_list(b));
      case 'list_sum':
        return fsListSum(_list(b));
      case 'load_data':
        return PreviewStore.get(fsStr(input(b, 'key', 'text')));
      case 'is_dark':
        return runtimeDark.value ?? s.project.dark;
      case 'http_status':
        return fsHttpStatus;
      case 'sb_user':
        return fsSbEmail;
      case 'sb_user_id':
        return fsSbUserId;
      case 'sb_logged_in':
        return fsSbToken.isNotEmpty;
      case 'sb_error':
        return fsSbError;
      case 'http_ok':
        return fsHttpStatus >= 200 && fsHttpStatus < 300;
      case 'json_get':
        return fsJsonGet(input(b, 'json', 'any'), input(b, 'path', 'text'));
      case 'json_encode':
        return fsJsonEncode(input(b, 'value', 'any'));
      case 'date_add':
        return fsDateAdd(input(b, 'date', 'text'), input(b, 'days', 'num'));
      case 'date_diff':
        return fsDateDiff(input(b, 'a', 'text'), input(b, 'b', 'text'));
      case 'date_format':
        return fsDateFormat(input(b, 'date', 'text'), b.fields['pattern']);
      case 'json_rows':
        return fsJsonRows(input(b, 'json', 'any'), input(b, 'path', 'text'));
      case 'json_set':
        return fsJsonSet(input(b, 'json', 'text'), input(b, 'key', 'text'), input(b, 'value', 'any'));
      case 'list_is_empty':
        return _list(b).isEmpty;
      case 'list_first_last':
        return fsFirstLast(_list(b), b.fields['which']?.toString() ?? 'first');
      case 'list_minmax':
        return fsListMinMax(_list(b), b.fields['fn']?.toString() ?? 'min');
      case 'ternary':
        return fsBool(input(b, 'cond', 'bool')) ? input(b, 'a', 'any') : input(b, 'b', 'any');
      case 'math_const':
        return fsConst(b.fields['c']?.toString() ?? 'pi');
      case 'color_rgb':
        return fsRgb(input(b, 'r', 'num'), input(b, 'g', 'num'), input(b, 'b', 'num'));
      case 'text_repeat':
        return fsRepeat(input(b, 'a', 'text'), input(b, 'n', 'num'));
      case 'text_char_at':
        return fsCharAt(input(b, 'a', 'text'), input(b, 'n', 'num'));
    }
    throw RuntimeError('Noma\'lum qiymat bloki: ${b.type}');
  }
}
