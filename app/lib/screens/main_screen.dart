// FlutSketch tomonidan generatsiya qilingan.
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../fs_runtime.dart';
import 'second_screen.dart';

class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  List<dynamic> letters = <dynamic>['alfa', 'beta', 'gamma'];
  String letter = '';
  num ticks = 0;
  List<dynamic> nums = <dynamic>[5, 2, 9];
  bool flag = false;
  final List<Timer> _timers = [];
  Color? _avatar1Color;
  Color? _titleTextColor;
  String? _clockTextText;
  String? cityDropdown;
  String? _cityTextText;
  double sizeSlider = 20;
  String? _sizeTextText;
  bool flutterChip = false;
  bool dartChip = true;
  int _letterListIndex = 0;
  Object? _letterListItem;
  String? _sumTextText;
  String? _photoText;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _onInit());
  }

  @override
  void dispose() {
    for (final t in _timers) {
      t.cancel();
    }
    super.dispose();
  }

  Future<void> _onInit() async {
    try {
      _clockTextText = ['Soat: ', (fsNow('time') as String)].join();
      for (final fsE1 in List<dynamic>.of(letters)) {
        letter = fsStr(fsE1);
        debugPrint(fsTextFunc('upper', letter));
      }
      _timers.add(Timer(Duration(milliseconds: 300.toInt().clamp(1, 86400000)), () async {
        if (!mounted) return;
        debugPrint(['Tayyor: ', (fsNow('date') as String)].join());
        if (mounted) setState(() {});
      }));
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onCityDropdownChanged() async {
    try {
      _cityTextText = ['Shahar: ', (cityDropdown ?? '')].join();
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onContainer1Tap() async {
    try {
      final confirmTitle1 = 'Tasdiqlang';
      final confirmText1 = 'Ishonchingiz komilmi?';
      if (mounted) setState(() {});
      final confirmed1 = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(confirmTitle1),
          content: Text(confirmText1),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Yo\'q')),
            FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Ha')),
          ],
        ),
      );
      if (!mounted) return;
      if (confirmed1 == true) {
        Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const SecondScreen()));
      } else {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text('No')));
      }
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onSizeSliderChanged() async {
    try {
      _sizeTextText = ['Qiymat: ', fsToFixed(sizeSlider, 0)].join();
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onFlutterChipChanged() async {
    try {
      if (flutterChip) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text('Flutter tanlandi')));
      }
    } finally {
      if (mounted) setState(() {});
    }
  }

  void _setFlutterChip(bool v) {
    setState(() => flutterChip = v);
    _onFlutterChipChanged();
  }

  void _setDartChip(bool v) {
    setState(() => dartChip = v);
  }

  Future<void> _onColorButtonPressed() async {
    try {
      _avatar1Color = fsColor('#E53935');
      _titleTextColor = fsColor('#6E56F8');
      sizeSlider = 30.toDouble();
      final dropdownValue2 = 'Buxoro';
      cityDropdown = const <String>['Toshkent', 'Samarqand', 'Buxoro'].contains(dropdownValue2) ? dropdownValue2 : null;
      flutterChip = true;
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onCopyButtonPressed() async {
    try {
      await Clipboard.setData(ClipboardData(text: letters.map(fsStr).join(', ')));
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text('Nusxalandi')));
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onLetterListItemTap() async {
    try {
      if (fsStr(_letterListItem).contains('a')) {
        fsListSet(letters, _letterListIndex, fsStr(_letterListItem).replaceAll('a', 'A'));
      }
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onTimerButtonPressed() async {
    try {
      ticks = 0;
      _timers.add(Timer.periodic(Duration(milliseconds: 200.toInt().clamp(1, 86400000)), (_) async {
        if (!mounted) return;
        ticks += 1;
        if (ticks >= 3) {
          for (final t in _timers) {
            t.cancel();
          }
          _timers.clear();
          HapticFeedback.mediumImpact();
        }
        if (mounted) setState(() {});
      }));
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onSortButtonPressed() async {
    try {
      fsListSort(nums, true);
      fsListInsert(nums, 1, 1);
      fsListReverse(nums);
      flag = !flag;
      _sumTextText = ['Ro\'yxat: ', [nums.map(fsStr).join(', '), [' | yig\'indi: ', fsStr(fsListSum(nums))].join()].join()].join();
      debugPrint(fsStr(fsListIndexOf(nums, 9)));
      debugPrint(fsStr(fsPow(2, 10)));
      debugPrint(fsStr(fsMinMax('max', 3, 7)));
      debugPrint(fsStr(fsCheck(4, 'even')));
      debugPrint(fsStr(fsIndexOf('Salom', 'lo')));
      debugPrint(fsSubstring('Flutter', 1, 3));
      debugPrint(fsStr('Flutter'.endsWith('ter')));
      debugPrint(fsStr(''.isEmpty));
      debugPrint(fsStr(fsListRandom(nums)));
      nums.shuffle();
    } finally {
      if (mounted) setState(() {});
    }
  }

  Future<void> _onConfirmButtonPressed() async {
    try {
      final confirmTitle3 = 'Rasm';
      final confirmText3 = 'Rasm almashtirilsinmi?';
      if (mounted) setState(() {});
      final confirmed3 = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(confirmTitle3),
          content: Text(confirmText3),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Yo\'q')),
            FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Ha')),
          ],
        ),
      );
      if (!mounted) return;
      if (confirmed3 == true) {
        _photoText = 'https://picsum.photos/seed/b/400/200';
      } else {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text('Bekor qilindi')));
        final url4 = Uri.tryParse('https://flutter.dev'.trim());
        if (url4 != null) await launchUrl(url4, mode: LaunchMode.externalApplication);
        if (!mounted) return;
      }
    } finally {
      if (mounted) setState(() {});
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Widgetlar ko\'rgazmasi')),
      body: SafeArea(
        child: SingleChildScrollView(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                Row(
                  spacing: 12,
                  children: [
                    Align(
                      alignment: Alignment.centerLeft,
                      widthFactor: 1,
                      child: CircleAvatar(
                        radius: 28,
                        backgroundColor: (_avatar1Color ?? Color(0xFF6E56F8)),
                        child: Text('FS'),
                      ),
                    ),
                    Text(
                      'FlutSketch',
                      style: TextStyle(fontSize: 22, color: _titleTextColor, fontWeight: FontWeight.w700),
                    ),
                  ],
                ),
                Center(
                  child: Text(
                    _clockTextText ?? 'Soat: —',
                    style: const TextStyle(fontSize: 16),
                  ),
                ),
                DropdownButton<String>(
                  isExpanded: true,
                  value: const <String>['Toshkent', 'Samarqand', 'Buxoro'].contains(cityDropdown) ? cityDropdown : null,
                  hint: Text('Shaharni tanlang'),
                  items: [for (final o in const <String>['Toshkent', 'Samarqand', 'Buxoro']) DropdownMenuItem(value: o, child: Text(o))],
                  onChanged: (v) {
                    setState(() => cityDropdown = v);
                    _onCityDropdownChanged();
                  },
                ),
                GestureDetector(
                  onTap: _onContainer1Tap,
                  child: Container(
                    decoration: const BoxDecoration(color: Color(0xFF03A9F4), borderRadius: BorderRadius.all(Radius.circular(8))),
                    clipBehavior: Clip.antiAlias,
                    child: Container(
                      padding: const EdgeInsets.all(12),
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(color: Color(0xFF03A9F4), borderRadius: BorderRadius.all(Radius.circular(12))),
                      child: Text(
                        'Matn',
                        style: const TextStyle(fontSize: 16, color: Color(0xFFFFFFFF)),
                      ),
                    ),
                  ),
                ),
                Text(
                  _cityTextText ?? 'Shahar: —',
                  style: const TextStyle(fontSize: 16),
                ),
                Slider(
                  value: sizeSlider.clamp(10, 40).toDouble(),
                  min: 10,
                  max: 40,
                  divisions: 30,
                  label: fsStr(sizeSlider.clamp(10, 40).toDouble().roundToDouble() == sizeSlider.clamp(10, 40).toDouble() ? sizeSlider.clamp(10, 40).toDouble().toInt() : sizeSlider.clamp(10, 40).toDouble().toStringAsFixed(1)),
                  onChanged: (v) {
                    setState(() => sizeSlider = v);
                    _onSizeSliderChanged();
                  },
                ),
                Text(
                  _sizeTextText ?? 'Qiymat: 20',
                  style: const TextStyle(fontSize: 16),
                ),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    Align(
                      alignment: Alignment.centerLeft,
                      widthFactor: 1,
                      child: FilterChip(label: Text('Flutter'), selected: flutterChip, onSelected: _setFlutterChip),
                    ),
                    Align(
                      alignment: Alignment.centerLeft,
                      widthFactor: 1,
                      child: FilterChip(label: Text('Dart'), selected: dartChip, onSelected: _setDartChip),
                    ),
                  ],
                ),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    FilledButton(
                      onPressed: _onColorButtonPressed,
                      child: Text('Ranglarni o\'zgartirish'),
                    ),
                    OutlinedButton(
                      onPressed: _onCopyButtonPressed,
                      child: Text('Ro\'yxatni nusxalash'),
                    ),
                  ],
                ),
                ListView.separated(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: letters.length,
                  separatorBuilder: (context, index) => const Divider(height: 1),
                  itemBuilder: (context, index) => ListTile(
                      title: Text(fsStr(letters[index])),
                      onTap: () {
                        _letterListIndex = index + 1;
                        _letterListItem = letters[index];
                        _onLetterListItemTap();
                      },
                    ),
                ),
                const Divider(thickness: 1),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton(
                      onPressed: _onTimerButtonPressed,
                      child: Text('Taymer'),
                    ),
                    OutlinedButton(
                      onPressed: _onSortButtonPressed,
                      child: Text('Ro\'yxat amallari'),
                    ),
                    OutlinedButton(
                      onPressed: _onConfirmButtonPressed,
                      child: Text('Rasmni almashtirish'),
                    ),
                  ],
                ),
                Text(
                  'Taymer: ${fsStr(ticks)}',
                  style: const TextStyle(fontSize: 16),
                ),
                Text(
                  _sumTextText ?? 'Ro\'yxat: —',
                  style: const TextStyle(fontSize: 16),
                ),
                ClipRRect(
                  borderRadius: BorderRadius.circular(35),
                  child: Image.network(
                    _photoText ?? 'https://picsum.photos/seed/a/400/200',
                    height: 120,
                    fit: BoxFit.cover,
                    errorBuilder: (context, error, stackTrace) => Container(height: 120, color: Colors.grey.withValues(alpha: 0.2), alignment: Alignment.center, child: const Icon(Icons.broken_image_outlined, color: Colors.grey)),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
