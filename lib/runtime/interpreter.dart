import 'package:flutter/material.dart';

import '../model/project.dart';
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

  WidgetNode _widget(Block b) {
    final id = b.fields['widget'] as String?;
    final n = id == null ? null : s.screen.findNode(id);
    if (n == null) throw RuntimeError('Blokda widget tanlanmagan');
    return n;
  }

  Future<void> _guard() async {
    if (!s.mounted) throw StopSignal();
  }

  Future<void> exec(Block b) async {
    _tick();
    switch (b.type) {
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
        final name = _var(b);
        final def = s.screen.variable(name)!;
        final v = input(b, 'value', 'any');
        s.vars[name] = switch (def.type) {
          'number' => fsNum(v),
          'bool' => fsBool(v),
          'list' => fsList(v),
          _ => fsStr(v),
        };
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
      case 'snackbar':
        ScaffoldMessenger.of(
          s.context,
        ).showSnackBar(SnackBar(content: Text(fsStr(input(b, 'text', 'text')))));
      case 'dialog':
        final title = fsStr(input(b, 'title', 'text'));
        final text = fsStr(input(b, 'text', 'text'));
        s.refresh();
        await showDialog<void>(
          context: s.context,
          builder: (c) => AlertDialog(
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
      default:
        throw RuntimeError('Noma\'lum blok: ${b.type}');
    }
  }

  Object? eval(Block b) {
    _tick();
    switch (b.type) {
      case 'get_var':
        return s.vars[_var(b)];
      case 'get_text':
        return s.controllerById(_widget(b).id).text;
      case 'get_switch':
        final n = _widget(b);
        return s.toggles[n.id] ?? (n.props['value'] == true);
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
    }
    throw RuntimeError('Noma\'lum qiymat bloki: ${b.type}');
  }
}
