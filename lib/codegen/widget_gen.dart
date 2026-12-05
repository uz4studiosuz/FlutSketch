part of 'dart_generator.dart';

extension _WidgetGen on _ScreenGen {
  /// A text that has translations: goes through fsTr in the app.
  bool _translated(String t) => _tr.containsKey(t) && t.isNotEmpty;

  /// A string literal, translated when the project has a translation for it.
  String _lit(String t) => _translated(t) ? 'fsTr(${dartStr(t)})' : dartStr(t);

  String _template(String t) {
    final varRe = RegExp(r'\{([a-zA-Z][a-zA-Z0-9_]*(?:\.[A-Za-z0-9_.]+)?)\}');
    if (_translated(t) && !(_inItem && RegExp(r'\{(item|index)').hasMatch(t))) {
      final names = {
        for (final m in varRe.allMatches(t))
          if (p.varFor(s, m[1]!.split('.').first) != null) m[1]!.split('.').first,
      };
      if (names.isEmpty) return 'fsTr(${dartStr(t)})';
      return "fsTpl(fsTr(${dartStr(t)}), {${names.map((n) => "'$n': $n").join(', ')}})";
    }
    // Matn butunlay bitta o'zgaruvchi (yoki {var.maydon}) bo'lsa — interpolatsiyasiz.
    final whole = RegExp(r'^\{([a-zA-Z][a-zA-Z0-9_]*(?:\.[A-Za-z0-9_.]+)?)\}$').firstMatch(t);
    if (whole != null) {
      final tok = whole[1]!;
      final dot = tok.indexOf('.');
      if (_inItem && (tok == 'index' || tok == 'item' || tok.startsWith('item.'))) {
        return tok == 'index' ? "'\${index + 1}'" : tok == 'item' ? 'fsStr(item)' : "fsStr(fsJsonGet(item, '${tok.substring(5)}'))";
      }
      if (dot > 0) {
        final base = tok.substring(0, dot);
        if (p.varFor(s, base) != null) {
          return "fsStr(fsJsonGet($base, '${tok.substring(dot + 1)}'))";
        }
      } else if (p.varFor(s, tok) != null) {
        return p.varFor(s, tok)!.type == 'list' ? "'\${$tok.length}'" : 'fsStr($tok)';
      }
    }
    final sb = StringBuffer("'");
    var last = 0;
    for (final m in varRe.allMatches(t)) {
      sb.write(_esc(t.substring(last, m.start)));
      final name = m[1]!;
      final dot = name.indexOf('.');
      if (_inItem && (name == 'index' || name == 'item')) {
        sb.write(name == 'index' ? '\${index + 1}' : '\${fsStr(item)}');
      } else if (_inItem && name.startsWith('item.')) {
        sb.write("\${fsStr(fsJsonGet(item, '${name.substring(5)}'))}");
      } else if (dot > 0 && p.varFor(s, name.substring(0, dot)) != null) {
        sb.write("\${fsStr(fsJsonGet(${name.substring(0, dot)}, '${name.substring(dot + 1)}'))}");
      } else if (p.varFor(s, name) != null) {
        sb.write(p.varFor(s, name)!.type == 'list' ? '\${$name.length}' : '\${fsStr($name)}');
      } else {
        sb.write(_esc(m[0]!));
      }
      last = m.end;
    }
    sb.write(_esc(t.substring(last)));
    sb.write("'");
    return sb.toString();
  }

  String _textOf(WidgetNode n) {
    final tpl = _template(n.props['text']?.toString() ?? '');
    return textOverride.contains(n.id) ? '_${n.name}Text ?? $tpl' : tpl;
  }

  /// Button icon size that follows its text size.
  String? _btnIcon(WidgetNode n) {
    final v = buttonIconSize(numProp(n.props, 'fontSize'));
    return v == null ? null : numLit(v);
  }

  String? _n(WidgetNode n, String k) {
    final v = numProp(n.props, k);
    return v == null ? null : _numRef(n.props[k], v);
  }

  String _w(WidgetNode n, WidgetNode? parent, int ind) {
    if (hasResponsive(n)) {
      // One variant per breakpoint, picked by the screen width at run time.
      final pad = '  ' * (ind + 2);
      final phone = _wFixed(atWidth(n, 0), parent, ind + 2);
      final tablet = n.props['@tablet'] is Map ? _wFixed(atWidth(n, 600), parent, ind + 2) : null;
      final desktop = n.props['@desktop'] is Map ? _wFixed(atWidth(n, 1024), parent, ind + 2) : null;
      final pick = [
        if (desktop != null) 'fsW >= 1024\n$pad    ? $desktop\n$pad    :',
        if (tablet != null) 'fsW >= 600\n$pad    ? $tablet\n$pad    :',
        phone,
      ].join(' ');
      return 'Builder(\n'
          '${'  ' * (ind + 1)}builder: (context) {\n'
          '${pad}final fsW = MediaQuery.sizeOf(context).width;\n'
          '${pad}return $pick;\n'
          '${'  ' * (ind + 1)}},\n'
          '${'  ' * ind})';
    }
    return _wFixed(n, parent, ind);
  }

  String _wFixed(WidgetNode n, WidgetNode? parent, int ind) {
    final spec = specOf(n.type);
    var code = _core(n, ind);

    final st = n.id == s.root.id && !s.isComponent ? null : FsStyle.of(n);
    final fillRow = st != null && st.fill && parent?.type == 'row';
    if (st != null) {
      if (n.type == 'listtile' && st.hasDecoration) {
        code = _call('Material', ['type: MaterialType.transparency', 'child: ${_shift(code)}'], ind);
      }
      code = _style(st, code, ind);
      if (st.anim.isNotEmpty) {
        code = _call('FsAnimIn', [
          'kind: ${dartStr(st.anim)}',
          'ms: ${st.animMs}',
          if (st.animDelay > 0) 'delay: ${st.animDelay}',
          'child: ${_shift(code)}',
        ], ind);
      }
      if (st.fill && !fillRow && !underIntrinsic(s, n)) code = _call('FsFill', ['child: ${_shift(code)}'], ind);
    }
    final fillCol = st != null && st.fillH && parent?.type == 'column' && expandedAllowed(s, parent);
    if (st != null && st.fillH && !fillCol && parent?.type != 'row' && !underIntrinsic(s, n)) {
      code = _call('FsFillH', ['child: ${_shift(code)}'], ind);
    }

    if (spec.props.any((p) => p.key == 'visible')) {
      if (visibleOverride.contains(n.id)) {
        code = _call('Visibility', ['visible: _${n.name}Visible', 'child: ${_shift(code)}'], ind);
      } else if (n.props['visible'] == false) {
        code = _call('Visibility', ['visible: false', 'child: ${_shift(code)}'], ind);
      }
    }
    final hide = hiddenOn(n);
    if (hide.isNotEmpty) {
      final conds = [
        if (hide.contains('mobile')) 'w < 600',
        if (hide.contains('tablet')) '(w >= 600 && w < 1024)',
        if (hide.contains('desktop')) 'w >= 1024',
      ].join(' || ');
      final pad1 = '  ' * (ind + 1);
      code = 'Builder(\n${pad1}builder: (context) {\n$pad1  final w = MediaQuery.sizeOf(context).width;\n'
          '$pad1  return $conds ? const SizedBox.shrink() : ${_shift(_shift(code))};\n$pad1},\n${'  ' * ind})';
    }
    final link = p.screenById(n.props['stLink']?.toString() ?? '');
    if (link != null && !link.isComponent) {
      final go = p.transition == 'material'
          ? 'Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ${screenClass(link)}()))'
          : "Navigator.of(context).push(fsRoute(const ${screenClass(link)}(), '${p.transition}'))";
      code = _call('GestureDetector', ['onTap: () => $go', 'child: ${_shift(code)}'], ind);
    }
    if (n.type != 'listtile' && spec.events.any((e) => e.key == 'tap') && _hasEvent(n, 'tap')) {
      code = _call('GestureDetector', ['onTap: ${_handler(n, 'tap')}', 'child: ${_shift(code)}'], ind);
    }
    if (n.type == 'expanded' && expandedAllowed(s, parent)) {
      final flex = (numProp(n.props, 'flex') ?? 1).toInt().clamp(1, 99);
      code = _call('Expanded', [if (flex != 1) 'flex: $flex', 'child: ${_shift(code)}'], ind);
    } else if (fillRow || fillCol) {
      code = _call('Expanded', ['child: ${_shift(code)}'], ind);
    } else if (flexibleInRow(n, parent)) {
      code = _call('Flexible', ['child: ${_shift(code)}'], ind);
    }
    return code;
  }

  /// O'raladigan (allaqachon generatsiya qilingan) kodni bir pog'ona ichkariga suradi.
  String _shift(String code) => code.replaceAll('\n', '\n  ');

  /// `EdgeInsets` literali (eng qisqa shakl); [keys] — T, R, B, L style keys (number variables → AppSpacing).
  String _insets(FsStyle st, List<String> keys) {
    final v = [for (final k in keys) (numProp(st.p, k) ?? 0).clamp(0, 100000)];
    final e = [for (var i = 0; i < 4; i++) _numRef(st.p[keys[i]], v[i])];
    bool same(int a, int b) => v[a] == v[b] && e[a] == e[b];
    if (same(0, 1) && same(1, 2) && same(2, 3)) return 'EdgeInsets.all(${e[0]})';
    if (same(0, 2) && same(1, 3)) {
      return 'EdgeInsets.symmetric(${[if (v[3] > 0) 'horizontal: ${e[3]}', if (v[0] > 0) 'vertical: ${e[0]}'].join(', ')})';
    }
    return 'EdgeInsets.fromLTRB(${e[3]}, ${e[0]}, ${e[1]}, ${e[2]})';
  }

  String _radiusLit(FsStyle st) {
    String r(String k) => _numRef(st.p[k], numProp(st.p, k) ?? 0);
    if (st.uniformRadius && {r('stRadTL'), r('stRadTR'), r('stRadBR'), r('stRadBL')}.length == 1) {
      return 'BorderRadius.all(Radius.circular(${r('stRadTL')}))';
    }
    final parts = <String>[
      if (st.radTL > 0) 'topLeft: Radius.circular(${r('stRadTL')})',
      if (st.radTR > 0) 'topRight: Radius.circular(${r('stRadTR')})',
      if (st.radBR > 0) 'bottomRight: Radius.circular(${r('stRadBR')})',
      if (st.radBL > 0) 'bottomLeft: Radius.circular(${r('stRadBL')})',
    ];
    return 'BorderRadius.only(${parts.join(', ')})';
  }

  /// Figma uslubidagi umumiy bezak -> Container / Opacity.
  String _style(FsStyle st, String code, int ind) {
    if (st.needsContainer) {
      final args = <String>[];
      if (st.width != null) args.add('width: ${numLit(st.width!)}');
      if (st.height != null) args.add('height: ${numLit(st.height!)}');
      if (st.align != null) args.add('alignment: Alignment.${st.align}');
      if (st.hasPadding) args.add('padding: const ${_insets(st, const ['stPadT', 'stPadR', 'stPadB', 'stPadL'])}');
      if (st.hasMargin) args.add('margin: const ${_insets(st, const ['stMarT', 'stMarR', 'stMarB', 'stMarL'])}');
      if (st.hasDecoration) {
        final deco = <String>[];
        final bg = st.bg;
        final bg2 = st.bg2;
        if (bg != null && bg2 == null) deco.add('color: ${_colorRef(st.p['stBg'])}');
        if (bg != null && bg2 != null) {
          final ends = gradientEnds(st.gradient);
          deco.add(
            'gradient: LinearGradient(begin: Alignment.${ends.$1}, end: Alignment.${ends.$2}, '
            'colors: [${_colorRef(st.p['stBg'])}, ${_colorRef(st.p['stBg2'])}])',
          );
        }
        if (st.hasRadius) deco.add('borderRadius: ${_radiusLit(st)}');
        if (st.borderW > 0) {
          deco.add(
            'border: Border.fromBorderSide(BorderSide(color: ${parseHexArgb(st.p['stBorderC']) == null ? _colorLit('#${st.borderColor.toRadixString(16).padLeft(8, '0')}') : _colorRef(st.p['stBorderC'])}, width: ${_numRef(st.p['stBorderW'], st.borderW)}))',
          );
        }
        final sh = st.shadow;
        if (sh != null) {
          deco.add(
            'boxShadow: [BoxShadow(color: ${_colorLit('#${sh.$3.toRadixString(16).padLeft(8, '0')}')}, blurRadius: ${numLit(sh.$1)}, offset: Offset(0, ${numLit(sh.$2)}))]',
          );
        }
        args.add('decoration: const BoxDecoration(${deco.join(', ')})');
        if (st.hasRadius) args.add('clipBehavior: Clip.antiAlias');
      }
      args.add('child: ${_shift(code)}');
      code = _call('Container', args, ind);
    }
    if (st.blur > 0) {
      code = _call('ClipRRect', [
        'borderRadius: ${st.hasRadius ? _radiusLit(st) : 'BorderRadius.zero'}',
        'child: ${_shift(_call('BackdropFilter', ['filter: ImageFilter.blur(sigmaX: ${numLit(st.blur)}, sigmaY: ${numLit(st.blur)})', 'child: ${_shift(code)}'], ind))}',
      ], ind);
    }
    if (st.opacity < 100) code = _call('Opacity', ['opacity: ${numLit(st.opacity / 100)}', 'child: ${_shift(code)}'], ind);
    return code;
  }

  String _iconLit(dynamic name) => name is String && kIconSet.contains(name) ? 'Icons.$name' : '';

  /// Nofaol bo'lishi mumkin bo'lgan widget uchun hodisa ifodasi.
  String _onPress(WidgetNode n, String event) {
    final h = _hasEvent(n, event) ? _handler(n, event) : '() {}';
    return enabledOverride.contains(n.id) ? '_${n.name}Enabled ? $h : null' : h;
  }

  VariableDef? _listSource(WidgetNode n) {
    final name = n.props['source']?.toString() ?? '';
    if (name.isEmpty || n.children.isEmpty || _inItem) return null;
    final src = p.varFor(s, name);
    return src != null && src.type == 'list' ? src : null;
  }

  bool _isFilterField(String nodeId) {
    bool walk(WidgetNode n) {
      if (n.props['filterBy'] == nodeId) return true;
      return n.children.any(walk);
    }
    return walk(s.root);
  }

  String _filteredListExpr(WidgetNode n, String srcName) {
    final fId = n.props['filterBy']?.toString() ?? '';
    final cId = n.props['categoryBy']?.toString() ?? '';
    final fn = fId.isEmpty ? null : s.findNode(fId);
    final cn = cId.isEmpty ? null : s.findNode(cId);
    final qExpr = fn != null && fn.type == 'textfield' ? '${fn.name}.text' : null;
    final cExpr = cn != null && const {'choicechips', 'dropdown', 'segmented', 'radio'}.contains(cn.type) ? cn.name : null;
    if (qExpr == null && cExpr == null) return srcName;
    return "fsFilterList($srcName, ${qExpr ?? "''"}, ${cExpr ?? "''"})";
  }

  String _sourceKids(WidgetNode n, int ind) {
    final src = _listSource(n);
    if (src == null) return _kids(n, ind);
    final itemsExpr = _filteredListExpr(n, src.name);
    _inItem = true;
    final item = _w(n.children.first, n, ind + 5);
    _inItem = false;
    return 'children: [\n'
        '${'  ' * (ind + 2)}for (final (index, item) in ($itemsExpr).indexed)\n'
        '${'  ' * (ind + 3)}Builder(\n'
        '${'  ' * (ind + 4)}builder: (context) {\n'
        '${'  ' * (ind + 5)}return ${item.replaceAll('\n', '\n  ')};\n'
        '${'  ' * (ind + 4)}},\n'
        '${'  ' * (ind + 3)}),\n'
        '${'  ' * (ind + 1)}]';
  }

  String _kids(WidgetNode n, int inner) {
    final cpad = '  ' * (inner + 2);
    final kids = n.children.map((c) => '$cpad${_w(c, n, inner + 2)},').join('\n');
    return n.children.isEmpty ? 'children: const []' : 'children: [\n$kids\n${'  ' * (inner + 1)}]';
  }

  String? _single(WidgetNode n, int ind) => n.children.isEmpty ? null : _w(n.children.first, n, ind);

  String _core(WidgetNode n, int ind) {
    final p = withTextStyle(n);
    final lit = _colorRef(p['color']);
    // setColor bloki ishlatilgan bo'lsa rang o'zgaruvchidan keladi — `const` bo'lmaydi.
    final dyn = colorOverride.contains(n.id);
    final color = dyn ? (lit.isEmpty ? '_${n.name}Color' : '(_${n.name}Color ?? $lit)') : lit;
    final k = dyn ? '' : 'const ';
    final pad1 = '  ' * (ind + 1);
    switch (n.type) {
      case 'column':
      case 'row':
        final args = <String>[];
        final main = p['mainAxis']?.toString() ?? 'start';
        if (main != 'start') args.add('mainAxisAlignment: MainAxisAlignment.$main');
        final cross = p['crossAxis']?.toString() ?? 'center';
        if (cross != 'center') args.add('crossAxisAlignment: CrossAxisAlignment.$cross');
        final spacing = numProp(p, 'spacing') ?? 0;
        if (spacing > 0) args.add('spacing: ${numLit(spacing)}');
        final padding = numProp(p, 'padding') ?? 0;
        final rowStretch = n.type == 'row' && cross == 'stretch';
        // Ichki chuqurlik: Padding / IntrinsicHeight qo'shilsa indentatsiya ortadi.
        var inner = ind + (padding > 0 ? 1 : 0) + (rowStretch ? 1 : 0);
        final cpad = '  ' * (inner + 2);
        final kids = n.children.map((c) => '$cpad${_w(c, n, inner + 2)},').join('\n');
        args.add(n.children.isEmpty ? 'children: const []' : 'children: [\n$kids\n${'  ' * (inner + 1)}]');
        var code = _call(n.type == 'column' ? 'Column' : 'Row', args, inner);
        if (rowStretch) {
          inner--;
          code = _call('IntrinsicHeight', ['child: $code'], inner);
        }
        if (padding > 0) {
          code = _call('Padding', ['padding: const EdgeInsets.all(${numLit(padding)})', 'child: $code'], ind);
        }
        return code;

      case 'container':
        final args = <String>[];
        if (_n(n, 'width') != null) args.add('width: ${_n(n, 'width')}');
        if (_n(n, 'height') != null) args.add('height: ${_n(n, 'height')}');
        final pad = numProp(p, 'padding') ?? 0;
        if (pad > 0) args.add('padding: const EdgeInsets.all(${numLit(pad)})');
        final margin = numProp(p, 'margin') ?? 0;
        if (margin > 0) args.add('margin: const EdgeInsets.all(${numLit(margin)})');
        final al = p['alignment']?.toString() ?? 'none';
        if (al != 'none') args.add('alignment: Alignment.$al');
        final r = numProp(p, 'radius') ?? 0;
        final circle = p['shape'] == 'circle';
        final deco = <String>[
          if (color.isNotEmpty) 'color: $color',
          if (circle) 'shape: BoxShape.circle',
          if (!circle && r > 0) 'borderRadius: BorderRadius.all(Radius.circular(${numLit(r)}))',
        ];
        if (deco.isNotEmpty) args.add('decoration: ${k}BoxDecoration(${deco.join(', ')})');
        final ch = _single(n, ind + 1);
        if (ch != null) args.add('child: $ch');
        // Only a size (e.g. a styled shape on a free canvas) — SizedBox is the idiomatic widget.
        if (args.every((a) => a.startsWith('width:') || a.startsWith('height:') || a.startsWith('child:'))) {
          return _call('SizedBox', args, ind);
        }
        return _call('Container', args, ind);

      case 'card':
        final styledBg = p['stBg'] is String && (p['stBg'] as String).isNotEmpty;
        final cr = _n(n, 'radius');
        final pad = numLit(numProp(p, 'padding') ?? 0);
        if (this.p.isIos) {
          final ch = _single(n, ind + 1);
          final bgExpr = styledBg
              ? 'Colors.transparent'
              : (color.isNotEmpty
                    ? color
                    : '(Theme.of(context).brightness == Brightness.dark ? const Color(0xFF1C1C1E) : Colors.white)');
          return _call('Container', [
            'padding: const EdgeInsets.all($pad)',
            'decoration: BoxDecoration(color: $bgExpr, borderRadius: BorderRadius.circular(${cr ?? '12'}))',
            if (ch != null) 'child: $ch',
          ], ind);
        }
        final args = <String>[];
        args.add('elevation: ${styledBg ? '0' : _n(n, 'elevation') ?? '1'}');
        if (styledBg) {
          args.add('color: Colors.transparent');
          args.add('margin: EdgeInsets.zero');
        } else if (color.isNotEmpty) {
          args.add('color: $color');
        }
        if (cr != null) {
          args.add('shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular($cr)))');
        }
        final ch = _single(n, ind + 2);
        args.add(
          ch == null
              ? 'child: const Padding(padding: EdgeInsets.all($pad))'
              : 'child: ${_call('Padding', ['padding: const EdgeInsets.all($pad)', 'child: $ch'], ind + 1)}',
        );
        return _call('Card', args, ind);

      case 'expanded':
        return _single(n, ind + 1) ?? 'const SizedBox.shrink()';

      case 'gesture':
        final ch = _single(n, ind + 1) ?? 'const SizedBox.shrink()';
        final onTap = _hasEvent(n, 'tap') ? _onPress(n, 'tap') : null;
        final onDoubleTap = _hasEvent(n, 'doubleTap') ? _onPress(n, 'doubleTap') : null;
        final onLongPress = _hasEvent(n, 'longPress') ? _onPress(n, 'longPress') : null;
        if (p['ripple'] == true) {
          final r = _n(n, 'radius') ?? '8';
          return _call('InkWell', [
            'borderRadius: BorderRadius.circular($r)',
            if (onTap != null) 'onTap: $onTap',
            if (onDoubleTap != null) 'onDoubleTap: $onDoubleTap',
            if (onLongPress != null) 'onLongPress: $onLongPress',
            'child: $ch',
          ], ind);
        }
        return _call('GestureDetector', [
          'behavior: HitTestBehavior.opaque',
          if (onTap != null) 'onTap: $onTap',
          if (onDoubleTap != null) 'onDoubleTap: $onDoubleTap',
          if (onLongPress != null) 'onLongPress: $onLongPress',
          'child: $ch',
        ], ind);

      case 'spacer':
        final args = <String>[
          if (_n(n, 'width') != null) 'width: ${_n(n, 'width')}',
          if (_n(n, 'height') != null) 'height: ${_n(n, 'height')}',
        ];
        return 'const SizedBox(${args.join(', ')})';

      case 'divider':
        final args = <String>[
          'thickness: ${_n(n, 'thickness') ?? '1'}',
          if (color.isNotEmpty) 'color: $color',
        ];
        return 'const Divider(${args.join(', ')})';

      case 'text':
        final args = <String>[_textOf(n)];
        final align = p['align']?.toString() ?? 'start';
        if (align != 'start') args.add('textAlign: TextAlign.$align');
        final maxLines = numProp(p, 'maxLines')?.toInt();
        if (maxLines != null && maxLines > 0) {
          args.add('maxLines: $maxLines');
          args.add('overflow: TextOverflow.ellipsis');
        }
        final weight = fontWeightOf(p);
        final deco = p['decoration']?.toString() ?? 'none';
        final tsName = n.props['textStyle']?.toString() ?? '';
        final linked = kTextStyles[tsName];
        if (linked != null) {
          // Linked text style → AppTextStyles.name (+ only what the style leaves open).
          bool has(String k) => linked[k] != null && linked[k] != '';
          final extra = <String>[
            if ((dyn || !has('color')) && color.isNotEmpty) 'color: $color',
            if (!has('weight') && weight != 'w400') 'fontWeight: FontWeight.$weight',
            if (!has('fontSize') && _n(n, 'fontSize') != null) 'fontSize: ${_n(n, 'fontSize')}',
            if (!has('italic') && p['italic'] == true) 'fontStyle: FontStyle.italic',
            if (deco == 'underline' || deco == 'lineThrough') 'decoration: TextDecoration.$deco',
            if (!has('letterSpacing') && _n(n, 'letterSpacing') != null) 'letterSpacing: ${_n(n, 'letterSpacing')}',
            if (!has('lineHeight') && _n(n, 'lineHeight') != null) 'height: ${_n(n, 'lineHeight')}',
          ];
          final ref = 'AppTextStyles.${_tokenIds(kTextStyles.keys)[tsName]}';
          args.add('style: ${extra.isEmpty ? ref : '$ref.copyWith(${extra.join(', ')})'}');
          return _call('Text', args, ind);
        }
        final style = <String>[
          'fontSize: ${_n(n, 'fontSize') ?? '16'}',
          if (color.isNotEmpty) 'color: $color',
          if (weight != 'w400') 'fontWeight: FontWeight.$weight',
          if (p['italic'] == true) 'fontStyle: FontStyle.italic',
          if (deco == 'underline' || deco == 'lineThrough') 'decoration: TextDecoration.$deco',
          if (_n(n, 'letterSpacing') != null) 'letterSpacing: ${_n(n, 'letterSpacing')}',
          if (_n(n, 'lineHeight') != null) 'height: ${_n(n, 'lineHeight')}',
        ];
        args.add('style: ${k}TextStyle(${style.join(', ')})');
        return _call('Text', args, ind);

      case 'button':
        final style = p['style']?.toString() ?? 'filled';
        final cls = switch (style) {
          'elevated' => 'ElevatedButton',
          'outlined' => 'OutlinedButton',
          'text' => 'TextButton',
          _ => 'FilledButton',
        };
        final solid = style == 'filled' || style == 'elevated';
        final args = <String>['onPressed: ${_onPress(n, 'pressed')}'];
        final textColor = _colorRef(p['textColor']);
        final fg = textColor.isNotEmpty ? textColor : (color.isEmpty ? '' : (solid ? 'Colors.white' : color));
        final r = _n(n, 'radius');
        final h = _n(n, 'height');
        final fs = _n(n, 'fontSize');
        final so = <String>[
          if (solid && color.isNotEmpty) 'backgroundColor: $color',
          if (fg.isNotEmpty) 'foregroundColor: $fg',
          if (r != null) 'shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular($r)))',
          if (r != null) 'padding: const EdgeInsets.symmetric(horizontal: 8)',
          if (h != null) 'minimumSize: const Size(64, $h)',
          if (fs != null) 'textStyle: const TextStyle(fontSize: $fs)',
          if (style == 'outlined' && color.isNotEmpty)
            dyn && lit.isEmpty
                ? 'side: _${n.name}Color == null ? null : BorderSide(color: _${n.name}Color!)'
                : 'side: BorderSide(color: $color)',
        ];
        if (this.p.isIos) {
          final icon0 = _iconLit(p['icon']);
          final ts = [if (fg.isNotEmpty) 'color: $fg', if (fs != null) 'fontSize: $fs'];
          final label = 'Text(${_textOf(n)}, maxLines: 1, softWrap: false${ts.isEmpty ? '' : ', style: TextStyle(${ts.join(', ')})'})';
          final child = icon0.isEmpty
              ? label
              : 'Row(mainAxisSize: MainAxisSize.min, children: [Icon($icon0, size: ${_btnIcon(n) ?? '20'}${fg.isEmpty ? '' : ', color: $fg'}), const SizedBox(width: 6), $label])';
          final rad = r == null ? <String>[] : ['borderRadius: const BorderRadius.all(Radius.circular($r))'];
          final b = solid
              ? (color.isEmpty
                    ? _call('CupertinoButton.filled', ['onPressed: ${_onPress(n, 'pressed')}', ...rad, 'child: $child'], ind)
                    : _call('CupertinoButton', ['onPressed: ${_onPress(n, 'pressed')}', 'color: $color', ...rad, 'child: $child'], ind))
              : _call(style == 'outlined' ? 'CupertinoButton.tinted' : 'CupertinoButton', ['onPressed: ${_onPress(n, 'pressed')}', ...rad, 'child: $child'], ind);
          return h == null ? b : _call('SizedBox', ['height: $h', 'child: $b'], ind);
        }
        if (so.isNotEmpty) args.add('style: $cls.styleFrom(${so.join(', ')})');
        final icon = _iconLit(p['icon']);
        if (icon.isNotEmpty) {
          args.add('icon: const Icon($icon${_btnIcon(n) == null ? '' : ', size: ${_btnIcon(n)}'})');
          args.add('label: Text(${_textOf(n)}, maxLines: 1, softWrap: false)');
          return _call('$cls.icon', args, ind);
        }
        args.add('child: Text(${_textOf(n)}, maxLines: 1, softWrap: false)');
        return _call(cls, args, ind);

      case 'textfield':
        final label = p['label']?.toString() ?? '';
        final hint = p['hint']?.toString() ?? '';
        final kb = p['keyboard']?.toString() ?? 'text';
        final obscure = p['obscure'] == true;
        final lines = obscure ? 1 : (numProp(p, 'lines')?.toInt() ?? 1).clamp(1, 20);
        final maxLength = numProp(p, 'maxLength')?.toInt();
        if (this.p.isIos) {
          final variant0 = p['variant']?.toString() ?? 'outlined';
          final ph = hint.isNotEmpty ? hint : label;
          final common = <String>[
            'controller: ${n.name}',
            if (enabledOverride.contains(n.id)) 'enabled: _${n.name}Enabled',
            if (ph.isNotEmpty) 'placeholder: ${_lit(ph)}',
            if (_isFilterField(n.id))
              _hasEvent(n, 'changed')
                  ? 'onChanged: (_) { setState(() {}); ${_handler(n, 'changed')}(); }'
                  : 'onChanged: (_) => setState(() {})'
            else if (_hasEvent(n, 'changed'))
              'onChanged: (_) => ${_handler(n, 'changed')}()',
            if (_hasEvent(n, 'submitted')) 'onSubmitted: (_) => ${_handler(n, 'submitted')}()',
          ];
          if (variant0 == 'search') return _call('CupertinoSearchTextField', common, ind);
          final validated = usesForm && (p['validate'] ?? 'none') != 'none';
          final fill0 = _colorRef(p['fillColor']);
          final pre = _iconLit(p['prefixIcon']);
          final field = _call('CupertinoTextField', [
            ...common,
            if (obscure) 'obscureText: true',
            if (lines > 1) 'maxLines: $lines',
            if (lines > 1) 'minLines: $lines',
            if (lines > 1) 'keyboardType: TextInputType.multiline' else if (kb != 'text') 'keyboardType: TextInputType.${kb == 'email' ? 'emailAddress' : kb}',
            if (maxLength != null && maxLength > 0) 'maxLength: $maxLength',
            'padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12)',
            if (pre.isNotEmpty) 'prefix: const Padding(padding: EdgeInsets.only(left: 10), child: Icon($pre, size: 20, color: CupertinoColors.systemGrey))',
            'decoration: BoxDecoration(color: ${fill0.isEmpty ? 'CupertinoColors.tertiarySystemFill' : fill0}, borderRadius: const BorderRadius.all(Radius.circular(${numLit(numProp(p, 'radius') ?? 10)})))',
          ], ind + 2);
          final showLabel = label.isNotEmpty && hint.isNotEmpty;
          if (!showLabel && !validated) return field;
          final pad = '  ' * (ind + 2);
          return _call('Column', [
            'crossAxisAlignment: CrossAxisAlignment.start',
            'mainAxisSize: MainAxisSize.min',
            'children: [\n'
                '${showLabel ? "${pad}Padding(padding: const EdgeInsets.only(left: 4, bottom: 6), child: Text(${_lit(label)}, style: const TextStyle(fontSize: 13, color: CupertinoColors.systemGrey))),\n" : ''}'
                '$pad$field,\n'
                '${validated ? "${pad}if (_fsErrors[${dartStr(n.name)}] != null) Padding(padding: const EdgeInsets.only(left: 4, top: 4), child: Text(_fsErrors[${dartStr(n.name)}]!, style: const TextStyle(fontSize: 12, color: CupertinoColors.systemRed))),\n" : ''}'
                '${'  ' * (ind + 1)}]',
          ], ind);
        }
        final args = <String>['controller: ${n.name}'];
        if (enabledOverride.contains(n.id)) args.add('enabled: _${n.name}Enabled');
        if (obscure) args.add('obscureText: true');
        if (lines > 1) {
          args.add('maxLines: $lines');
          args.add('minLines: $lines');
          args.add('keyboardType: TextInputType.multiline');
        } else if (kb != 'text') {
          args.add('keyboardType: TextInputType.${kb == 'email' ? 'emailAddress' : kb}');
        }
        if (maxLength != null && maxLength > 0) args.add('maxLength: $maxLength');
        final variant = p['variant']?.toString() ?? 'outlined';
        final r = numLit(numProp(p, 'radius') ?? 4);
        final fill = _colorRef(p['fillColor']);
        final prefix = _iconLit(p['prefixIcon']);
        if (variant == 'search') {
          final sHint = hint.isNotEmpty ? hint : label;
          return _call('SearchBar', [
            'controller: ${n.name}',
            if (enabledOverride.contains(n.id)) 'enabled: _${n.name}Enabled',
            if (sHint.isNotEmpty) 'hintText: ${dartStr(sHint)}',
            'leading: const Icon(${prefix.isEmpty ? 'Icons.search' : prefix})',
            'elevation: const WidgetStatePropertyAll(0)',
            if (fill.isNotEmpty) 'backgroundColor: const WidgetStatePropertyAll($fill)',
            if (_isFilterField(n.id))
              _hasEvent(n, 'changed')
                  ? 'onChanged: (_) { setState(() {}); ${_handler(n, 'changed')}(); }'
                  : 'onChanged: (_) => setState(() {})'
            else if (_hasEvent(n, 'changed'))
              'onChanged: (_) => ${_handler(n, 'changed')}()',
            if (_hasEvent(n, 'submitted')) 'onSubmitted: (_) => ${_handler(n, 'submitted')}()',
          ], ind);
        }
        final deco = <String>[
          if (label.isNotEmpty) 'labelText: ${_lit(label)}',
          if (hint.isNotEmpty) 'hintText: ${_lit(hint)}',
          if (prefix.isNotEmpty) 'prefixIcon: Icon($prefix)',
          if (variant == 'filled' || fill.isNotEmpty) 'filled: true',
          if (fill.isNotEmpty) 'fillColor: $fill',
          switch (variant) {
            'underline' => 'border: UnderlineInputBorder()',
            'filled' => 'border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular($r)), borderSide: BorderSide.none)',
            _ => 'border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular($r)))',
          },
        ];
        if ((usesForm && (p['validate'] ?? 'none') != 'none') || _translated(label) || _translated(hint)) {
          final err = usesForm && (p['validate'] ?? 'none') != 'none' ? ["errorText: _fsErrors[${dartStr(n.name)}]"] : <String>[];
          args.add('decoration: InputDecoration(${[...deco, ...err].join(', ')})');
        } else {
          args.add('decoration: const InputDecoration(${deco.join(', ')})');
        }
        final clearErr = usesForm && (p['validate'] ?? 'none') != 'none';
        final filterLive = _isFilterField(n.id);
        if (clearErr || filterLive) {
          final key = dartStr(n.name);
          final lines2 = <String>[
            if (clearErr) 'if (_fsErrors[$key] != null) _fsErrors[$key] = null;',
            if (filterLive) 'setState(() {});' else if (clearErr) 'setState(() {});',
            if (_hasEvent(n, 'changed')) '${_handler(n, 'changed')}();',
          ];
          args.add(
            'onChanged: (_) {\n'
            '${lines2.map((l) => '${'  ' * (ind + 2)}$l').join('\n')}\n'
            '${'  ' * (ind + 1)}}',
          );
        } else if (_hasEvent(n, 'changed')) {
          args.add('onChanged: (_) => ${_handler(n, 'changed')}()');
        }
        if (_hasEvent(n, 'submitted')) args.add('onSubmitted: (_) => ${_handler(n, 'submitted')}()');
        return _call('TextField', args, ind);

      case 'image':
        final url = p['url']?.toString() ?? '';
        final w = _n(n, 'width');
        final h = _n(n, 'height');
        final broken =
            'Container(${[if (w != null) 'width: $w', 'height: ${h ?? '120'}', 'color: Colors.grey.withValues(alpha: 0.2)', 'alignment: Alignment.center', "child: const Icon(Icons.broken_image_outlined, color: Colors.grey)"].join(', ')})';
        // setImageUrl bloki yoki {o'zgaruvchi} — manzil dasturda aniqlanadi.
        final dynamicUrl = textOverride.contains(n.id) || RegExp(r'\{[a-zA-Z]').hasMatch(url);
        final urlExpr = textOverride.contains(n.id) ? '_${n.name}Text ?? ${_template(url)}' : _template(url);
        String img;
        if (url.isEmpty && !dynamicUrl) {
          img = broken;
        } else {
          img = _call(url.startsWith('asset:') || dynamicUrl ? 'Image' : 'Image.network', [
            url.startsWith('asset:') || dynamicUrl ? 'image: fsImageProvider($urlExpr)' : urlExpr,
            if (w != null) 'width: $w',
            if (h != null) 'height: $h',
            'fit: BoxFit.${p['fit'] ?? 'cover'}',
            'errorBuilder: (context, error, stackTrace) => $broken',
          ], ind + 1);
        }
        final r = numProp(p, 'radius') ?? 0;
        return _call('ClipRRect', ['borderRadius: BorderRadius.circular(${numLit(r)})', 'child: $img'], ind);

      case 'icon':
        final name = kIconSet.contains(p['icon']) ? p['icon'] : 'star';
        final args = <String>[
          'Icons.$name',
          'size: ${_n(n, 'size') ?? '24'}',
          if (color.isNotEmpty) 'color: $color',
        ];
        return '${k}Icon(${args.join(', ')})';

      case 'switch':
      case 'checkbox':
        final setter = '_set${pascal(n.name)}';
        final en = enabledOverride.contains(n.id) ? '_${n.name}Enabled' : null;
        final onSwitch = en == null ? setter : '$en ? $setter : null';
        final onCheck = en == null ? '(v) => $setter(v ?? false)' : '$en ? (v) => $setter(v ?? false) : null';
        final ctl = n.type == 'switch'
            ? 'Switch.adaptive(value: ${n.name}, onChanged: $onSwitch)'
            : 'Checkbox.adaptive(value: ${n.name}, onChanged: $onCheck)';
        return _call('GestureDetector', [
          en == null ? 'onTap: () => $setter(!${n.name})' : 'onTap: $en ? () => $setter(!${n.name}) : null',
          'child: Row(\n$pad1  mainAxisSize: MainAxisSize.min,\n$pad1  children: [\n'
              '$pad1    $ctl,\n'
              '$pad1    const SizedBox(width: 8),\n'
              '$pad1    Text(${dartStr(p['label']?.toString() ?? '')}),\n'
              '$pad1  ],\n$pad1)',
        ], ind);

      case 'progress':
        final initial = initialWidgetValue(n) as num?;
        final stateful = progressState.contains(n.id);
        final value = stateful
            ? 'value: _${n.name}Value == null ? null : _${n.name}Value! / 100'
            : (initial == null ? '' : 'value: ${numLit(initial / 100)}');
        final pa = [if (color.isNotEmpty) 'color: $color', if (value.isNotEmpty) value].join(', ');
        final kk = stateful || dyn ? '' : 'const ';
        return p['style'] == 'linear'
            ? '${kk}LinearProgressIndicator($pa)'
            : '${kk}Center(child: CircularProgressIndicator.adaptive(${pa.replaceFirst(RegExp(r'^color: ([^,]+)'), r'valueColor: AlwaysStoppedAnimation($1)')}))';

      case 'center':
        final ch = _single(n, ind + 1);
        return ch == null ? 'const Center()' : _call('Center', ['child: $ch'], ind);

      case 'wrap':
        final args = <String>[];
        final spacing = numProp(p, 'spacing') ?? 0;
        if (spacing > 0) args.add('spacing: ${numLit(spacing)}');
        final run = numProp(p, 'runSpacing') ?? 0;
        if (run > 0) args.add('runSpacing: ${numLit(run)}');
        final al = p['alignment']?.toString() ?? 'start';
        if (al != 'start') args.add('alignment: WrapAlignment.$al');
        final padding = numProp(p, 'padding') ?? 0;
        final inner = ind + (padding > 0 ? 1 : 0);
        final cpad = '  ' * (inner + 2);
        final kids = n.children.map((c) => '$cpad${_w(c, n, inner + 2)},').join('\n');
        args.add(n.children.isEmpty ? 'children: const []' : 'children: [\n$kids\n${'  ' * (inner + 1)}]');
        var code = _call('Wrap', args, inner);
        if (padding > 0) {
          code = _call('Padding', ['padding: const EdgeInsets.all(${numLit(padding)})', 'child: $code'], ind);
        }
        return code;

      case 'listview':
        final src = this.p.varFor(s, p['source']?.toString() ?? '');
        if (src == null || src.type != 'list') {
          _warn('"${n.name}" ListView uchun ro\'yxat o\'zgaruvchisi tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final h = _n(n, 'height');
        final listExpr = _filteredListExpr(n, src.name);
        final isFiltered = listExpr != src.name;
        final listRef = isFiltered ? '_items' : src.name;
        final refs = tapRefs[n.id] ?? const <String>{};
        final hasTap = _hasEvent(n, 'itemTap');
        final hasLong = _hasEvent(n, 'itemLongPress');
        if (n.children.isNotEmpty) {
          if (_inItem) {
            _warn('"${n.name}": ro\'yxat shabloni ichida yana shablonli ro\'yxat qo\'llanmaydi');
            return 'const SizedBox.shrink()';
          }
          final cols = (numProp(p, 'columns') ?? 1).toInt().clamp(1, 6);
          final gap = numProp(p, 'gap') ?? 8;
          _inItem = true;
          var item = _w(n.children.first, n, ind + 5);
          _inItem = false;
          final pad = '  ' * (ind + 5);
          final down = [
            if (refs.contains('position')) '_${n.name}Index = index + 1;',
            if (refs.contains('item')) '_${n.name}Item = item;',
          ];
          if (hasTap || hasLong) {
            item = 'InkWell(\n'
                '${hasTap ? '$pad  onTap: ${_handler(n, 'itemTap')},\n' : ''}'
                '${hasLong ? '$pad  onLongPress: ${_handler(n, 'itemLongPress')},\n' : ''}'
                '$pad  child: ${_shift(item)},\n$pad)';
          }
          if (down.isNotEmpty) {
            item = 'Listener(\n$pad  onPointerDown: (_) {\n${down.map((l) => '$pad    $l').join('\n')}\n$pad  },\n$pad  child: ${_shift(item)},\n$pad)';
          }
          var code = _call('FsGrid', [
            'columns: $cols',
            'gap: ${numLit(gap)}',
            'children: [\n'
                '${'  ' * (ind + 2)}for (var index = 0; index < $listRef.length; index++)\n'
                '${'  ' * (ind + 3)}Builder(\n'
                '${'  ' * (ind + 4)}builder: (context) {\n'
                '${'  ' * (ind + 5)}final Object? item = $listRef[index];\n'
                '${'  ' * (ind + 5)}return ${item.replaceAll('\n', '\n  ')};\n'
                '${'  ' * (ind + 4)}},\n'
                '${'  ' * (ind + 3)}),\n'
                '${'  ' * (ind + 1)}]',
          ], ind);
          if (h != null) code = _call('SizedBox', ['height: $h', 'child: SingleChildScrollView(child: $code)'], ind);
          if (isFiltered) {
            code = 'Builder(builder: (context) { final _items = $listExpr; return $code; })';
          }
          return code;
        }
        final tile = <String>[
          if (p['showIcon'] == true)
            'leading: const Icon(Icons.${kIconSet.contains(p['icon']) ? p['icon'] : 'check'})',
          'title: Text(fsStr($listRef[index]))',
        ];
        if (hasTap || refs.isNotEmpty) {
          final body = <String>[
            if (refs.contains('position')) '_${n.name}Index = index + 1;',
            if (refs.contains('item')) '_${n.name}Item = $listRef[index];',
            if (hasTap) '${_handler(n, 'itemTap')}();',
          ];
          tile.add(
            'onTap: () {\n${body.map((l) => '${'  ' * (ind + 4)}$l').join('\n')}\n${'  ' * (ind + 3)}}',
          );
        }
        if (hasLong) {
          final body = <String>[
            if (refs.contains('position')) '_${n.name}Index = index + 1;',
            if (refs.contains('item')) '_${n.name}Item = $listRef[index];',
            '${_handler(n, 'itemLongPress')}();',
          ];
          tile.add('onLongPress: () {\n${body.map((l) => '${'  ' * (ind + 4)}$l').join('\n')}\n${'  ' * (ind + 3)}}');
        }
        var code = _call('ListView.separated', [
          'shrinkWrap: true',
          if (h == null) 'physics: const NeverScrollableScrollPhysics()',
          'itemCount: $listRef.length',
          'separatorBuilder: (context, index) => ${p['dividers'] == false ? 'const SizedBox.shrink()' : 'const Divider(height: 1)'}',
          'itemBuilder: (context, index) => ${_call('ListTile', tile, ind + 2)}',
        ], ind + (h == null ? 0 : 1));
        if (h != null) code = _call('SizedBox', ['height: $h', 'child: $code'], ind);
        if (isFiltered) {
          code = 'Builder(builder: (context) { final _items = $listExpr; return $code; })';
        }
        return code;

      case 'dropdown':
        final hint = p['hint']?.toString() ?? '';
        final opts = _ddLiteral(n);
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        if (this.p.isIos) {
          return _call('FsCupertinoDropdown', [
            'options: $opts',
            'value: ${n.name}',
            if (hint.isNotEmpty) 'hint: ${dartStr(hint)}',
            'onChanged: $change',
          ], ind);
        }
        return _call('DropdownButton<String>', [
          'isExpanded: true',
          'value: $opts.contains(${n.name}) ? ${n.name} : null',
          if (hint.isNotEmpty) 'hint: Text(${dartStr(hint)})',
          'items: [for (final o in $opts) DropdownMenuItem(value: o, child: Text(o))]',
          'onChanged: $change',
        ], ind);

      case 'tabs':
        final opts = _ddLiteral(n);
        if (dropdownOptions(n).isEmpty) return 'const SizedBox.shrink()';
        final onTab = _hasEvent(n, 'changed')
            ? '(i) {\n$pad1  setState(() => ${n.name} = $opts[i]);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(i) => setState(() => ${n.name} = $opts[i])';
        return _call('FsTabs', [
          'labels: $opts',
          'index: $opts.indexOf(${n.name} ?? \'\').clamp(0, ${dropdownOptions(n).length - 1})',
          'onChanged: $onTab',
          _kids(n, ind),
        ], ind);

      case 'pageview':
        final onPage = _hasEvent(n, 'changed')
            ? '(i) {\n$pad1  setState(() => ${n.name} = i + 1);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(i) => setState(() => ${n.name} = i + 1)';
        return _call('FsPager', [
          'page: ${n.name} - 1',
          'height: ${_n(n, 'height') ?? '200'}',
          'dots: ${p['dots'] != false}',
          'onChanged: $onPage',
          _kids(n, ind),
        ], ind);

      case 'expansion':
        final lead = _iconLit(p['leading']);
        return _call('Material', [
          'type: MaterialType.transparency',
          'child: ${_call('ExpansionTile', [
            if (p['expanded'] == true) 'initiallyExpanded: true',
            if (lead.isNotEmpty) color.isEmpty ? 'leading: const Icon($lead)' : 'leading: Icon($lead, color: $color)',
            'title: Text(${_textOf(n)})',
            'childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12)',
            'expandedCrossAxisAlignment: CrossAxisAlignment.stretch',
            _kids(n, ind + 1),
          ], ind + 1)}',
        ], ind);

      case 'badge':
        final label = _template(p['text']?.toString() ?? '');
        final ch = _single(n, ind + 2) ?? 'const Icon(Icons.notifications)';
        final k2 = ++_tmp;
        return _call('Builder', [
          'builder: (context) {\n'
              '$pad1  final badgeText$k2 = $label;\n'
              '$pad1  return ${_call('Align', [
                'alignment: Alignment.centerLeft',
                'widthFactor: 1',
                'child: ${_call('Badge', [
                  "isLabelVisible: badgeText$k2.isNotEmpty && badgeText$k2 != '0'",
                  'label: Text(badgeText$k2)',
                  if (color.isNotEmpty) 'backgroundColor: $color',
                  'child: $ch',
                ], ind + 2)}',
              ], ind + 1)};\n'
              '$pad1}',
        ], ind);

      case 'chart':
        final src = this.p.varFor(s, p['source']?.toString() ?? '');
        if (src == null || src.type != 'list') {
          _warn('"${n.name}" grafik uchun ro\'yxat o\'zgaruvchisi tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final vk = p['valueKey']?.toString().trim() ?? '';
        final lk = p['labelKey']?.toString().trim() ?? '';
        return _call('FsChart', [
          'values: [for (final it in ${src.name}) fsNum(${vk.isEmpty ? 'it' : 'fsJsonGet(it, ${dartStr(vk)})'})]',
          lk.isEmpty ? 'labels: const []' : 'labels: [for (final it in ${src.name}) fsStr(fsJsonGet(it, ${dartStr(lk)}))]',
          'line: ${p['kind'] == 'line'}',
          'height: ${_n(n, 'height') ?? '180'}',
          if (color.isNotEmpty) 'color: $color',
        ], ind);

      case 'calendar':
        final mk = this.p.varFor(s, p['marked']?.toString() ?? '');
        final cchange = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        return _call('FsCalendar', [
          'value: ${n.name}',
          if (mk != null && mk.type == 'list') 'marked: ${mk.name}',
          if (color.isNotEmpty) 'color: $color',
          'onChanged: $cchange',
        ], ind);

      case 'bubble':
        return _call('FsBubble', [
          'text: ${_template(p['text']?.toString() ?? '')}',
          if (p['mine'] == true) 'mine: true',
          if ((p['time']?.toString() ?? '').isNotEmpty) 'time: ${_template(p['time'].toString())}',
          if (color.isNotEmpty) 'color: $color',
        ], ind);

      case 'stepper':
        final steps = dropdownOptions(n);
        if (steps.isEmpty) return 'const SizedBox.shrink()';
        final changed = _hasEvent(n, 'changed') ? '\n$pad1  ${_handler(n, 'changed')}();' : '';
        final finish = _hasEvent(n, 'finished') ? ' else {\n$pad1    ${_handler(n, 'finished')}();\n$pad1  }' : '';
        final contLbl = (p['continueLabel']?.toString().trim().isNotEmpty ?? false) ? p['continueLabel'].toString() : 'Davom';
        final finLbl = (p['finishLabel']?.toString().trim().isNotEmpty ?? false) ? p['finishLabel'].toString() : 'Tugatish';
        final backLbl = (p['cancelLabel']?.toString().trim().isNotEmpty ?? false) ? p['cancelLabel'].toString() : 'Orqaga';
        final stepList = <String>[];
        for (var i = 0; i < steps.length; i++) {
          final content = i < n.children.length ? _w(n.children[i], n, ind + 3) : 'const SizedBox.shrink()';
          stepList.add(
            'Step(title: Text(${dartStr(steps[i])}), isActive: ${n.name} > $i, '
            'state: ${n.name} > ${i + 1} ? StepState.complete : StepState.indexed, content: $content)',
          );
        }
        return _call('Stepper', [
          if (p['horizontal'] == true) 'type: StepperType.horizontal',
          'physics: const NeverScrollableScrollPhysics()',
          'currentStep: ${n.name} - 1',
          'onStepTapped: (i) {\n$pad1  setState(() => ${n.name} = i + 1);$changed\n$pad1}',
          'onStepCancel: ${n.name} > 1 ? () {\n$pad1  setState(() => ${n.name}--);$changed\n$pad1} : null',
          'onStepContinue: () {\n$pad1  if (${n.name} < ${steps.length}) {\n$pad1    setState(() => ${n.name}++);${changed.replaceAll('\n', '\n  ')}\n$pad1  }$finish\n$pad1}',
          'controlsBuilder: (_, details) => Padding(\n$pad1  padding: const EdgeInsets.only(top: 12),\n$pad1  child: Row(children: [\n$pad1    FilledButton(onPressed: details.onStepContinue, child: Text(${n.name} == ${steps.length} ? ${_lit(finLbl)} : ${_lit(contLbl)})),\n$pad1    if (${n.name} > 1) ...[const SizedBox(width: 8), TextButton(onPressed: details.onStepCancel, child: Text(${_lit(backLbl)}))],\n$pad1  ]),\n$pad1)',
          'steps: [\n${stepList.map((e) => '$pad1  $e,').join('\n')}\n$pad1]',
        ], ind);

      case 'dismissible':
        final dchild = _single(n, ind + 1) ?? 'const SizedBox.shrink()';
        final dicon = _iconLit(p['icon']).isEmpty ? 'Icons.delete_outline' : _iconLit(p['icon']);
        final dbg = color.isEmpty ? 'Colors.red' : color;
        final dcall = _hasEvent(n, 'dismissed') ? '\n$pad1  ${_handler(n, 'dismissed')}();' : '';
        return '_${n.name}Gone ? const SizedBox.shrink() : ${_call('Dismissible', [
          "key: const ValueKey('${n.name}')",
          'direction: DismissDirection.endToStart',
          'background: Container(alignment: Alignment.centerRight, padding: const EdgeInsets.only(right: 20), decoration: BoxDecoration(color: $dbg, borderRadius: BorderRadius.circular(12)), child: const Icon($dicon, color: Colors.white))',
          'onDismissed: (_) {\n$pad1  setState(() => _${n.name}Gone = true);$dcall\n$pad1}',
          'child: $dchild',
        ], ind)}';

      case 'pinfield':
        final pchange = _hasEvent(n, 'changed') ? '\n$pad1  ${_handler(n, 'changed')}();' : '';
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('FsPinField', [
            'length: ${(numProp(p, 'length') ?? 4).toInt().clamp(1, 8)}',
            if (p['obscure'] == true) 'obscure: true',
            if (color.isNotEmpty) 'color: $color',
            if (enabledOverride.contains(n.id)) 'enabled: _${n.name}Enabled',
            'onChanged: (v) {\n$pad1  setState(() => ${n.name} = v);$pchange\n$pad1}',
            if (_hasEvent(n, 'completed')) 'onCompleted: (_) => ${_handler(n, 'completed')}()',
          ], ind + 1)}',
        ], ind);

      case 'ring':
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('FsRing', [
            'value: ${n.name}',
            'size: ${_n(n, 'size') ?? '120'}',
            'thickness: ${_n(n, 'thickness') ?? '12'}',
            if (p['label'] == false) 'label: false',
            if (color.isNotEmpty) 'color: $color',
          ], ind + 1)}',
        ], ind);

      case 'qr':
        final qc = color.isEmpty ? 'Colors.black' : color;
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('QrImageView', [
            'data: ${_template(p['data']?.toString() ?? ' ')}',
            'size: ${_n(n, 'size') ?? '180'}',
            'padding: EdgeInsets.zero',
            'eyeStyle: QrEyeStyle(eyeShape: QrEyeShape.square, color: $qc)',
            'dataModuleStyle: QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: $qc)',
          ], ind + 1)}',
        ], ind);

      case 'lottie':
        final lsz = _n(n, 'size') ?? '200';
        return _call('Lottie.network', [
          _template(p['url']?.toString() ?? ''),
          'width: $lsz',
          'height: $lsz',
          if (p['repeat'] == false) 'repeat: false',
        ], ind);

      case 'map':
        final lat = numLit(numProp(p, 'lat') ?? 41.3111);
        final lng = numLit(numProp(p, 'lng') ?? 69.2797);
        final marker = p['marker'] != false
            ? ', MarkerLayer(markers: [Marker(point: LatLng($lat, $lng), width: 40, height: 40, alignment: Alignment.topCenter, child: const Icon(Icons.location_pin, color: Colors.red, size: 40))])'
            : '';
        return _call('ClipRRect', [
          'borderRadius: BorderRadius.circular(${_n(n, 'radius') ?? '16'})',
          'child: SizedBox(height: ${_n(n, 'height') ?? '240'}, child: FlutterMap('
              'options: MapOptions(initialCenter: LatLng($lat, $lng), initialZoom: ${_n(n, 'zoom') ?? '13'}), '
              "children: [TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: ${dartStr(this.p.packageId)})$marker]))",
        ], ind);

      case 'video':
        return _call('FsVideo', [
          'url: ${_template(p['url']?.toString() ?? '')}',
          'height: ${_n(n, 'height') ?? '220'}',
          if (p['controls'] == false) 'controls: false',
          if (p['autoplay'] == true) 'autoplay: true',
          if (p['loop'] == true) 'loop: true',
          if (_n(n, 'radius') != null) 'radius: ${_n(n, 'radius')}',
        ], ind);

      case 'youtube':
        return _call('FsYouTube', [
          'url: ${_template(p['url']?.toString() ?? '')}',
          'height: ${_n(n, 'height') ?? '220'}',
          if (p['autoplay'] == true) 'autoplay: true',
          if (p['controls'] == false) 'controls: false',
          if (p['loop'] == true) 'loop: true',
          if (p['mute'] == true) 'mute: true',
          if (_n(n, 'radius') != null) 'radius: ${_n(n, 'radius')}',
        ], ind);

      case 'webview':
        return _call('FsWebView', [
          'url: ${_template(p['url']?.toString() ?? 'https://flutter.dev')}',
          'height: ${_n(n, 'height') ?? '400'}',
        ], ind);

      case 'component':
        final comp = this.p.screenById(instanceTarget(n)) ?? this.p.screenById(p['ref']?.toString() ?? '');
        if (comp == null || !comp.isComponent) {
          _warn('"${n.name}": komponent tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final cargs = <String>[];
        for (final v in componentParams(comp)) {
          final o = instanceParam(n, v.name);
          if (o == null) continue;
          // A {variable} / {item.field} value is computed at run time.
          final dynamic0 = o.contains('{');
          cargs.add('${v.name}: ${switch (v.type) {
            'number' => dynamic0 ? 'fsNum(${_template(o)})' : numLit(num.tryParse(o.trim()) ?? 0),
            'bool' => dynamic0 ? 'fsBool(${_template(o)})' : '${o.trim() == 'true'}',
            _ => _template(o),
          }}');
        }
        final isConst = cargs.every((a) => !a.contains(r'$') && !a.contains('('));
        return '${isConst ? 'const ' : ''}${screenClass(comp)}(${cargs.join(', ')})';

      case 'code':
        var src = (p['code']?.toString() ?? '').trim();
        while (src.endsWith(',') || src.endsWith(';')) {
          src = src.substring(0, src.length - 1).trimRight();
        }
        if (src.isEmpty) return 'const SizedBox.shrink()';
        final cpad = '  ' * ind;
        return src.split('\n').asMap().entries.map((e) => e.key == 0 ? e.value : '$cpad${e.value}').join('\n');

      case 'richtext':
        return _call('FsRichText', [
          _template(p['text']?.toString() ?? ''),
          if ((p['align']?.toString() ?? 'start') != 'start') 'align: TextAlign.${p['align']}',
          'style: TextStyle(fontSize: ${_n(n, 'fontSize') ?? '16'}${color.isEmpty ? '' : ', color: $color'})',
        ], ind);

      case 'choicechips':
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        return _call('FsChoiceChips', [
          'options: ${_ddLiteral(n)}',
          'value: ${n.name}',
          if (color.isNotEmpty) 'color: $color',
          'onChanged: $change',
        ], ind);

      case 'datefield':
        final dchange = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        final dlabel = p['label']?.toString() ?? '';
        return _call('FsDateField', [
          'value: ${n.name}',
          if (dlabel.isNotEmpty) 'label: ${dartStr(dlabel)}',
          if (enabledOverride.contains(n.id)) 'enabled: _${n.name}Enabled',
          'onChanged: $dchange',
        ], ind);

      case 'skeleton':
        return _call('FsSkeleton', [
          'lines: ${(numProp(p, 'lines') ?? 3).toInt().clamp(1, 20)}',
          'height: ${_n(n, 'height') ?? '14'}',
          if (_n(n, 'width') != null) 'width: ${_n(n, 'width')}',
          'radius: ${_n(n, 'radius') ?? '8'}',
        ], ind);

      case 'tooltip':
        return _call('Tooltip', [
          'message: ${_template(p['message']?.toString() ?? '')}',
          if (_single(n, ind + 1) != null) 'child: ${_single(n, ind + 1)}',
        ], ind);

      case 'table':
        final tsrc = this.p.varFor(s, p['source']?.toString() ?? '');
        if (tsrc == null || tsrc.type != 'list') {
          _warn('"${n.name}" jadval uchun ro\'yxat o\'zgaruvchisi tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final tcols = fsTableColumns(p['columns']?.toString() ?? '');
        return _call('FsTable', [
          'columns: const [${tcols.map((c) => dartStr(c.$1)).join(', ')}]',
          'rows: [for (final it in ${tsrc.name}) [${tcols.map((c) => c.$2.isEmpty ? 'fsStr(it)' : 'fsStr(fsJsonGet(it, ${dartStr(c.$2)}))').join(', ')}]]',
          if (p['striped'] == false) 'striped: false',
          if (color.isNotEmpty) 'color: $color',
        ], ind);

      case 'carousel':
        return _call('SizedBox', [
          'height: ${_n(n, 'height') ?? '200'}',
          'child: ${_shift(_call('CarouselView', [
            'itemExtent: ${_n(n, 'itemWidth') ?? '280'}',
            'shrinkExtent: 120',
            'shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(${_n(n, 'radius') ?? '20'}))',
            _sourceKids(n, ind),
          ], ind))}',
        ], ind);

      case 'heatmap':
        final hsrc = this.p.varFor(s, p['source']?.toString() ?? '');
        if (hsrc == null || hsrc.type != 'list') {
          _warn('"${n.name}" heatmap uchun ro\'yxat o\'zgaruvchisi tanlanmagan');
          return 'const SizedBox.shrink()';
        }
        final hk = p['valueKey']?.toString().trim() ?? '';
        final hl = p['labelKey']?.toString().trim() ?? '';
        return _call('FsHeatmap', [
          'values: [for (final it in ${hsrc.name}) fsNum(${hk.isEmpty ? 'it' : 'fsJsonGet(it, ${dartStr(hk)})'})]',
          hl.isEmpty ? 'labels: const []' : 'labels: [for (final it in ${hsrc.name}) fsStr(fsJsonGet(it, ${dartStr(hl)}))]',
          'cell: ${_n(n, 'cell') ?? '12'}',
          'gap: ${_n(n, 'gap') ?? '3'}',
          if (p['legend'] == false) 'legend: false',
          if (color.isNotEmpty) 'color: $color',
        ], ind);

      case 'rating':
        final max = (numProp(p, 'max') ?? 5).toInt().clamp(1, 10);
        final onRate = p['editable'] == false
            ? null
            : _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('FsRating', [
            'value: ${n.name}',
            'max: $max',
            'size: ${_n(n, 'size') ?? '28'}',
            if (color.isNotEmpty) 'color: $color',
            if (onRate != null) 'onChanged: $onRate',
          ], ind + 1)}',
        ], ind);

      case 'radio':
        final opts = _ddLiteral(n);
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        if (this.p.isIos) {
          final tap = _hasEvent(n, 'changed')
              ? '() { setState(() => ${n.name} = o); ${_handler(n, 'changed')}(); }'
              : '() => setState(() => ${n.name} = o)';
          return _call('Column', [
            'mainAxisSize: MainAxisSize.min',
            'children: [\n$pad1  for (final o in $opts) CupertinoListTile(title: Text(o), trailing: ${n.name} == o ? const Icon(CupertinoIcons.check_mark, size: 18) : null, onTap: $tap),\n$pad1]',
          ], ind);
        }
        return _call('RadioGroup<String>', [
          'groupValue: ${n.name}',
          'onChanged: $change',
          'child: Column(\n'
              '$pad1  mainAxisSize: MainAxisSize.min,\n'
              '$pad1  children: [\n'
              '$pad1    for (final o in $opts) RadioListTile<String>(value: o, title: Text(o), contentPadding: EdgeInsets.zero, dense: true),\n'
              '$pad1  ],\n'
              '$pad1)',
        ], ind);

      case 'chip':
        if (this.p.isIos) {
          final accent = color.isEmpty ? 'Theme.of(context).colorScheme.primary' : color;
          return _call('Align', [
            'alignment: Alignment.centerLeft',
            'widthFactor: 1',
            'child: GestureDetector(\n'
                '$pad1  onTap: () => _set${pascal(n.name)}(!${n.name}),\n'
                '$pad1  child: Container(\n'
                '$pad1    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),\n'
                '$pad1    decoration: BoxDecoration(color: ${n.name} ? $accent : (Theme.of(context).brightness == Brightness.dark ? const Color(0xFF1C1C1E) : const Color(0xFFEFEFF4)), borderRadius: BorderRadius.circular(20)),\n'
                '$pad1    child: Text(${dartStr(p['label']?.toString() ?? '')}, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500, color: ${n.name} ? Colors.white : Theme.of(context).colorScheme.onSurface)),\n'
                '$pad1  ),\n'
                '$pad1)',
          ], ind);
        }
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: FilterChip(label: Text(${dartStr(p['label']?.toString() ?? '')}), selected: ${n.name}, onSelected: _set${pascal(n.name)})',
        ], ind);

      case 'slider':
        final min = numProp(p, 'min') ?? 0;
        final max = numProp(p, 'max') ?? 100;
        final hi = max <= min ? min + 1 : max;
        final div = numProp(p, 'divisions')?.toInt();
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v)';
        final v = '${n.name}.clamp(${numLit(min)}, ${numLit(hi)}).toDouble()';
        return _call('Slider.adaptive', [
          'value: $v',
          'min: ${numLit(min)}',
          'max: ${numLit(hi)}',
          if (div != null && div > 0) 'divisions: $div',
          if (p['showLabel'] != false)
            'label: fsStr($v.roundToDouble() == $v ? $v.toInt() : $v.toStringAsFixed(1))',
          enabledOverride.contains(n.id) ? 'onChanged: _${n.name}Enabled ? $change : null' : 'onChanged: $change',
        ], ind);

      case 'avatar':
        final url = p['url']?.toString() ?? '';
        final args = <String>[
          'radius: ${_n(n, 'radius') ?? '28'}',
          if (color.isNotEmpty) 'backgroundColor: $color',
          if (url.isNotEmpty)
            url.startsWith('asset:') || _inItem || url.contains('{')
                ? 'backgroundImage: fsImageProvider(${_template(url)})'
                : 'backgroundImage: const NetworkImage(${dartStr(url)})',
          if (url.isEmpty)
            'child: Padding(padding: EdgeInsets.all(${((numProp(p, 'radius') ?? 28) * 0.3).toStringAsFixed(1)}), '
                'child: FittedBox(fit: BoxFit.scaleDown, child: Text(${_template(p['text']?.toString() ?? '')}, maxLines: 1, softWrap: false)))',
        ];
        return _call('Align', [
          'alignment: Alignment.centerLeft',
          'widthFactor: 1',
          'child: ${_call('CircleAvatar', args, ind + 1)}',
        ], ind);

      case 'stack':
        final al = kAlignments.contains(p['alignment']) ? p['alignment'] : 'center';
        return _call('Stack', [if (al != 'topLeft') 'alignment: Alignment.$al', _kids(n, ind)], ind);

      case 'canvas':
        final w = numProp(p, 'width') ?? 320;
        final h = numProp(p, 'height') ?? 200;
        final r = numProp(p, 'radius') ?? 0;
        final bg = _colorRef(p['color']);
        final pad = '  ' * (ind + 2);
        final kids = n.children
            .map((c) {
              final x = numProp(c.props, 'stX') ?? 0;
              final y = numProp(c.props, 'stY') ?? 0;
              final deg = numProp(c.props, 'stRot') ?? 0;
              var child = _w(c, n, ind + 3);
              if (deg != 0) {
                final rad = double.parse((deg * 3.141592653589793 / 180).toStringAsFixed(4));
                child = 'Transform.rotate(angle: ${numLit(rad)}, child: $child)';
              }
              return '${pad}Positioned(left: ${numLit(x)}, top: ${numLit(y)}, child: $child),';
            })
            .join('\n');
        final deco = [
          if (bg.isNotEmpty) 'color: $bg',
          if (r > 0) 'borderRadius: BorderRadius.circular(${numLit(r)})',
        ];
        return _call('Container', [
          'width: ${numLit(w)}',
          'height: ${numLit(h)}',
          if (p['clip'] != false) 'clipBehavior: Clip.antiAlias',
          if (deco.isNotEmpty) 'decoration: BoxDecoration(${deco.join(', ')})',
          'child: Stack(clipBehavior: Clip.none, children: [\n$kids\n${'  ' * (ind + 1)}])',
        ], ind);

      case 'align':
        final al = kAlignments.contains(p['alignment']) ? p['alignment'] : 'center';
        final ch = _single(n, ind + 1);
        return _call('Align', ['alignment: Alignment.$al', if (ch != null) 'child: $ch'], ind);

      case 'hscroll':
        final pad = numProp(p, 'padding') ?? 0;
        final spacing = numProp(p, 'spacing') ?? 0;
        final cross = p['crossAxis']?.toString() ?? 'center';
        final row = _call('Row', [
          if (cross != 'center') 'crossAxisAlignment: CrossAxisAlignment.$cross',
          if (spacing > 0) 'spacing: ${numLit(spacing)}',
          _sourceKids(n, ind + 1),
        ], ind + 1);
        return _call('SingleChildScrollView', [
          'scrollDirection: Axis.horizontal',
          if (pad > 0) 'padding: const EdgeInsets.all(${numLit(pad)})',
          'child: $row',
        ], ind);

      case 'grid':
        final spacing = numProp(p, 'spacing') ?? 0;
        final aspect = numProp(p, 'aspect') ?? 1;
        final pad = numProp(p, 'padding') ?? 0;
        final cellH = _n(n, 'cellHeight');
        final sizing = gridSizing(p);
        final gridSrc = _listSource(n);
        if (sizing == 'auto') {
          final cols = (numProp(p, 'columns') ?? 2).toInt().clamp(1, 12);
          if (gridSrc != null) {
            var code = _call('FsGrid', [
              'columns: $cols',
              'gap: ${numLit(spacing)}',
              _sourceKids(n, ind),
            ], ind);
            if (pad > 0) code = _call('Padding', ['padding: const EdgeInsets.all(${numLit(pad)})', 'child: $code'], ind);
            return code;
          }
          final inner = ind + (pad > 0 ? 1 : 0);
          final rows = <String>[];
          for (var i = 0; i < n.children.length; i += cols) {
            final cells = <String>[];
            for (var j = i; j < i + cols; j++) {
              cells.add(
                j < n.children.length
                    ? _call('Expanded', ['child: ${_w(n.children[j], n, inner + 6)}'], inner + 5)
                    : 'const Expanded(child: SizedBox.shrink())',
              );
            }
            final pad6 = '  ' * (inner + 5);
            final row = _call('Row', [
              'crossAxisAlignment: CrossAxisAlignment.stretch',
              if (spacing > 0) 'spacing: ${numLit(spacing)}',
              'children: [\n${cells.map((c) => '$pad6$c,').join('\n')}\n${'  ' * (inner + 4)}]',
            ], inner + 3);
            rows.add('${'  ' * (inner + 2)}${_call('IntrinsicHeight', ['child: $row'], inner + 2)},');
          }
          var code = _call('Column', [
            'crossAxisAlignment: CrossAxisAlignment.stretch',
            if (spacing > 0) 'spacing: ${numLit(spacing)}',
            rows.isEmpty ? 'children: const []' : 'children: [\n${rows.join('\n')}\n${'  ' * (inner + 1)}]',
          ], inner);
          if (pad > 0) code = _call('Padding', ['padding: const EdgeInsets.all(${numLit(pad)})', 'child: $code'], ind);
          return code;
        }
        if (sizing == 'fixed' && cellH != null && (numProp(p, 'cellHeight') ?? 0) > 0) {
          final cols = (numProp(p, 'columns') ?? 2).toInt().clamp(1, 12);
          return _call('GridView', [
            'gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: $cols, mainAxisSpacing: ${numLit(spacing)}, crossAxisSpacing: ${numLit(spacing)}, mainAxisExtent: $cellH)',
            if (pad > 0) 'padding: const EdgeInsets.all(${numLit(pad)})' else 'padding: EdgeInsets.zero',
            'shrinkWrap: true',
            'physics: const NeverScrollableScrollPhysics()',
            _sourceKids(n, ind),
          ], ind);
        }
        return _call('GridView.count', [
          'crossAxisCount: ${(numProp(p, 'columns') ?? 2).toInt().clamp(1, 12)}',
          if (spacing > 0) 'mainAxisSpacing: ${numLit(spacing)}',
          if (spacing > 0) 'crossAxisSpacing: ${numLit(spacing)}',
          if (aspect > 0 && aspect != 1) 'childAspectRatio: ${numLit(aspect)}',
          if (pad > 0) 'padding: const EdgeInsets.all(${numLit(pad)})' else 'padding: EdgeInsets.zero',
          'shrinkWrap: true',
          'physics: const NeverScrollableScrollPhysics()',
          _sourceKids(n, ind),
        ], ind);

      case 'listtile':
        final lead = _iconLit(p['leading']);
        final trail = _iconLit(p['trailing']);
        final sub = p['subtitle']?.toString() ?? '';
        final subExpr = _template(sub);
        final title = textOverride.contains(n.id) ? '_${n.name}Text ?? ${_template(p['text']?.toString() ?? '')}' : _template(p['text']?.toString() ?? '');
        if (this.p.isIos) {
          return _call('CupertinoListTile', [
            if (lead.isNotEmpty) color.isEmpty ? 'leading: const Icon($lead)' : 'leading: Icon($lead, color: $color)',
            'title: Text($title)',
            if (sub.isNotEmpty) 'subtitle: Text($subExpr)',
            if (trail.isNotEmpty) 'trailing: const Icon($trail, color: CupertinoColors.systemGrey)' else if (_hasEvent(n, 'tap')) 'trailing: const CupertinoListTileChevron()',
            if (_hasEvent(n, 'tap')) 'onTap: ${_handler(n, 'tap')}',
          ], ind);
        }
        return _call('ListTile', [
          if (lead.isNotEmpty) color.isEmpty ? 'leading: const Icon($lead)' : 'leading: Icon($lead, color: $color)',
          'title: Text($title)',
          if (sub.isNotEmpty) 'subtitle: Text($subExpr)',
          if (trail.isNotEmpty) 'trailing: const Icon($trail)',
          if (_hasEvent(n, 'tap')) 'onTap: ${_handler(n, 'tap')}',
        ], ind);

      case 'iconbutton':
        final icon = _iconLit(p['icon']).isEmpty ? 'Icons.favorite' : _iconLit(p['icon']);
        final rawText = p['text']?.toString().trim() ?? '';
        final size = _n(n, 'size');
        final style = p['style']?.toString() ?? 'standard';
        if (this.p.isIos) {
          final accent = color.isEmpty ? 'Theme.of(context).colorScheme.primary' : color;
          final filled = style == 'filled';
          final tonal = style == 'tonal';
          final outlined = style == 'outlined';
          final pill = rawText.isNotEmpty;
          final shapePart = pill ? 'borderRadius: BorderRadius.circular(12)' : 'shape: BoxShape.circle';
          final padPart = pill ? 'padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8), ' : 'padding: const EdgeInsets.all(8), ';
          final dec = filled
              ? 'decoration: BoxDecoration($shapePart, color: $accent), $padPart'
              : tonal
              ? 'decoration: BoxDecoration($shapePart, color: $accent.withValues(alpha: 0.14)), $padPart'
              : outlined
              ? 'decoration: BoxDecoration($shapePart, border: Border.all(color: $accent, width: 1.2)), $padPart'
              : '';
          final icColor = filled ? 'Colors.white' : accent;
          final content = pill
              ? 'Row(mainAxisSize: MainAxisSize.min, children: [Icon($icon, size: ${size ?? '20'}, color: $icColor), const SizedBox(width: 6), Text(${_textOf(n)}, style: TextStyle(color: $icColor, fontWeight: FontWeight.w600))])'
              : 'Icon($icon, size: ${size ?? '22'}, color: $icColor)';
          final inner = dec.isEmpty ? content : 'Container(${dec}child: $content)';
          return _call('CupertinoButton', [
            'padding: const EdgeInsets.all(8)',
            'minimumSize: const Size(36, 36)',
            'onPressed: ${_onPress(n, 'pressed')}',
            'child: $inner',
          ], ind);
        }
        if (rawText.isNotEmpty) {
          final ctor = switch (style) {
            'filled' => 'FilledButton.icon',
            'tonal' => 'FilledButton.tonalIcon',
            'outlined' => 'OutlinedButton.icon',
            _ => 'TextButton.icon',
          };
          return _call(ctor, [
            'onPressed: ${_onPress(n, 'pressed')}',
            if (color.isNotEmpty && style == 'filled') 'style: FilledButton.styleFrom(backgroundColor: $color)',
            if (color.isNotEmpty && style != 'filled') 'style: TextButton.styleFrom(foregroundColor: $color)',
            'icon: Icon($icon${size != null ? ', size: $size' : ''})',
            'label: Text(${_textOf(n)})',
          ], ind);
        }
        final ctor = switch (style) {
          'filled' => 'IconButton.filled',
          'tonal' => 'IconButton.filledTonal',
          'outlined' => 'IconButton.outlined',
          _ => 'IconButton',
        };
        return _call(ctor, [
          'onPressed: ${_onPress(n, 'pressed')}',
          if (size != null) 'iconSize: $size',
          if (color.isNotEmpty && style == 'filled') 'style: IconButton.styleFrom(backgroundColor: $color)',
          if (color.isNotEmpty && style != 'filled') 'color: $color',
          'icon: const Icon($icon)',
        ], ind);

      case 'segmented':
        final opts = _ddLiteral(n);
        if (dropdownOptions(n).isEmpty) return 'const SizedBox.shrink()';
        final change = _hasEvent(n, 'changed')
            ? '(v) {\n$pad1  setState(() => ${n.name} = v.isEmpty ? null : v.first);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
            : '(v) => setState(() => ${n.name} = v.isEmpty ? null : v.first)';
        if (this.p.isIos) {
          final change0 = _hasEvent(n, 'changed')
              ? '(v) {\n$pad1  setState(() => ${n.name} = v);\n$pad1  ${_handler(n, 'changed')}();\n$pad1}'
              : '(v) => setState(() => ${n.name} = v)';
          return _call('CupertinoSlidingSegmentedControl<String>', [
            'groupValue: ${n.name}',
            'children: {for (final o in $opts) o: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), child: Text(o))}',
            'onValueChanged: $change0',
          ], ind);
        }
        return _call('SegmentedButton<String>', [
          'emptySelectionAllowed: true',
          'showSelectedIcon: false',
          'segments: [for (final o in $opts) ButtonSegment(value: o, label: Text(o))]',
          'selected: ${n.name} == null ? <String>{} : {${n.name}!}',
          'onSelectionChanged: $change',
        ], ind);
    }
    return 'const SizedBox.shrink()';
  }
}
