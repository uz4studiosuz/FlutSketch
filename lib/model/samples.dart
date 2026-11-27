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
