// Sof Dart: widget daraxti qoidalari. Next.js studiyasidagi
// `studio/src/lib/tree.ts` bilan bir xil bo'lishi kerak.
import 'project.dart';
import 'widget_catalog.dart';

/// Expanded faqat cheklangan Flex ichida ishlaydi. Renderer ham, kod
/// generatori ham shu qoidadan foydalanadi.
bool expandedAllowed(ScreenModel s, WidgetNode? parent) {
  if (parent == null) return false;
  if (parent.type == 'row') return true;
  if (parent.type == 'column') return !s.scrollable;
  return false;
}

/// Tugun `IntrinsicHeight` ichidami (cho'zilgan Row). U yerda LayoutBuilder
/// ishlatib bo'lmaydi — "kenglikni to'ldirish" o'chiriladi.
bool underIntrinsic(ScreenModel s, WidgetNode n) {
  for (var p = s.parentOf(n.id); p != null; p = s.parentOf(p.id)) {
    if (p.type == 'row' && p.props['crossAxis'] == 'stretch') return true;
    if (p.type == 'grid' && gridSizing(p.props) == 'auto') return true;
  }
  return false;
}

/// Row ichidagi matn yoki ustun Flexible bilan o'raladi — uzun matn ko'chadi,
/// chegaradan chiqmaydi (kenglik "to'ldirish" bo'lsa Expanded ishlatiladi).
bool flexibleInRow(WidgetNode n, WidgetNode? parent) =>
    parent?.type == 'row' && (n.type == 'text' || n.type == 'column') && n.props['stWMode'] != 'fill';

bool hasRoom(WidgetNode n) {
  final s = specOf(n.type);
  return s.maxChildren == -1 || n.children.length < s.maxChildren;
}

/// Tashlash joyi: [target] ning oldi, keyini yoki ichi.
enum DropPos { before, after, inside }

DropPos? dropPosFromName(String? s) => switch (s) {
  'before' => DropPos.before,
  'after' => DropPos.after,
  'inside' => DropPos.inside,
  _ => null,
};

/// [newType] — palitradan yangi widget, [moveId] — mavjud widgetni ko'chirish.
bool canDrop(
  ScreenModel s,
  String targetId, {
  String? newType,
  String? moveId,
  DropPos pos = DropPos.inside,
}) {
  final target = s.findNode(targetId);
  if (target == null) return false;
  if (moveId != null) {
    final moving = s.findNode(moveId);
    if (moving == null || moving.id == s.root.id || moving.id == targetId) return false;
    if (moving.walk().any((n) => n.id == targetId)) return false;
  }
  if (pos == DropPos.inside) {
    return specOf(target.type).isContainer && hasRoom(target);
  }
  final parent = s.parentOf(targetId);
  if (parent == null) return false;
  if (moveId != null && s.parentOf(moveId)?.id == parent.id) return true;
  return hasRoom(parent);
}
