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
    _node('text', 'aboutTitle', {'text': 'FlutSketch', 'fontSize': 28, 'bold': true}),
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
  final title = _node('text', 'titleText', {'text': 'FlutSketch', 'fontSize': 22, 'bold': true});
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
