part of 'dart_generator.dart';

extension _BlockGen on _ScreenGen {
  /// `(a > b)` -> `a > b` (if/while shartlari uchun).
  String _cond(Block b, String name) {
    final c = _as(_in(b, name, 'bool'), 'bool');
    if (!c.startsWith('(') || !c.endsWith(')')) return c;
    var depth = 0;
    for (var i = 0; i < c.length; i++) {
      if (c[i] == '(') depth++;
      if (c[i] == ')') depth--;
      if (depth == 0 && i < c.length - 1) return c;
    }
    return c.substring(1, c.length - 1);
  }

  String _as(_E e, String to) {
    if (to == 'any' || e.type == to) return e.code;
    return switch (to) {
      'num' => 'fsNum(${e.code})',
      'text' => 'fsStr(${e.code})',
      'bool' => 'fsBool(${e.code})',
      'list' => 'fsList(${e.code})',
      _ => e.code,
    };
  }

  _E _in(Block b, String name, String kind) {
    final child = b.inputs[name];
    if (child != null) return _expr(child);
    final lit = b.fields[name]?.toString() ?? '';
    switch (kind) {
      case 'num':
        return _E(numLit(num.tryParse(lit.trim()) ?? 0), 'num');
      case 'bool':
        return const _E('false', 'bool');
      case 'text':
        return _E(dartStr(lit), 'text');
      default:
        final n = num.tryParse(lit.trim());
        return n != null ? _E(numLit(n), 'num') : _E(dartStr(lit), 'text');
    }
  }

  VariableDef? _var(Block b) {
    final name = b.fields['var']?.toString();
    final v = name == null ? null : p.varFor(s, name);
    if (v == null) _warn('"${blockSpecOf(b.type)?.type}" blokida o\'zgaruvchi tanlanmagan');
    return v;
  }

  static const _formValueTypes = ['slider', 'stepper', 'ring', 'rating', 'pinfield', 'datefield', 'calendar'];

  /// Widgets of a form block: inside the chosen widget, or the whole screen.
  Iterable<WidgetNode> _formNodes(Block b) {
    final id = b.fields['widget']?.toString();
    return ((id == null ? null : s.findNode(id)) ?? s.root).walk();
  }

  WidgetNode? _widget(Block b) {
    final id = b.fields['widget']?.toString();
    final n = id == null ? null : s.findNode(id);
    if (n == null) _warn('"${b.type}" blokida widget tanlanmagan');
    return n;
  }

  /// Block Maker shabloni: `%1`, `%2` ... parametr qiymatlari bilan almashtiriladi.
  String _customCode(Block b, CustomBlockDef d) {
    final kinds = d.params;
    var code = d.code;
    for (var i = kinds.length; i >= 1; i--) {
      final k = kinds[i - 1];
      final String value;
      if (k == 'v') {
        final name = b.fields['p$i']?.toString() ?? '';
        value = s.variables.any((v) => v.name == name) || p.globals.any((v) => v.name == name) ? name : 'null';
      } else if (k == 'w') {
        final n = s.findNode(b.fields['p$i']?.toString() ?? '');
        value = n?.name ?? 'null';
      } else if (k == 'c') {
        value = 'fsColor(${_as(_in(b, 'p$i', 'text'), 'text')})';
      } else {
        final kind = switch (k) {
          'n' => 'num',
          'b' => 'bool',
          _ => 'text',
        };
        value = _as(_in(b, 'p$i', kind), kind);
      }
      code = code.replaceAll('%$i', value);
    }
    return code;
  }

  _E _expr(Block b) {
    final custom = p.customBlock(b.type);
    if (custom != null) {
      final code = _customCode(b, custom).trim();
      final t = custom.shape == 'boolean' ? 'bool' : (const ['text', 'num', 'bool'].contains(custom.output) ? custom.output : 'any');
      return code.isEmpty ? const _E("''", 'text') : _E('($code)', t);
    }
    switch (b.type) {
      case 'dart_expr':
        final code = b.fields['code']?.toString().trim() ?? '';
        return code.isEmpty ? const _E("''", 'text') : _E('($code)', 'any');
      case 'get_var':
        final v = _var(b);
        return v == null ? const _E("''", 'text') : _E(v.name, _varType(v.type));
      case 'get_text':
        final n = _widget(b);
        return n == null || n.type != 'textfield' ? const _E("''", 'text') : _E('${n.name}.text', 'text');
      case 'get_switch':
        final n = _widget(b);
        return n == null ? const _E('false', 'bool') : _E(n.name, 'bool');
      case 'form_valid':
        final checks = [
          for (final n in _formNodes(b))
            if (n.type == 'textfield' && (n.props['validate'] ?? 'none') != 'none')
              "(${dartStr(n.name)}, ${n.name}, ${dartStr(n.props['validate'].toString())}, "
                  "${numLit(numProp(n.props, 'minLen') ?? 6)}, ${dartStr(n.props['errorText']?.toString() ?? '')})",
        ];
        return checks.isEmpty ? const _E('true', 'bool') : _E('_fsFormValid([${checks.join(', ')}])', 'bool');
      case 'current_language':
        return const _E('fsLang', 'text');
      case 'source_status':
        final v = _var(b);
        return v == null ? const _E("'loading'", 'text') : _E("(fsSourceStatus[${dartStr(v.name)}] ?? 'loading')", 'text');
      case 'form_data':
        final entries = [
          for (final n in _formNodes(b))
            if (n.type == 'textfield')
              '${dartStr(n.name)}: ${n.name}.text'
            else if (_toggle(n) || _formValueTypes.contains(n.type) || kChoiceWidgets.contains(n.type))
              '${dartStr(n.name)}: ${n.name}',
        ];
        return _E('fsJsonOf({${entries.join(', ')}})', 'text');
      case 'list_get':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E("''", 'text');
        return _E('fsListGet(${v.name}, ${_in(b, 'index', 'num').code})', 'any');
      case 'list_length':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('0', 'num');
        return _E('${v.name}.length', 'num');
      case 'list_contains':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('false', 'bool');
        return _E('fsContains(${v.name}, ${_in(b, 'value', 'any').code})', 'bool');
      case 'math':
        final op = b.fields['op']?.toString() ?? '+';
        final a = _as(_in(b, 'a', 'num'), 'num');
        final c = _as(_in(b, 'b', 'num'), 'num');
        if (op == '^') return _E('fsPow($a, $c)', 'num');
        return _E('($a ${['+', '-', '*', '/', '%'].contains(op) ? op : '+'} $c)', 'num');
      case 'compare':
        final op = b.fields['op']?.toString() ?? '==';
        final a = _in(b, 'a', 'any');
        final c = _in(b, 'b', 'any');
        // list.length == 0 → isEmpty (cleaner code, no prefer_is_empty lint).
        final lenOf = RegExp(r'^([A-Za-z_]\w*)\.length$').firstMatch(a.code);
        if (lenOf != null && c.code == '0' && (op == '==' || op == '!=' || op == '>')) {
          return _E('${lenOf[1]}.${op == '==' ? 'isEmpty' : 'isNotEmpty'}', 'bool');
        }
        if (op == '==' || op == '!=') {
          final eq = (a.type == c.type && a.type != 'any' && a.type != 'list')
              ? '${a.code} == ${c.code}'
              : 'fsEq(${a.code}, ${c.code})';
          if (op == '==') return _E('($eq)', 'bool');
          return _E(eq.startsWith('fsEq') ? '(!$eq)' : '(${a.code} != ${c.code})', 'bool');
        }
        final rel = ['<', '>', '<=', '>='].contains(op) ? op : '<';
        return _E('(${_as(a, 'num')} $rel ${_as(c, 'num')})', 'bool');
      case 'logic':
        final op = b.fields['op'] == '||' ? '||' : '&&';
        return _E('(${_as(_in(b, 'a', 'bool'), 'bool')} $op ${_as(_in(b, 'b', 'bool'), 'bool')})', 'bool');
      case 'not':
        final inner = _as(_in(b, 'a', 'bool'), 'bool');
        if (inner.endsWith('.isEmpty')) return _E('${inner.substring(0, inner.length - 8)}.isNotEmpty', 'bool');
        if (inner.endsWith('.isNotEmpty')) return _E('${inner.substring(0, inner.length - 11)}.isEmpty', 'bool');
        return _E('(!$inner)', 'bool');
      case 'is_dark':
        return const _E('fsDarkMode.value', 'bool');
      case 'http_status':
        return const _E('fsHttpStatus', 'num');
      case 'sb_user':
        return const _E('fsSbEmail', 'text');
      case 'sb_user_id':
        return const _E('fsSbUserId', 'text');
      case 'sb_logged_in':
        return const _E('fsSbToken.isNotEmpty', 'bool');
      case 'sb_error':
        return const _E('fsSbError', 'text');
      case 'http_ok':
        return const _E('(fsHttpStatus >= 200 && fsHttpStatus < 300)', 'bool');
      case 'json_get':
        return _E('fsJsonGet(${_in(b, 'json', 'any').code}, ${_in(b, 'path', 'text').code})', 'any');
      case 'json_encode':
        return _E('fsJsonEncode(${_in(b, 'value', 'any').code})', 'text');
      case 'date_add':
        return _E('fsDateAdd(${_as(_in(b, 'date', 'text'), 'text')}, ${_as(_in(b, 'days', 'num'), 'num')})', 'text');
      case 'date_diff':
        return _E('fsDateDiff(${_as(_in(b, 'a', 'text'), 'text')}, ${_as(_in(b, 'b', 'text'), 'text')})', 'num');
      case 'date_format':
        return _E('fsDateFormat(${_as(_in(b, 'date', 'text'), 'text')}, ${dartStr(b.fields['pattern']?.toString() ?? 'yyyy-MM-dd')})', 'text');
      case 'json_rows':
        return _E('fsJsonRows(${_in(b, 'json', 'any').code}, ${_as(_in(b, 'path', 'text'), 'text')})', 'list');
      case 'json_set':
        return _E('fsJsonSet(${_as(_in(b, 'json', 'text'), 'text')}, ${_as(_in(b, 'key', 'text'), 'text')}, ${_in(b, 'value', 'any').code})', 'text');
      case 'bool_lit':
        return _E(b.fields['value'] == 'true' ? 'true' : 'false', 'bool');
      case 'join':
        return _E(
          '[${_as(_in(b, 'a', 'text'), 'text')}, ${_as(_in(b, 'b', 'text'), 'text')}].join()',
          'text',
        );
      case 'length':
        final a = _in(b, 'a', 'text');
        return _E(a.type == 'text' ? '${a.code}.length' : 'fsLen(${a.code})', 'num');
      case 'to_number':
        return _E('fsNum(${_in(b, 'a', 'text').code})', 'num');
      case 'random':
        return _E('fsRandom(${_in(b, 'a', 'num').code}, ${_in(b, 'b', 'num').code})', 'num');
      case 'math_func':
        final fn = b.fields['fn']?.toString() ?? 'round';
        return _E('fsMath(${dartStr(fn)}, ${_in(b, 'a', 'num').code})', 'num');
      case 'get_value':
        final n = _widget(b);
        if (n?.type == 'slider') return _E(n!.name, 'num');
        if (kChoiceWidgets.contains(n?.type) || n?.type == 'datefield' || n?.type == 'calendar') return _E("(${n!.name} ?? '')", 'text');
        if (n?.type == 'pageview' || n?.type == 'rating' || n?.type == 'stepper' || n?.type == 'ring') return _E(n!.name, 'num');
        if (n?.type == 'pinfield') return _E(n!.name, 'text');
        if (n?.type == 'progress') {
          if (progressState.contains(n!.id)) return _E('(_${n.name}Value ?? 0)', 'num');
          return _E(numLit(initialWidgetValue(n) as num? ?? 0), 'num');
        }
        return const _E("''", 'text');
      case 'list_tapped':
        final n = _widget(b);
        if (n == null || n.type != 'listview') return const _E("''", 'text');
        return b.fields['what'] == 'position' ? _E('_${n.name}Index', 'num') : _E('_${n.name}Item', 'any');
      case 'list_join':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E("''", 'text');
        return _E('${v.name}.map(fsStr).join(${_as(_in(b, 'sep', 'text'), 'text')})', 'text');
      case 'text_func':
        final fn = b.fields['fn']?.toString() ?? 'upper';
        return _E('fsTextFunc(${dartStr(fn)}, ${_in(b, 'a', 'text').code})', 'text');
      case 'text_contains':
        return _E(
          '${_as(_in(b, 'a', 'text'), 'text')}.contains(${_as(_in(b, 'b', 'text'), 'text')})',
          'bool',
        );
      case 'text_replace':
        final a = _as(_in(b, 'a', 'text'), 'text');
        final from = _as(_in(b, 'from', 'text'), 'text');
        final to = _as(_in(b, 'to', 'text'), 'text');
        return _E('$a.replaceAll($from, $to)', 'text');
      case 'text_split':
        return _E('fsSplit(${_in(b, 'a', 'text').code}, ${_in(b, 'sep', 'text').code})', 'list');
      case 'round_to':
        return _E('fsRoundTo(${_in(b, 'a', 'num').code}, ${_in(b, 'places', 'num').code})', 'num');
      case 'to_fixed':
        return _E('fsToFixed(${_in(b, 'a', 'num').code}, ${_in(b, 'places', 'num').code})', 'text');
      case 'now':
        final kind = b.fields['kind']?.toString() ?? 'time';
        return kind == 'millis'
            ? const _E("(fsNow('millis') as int)", 'num')
            : _E('(fsNow(${dartStr(kind)}) as String)', 'text');
      case 'load_data':
        return _E('FsStore.get(${_as(_in(b, 'key', 'text'), 'text')})', 'text');
      case 'math_minmax':
        final fn = b.fields['fn'] == 'max' ? 'max' : 'min';
        return _E("fsMinMax('$fn', ${_in(b, 'a', 'num').code}, ${_in(b, 'b', 'num').code})", 'num');
      case 'math_check':
        final what = b.fields['what']?.toString() ?? 'even';
        return _E('fsCheck(${_in(b, 'a', 'num').code}, ${dartStr(what)})', 'bool');
      case 'text_index_of':
        return _E('fsIndexOf(${_in(b, 'a', 'text').code}, ${_in(b, 'b', 'text').code})', 'num');
      case 'text_sub':
        return _E(
          'fsSubstring(${_in(b, 'a', 'text').code}, ${_in(b, 'from', 'num').code}, ${_in(b, 'to', 'num').code})',
          'text',
        );
      case 'text_starts':
        final fn = b.fields['fn'] == 'ends' ? 'endsWith' : 'startsWith';
        return _E('${_as(_in(b, 'a', 'text'), 'text')}.$fn(${_as(_in(b, 'b', 'text'), 'text')})', 'bool');
      case 'text_is_empty':
        return _E('${_as(_in(b, 'a', 'text'), 'text')}.isEmpty', 'bool');
      case 'list_index_of':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('0', 'num');
        return _E('fsListIndexOf(${v.name}, ${_in(b, 'value', 'any').code})', 'num');
      case 'list_random':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E("''", 'text');
        return _E('fsListRandom(${v.name})', 'any');
      case 'list_sum':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('0', 'num');
        return _E('fsListSum(${v.name})', 'num');
      case 'list_is_empty':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('true', 'bool');
        return _E('${v.name}.isEmpty', 'bool');
      case 'list_first_last':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E("''", 'text');
        final which = b.fields['which'] == 'last' ? 'last' : 'first';
        return _E("fsFirstLast(${v.name}, '$which')", 'any');
      case 'list_minmax':
        final v = _var(b);
        if (v == null || v.type != 'list') return const _E('0', 'num');
        final fn = b.fields['fn'] == 'max' ? 'max' : 'min';
        return _E("fsListMinMax(${v.name}, '$fn')", 'num');
      case 'ternary':
        final a = _in(b, 'a', 'any');
        final c = _in(b, 'b', 'any');
        final t = a.type == c.type ? a.type : 'any';
        return _E('(${_cond(b, 'cond')} ? ${a.code} : ${c.code})', t);
      case 'math_const':
        final c = b.fields['c']?.toString() ?? 'pi';
        return _E("fsConst(${dartStr(const ['pi', 'e', 'rand'].contains(c) ? c : 'pi')})", 'num');
      case 'color_rgb':
        return _E(
          'fsRgb(${_in(b, 'r', 'num').code}, ${_in(b, 'g', 'num').code}, ${_in(b, 'b', 'num').code})',
          'text',
        );
      case 'text_repeat':
        return _E('fsRepeat(${_in(b, 'a', 'text').code}, ${_in(b, 'n', 'num').code})', 'text');
      case 'text_char_at':
        return _E('fsCharAt(${_in(b, 'a', 'text').code}, ${_in(b, 'n', 'num').code})', 'text');
    }
    _warn('Noma\'lum qiymat bloki: ${b.type}');
    return const _E("''", 'text');
  }

  void _stmts(List<Block> list, List<String> out, int ind) {
    if (list.isEmpty) {
      out.add('${'  ' * ind}// bo\'sh');
      return;
    }
    for (final b in list) {
      _stmt(b, out, ind);
    }
  }

  void _stmt(Block b, List<String> out, int ind) {
    final pad = '  ' * ind;
    void w(String line) => out.add('$pad$line');

    void raw(String code) {
      for (final l in code.split('\n')) {
        if (l.trim().isNotEmpty) w(l.trimRight());
      }
    }

    final custom = p.customBlock(b.type);
    if (custom != null) {
      var code = _customCode(b, custom);
      if (custom.shape == 'cblock') {
        for (final name in const ['do', 'else']) {
          final inner = <String>[];
          _stmts(b.stacks[name] ?? [], inner, 0);
          code = code.replaceAll('%$name', inner.join('\n'));
        }
      }
      raw(code);
      return;
    }

    switch (b.type) {
      case 'dart_code':
        final code = b.fields['code']?.toString() ?? '';
        if (code.trim().isEmpty) return;
        w('// Custom Dart kod');
        raw(code);
      case 'refresh_source':
        final v = _var(b);
        if (v != null && p.dataSources.any((d) => d['name'] == v.name)) w('await fsLoadSource(${dartStr(v.name)});');
      case 'set_language':
        w('fsSetLang(${_as(_in(b, 'lang', 'text'), 'text')});');
      case 'form_clear':
        for (final n in _formNodes(b)) {
          if (n.type == 'textfield') w('${n.name}.clear();');
        }
        w('setState(() => _fsErrors.clear());');
      case 'set_text':
        final n = _widget(b);
        if (n == null) return;
        final v = _as(_in(b, 'value', 'text'), 'text');
        if (n.type == 'textfield') {
          w('${n.name}.text = $v;');
        } else {
          w('_${n.name}Text = $v;');
        }
      case 'set_visible':
        final n = _widget(b);
        if (n == null) return;
        w('_${n.name}Visible = ${_as(_in(b, 'value', 'bool'), 'bool')};');
      case 'set_switch':
        final n = _widget(b);
        if (n == null || !_toggle(n)) return;
        w('${n.name} = ${_as(_in(b, 'value', 'bool'), 'bool')};');
      case 'set_var':
        final v = _var(b);
        if (v == null) return;
        w('${v.name} = ${_as(_in(b, 'value', 'any'), _varType(v.type))};');
      case 'change_var':
        final v = _var(b);
        if (v == null || v.type != 'number') return;
        w('${v.name} += ${_as(_in(b, 'value', 'num'), 'num')};');
      case 'list_add':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('${v.name}.add(${_in(b, 'value', 'any').code});');
      case 'list_remove_at':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListRemoveAt(${v.name}, ${_in(b, 'index', 'num').code});');
      case 'list_clear':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('${v.name}.clear();');
      case 'if':
        w('if (${_cond(b, 'cond')}) {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
      case 'if_else':
        w('if (${_cond(b, 'cond')}) {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('} else {');
        _stmts(b.stacks['else'] ?? [], out, ind + 1);
        w('}');
      case 'repeat':
        _loopDepth++;
        final i = 'fsI$_loopDepth';
        w('for (var $i = 0; $i < ${_as(_in(b, 'times', 'num'), 'num')}; $i++) {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
        _loopDepth--;
      case 'while':
        w('while (${_cond(b, 'cond')}) {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
      case 'delay':
        w('if (mounted) setState(() {});');
        w(
          'await Future<void>.delayed(Duration(milliseconds: ${_as(_in(b, 'ms', 'num'), 'num')}.toInt().clamp(0, 600000)));',
        );
        w('if (!mounted) return;');
      case 'stop':
        w('return;');
      case 'try_catch':
        w('try {');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('} catch (e) {');
        w("  debugPrint('try: \$e');");
        _stmts(b.stacks['catch'] ?? [], out, ind + 1);
        w('}');
      case 'snackbar':
        w(
          'ScaffoldMessenger.of(context)\n$pad  ..hideCurrentSnackBar()\n$pad  ..showSnackBar(SnackBar(content: Text(${_as(_in(b, 'text', 'text'), 'text')})));',
        );
      case 'dialog':
        final k = ++_tmp;
        w('final dialogTitle$k = ${_as(_in(b, 'title', 'text'), 'text')};');
        w('final dialogText$k = ${_as(_in(b, 'text', 'text'), 'text')};');
        w('if (mounted) setState(() {});');
        w('await showDialog<void>(');
        w('  context: context,');
        w('  builder: (dialogContext) => AlertDialog.adaptive(');
        w('    title: Text(dialogTitle$k),');
        w('    content: Text(dialogText$k),');
        w('    actions: [');
        w("      TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('OK')),");
        w('    ],');
        w('  ),');
        w(');');
        w('if (!mounted) return;');
      case 'navigate':
        final t = p.screenById(b.fields['screen']?.toString() ?? '');
        if (t == null) {
          _warn('"ekranga o\'t" blokida ekran tanlanmagan');
          return;
        }
        final tr = p.transition;
        w(tr == 'material'
            ? 'Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ${screenClass(t)}()));'
            : "Navigator.of(context).push(fsRoute(const ${screenClass(t)}(), '$tr'));");
      case 'go_back':
        w('Navigator.of(context).maybePop();');
      case 'print':
        w('debugPrint(${_as(_in(b, 'value', 'any'), 'text')});');
      case 'set_value':
        final n = _widget(b);
        if (n == null) return;
        if (n.type == 'slider') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.toDouble();');
        } else if (n.type == 'progress') {
          w('_${n.name}Value = ${_as(_in(b, 'value', 'any'), 'num')}.clamp(0, 100).toDouble();');
        } else if (n.type == 'pageview') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.toInt().clamp(1, ${n.children.isEmpty ? 1 : n.children.length});');
        } else if (n.type == 'rating') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.clamp(0, ${(numProp(n.props, 'max') ?? 5).toInt().clamp(1, 10)});');
        } else if (n.type == 'stepper') {
          final steps = dropdownOptions(n).length;
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.toInt().clamp(1, ${steps < 1 ? 1 : steps});');
        } else if (n.type == 'ring') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'num')}.clamp(0, 100);');
        } else if (n.type == 'pinfield') {
          w('${n.name} = ${_as(_in(b, 'value', 'any'), 'text')};');
        } else if (n.type == 'datefield' || n.type == 'calendar') {
          final k = ++_tmp;
          w('final dateValue$k = ${_as(_in(b, 'value', 'any'), 'text')}.trim();');
          w('${n.name} = DateTime.tryParse(dateValue$k) == null ? null : dateValue$k;');
        } else if (kChoiceWidgets.contains(n.type)) {
          final k = ++_tmp;
          w('final dropdownValue$k = ${_as(_in(b, 'value', 'any'), 'text')};');
          w('${n.name} = ${_ddLiteral(n)}.contains(dropdownValue$k) ? dropdownValue$k : null;');
        }
      case 'set_color':
        final n = _widget(b);
        if (n == null) return;
        w('_${n.name}Color = fsColor(${_as(_in(b, 'value', 'text'), 'text')});');
      case 'list_sort_by':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w("fsListSortBy(${v.name}, ${_as(_in(b, 'key', 'text'), 'text')}, ${b.fields['order'] == 'desc'});");
      case 'list_set':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListSet(${v.name}, ${_in(b, 'index', 'num').code}, ${_in(b, 'value', 'any').code});');
      case 'for_each':
        final list = _var(b);
        final target = p.varFor(s, b.fields['item']?.toString() ?? '');
        if (list == null || list.type != 'list' || target == null) {
          _warn('"for each" blokida o\'zgaruvchi tanlanmagan');
          return;
        }
        _loopDepth++;
        final e = 'fsE$_loopDepth';
        w('for (final $e in List<dynamic>.of(${list.name})) {');
        w('  ${target.name} = ${_as(_E(e, 'any'), _varType(target.type))};');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
        _loopDepth--;
      case 'list_insert':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListInsert(${v.name}, ${_in(b, 'index', 'num').code}, ${_in(b, 'value', 'any').code});');
      case 'list_sort':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListSort(${v.name}, ${b.fields['order'] == 'desc'});');
      case 'list_reverse':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListReverse(${v.name});');
      case 'list_shuffle':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('${v.name}.shuffle();');
      case 'toggle_var':
        final v = _var(b);
        if (v == null || v.type != 'bool') return;
        w('${v.name} = !${v.name};');
      case 'set_image':
        final n = _widget(b);
        if (n == null || n.type != 'image') return;
        w('_${n.name}Text = ${_as(_in(b, 'value', 'text'), 'text')};');
      case 'timer_after':
      case 'timer_every':
        final ms = '${_as(_in(b, 'ms', 'num'), 'num')}.toInt().clamp(1, 86400000)';
        final periodic = b.type == 'timer_every';
        w(
          periodic
              ? '_timers.add(Timer.periodic(Duration(milliseconds: $ms), (_) async {'
              : '_timers.add(Timer(Duration(milliseconds: $ms), () async {',
        );
        w('  if (!mounted) return;');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('  if (mounted) setState(() {});');
        w('}));');
      case 'timer_cancel':
        w('for (final t in _timers) {');
        w('  t.cancel();');
        w('}');
        w('_timers.clear();');
      case 'confirm':
        final k = ++_tmp;
        w('final confirmTitle$k = ${_as(_in(b, 'title', 'text'), 'text')};');
        w('final confirmText$k = ${_as(_in(b, 'text', 'text'), 'text')};');
        w('if (mounted) setState(() {});');
        w('final confirmed$k = await showDialog<bool>(');
        w('  context: context,');
        w('  builder: (dialogContext) => AlertDialog.adaptive(');
        w('    title: Text(confirmTitle$k),');
        w('    content: Text(confirmText$k),');
        w('    actions: [');
        w(
          "      TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Yo\\'q')),",
        );
        w(
          "      FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Ha')),",
        );
        w('    ],');
        w('  ),');
        w(');');
        w('if (!mounted) return;');
        w('if (confirmed$k == true) {');
        _stmts(b.stacks['yes'] ?? [], out, ind + 1);
        w('} else {');
        _stmts(b.stacks['no'] ?? [], out, ind + 1);
        w('}');
      case 'open_url':
        final k = ++_tmp;
        w('final url$k = Uri.tryParse(${_as(_in(b, 'url', 'text'), 'text')}.trim());');
        w('if (url$k != null) await launchUrl(url$k, mode: LaunchMode.externalApplication);');
        w('if (!mounted) return;');
      case 'vibrate':
        w('HapticFeedback.mediumImpact();');
      case 'save_data':
        w('FsStore.set(${_as(_in(b, 'key', 'text'), 'text')}, fsStoreText(${_in(b, 'value', 'any').code}));');
      case 'remove_data':
        w('FsStore.remove(${_as(_in(b, 'key', 'text'), 'text')});');
      case 'share':
        w('await Share.share(${_as(_in(b, 'text', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'copy_clipboard':
        w('await Clipboard.setData(ClipboardData(text: ${_as(_in(b, 'text', 'text'), 'text')}));');
        w('if (!mounted) return;');
      case 'set_enabled':
        final n = _widget(b);
        if (n == null || !kEnableWidgets.contains(n.type)) return;
        w('_${n.name}Enabled = ${_as(_in(b, 'value', 'bool'), 'bool')};');
      case 'set_title':
        w('_title = ${_as(_in(b, 'value', 'text'), 'text')};');
      case 'hide_keyboard':
        w('FocusManager.instance.primaryFocus?.unfocus();');
      case 'sb_sign_up':
      case 'sb_sign_in':
        final v = _var(b);
        if (v == null) return;
        final fn = b.type == 'sb_sign_up' ? 'fsSbSignUp' : 'fsSbSignIn';
        w('${v.name} = await $fn(${_as(_in(b, 'email', 'text'), 'text')}, ${_as(_in(b, 'password', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_sign_out':
        w('await fsSbSignOut();');
        w('if (!mounted) return;');
      case 'sb_restore':
        w('await fsSbRestore();');
        w('if (!mounted) return;');
      case 'sb_select':
        final v = _var(b);
        if (v == null) return;
        w('${v.name} = await fsSbSelect(${_as(_in(b, 'table', 'text'), 'text')}, ${_as(_in(b, 'query', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_insert':
        w('await fsSbInsert(${_as(_in(b, 'table', 'text'), 'text')}, ${_as(_in(b, 'json', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_update':
        w('await fsSbUpdate(${_as(_in(b, 'table', 'text'), 'text')}, ${_as(_in(b, 'json', 'text'), 'text')}, ${_as(_in(b, 'filter', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_delete':
        w('await fsSbDelete(${_as(_in(b, 'table', 'text'), 'text')}, ${_as(_in(b, 'filter', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'sb_upload':
        final v = _var(b);
        if (v == null) return;
        w('${v.name} = await fsSbUpload(${_as(_in(b, 'bucket', 'text'), 'text')}, ${_as(_in(b, 'path', 'text'), 'text')}, ${_as(_in(b, 'data', 'text'), 'text')});');
        w('if (!mounted) return;');
      case 'scan_qr':
        final v = _var(b);
        if (v == null) return;
        w('final ${v.name}Scan = await fsScanQr(context);');
        w('if (!mounted) return;');
        w("${v.name} = ${v.name}Scan ?? '';");
      case 'pick_image':
        final v = _var(b);
        if (v == null) return;
        w('final ${v.name}Pick = await fsPickImage(${b.fields['source'] != 'gallery'});');
        w('if (!mounted) return;');
        w("${v.name} = ${v.name}Pick ?? '';");
      case 'http_request':
        final v = _var(b);
        if (v == null) return;
        final method = const ['GET', 'POST', 'PUT', 'DELETE'].contains(b.fields['method']) ? b.fields['method'] as String : 'GET';
        final call = "await fsHttp('$method', ${_as(_in(b, 'url', 'text'), 'text')}, ${_as(_in(b, 'body', 'text'), 'text')})";
        w('${v.name} = ${_as(_E(call, 'text'), _varType(v.type))};');
        w('if (!mounted) return;');
      case 'set_theme':
        final mode = b.fields['mode']?.toString() ?? 'toggle';
        w(mode == 'toggle' ? 'fsDarkMode.value = !fsDarkMode.value;' : 'fsDarkMode.value = ${mode == 'dark'};');
      case 'set_bg_color':
        w('_bgColor = fsColor(${_as(_in(b, 'value', 'text'), 'text')});');
      case 'bottom_sheet':
        final k = ++_tmp;
        w('final sheetTitle$k = ${_as(_in(b, 'title', 'text'), 'text')};');
        w('final sheetText$k = ${_as(_in(b, 'text', 'text'), 'text')};');
        w('if (mounted) setState(() {});');
        w('await showModalBottomSheet<void>(');
        w('  context: context,');
        w('  showDragHandle: true,');
        w('  builder: (sheetContext) => Padding(');
        w('    padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),');
        w('    child: Column(');
        w('      mainAxisSize: MainAxisSize.min,');
        w('      crossAxisAlignment: CrossAxisAlignment.stretch,');
        w('      spacing: 12,');
        w('      children: [');
        w('        Text(sheetTitle$k, style: Theme.of(sheetContext).textTheme.titleLarge),');
        w('        Text(sheetText$k),');
        w("        FilledButton(onPressed: () => Navigator.pop(sheetContext), child: const Text('OK')),");
        w('      ],');
        w('    ),');
        w('  ),');
        w(');');
        w('if (!mounted) return;');
      case 'list_remove_value':
        final v = _var(b);
        if (v == null || v.type != 'list') return;
        w('fsListRemoveValue(${v.name}, ${_in(b, 'value', 'any').code});');
      case 'for_range':
        final v = _var(b);
        if (v == null || v.type != 'number') return;
        final k = ++_tmp;
        _loopDepth++;
        final i = 'fsI$_loopDepth';
        w('final rangeFrom$k = ${_as(_in(b, 'from', 'num'), 'num')}.toInt();');
        w('final rangeTo$k = ${_as(_in(b, 'to', 'num'), 'num')}.toInt();');
        w('final rangeStep$k = rangeFrom$k <= rangeTo$k ? 1 : -1;');
        w('for (var $i = rangeFrom$k; rangeStep$k > 0 ? $i <= rangeTo$k : $i >= rangeTo$k; $i += rangeStep$k) {');
        w('  ${v.name} = $i;');
        _stmts(b.stacks['do'] ?? [], out, ind + 1);
        w('}');
        _loopDepth--;
      case 'input_dialog':
        final v = _var(b);
        if (v == null) return;
        final k = ++_tmp;
        w('final inputTitle$k = ${_as(_in(b, 'title', 'text'), 'text')};');
        w('final inputHint$k = ${_as(_in(b, 'hint', 'text'), 'text')};');
        w('final inputController$k = TextEditingController();');
        w('if (mounted) setState(() {});');
        w('final inputResult$k = await showDialog<String>(');
        w('  context: context,');
        w('  builder: (dialogContext) => AlertDialog.adaptive(');
        w('    title: Text(inputTitle$k),');
        w('    content: TextField(');
        w('      controller: inputController$k,');
        w('      autofocus: true,');
        w('      decoration: InputDecoration(hintText: inputHint$k),');
        w('      onSubmitted: (v) => Navigator.pop(dialogContext, v),');
        w('    ),');
        w('    actions: [');
        w("      TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Bekor')),");
        w('      FilledButton(');
        w('        onPressed: () => Navigator.pop(dialogContext, inputController$k.text),');
        w("        child: const Text('OK'),");
        w('      ),');
        w('    ],');
        w('  ),');
        w(');');
        w('inputController$k.dispose();');
        w('if (!mounted) return;');
        w('${v.name} = ${_as(_E("(inputResult$k ?? '')", 'text'), _varType(v.type))};');
      case 'date_picker':
        final v = _var(b);
        if (v == null) return;
        final k = ++_tmp;
        w('if (mounted) setState(() {});');
        w('final pickedDate$k = await showDatePicker(');
        w('  context: context,');
        w('  initialDate: DateTime.now(),');
        w('  firstDate: DateTime(1900),');
        w('  lastDate: DateTime(2100),');
        w(');');
        w('if (!mounted) return;');
        w('if (pickedDate$k != null) ${v.name} = ${_as(_E('fsDate(pickedDate$k)', 'text'), _varType(v.type))};');
      case 'time_picker':
        final v = _var(b);
        if (v == null) return;
        final k = ++_tmp;
        w('if (mounted) setState(() {});');
        w('final pickedTime$k = await showTimePicker(context: context, initialTime: TimeOfDay.now());');
        w('if (!mounted) return;');
        w(
          'if (pickedTime$k != null) ${v.name} = ${_as(_E('fsTime(pickedTime$k.hour, pickedTime$k.minute)', 'text'), _varType(v.type))};',
        );
      default:
        _warn('Noma\'lum blok: ${b.type}');
    }
  }
}
