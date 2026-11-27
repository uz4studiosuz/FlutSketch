import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../model/block_catalog.dart';
import '../model/project.dart';
import '../model/widget_catalog.dart';
import '../storage/project_store.dart';

/// Palitradan sudralgan yangi widget.
class NewWidgetDrag {
  const NewWidgetDrag(this.type);
  final String type;
}

/// Mavjud widgetni ko'chirish.
class MoveNodeDrag {
  const MoveNodeDrag(this.nodeId);
  final String nodeId;
}

/// Sudralayotgan blok.
class BlockDrag {
  const BlockDrag(this.block, {required this.fromPalette});
  final Block block;
  final bool fromPalette;
}

enum EditorTab { design, logic, code }

class ConsoleLine {
  ConsoleLine(this.text, {this.error = false}) : time = DateTime.now();
  final String text;
  final bool error;
  final DateTime time;
}

class EditorController extends ChangeNotifier {
  EditorController(this.project, this.store) : screenId = project.screens.first.id;

  Project project;
  final ProjectStore store;
  String screenId;
  String? selectedNodeId;
  String eventKey = screenInitEvent;
  EditorTab tab = EditorTab.design;
  bool running = false;
  int runGeneration = 0;
  final console = ValueNotifier<List<ConsoleLine>>([]);

  final _undo = <String>[];
  final _redo = <String>[];
  Timer? _saveTimer;
  bool saving = false;

  ScreenModel get screen => project.screenById(screenId) ?? project.screens.first;
  WidgetNode? get selectedNode => selectedNodeId == null ? null : screen.findNode(selectedNodeId!);
  bool get canUndo => _undo.isNotEmpty;
  bool get canRedo => _redo.isNotEmpty;

  // ---------------------------------------------------------------- umumiy

  /// O'zgarish: undo uchun surat olinadi, saqlash rejalashtiriladi.
  /// [coalesce] kaliti bir xil ketma-ket o'zgarishlar (masalan har bir
  /// harf) bitta undo qadamiga birlashtiriladi.
  void mutate(VoidCallback fn, {String? coalesce}) {
    final now = DateTime.now();
    final merge =
        coalesce != null && coalesce == _lastCoalesce && now.difference(_lastAt) < const Duration(seconds: 2);
    if (!merge) {
      _undo.add(jsonEncode(project.toJson()));
      if (_undo.length > 100) _undo.removeAt(0);
    }
    _lastCoalesce = coalesce;
    _lastAt = now;
    _redo.clear();
    fn();
    _changed();
  }

  String? _lastCoalesce;
  DateTime _lastAt = DateTime(2000);

  /// Undo yozuvisiz yengil o'zgarish (masalan matn kiritish).
  void touch() => _changed();

  void _changed() {
    notifyListeners();
    _saveTimer?.cancel();
    _saveTimer = Timer(const Duration(milliseconds: 600), saveNow);
  }

  Future<void> saveNow() async {
    _saveTimer?.cancel();
    saving = true;
    await store.save(project);
    saving = false;
  }

  void undo() {
    if (_undo.isEmpty) return;
    _redo.add(jsonEncode(project.toJson()));
    _restore(_undo.removeLast());
  }

  void redo() {
    if (_redo.isEmpty) return;
    _undo.add(jsonEncode(project.toJson()));
    _restore(_redo.removeLast());
  }

  void _restore(String json) {
    project = Project.fromJson(jsonDecode(json) as Map<String, dynamic>);
    if (project.screenById(screenId) == null) screenId = project.screens.first.id;
    if (selectedNodeId != null && screen.findNode(selectedNodeId!) == null) {
      selectedNodeId = null;
    }
    _changed();
  }

  void setTab(EditorTab t) {
    tab = t;
    notifyListeners();
  }

  void select(String? id) {
    selectedNodeId = id;
    notifyListeners();
  }

  void setRunning(bool v) {
    running = v;
    if (v) restartRun();
    notifyListeners();
  }

  void restartRun() {
    runGeneration++;
    console.value = [];
    notifyListeners();
  }

  void log(String text, {bool error = false}) {
    final l = [...console.value, ConsoleLine(text, error: error)];
    console.value = l.length > 300 ? l.sublist(l.length - 300) : l;
  }

  // ---------------------------------------------------------------- ekranlar

  void openScreen(String id) {
    screenId = id;
    selectedNodeId = null;
    eventKey = screenInitEvent;
    notifyListeners();
  }

  void addScreen(String name, String title) {
    mutate(() {
      final s = ScreenModel.create(name, title);
      project.screens.add(s);
      screenId = s.id;
      selectedNodeId = null;
      eventKey = screenInitEvent;
    });
  }

  void deleteScreen(String id) {
    if (project.screens.length <= 1) return;
    mutate(() {
      project.screens.removeWhere((s) => s.id == id);
      for (final s in project.screens) {
        for (final stack in s.events.values) {
          for (final b in stack.expand((e) => e.walk())) {
            if (b.type == 'navigate' && b.fields['screen'] == id) {
              b.fields.remove('screen');
            }
          }
        }
      }
      screenId = project.screens.first.id;
      selectedNodeId = null;
    });
  }

  // ---------------------------------------------------------------- nomlar

  /// Ekranda band bo'lgan barcha nomlar (widget + o'zgaruvchi).
  Set<String> usedNames(ScreenModel s) => {
    ...s.root.walk().map((n) => n.name),
    ...s.variables.map((v) => v.name),
  };

  String uniqueName(String prefix) {
    final used = usedNames(screen);
    var i = 1;
    while (used.contains('$prefix$i')) {
      i++;
    }
    return '$prefix$i';
  }

  // ---------------------------------------------------------------- widgetlar

  WidgetNode createNode(String type) {
    final spec = specOf(type);
    return WidgetNode(id: newId(), type: type, name: uniqueName(spec.namePrefix), props: spec.defaults());
  }

  bool _hasRoom(WidgetNode n) {
    final s = specOf(n.type);
    return s.maxChildren == -1 || n.children.length < s.maxChildren;
  }

  bool _isInside(WidgetNode ancestor, String id) => ancestor.walk().any((n) => n.id == id);

  /// Drag tushirilganda: konteyner bo'lsa ichiga, aks holda undan keyin.
  bool canDrop(String targetId, Object payload) {
    final target = screen.findNode(targetId);
    if (target == null) return false;
    if (payload is MoveNodeDrag) {
      final moving = screen.findNode(payload.nodeId);
      if (moving == null || moving.name == 'root') return false;
      if (moving.id == targetId) return false;
      if (_isInside(moving, targetId)) return false;
    }
    if (specOf(target.type).isContainer && _hasRoom(target)) return true;
    final parent = screen.parentOf(targetId);
    if (parent == null) return false;
    if (payload is MoveNodeDrag && screen.parentOf(payload.nodeId)?.id == parent.id) {
      return true;
    }
    return _hasRoom(parent);
  }

  void drop(String targetId, Object payload) {
    if (!canDrop(targetId, payload)) return;
    mutate(() {
      final target = screen.findNode(targetId)!;
      late WidgetNode node;
      if (payload is NewWidgetDrag) {
        node = createNode(payload.type);
      } else if (payload is MoveNodeDrag) {
        node = screen.findNode(payload.nodeId)!;
      } else {
        return;
      }

      WidgetNode parent;
      int index;
      if (specOf(target.type).isContainer && (_hasRoom(target) || node.id == target.id)) {
        parent = target;
        index = target.children.length;
      } else {
        parent = screen.parentOf(targetId)!;
        index = parent.children.indexOf(target) + 1;
      }

      if (payload is MoveNodeDrag) {
        final oldParent = screen.parentOf(node.id)!;
        final oldIndex = oldParent.children.indexOf(node);
        oldParent.children.removeAt(oldIndex);
        if (oldParent.id == parent.id && oldIndex < index) index--;
      }
      parent.children.insert(index.clamp(0, parent.children.length), node);
      selectedNodeId = node.id;
    });
  }

  /// Palitradan bosib qo'shish: tanlangan konteyner ichiga yoki root ga.
  void addToSelection(String type) {
    final sel = selectedNode;
    final targetId = sel?.id ?? screen.root.id;
    if (canDrop(targetId, NewWidgetDrag(type))) {
      drop(targetId, NewWidgetDrag(type));
    } else if (_hasRoom(screen.root)) {
      drop(screen.root.id, NewWidgetDrag(type));
    }
  }

  void deleteNode(String id) {
    final parent = screen.parentOf(id);
    if (parent == null) return;
    mutate(() {
      final node = screen.findNode(id)!;
      final ids = node.walk().map((e) => e.id).toSet();
      parent.children.removeWhere((c) => c.id == id);
      screen.events.removeWhere((k, _) => ids.contains(k.split(':').first));
      if (ids.contains(selectedNodeId)) selectedNodeId = parent.id;
    });
  }

  void duplicateNode(String id) {
    final parent = screen.parentOf(id);
    if (parent == null || !_hasRoom(parent)) return;
    mutate(() {
      final node = screen.findNode(id)!;
      final copy = WidgetNode.fromJson(node.toJson());
      for (final n in copy.walk()) {
        n.id = newId();
        n.name = uniqueName(specOf(n.type).namePrefix);
      }
      parent.children.insert(parent.children.indexOf(node) + 1, copy);
      selectedNodeId = copy.id;
    });
  }

  void moveNode(String id, int delta) {
    final parent = screen.parentOf(id);
    if (parent == null) return;
    final i = parent.children.indexWhere((c) => c.id == id);
    final j = i + delta;
    if (j < 0 || j >= parent.children.length) return;
    mutate(() {
      final n = parent.children.removeAt(i);
      parent.children.insert(j, n);
    });
  }

  /// Widgetni o'rab olish (masalan Container ichiga).
  void wrapNode(String id, String wrapperType) {
    final parent = screen.parentOf(id);
    if (parent == null) return;
    mutate(() {
      final node = screen.findNode(id)!;
      final w = createNode(wrapperType);
      final i = parent.children.indexOf(node);
      parent.children[i] = w;
      w.children.add(node);
      selectedNodeId = w.id;
    });
  }

  void setProp(WidgetNode n, String key, dynamic value) {
    mutate(() {
      if (value == null || (value is String && value.isEmpty && key != 'text')) {
        n.props.remove(key);
      } else {
        n.props[key] = value;
      }
    }, coalesce: '${n.id}.$key');
  }

  String? renameNode(WidgetNode n, String name) {
    if (name == n.name) return null;
    final err = validateIdentifier(name);
    if (err != null) return err;
    if (usedNames(screen).contains(name)) return 'Bu nom band';
    mutate(() => n.name = name);
    return null;
  }

  // ---------------------------------------------------------------- o'zgaruvchilar

  String? addVariable(String name, String type, String initial) {
    final err = validateIdentifier(name);
    if (err != null) return err;
    if (usedNames(screen).contains(name)) return 'Bu nom band';
    mutate(() => screen.variables.add(VariableDef(name: name, type: type, initial: initial)));
    return null;
  }

  void deleteVariable(String name) {
    mutate(() {
      screen.variables.removeWhere((v) => v.name == name);
      for (final stack in screen.events.values) {
        for (final b in stack.expand((e) => e.walk())) {
          if (b.fields['var'] == name) b.fields.remove('var');
        }
      }
    });
  }

  // ---------------------------------------------------------------- bloklar

  void openEvent(String key) {
    eventKey = key;
    tab = EditorTab.logic;
    notifyListeners();
  }

  List<Block> stackFor(String key) => screen.events.putIfAbsent(key, () => []);

  /// Blokni topib, joyidan uzib oladi (statement yoki uyadagi qiymat).
  bool _detach(Block block) {
    bool inStack(List<Block> s) {
      if (s.remove(block)) return true;
      for (final b in s) {
        if (_detachFrom(b, block)) return true;
      }
      return false;
    }

    for (final s in screen.events.values) {
      if (inStack(s)) return true;
    }
    return false;
  }

  bool _detachFrom(Block parent, Block target) {
    for (final e in parent.inputs.entries.toList()) {
      if (identical(e.value, target)) {
        parent.inputs.remove(e.key);
        return true;
      }
      if (_detachFrom(e.value, target)) return true;
    }
    for (final s in parent.stacks.values) {
      if (s.remove(target)) return true;
      for (final b in s) {
        if (_detachFrom(b, target)) return true;
      }
    }
    return false;
  }

  bool _containsList(Block b, List<Block> list) {
    for (final s in b.stacks.values) {
      if (identical(s, list)) return true;
      for (final c in s) {
        if (_containsList(c, list)) return true;
      }
    }
    return false;
  }

  bool canInsertInto(BlockDrag d, List<Block> list) {
    final spec = blockSpecOf(d.block.type);
    if (spec == null || !spec.isStatement) return false;
    return !_containsList(d.block, list);
  }

  void insertBlock(BlockDrag d, List<Block> list, int index) {
    if (!canInsertInto(d, list)) return;
    mutate(() {
      if (!d.fromPalette) {
        final old = list.indexWhere((b) => identical(b, d.block));
        if (old >= 0 && old < index) index--;
        _detach(d.block);
      }
      list.insert(index.clamp(0, list.length), d.block);
    });
  }

  bool canPutInput(BlockDrag d, Block parent) {
    final spec = blockSpecOf(d.block.type);
    if (spec == null || spec.isStatement) return false;
    if (identical(d.block, parent)) return false;
    return !d.block.walk().any((b) => identical(b, parent));
  }

  void putInput(BlockDrag d, Block parent, String input) {
    if (!canPutInput(d, parent)) return;
    mutate(() {
      if (!d.fromPalette) _detach(d.block);
      parent.inputs[input] = d.block;
    });
  }

  void deleteBlock(Block b) => mutate(() => _detach(b));

  void duplicateBlock(Block b) {
    mutate(() {
      final copy = b.clone();
      for (final s in screen.events.values) {
        if (_insertAfter(s, b, copy)) return;
      }
    });
  }

  bool _insertAfter(List<Block> s, Block target, Block copy) {
    final i = s.indexWhere((e) => identical(e, target));
    if (i >= 0) {
      s.insert(i + 1, copy);
      return true;
    }
    for (final b in s) {
      for (final sub in b.stacks.values) {
        if (_insertAfter(sub, target, copy)) return true;
      }
    }
    return false;
  }

  void setField(Block b, String key, dynamic v) => mutate(() => b.fields[key] = v);

  /// Matn kiritishda har harf uchun undo yozilmaydi.
  void setLiteral(Block b, String key, String v) {
    b.fields[key] = v;
    touch();
  }

  // ---------------------------------------------------------------- loyiha

  void updateProject(VoidCallback fn) => mutate(fn);

  @override
  void dispose() {
    _saveTimer?.cancel();
    saveNow();
    console.dispose();
    super.dispose();
  }
}
