import 'block_catalog.dart';
import 'project.dart';
import 'widget_catalog.dart';

WidgetNode _node(String type, String name, [Map<String, dynamic>? props, List<WidgetNode>? children]) =>
    WidgetNode(
      id: newId(),
      type: type,
      name: name,
      props: {...specOf(type).defaults(), ...?props},
      children: children,
    );

Block _b(
  String type, {
  Map<String, dynamic>? fields,
  Map<String, Block>? inputs,
  Map<String, List<Block>>? stacks,
}) {
  final b = blockSpecOf(type)!.create();
  b.fields.addAll(fields ?? {});
  b.inputs.addAll(inputs ?? {});
  b.stacks.addAll(stacks ?? {});
  return b;
}

/// Namuna: hisoblagich + salomlashish + ikkinchi ekran.
Project sampleCounterProject() {
  final p = Project.create('Hisoblagich', 'uz.flutsketch.counter');
  final main = p.screens.first;
  main.title = 'Hisoblagich';

  final second = ScreenModel.create('about', 'Ilova haqida');
  p.screens.add(second);

  final countText = _node('text', 'countText', {
    'text': 'Hisob: {count}',
    'fontSize': 32,
    'bold': true,
    'align': 'center',
  });
  final plus = _node('button', 'plusButton', {'text': '+1'});
  final minus = _node('button', 'minusButton', {'text': '−1', 'style': 'outlined'});
  final reset = _node('button', 'resetButton', {'text': 'Nolga', 'style': 'text'});
  final nameInput = _node('textfield', 'nameInput', {'label': 'Ismingiz', 'hint': 'Ali'});
  final greet = _node('button', 'greetButton', {'text': 'Salomlash', 'style': 'elevated'});
  final greeting = _node('text', 'greetingText', {'text': '', 'fontSize': 18});
  final about = _node('button', 'aboutButton', {'text': 'Ilova haqida →', 'style': 'text'});

  main.root.children.addAll([
    _node('icon', 'logo', {'icon': 'flutter_dash', 'size': 72, 'color': '#3F51B5'}),
    countText,
    _node('row', 'buttonsRow', {'mainAxis': 'center'}, [minus, plus]),
    reset,
    _node('divider', 'divider1'),
    nameInput,
    greet,
    greeting,
    about,
  ]);
  main.variables.add(VariableDef(name: 'count', type: 'number', initial: '0'));

  main.events['${plus.id}:pressed'] = [
    _b('change_var', fields: {'var': 'count', 'value': '1'}),
  ];
  main.events['${minus.id}:pressed'] = [
    _b(
      'if',
      inputs: {
        'cond': _b(
          'compare',
          fields: {'op': '>'},
          inputs: {
            'a': _b('get_var', fields: {'var': 'count'}),
          },
        )..fields['b'] = '0',
      },
      stacks: {
        'do': [
          _b('change_var', fields: {'var': 'count', 'value': '-1'}),
        ],
      },
    ),
  ];
  main.events['${reset.id}:pressed'] = [
    _b('set_var', fields: {'var': 'count', 'value': '0'}),
    _b('snackbar', fields: {'text': 'Hisob nolga tushirildi'}),
  ];
  main.events['${greet.id}:pressed'] = [
    _b(
      'if_else',
      inputs: {
        'cond': _b(
          'compare',
          fields: {'op': '==', 'b': ''},
          inputs: {
            'a': _b('get_text', fields: {'widget': nameInput.id}),
          },
        ),
      },
      stacks: {
        'do': [
          _b('dialog', fields: {'title': 'Xato', 'text': 'Avval ismingizni kiriting'}),
        ],
        'else': [
          _b(
            'set_text',
            fields: {'widget': greeting.id},
            inputs: {
              'value': _b(
                'join',
                fields: {'a': 'Salom, '},
                inputs: {
                  'b': _b('get_text', fields: {'widget': nameInput.id}),
                },
              ),
            },
          ),
          _b(
            'print',
            inputs: {
              'value': _b('get_text', fields: {'widget': nameInput.id}),
            },
          ),
        ],
      },
    ),
  ];
  main.events['${about.id}:pressed'] = [
    _b('navigate', fields: {'screen': second.id}),
  ];

  final back = _node('button', 'backButton', {'text': 'Orqaga'});
  second.root.children.addAll([
    _node('text', 'aboutTitle', {'text': 'FlutterSketch', 'fontSize': 28, 'bold': true}),
    _node('text', 'aboutBody', {
      'text': 'Bu ilova to\'liq bloklar bilan yaratilgan va toza Flutter kodiga eksport qilinadi.',
    }),
    back,
  ]);
  second.events['${back.id}:pressed'] = [_b('go_back')];
  return p;
}

/// Namuna: vazifalar ro'yxati — ListView, ro'yxat bloklari va SharedPreferences.
Project sampleTodoProject() {
  final p = Project.create('Vazifalar', 'uz.flutsketch.todo');
  final main = p.screens.first;
  main.title = 'Vazifalarim';
  main.variables.addAll([
    VariableDef(name: 'tasks', type: 'list', initial: ''),
    VariableDef(name: 'count', type: 'number', initial: '0'),
  ]);

  final input = _node('textfield', 'taskInput', {'label': 'Yangi vazifa', 'hint': 'Masalan: kitob o\'qish'});
  final add = _node('button', 'addButton', {'text': 'Qo\'shish'});
  final info = _node('text', 'infoText', {
    'text': 'Jami: {count} ta vazifa',
    'fontSize': 14,
    'color': '#74747F',
  });
  final list = _node('listview', 'taskList', {'source': 'tasks', 'showIcon': true, 'icon': 'check'});
  final clear = _node('button', 'clearButton', {
    'text': 'Hammasini tozalash',
    'style': 'text',
    'color': '#E53935',
  });

  main.root.children.addAll([
    _node(
      'row',
      'inputRow',
      {'crossAxis': 'center'},
      [
        _node('expanded', 'inputBox', null, [input]),
        add,
      ],
    ),
    info,
    _node('card', 'listCard', {'padding': 0, 'elevation': 0, 'color': '#F5F5F7'}, [list]),
    _node('text', 'hintText', {
      'text': 'Bajarilgan vazifa ustiga bosing — ro\'yxatdan o\'chadi.',
      'fontSize': 12,
    }),
    clear,
  ]);

  Block count() => _b(
    'set_var',
    fields: {'var': 'count'},
    inputs: {
      'value': _b('list_length', fields: {'var': 'tasks'}),
    },
  );
  Block save() => _b(
    'save_data',
    fields: {'key': 'tasks'},
    inputs: {
      'value': _b('list_join', fields: {'var': 'tasks', 'sep': '\n'}),
    },
  );

  // Ekran ochilganda: saqlangan vazifalarni yuklash.
  main.events[screenInitEvent] = [
    _b(
      'set_var',
      fields: {'var': 'tasks'},
      inputs: {
        'value': _b(
          'text_split',
          fields: {'sep': '\n'},
          inputs: {
            'a': _b('load_data', fields: {'key': 'tasks'}),
          },
        ),
      },
    ),
    count(),
  ];

  // Qo'shish
  main.events['${add.id}:pressed'] = [
    _b(
      'if_else',
      inputs: {
        'cond': _b(
          'compare',
          fields: {'op': '==', 'b': ''},
          inputs: {
            'a': _b(
              'text_func',
              fields: {'fn': 'trim'},
              inputs: {
                'a': _b('get_text', fields: {'widget': input.id}),
              },
            ),
          },
        ),
      },
      stacks: {
        'do': [
          _b('snackbar', fields: {'text': 'Vazifa matnini kiriting'}),
        ],
        'else': [
          _b(
            'list_add',
            fields: {'var': 'tasks'},
            inputs: {
              'value': _b(
                'text_func',
                fields: {'fn': 'trim'},
                inputs: {
                  'a': _b('get_text', fields: {'widget': input.id}),
                },
              ),
            },
          ),
          _b('set_text', fields: {'widget': input.id, 'value': ''}),
          save(),
          count(),
        ],
      },
    ),
  ];

  // Vazifa bosilganda: xabar, o'chirish, saqlash.
  main.events['${list.id}:itemTap'] = [
    _b(
      'snackbar',
      inputs: {
        'text': _b(
          'join',
          fields: {'a': 'Bajarildi: '},
          inputs: {
            'b': _b('list_tapped', fields: {'widget': list.id, 'what': 'item'}),
          },
        ),
      },
    ),
    _b(
      'list_remove_at',
      fields: {'var': 'tasks'},
      inputs: {
        'index': _b('list_tapped', fields: {'widget': list.id, 'what': 'position'}),
      },
    ),
    save(),
    count(),
  ];

  // Tozalash
  main.events['${clear.id}:pressed'] = [
    _b('list_clear', fields: {'var': 'tasks'}),
    _b('remove_data', fields: {'key': 'tasks'}),
    _b('set_var', fields: {'var': 'count', 'value': '0'}),
    _b('snackbar', fields: {'text': 'Ro\'yxat tozalandi'}),
  ];
  return p;
}

/// Namuna: yangi widgetlar va bloklar ko'rgazmasi.
Project sampleShowcaseProject() {
  final p = Project.create('Ko\'rgazma', 'uz.flutsketch.showcase');
  final main = p.screens.first;
  main.title = 'Widgetlar ko\'rgazmasi';
  main.variables.addAll([
    VariableDef(name: 'letters', type: 'list', initial: 'alfa, beta, gamma'),
    VariableDef(name: 'letter', type: 'text', initial: ''),
  ]);

  final avatar = _node('avatar', 'avatar1', {'text': 'FS', 'color': '#6E56F8'});
  final title = _node('text', 'titleText', {'text': 'FlutterSketch', 'fontSize': 22, 'bold': true});
  final clock = _node('text', 'clockText', {'text': 'Soat: —'});
  final city = _node('dropdown', 'cityDropdown', {
    'options': 'Toshkent, Samarqand, Buxoro',
    'hint': 'Shaharni tanlang',
  });
  final cityText = _node('text', 'cityText', {'text': 'Shahar: —'});
  final slider = _node('slider', 'sizeSlider', {'value': 20, 'min': 10, 'max': 40, 'divisions': 30});
  final sizeText = _node('text', 'sizeText', {'text': 'Qiymat: 20'});
  final chipA = _node('chip', 'flutterChip', {'label': 'Flutter'});
  final chipB = _node('chip', 'dartChip', {'label': 'Dart', 'value': true});
  final colorBtn = _node('button', 'colorButton', {'text': 'Ranglarni o\'zgartirish'});
  final copyBtn = _node('button', 'copyButton', {'text': 'Ro\'yxatni nusxalash', 'style': 'outlined'});
  final list = _node('listview', 'letterList', {'source': 'letters'});

  main.root.children.addAll([
    _node('row', 'header', {'spacing': 12}, [avatar, title]),
    _node('center', 'clockBox', null, [clock]),
    city,
    cityText,
    slider,
    sizeText,
    _node('wrap', 'chips', {}, [chipA, chipB]),
    _node('wrap', 'actions', {}, [colorBtn, copyBtn]),
    list,
  ]);

  Block txt(String a, Block b) => _b('join', fields: {'a': a}, inputs: {'b': b});

  main.events[screenInitEvent] = [
    _b(
      'set_text',
      fields: {'widget': clock.id},
      inputs: {
        'value': txt('Soat: ', _b('now', fields: {'kind': 'time'})),
      },
    ),
    _b(
      'for_each',
      fields: {'item': 'letter', 'var': 'letters'},
      stacks: {
        'do': [
          _b(
            'print',
            inputs: {
              'value': _b(
                'text_func',
                fields: {'fn': 'upper'},
                inputs: {
                  'a': _b('get_var', fields: {'var': 'letter'}),
                },
              ),
            },
          ),
        ],
      },
    ),
  ];
  main.events['${city.id}:changed'] = [
    _b(
      'set_text',
      fields: {'widget': cityText.id},
      inputs: {
        'value': txt('Shahar: ', _b('get_value', fields: {'widget': city.id})),
      },
    ),
  ];
  main.events['${slider.id}:changed'] = [
    _b(
      'set_text',
      fields: {'widget': sizeText.id},
      inputs: {
        'value': txt(
          'Qiymat: ',
          _b(
            'to_fixed',
            fields: {'places': '0'},
            inputs: {
              'a': _b('get_value', fields: {'widget': slider.id}),
            },
          ),
        ),
      },
    ),
  ];
  main.events['${chipA.id}:changed'] = [
    _b(
      'if',
      inputs: {
        'cond': _b('get_switch', fields: {'widget': chipA.id}),
      },
      stacks: {
        'do': [
          _b('snackbar', fields: {'text': 'Flutter tanlandi'}),
        ],
      },
    ),
  ];
  main.events['${colorBtn.id}:pressed'] = [
    _b('set_color', fields: {'widget': avatar.id, 'value': '#E53935'}),
    _b('set_color', fields: {'widget': title.id, 'value': '#6E56F8'}),
    _b('set_value', fields: {'widget': slider.id, 'value': '30'}),
    _b('set_value', fields: {'widget': city.id, 'value': 'Buxoro'}),
    _b(
      'set_switch',
      fields: {'widget': chipA.id},
      inputs: {
        'value': _b('bool_lit', fields: {'value': 'true'}),
      },
    ),
  ];
  main.events['${copyBtn.id}:pressed'] = [
    _b(
      'copy_clipboard',
      inputs: {
        'text': _b('list_join', fields: {'var': 'letters', 'sep': ', '}),
      },
    ),
    _b('snackbar', fields: {'text': 'Nusxalandi'}),
  ];
  main.events['${list.id}:itemTap'] = [
    _b(
      'if',
      inputs: {
        'cond': _b(
          'text_contains',
          fields: {'b': 'a'},
          inputs: {
            'a': _b('list_tapped', fields: {'widget': list.id, 'what': 'item'}),
          },
        ),
      },
      stacks: {
        'do': [
          _b(
            'list_set',
            fields: {'var': 'letters'},
            inputs: {
              'index': _b('list_tapped', fields: {'widget': list.id, 'what': 'position'}),
              'value': _b(
                'text_replace',
                fields: {'from': 'a', 'to': 'A'},
                inputs: {
                  'a': _b('list_tapped', fields: {'widget': list.id, 'what': 'item'}),
                },
              ),
            },
          ),
        ],
      },
    ),
  ];

  _addToolsSection(main);
  return p;
}

/// Ko'rgazmaga taymer, dialog, ro'yxat va matn bloklari bo'limi.
void _addToolsSection(ScreenModel main) {
  main.variables.addAll([
    VariableDef(name: 'ticks', type: 'number', initial: '0'),
    VariableDef(name: 'nums', type: 'list', initial: '5, 2, 9'),
    VariableDef(name: 'flag', type: 'bool', initial: 'false'),
  ]);
  final tickText = _node('text', 'tickText', {'text': 'Taymer: {ticks}'});
  final sumText = _node('text', 'sumText', {'text': 'Ro\'yxat: —'});
  final photo = _node('image', 'photo', {'url': 'https://picsum.photos/seed/a/400/200', 'height': 120});
  final timerBtn = _node('button', 'timerButton', {'text': 'Taymer', 'style': 'outlined'});
  final sortBtn = _node('button', 'sortButton', {'text': 'Ro\'yxat amallari', 'style': 'outlined'});
  final confirmBtn = _node('button', 'confirmButton', {'text': 'Rasmni almashtirish', 'style': 'outlined'});
  main.root.children.addAll([
    _node('divider', 'toolsDivider'),
    _node('wrap', 'tools', {}, [timerBtn, sortBtn, confirmBtn]),
    tickText,
    sumText,
    photo,
  ]);

  Block v(String name) => _b('get_var', fields: {'var': name});
  Block log(Block value) => _b('print', inputs: {'value': value});

  main.events[screenInitEvent]!.add(
    _b(
      'timer_after',
      fields: {'ms': '300'},
      stacks: {
        'do': [
          log(
            _b(
              'join',
              fields: {'a': 'Tayyor: ', 'b': ''},
              inputs: {
                'b': _b('now', fields: {'kind': 'date'}),
              },
            ),
          ),
        ],
      },
    ),
  );

  main.events['${timerBtn.id}:pressed'] = [
    _b('set_var', fields: {'var': 'ticks', 'value': '0'}),
    _b(
      'timer_every',
      fields: {'ms': '200'},
      stacks: {
        'do': [
          _b('change_var', fields: {'var': 'ticks', 'value': '1'}),
          _b(
            'if',
            inputs: {
              'cond': _b('compare', fields: {'op': '>=', 'b': '3'}, inputs: {'a': v('ticks')}),
            },
            stacks: {
              'do': [_b('timer_cancel'), _b('vibrate')],
            },
          ),
        ],
      },
    ),
  ];

  main.events['${sortBtn.id}:pressed'] = [
    _b('list_sort', fields: {'var': 'nums', 'order': 'desc'}),
    _b('list_insert', fields: {'var': 'nums', 'value': '1', 'index': '1'}),
    _b('list_reverse', fields: {'var': 'nums'}),
    _b('toggle_var', fields: {'var': 'flag'}),
    _b(
      'set_text',
      fields: {'widget': sumText.id},
      inputs: {
        'value': _b(
          'join',
          fields: {'a': 'Ro\'yxat: '},
          inputs: {
            'b': _b(
              'join',
              inputs: {
                'a': _b('list_join', fields: {'var': 'nums', 'sep': ', '}),
                'b': _b(
                  'join',
                  fields: {'a': ' | yig\'indi: '},
                  inputs: {
                    'b': _b('list_sum', fields: {'var': 'nums'}),
                  },
                ),
              },
            ),
          },
        ),
      },
    ),
    log(_b('list_index_of', fields: {'var': 'nums', 'value': '9'})),
    log(_b('math', fields: {'a': '2', 'op': '^', 'b': '10'})),
    log(_b('math_minmax', fields: {'fn': 'max', 'a': '3', 'b': '7'})),
    log(_b('math_check', fields: {'a': '4', 'what': 'even'})),
    log(_b('text_index_of', fields: {'a': 'Salom', 'b': 'lo'})),
    log(_b('text_sub', fields: {'a': 'Flutter', 'from': '1', 'to': '3'})),
    log(_b('text_starts', fields: {'a': 'Flutter', 'fn': 'ends', 'b': 'ter'})),
    log(_b('text_is_empty', fields: {'a': ''})),
    log(_b('list_random', fields: {'var': 'nums'})),
    _b('list_shuffle', fields: {'var': 'nums'}),
  ];

  main.events['${confirmBtn.id}:pressed'] = [
    _b(
      'confirm',
      fields: {'title': 'Rasm', 'text': 'Rasm almashtirilsinmi?'},
      stacks: {
        'yes': [
          _b('set_image', fields: {'widget': photo.id, 'value': 'https://picsum.photos/seed/b/400/200'}),
        ],
        'no': [
          _b('snackbar', fields: {'text': 'Bekor qilindi'}),
          _b('open_url', fields: {'url': 'https://flutter.dev'}),
        ],
      },
    ),
  ];
}

/// Namuna: Figma uslubidagi bezak, yangi widgetlar va bloklar.
Project sampleDesignProject() {
  final p = Project.create('Dizayn', 'uz.flutsketch.design');
  final main = p.screens.first;
  main.title = 'Profil';
  main.bgColor = '#F5F5F7';
  main.root.props['padding'] = 16;
  main.root.props['spacing'] = 14;
  main.root.props['crossAxis'] = 'stretch';
  main.variables.addAll([
    VariableDef(name: 'scores', type: 'list', initial: '72, 95, 64, 88'),
    VariableDef(name: 'step', type: 'number', initial: '0'),
    VariableDef(name: 'total', type: 'number', initial: '0'),
    VariableDef(name: 'note', type: 'text', initial: ''),
  ]);

  Map<String, dynamic> radius(num r) => {'stRadTL': r, 'stRadTR': r, 'stRadBR': r, 'stRadBL': r};
  Map<String, dynamic> pad(num v) => {'stPadT': v, 'stPadR': v, 'stPadB': v, 'stPadL': v};
  Map<String, dynamic> card() => {
    'stBg': '#FFFFFF',
    ...radius(16),
    ...pad(12),
    'stBorderW': 1,
    'stBorderC': '#ECECF2',
  };

  final hello = _node('text', 'helloText', {
    'text': 'Salom, Dilnoza',
    'fontSize': 22,
    'weight': 'w700',
    'color': '#FFFFFF',
    'letterSpacing': 0.2,
  });
  final sub = _node('text', 'subText', {'text': 'Bugungi natijalar', 'color': '#E0E0FF', 'italic': true});
  final header = _node(
    'column',
    'header',
    {
      'crossAxis': 'start',
      'spacing': 4,
      'stBg': '#6E56F8',
      'stBg2': '#A78BFA',
      'stGrad': 'diagonal',
      ...radius(20),
      ...pad(20),
      'stShadow': 'md',
    },
    [hello, sub],
  );

  final maxText = _node('text', 'maxText', {'text': 'Eng yuqori: —', 'weight': 'w600'});
  final minText = _node('text', 'minText', {'text': 'Eng past: —', 'weight': 'w600'});
  final grid = _node('grid', 'stats', {'columns': 2, 'spacing': 10, 'sizing': 'aspect', 'aspect': 2.6}, [
    _node('align', 'maxBox', {'alignment': 'centerLeft', ...card()}, [maxText]),
    _node('align', 'minBox', {'alignment': 'centerLeft', ...card()}, [minText]),
  ]);

  final chips = _node('hscroll', 'chipsScroll', {'spacing': 8}, [
    _node('chip', 'allChip', {'label': 'Hammasi', 'value': true}),
    _node('chip', 'mathChip', {'label': 'Matematika'}),
    _node('chip', 'physicsChip', {'label': 'Fizika'}),
    _node('chip', 'englishChip', {'label': 'Ingliz tili'}),
  ]);
  final segment = _node('segmented', 'periodSegment', {'options': 'Kun, Hafta, Oy', 'value': 'Hafta'});
  final progress = _node('progress', 'goalProgress', {'style': 'linear', 'value': 20, ...radius(8)});
  final calcBtn = _node('button', 'calcButton', {
    'text': 'Hisoblash',
    'icon': 'bolt',
    'radius': 14,
    'height': 48,
    'stWMode': 'fill',
  });
  final noteBtn = _node('iconbutton', 'noteButton', {'icon': 'edit', 'style': 'tonal'});
  final likeBtn = _node('iconbutton', 'likeButton', {'icon': 'favorite_border', 'style': 'filled'});
  final tile = _node('listtile', 'reportTile', {
    'text': 'Hisobot',
    'subtitle': 'Sanani tanlang',
    'leading': 'dashboard',
    ...card(),
  });
  final dot = _node('container', 'onlineDot', {
    'width': 14,
    'height': 14,
    'color': '#22C55E',
    'shape': 'circle',
    'padding': 0,
  });
  final stack = _node('stack', 'avatarStack', {'alignment': 'bottomRight'}, [
    _node('avatar', 'userAvatar', {'text': 'DS', 'radius': 30}),
    dot,
  ]);
  final name = _node('text', 'nameText', {'text': 'Dilnoza S.', 'fontSize': 18, 'weight': 'w600', 'stWMode': 'fill'});
  final resultText = _node('text', 'resultText', {'text': 'Natija: —', 'maxLines': 2, 'lineHeight': 1.4});

  main.root.children.addAll([
    header,
    _node('row', 'profileRow', {'spacing': 12}, [stack, name, noteBtn, likeBtn]),
    grid,
    chips,
    segment,
    progress,
    tile,
    calcBtn,
    resultText,
  ]);

  Block v(String name) => _b('get_var', fields: {'var': name});
  Block log(Block value) => _b('print', inputs: {'value': value});
  Block flag(bool x) => _b('bool_lit', fields: {'value': '$x'});

  main.events[screenInitEvent] = [
    _b('set_title', fields: {'value': 'Profil · Dizayn'}),
    _b('set_enabled', fields: {'widget': likeBtn.id}, inputs: {'value': flag(false)}),
  ];

  main.events['${calcBtn.id}:pressed'] = [
    _b('set_var', fields: {'var': 'total', 'value': '0'}),
    _b(
      'for_range',
      fields: {'var': 'step', 'from': '1', 'to': '4'},
      stacks: {
        'do': [
          _b(
            'change_var',
            fields: {'var': 'total'},
            inputs: {
              'value': _b('list_get', fields: {'var': 'scores'}, inputs: {'index': v('step')}),
            },
          ),
        ],
      },
    ),
    _b(
      'set_text',
      fields: {'widget': maxText.id},
      inputs: {
        'value': _b(
          'join',
          fields: {'a': 'Eng yuqori: '},
          inputs: {
            'b': _b('list_minmax', fields: {'var': 'scores', 'fn': 'max'}),
          },
        ),
      },
    ),
    _b(
      'set_text',
      fields: {'widget': minText.id},
      inputs: {
        'value': _b(
          'join',
          fields: {'a': 'Eng past: '},
          inputs: {
            'b': _b('list_minmax', fields: {'var': 'scores', 'fn': 'min'}),
          },
        ),
      },
    ),
    _b(
      'set_value',
      fields: {'widget': progress.id},
      inputs: {
        'value': _b('math', fields: {'op': '/', 'b': '4'}, inputs: {'a': v('total')}),
      },
    ),
    _b(
      'set_text',
      fields: {'widget': resultText.id},
      inputs: {
        'value': _b(
          'join',
          fields: {'a': 'Natija: '},
          inputs: {
            'b': _b(
              'ternary',
              fields: {'a': 'A\'lo', 'b': 'Yaxshi'},
              inputs: {
                'cond': _b('compare', fields: {'op': '>=', 'b': '300'}, inputs: {'a': v('total')}),
              },
            ),
          },
        ),
      },
    ),
    _b('set_enabled', fields: {'widget': likeBtn.id}, inputs: {'value': flag(true)}),
    _b(
      'set_color',
      fields: {'widget': likeBtn.id},
      inputs: {
        'value': _b('color_rgb', fields: {'r': '239', 'g': '68', 'b': '68'}),
      },
    ),
    log(v('total')),
    log(_b('text_repeat', fields: {'a': 'ha', 'n': '2'})),
    log(_b('text_char_at', fields: {'a': 'Flutter', 'n': '2'})),
    log(_b('list_first_last', fields: {'var': 'scores', 'which': 'last'})),
    log(_b('math_func', fields: {'fn': 'sin', 'a': '90'})),
    log(_b('text_func', fields: {'fn': 'reverse', 'a': 'abc'})),
    _b('list_remove_value', fields: {'var': 'scores', 'value': '64'}),
    log(_b('list_is_empty', fields: {'var': 'scores'})),
    log(_b('list_length', fields: {'var': 'scores'})),
    log(_b('math_const', fields: {'c': 'pi'})),
    _b('hide_keyboard'),
  ];
  main.events['${noteBtn.id}:pressed'] = [
    _b('input_dialog', fields: {'var': 'note', 'title': 'Izoh', 'hint': 'Matn'}),
    _b('set_text', fields: {'widget': resultText.id}, inputs: {'value': v('note')}),
  ];
  main.events['${tile.id}:tap'] = [
    _b('date_picker', fields: {'var': 'note'}),
    _b('time_picker', fields: {'var': 'note'}),
    _b('set_text', fields: {'widget': resultText.id}, inputs: {'value': v('note')}),
  ];
  main.events['${segment.id}:changed'] = [
    _b(
      'snackbar',
      inputs: {
        'text': _b('get_value', fields: {'widget': segment.id}),
      },
    ),
  ];
  return p;
}

/// Namuna: do'kon — ro'yxat shabloni (kartochkalar), global savat va tafsilotlar ekrani.
Project sampleShopProject() {
  final p = Project.create("Do'kon", 'uz.flutsketch.shop');
  final main = p.screens.first;
  main.title = "Do'kon";
  final details = ScreenModel.create('details', 'Tafsilotlar');
  p.screens.add(details);
  p.globals.addAll([
    VariableDef(name: 'cartCount', type: 'number', initial: '0'),
    VariableDef(name: 'selected', type: 'text'),
  ]);
  main.variables.add(VariableDef(name: 'products', type: 'list'));

  final buy = _node('button', 'buyButton', {'text': 'Savatga'});
  final card = _node('card', 'productCard', {}, [
    _node('column', 'productColumn', {'padding': 12, 'spacing': 6}, [
      _node('text', 'productName', {'text': '{index}. {item.name}', 'bold': true}),
      _node('text', 'productPrice', {'text': "{item.price} so'm"}),
      buy,
    ]),
  ]);
  final list = _node('listview', 'productList', {'source': 'products', 'columns': 2, 'gap': 10}, [card]);
  main.root.children.addAll([
    _node('text', 'cartText', {'text': 'Savatda: {cartCount}', 'fontSize': 20}),
    list,
  ]);
  main.events[screenInitEvent] = [
    _b(
      'set_var',
      fields: {'var': 'products'},
      inputs: {
        'value': _b(
          'json_get',
          fields: {'json': '[{"name":"Olma","price":5000},{"name":"Nok","price":7000},{"name":"Uzum","price":12000}]', 'path': ''},
        ),
      },
    ),
  ];
  main.events['${buy.id}:pressed'] = [
    _b('change_var', fields: {'var': 'cartCount', 'value': '1'}),
  ];
  main.events['${list.id}:itemTap'] = [
    _b(
      'set_var',
      fields: {'var': 'selected'},
      inputs: {
        'value': _b(
          'json_get',
          fields: {'path': 'name'},
          inputs: {'json': _b('list_tapped', fields: {'widget': list.id, 'what': 'item'})},
        ),
      },
    ),
    _b('navigate', fields: {'screen': details.id}),
  ];
  details.root.children.add(_node('text', 'selectedText', {'text': 'Tanlangan: {selected}, savatda {cartCount} ta'}));
  return p;
}

/// Namuna: yangi widgetlar, animatsiya, shrift va ekran o'tishi.
Project sampleExtrasProject() {
  final p = Project.create('Extras', 'uz.flutsketch.extras')
    ..fontFamily = 'Poppins'
    ..radius = 16
    ..transition = 'fade';
  final main = p.screens.first;
  final second = ScreenModel.create('second', 'Ikkinchi');
  p.screens.add(second);
  main.variables.add(VariableDef(name: 'sales', type: 'list', initial: '5, 9, 3, 7'));
  final rating = _node('rating', 'starRating', {'value': 2});
  final pager = _node('pageview', 'promoPager', {'height': 120}, [
    _node('container', 'page1', {'color': '#FFCDD2'}),
    _node('container', 'page2', {'color': '#C8E6C9'}),
    _node('container', 'page3', {'color': '#BBDEFB'}),
  ]);
  final tabs = _node('tabs', 'mainTabs', {'options': 'Bir, Ikki'}, [
    _node('text', 'tabOne', {'text': 'Birinchi yorliq'}),
    _node('text', 'tabTwo', {'text': 'Ikkinchi yorliq'}),
  ]);
  final radio = _node('radio', 'payRadio', {'options': 'Naqd, Karta'});
  final go = _node('button', 'goButton', {'text': 'Keyingi', 'stAnim': 'slideUp', 'stAnimMs': 300});
  main.root.children.addAll([
    _node('text', 'title', {'text': 'Salom', 'stAnim': 'fade'}),
    tabs,
    pager,
    _node('expansion', 'faq', {'text': 'Savol'}, [_node('text', 'answer', {'text': 'Javob'})]),
    _node('badge', 'cartBadge', {'text': '3'}, [_node('icon', 'cartIcon', {'icon': 'shopping_cart'})]),
    _node('chart', 'salesChart', {'source': 'sales', 'kind': 'line'}),
    rating,
    radio,
    go,
  ]);
  main.events['${rating.id}:changed'] = [
    _b('set_value', fields: {'widget': pager.id}, inputs: {'value': _b('get_value', fields: {'widget': rating.id})}),
  ];
  main.events['${radio.id}:changed'] = [
    _b('set_value', fields: {'widget': tabs.id, 'value': 'Ikki'}),
  ];
  main.events['${go.id}:pressed'] = [_b('navigate', fields: {'screen': second.id})];
  return p;
}

/// Sample: a responsive dashboard — KPI cards in a Wrap reflow from one column
/// on a small phone to a row on tablets and desktops (try "Device preview").
Project sampleResponsiveProject() {
  final p = Project.create('Dashboard', 'uz.fluttersketch.dashboard')
    ..fontFamily = 'Inter'
    ..radius = 14;
  final s = p.screens.first;
  s.title = 'Dashboard';
  WidgetNode card(String name, String icon, String label, String value, String color) => _node('container', name, {
    'color': '',
    'padding': 16,
    'stBg': color,
    'stRadTL': 16,
    'stRadTR': 16,
    'stRadBR': 16,
    'stRadBL': 16,
    'stWMode': 'fixed',
    'stW': 160,
    'stShadow': 'sm',
  }, [
    _node('column', '${name}Col', {'crossAxis': 'start', 'spacing': 6}, [
      _node('icon', '${name}Icon', {'icon': icon, 'size': 26, 'color': '#FFFFFF'}),
      _node('text', '${name}Value', {'text': value, 'fontSize': 24, 'weight': 'w700', 'color': '#FFFFFF'}),
      _node('text', '${name}Label', {'text': label, 'fontSize': 13, 'color': '#E5E7EB'}),
    ]),
  ]);
  s.variables.add(VariableDef(name: 'weekly', type: 'list', initial: '12, 18, 9, 22, 17, 25, 30'));
  s.root.children.addAll([
    _node('text', 'hello', {'text': 'Good morning 👋', 'fontSize': 22, 'weight': 'w700', 'stAnim': 'fade'}),
    _node('text', 'hint', {'text': 'Cards wrap to fit any screen — open Device preview.', 'color': '#6B7280'}),
    _node('wrap', 'kpis', {'spacing': 12, 'runSpacing': 12}, [
      card('revenue', 'payments_rounded', 'Revenue', '\$8,240', '#1F6FEB'),
      card('orders', 'shopping_bag_rounded', 'Orders', '312', '#10B981'),
      card('users', 'group_rounded', 'New users', '1,204', '#F59E0B'),
      card('rating', 'star_rounded', 'Rating', '4.8', '#EF4444'),
    ]),
    _node('text', 'chartTitle', {'text': 'This week', 'fontSize': 16, 'weight': 'w600'}),
    _node('chart', 'weekChart', {'source': 'weekly', 'kind': 'bar'}),
  ]);
  return p;
}

/// Sample: login form with validation and a home screen.
Project sampleLoginProject() {
  final p = Project.create('Login', 'uz.fluttersketch.login')..radius = 12;
  final s = p.screens.first;
  s.title = 'Sign in';
  final home = ScreenModel.create('home', 'Home');
  p.screens.add(home);
  home.root.children.add(_node('text', 'welcome', {'text': 'Welcome! 🎉', 'fontSize': 26, 'weight': 'w700'}));
  final email = _node('textfield', 'emailInput', {'label': 'Email', 'keyboard': 'email', 'prefixIcon': 'mail_outline'});
  final pass = _node('textfield', 'passwordInput', {'label': 'Password', 'obscure': true, 'prefixIcon': 'lock_outline'});
  final btn = _node('button', 'signIn', {'text': 'Sign in', 'height': 48});
  s.root.children.addAll([
    _node('icon', 'logo', {'icon': 'lock_person_rounded', 'size': 64, 'color': '#1F6FEB'}),
    _node('text', 'heading', {'text': 'Welcome back', 'fontSize': 26, 'weight': 'w700', 'align': 'center'}),
    email,
    pass,
    btn,
  ]);
  s.events['${btn.id}:pressed'] = [
    _b('if_else', inputs: {
      'cond': _b('text_contains', inputs: {'a': _b('get_text', fields: {'widget': email.id})}, fields: {'b': '@'}),
    }, stacks: {
      'do': [_b('navigate', fields: {'screen': home.id})],
      'else': [_b('snackbar', fields: {'text': 'Please enter a valid email'})],
    }),
  ];
  return p;
}

/// Sample: live weather from a public API (HTTP + JSON).
Project sampleWeatherProject() {
  final p = Project.create('Weather', 'uz.fluttersketch.weather');
  final s = p.screens.first;
  s.title = 'Weather';
  s.variables.add(VariableDef(name: 'response', type: 'text'));
  final temp = _node('text', 'temperature', {'text': '…', 'fontSize': 56, 'weight': 'w700', 'align': 'center'});
  final wind = _node('text', 'wind', {'text': '', 'color': '#6B7280', 'align': 'center'});
  final refresh = _node('button', 'refresh', {'text': 'Refresh', 'icon': 'refresh'});
  s.root.children.addAll([
    _node('icon', 'sun', {'icon': 'wb_sunny_rounded', 'size': 72, 'color': '#F59E0B'}),
    _node('text', 'city', {'text': 'Tashkent', 'fontSize': 20, 'weight': 'w600', 'align': 'center'}),
    temp,
    wind,
    refresh,
  ]);
  final load = [
    _b('http_request', fields: {
      'method': 'GET',
      'url': 'https://api.open-meteo.com/v1/forecast?latitude=41.31&longitude=69.28&current_weather=true',
      'var': 'response',
    }),
    _b('set_text', fields: {'widget': temp.id}, inputs: {
      'value': _b('join', inputs: {
        'a': _b('json_get', inputs: {'json': _b('get_var', fields: {'var': 'response'})}, fields: {'path': 'current_weather.temperature'}),
      }, fields: {'b': ' °C'}),
    }),
    _b('set_text', fields: {'widget': wind.id}, inputs: {
      'value': _b('join', fields: {'a': 'Wind: '}, inputs: {
        'b': _b('json_get', inputs: {'json': _b('get_var', fields: {'var': 'response'})}, fields: {'path': 'current_weather.windspeed'}),
      }),
    }),
  ];
  s.events[screenInitEvent] = load;
  s.events['${refresh.id}:pressed'] = [for (final b in load) Block.fromJson(b.toJson())];
  return p;
}
