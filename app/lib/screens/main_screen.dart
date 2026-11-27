// FlutSketch tomonidan generatsiya qilingan.
import 'package:flutter/material.dart';

import '../fs_runtime.dart';
import '../fs_store.dart';

class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  List<dynamic> tasks = <dynamic>[];
  num count = 0;
  final TextEditingController taskInput = TextEditingController(text: '');
  int _taskListIndex = 0;
  Object? _taskListItem;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _onInit());
  }

  @override
  void dispose() {
    taskInput.dispose();
    super.dispose();
  }

  Future<void> _onInit() async {
    try {
      tasks = fsSplit(FsStore.get('tasks'), '\n');
      count = tasks.length;
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onAddButtonPressed() async {
    try {
      if (fsTextFunc('trim', taskInput.text) == '') {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text('Vazifa matnini kiriting')));
      } else {
        tasks.add(fsTextFunc('trim', taskInput.text));
        taskInput.text = '';
        FsStore.set('tasks', tasks.map(fsStr).join('\n'));
        count = tasks.length;
      }
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onTaskListItemTap() async {
    try {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(['Bajarildi: ', fsStr(_taskListItem)].join())));
      fsListRemoveAt(tasks, _taskListIndex);
      FsStore.set('tasks', tasks.map(fsStr).join('\n'));
      count = tasks.length;
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onClearButtonPressed() async {
    try {
      tasks.clear();
      FsStore.remove('tasks');
      count = 0;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text('Ro\'yxat tozalandi')));
    } finally {
      if (mounted) setState(() {});
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Vazifalarim')),
      body: SafeArea(
        child: SingleChildScrollView(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                Row(
                  spacing: 8,
                  children: [
                    Expanded(
                      child: TextField(
                        controller: taskInput,
                        decoration: const InputDecoration(labelText: 'Yangi vazifa', hintText: 'Masalan: kitob o\'qish', border: OutlineInputBorder()),
                      ),
                    ),
                    FilledButton(
                      onPressed: _onAddButtonPressed,
                      child: Text('Qo\'shish'),
                    ),
                  ],
                ),
                Text(
                  'Jami: ${fsStr(count)} ta vazifa',
                  style: const TextStyle(fontSize: 14, color: Color(0xFF74747F)),
                ),
                Card(
                  elevation: 0,
                  color: const Color(0xFFF5F5F7),
                  child: Padding(
                    padding: const EdgeInsets.all(0),
                    child: ListView.separated(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: tasks.length,
                      separatorBuilder: (context, index) => const Divider(height: 1),
                      itemBuilder: (context, index) => ListTile(
                          leading: const Icon(Icons.check),
                          title: Text(fsStr(tasks[index])),
                          onTap: () {
                            _taskListIndex = index + 1;
                            _taskListItem = tasks[index];
                            _onTaskListItemTap();
                          },
                        ),
                    ),
                  ),
                ),
                Text(
                  'Bajarilgan vazifa ustiga bosing — ro\'yxatdan o\'chadi.',
                  style: const TextStyle(fontSize: 12),
                ),
                const SizedBox(height: 16),
                TextButton(
                  onPressed: _onClearButtonPressed,
                  style: TextButton.styleFrom(foregroundColor: Color(0xFFE53935)),
                  child: Text('Hammasini tozalash'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
