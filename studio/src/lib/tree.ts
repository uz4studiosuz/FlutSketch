// Widget daraxti amallari. Qoidalar Dart dagi `lib/model/tree_ops.dart` bilan bir xil.
import { specOf, widgetDefaults } from "./catalog";
import { findNode, newId, parentOf, walk, type Project, type ScreenModel, type WidgetNode } from "./model";

export type DropPayload = { newType: string } | { moveId: string } | { node: WidgetNode };

export function hasRoom(n: WidgetNode): boolean {
  const s = specOf(n.type);
  return s.maxChildren === -1 || n.children.length < s.maxChildren;
}

export function usedNames(s: ScreenModel, p?: Project | null): Set<string> {
  return new Set([...[...walk(s.root)].map((n) => n.name), ...s.variables.map((v) => v.name), ...(p?.globals ?? []).map((v) => v.name)]);
}

export function uniqueName(s: ScreenModel, prefix: string): string {
  const used = usedNames(s);
  let i = 1;
  while (used.has(`${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

export function createNode(s: ScreenModel, type: string): WidgetNode {
  const node: WidgetNode = { id: newId(), type, name: uniqueName(s, specOf(type).namePrefix), props: widgetDefaults(type), children: [] };
  if (type === "tabs" || type === "pageview") {
    const count =
      type === "tabs"
        ? Math.max(
            2,
            String(node.props.options ?? "Tab 1, Tab 2")
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean).length,
          )
        : 2;
    for (let i = 0; i < count; i++) {
      node.children.push({
        id: newId(),
        type: "column",
        name: `${node.name}Page${i + 1}`,
        props: widgetDefaults("column"),
        children: [],
      });
    }
  }
  return node;
}

/** Ensures a TabBar / PageView / Stepper has a Column container for its currently active tab/page/step and returns it. */
export function activePageContainer(s: ScreenModel, target: WidgetNode): WidgetNode {
  const key = target.type === "tabs" ? "designTab" : target.type === "stepper" ? "designStep" : "designPage";
  const idx = Math.max(0, Number(target.props[key] ?? 0));
  while (target.children.length <= idx) {
    const page: WidgetNode = {
      id: newId(),
      type: "column",
      name: uniqueName(s, `${target.name}${target.type === "stepper" ? "Step" : "Page"}`),
      props: widgetDefaults("column"),
      children: [],
    };
    target.children.push(page);
  }
  return target.children[idx];
}

/** Tashlash joyi: nishonning oldi, keyini yoki ichi. */
export type DropPos = "before" | "after" | "inside";

export function canDrop(s: ScreenModel, targetId: string, payload: DropPayload, pos: DropPos = "inside"): boolean {
  const target = findNode(s, targetId);
  if (!target) return false;
  const moveId = "moveId" in payload ? payload.moveId : null;
  if (moveId) {
    const moving = findNode(s, moveId);
    if (!moving || moving.id === s.root.id || moving.id === targetId) return false;
    if ([...walk(moving)].some((n) => n.id === targetId)) return false;
  }
  if (pos === "inside") return specOf(target.type).maxChildren !== 0 && hasRoom(target);
  const parent = parentOf(s, targetId);
  if (!parent) return false;
  if (moveId && parentOf(s, moveId)?.id === parent.id) return true;
  return hasRoom(parent);
}

/** Tashlash. Yangi/ko'chirilgan tugun id sini qaytaradi. */
export function drop(s: ScreenModel, targetId: string, payload: DropPayload, pos: DropPos = "inside"): string | null {
  if (!canDrop(s, targetId, payload, pos)) return null;
  const target = findNode(s, targetId)!;
  const node = "newType" in payload ? createNode(s, payload.newType) : "node" in payload ? payload.node : findNode(s, payload.moveId)!;

  let parent: WidgetNode;
  let index: number;
  if (pos === "inside") {
    if (target.type === "tabs" || target.type === "pageview" || target.type === "stepper") {
      parent = activePageContainer(s, target);
      index = parent.children.length;
    } else {
      parent = target;
      index = target.children.length;
    }
  } else {
    parent = parentOf(s, targetId)!;
    index = parent.children.indexOf(target) + (pos === "after" ? 1 : 0);
  }
  if ("moveId" in payload) {
    const oldParent = parentOf(s, node.id)!;
    const oldIndex = oldParent.children.indexOf(node);
    oldParent.children.splice(oldIndex, 1);
    if (oldParent.id === parent.id && oldIndex < index) index--;
  }
  parent.children.splice(Math.max(0, Math.min(index, parent.children.length)), 0, node);
  return node.id;
}

/** Komponent nusxasi: yangi id lar, ekranda band bo'lmagan nomlar (mavjud nom bo'sh bo'lsa saqlanadi). */
export function instantiate(s: ScreenModel, tpl: WidgetNode): WidgetNode {
  const copy = structuredClone(tpl);
  const used = usedNames(s);
  for (const n of walk(copy)) {
    n.id = newId();
    let name = n.name;
    if (!name || used.has(name)) {
      const prefix = name.replace(/\d+$/, "") || specOf(n.type).namePrefix;
      let i = 1;
      while (used.has(`${prefix}${i}`)) i++;
      name = `${prefix}${i}`;
    }
    used.add(name);
    n.name = name;
  }
  return copy;
}

/** Palitradan bosib qo'shish: tanlangan konteyner ichiga, bo'lmasa undan keyin, bo'lmasa ekranga. */
export function addSmart(s: ScreenModel, selectedId: string | null, type: string | WidgetNode): string | null {
  const p: DropPayload = typeof type === "string" ? { newType: type } : { node: type };
  if (selectedId) {
    const r = drop(s, selectedId, p, "inside") ?? drop(s, selectedId, p, "after");
    if (r) return r;
  }
  return drop(s, s.root.id, p, "inside");
}
export function deleteNode(s: ScreenModel, id: string): string | null {
  const parent = parentOf(s, id);
  if (!parent) return null;
  const node = findNode(s, id)!;
  const ids = new Set([...walk(node)].map((n) => n.id));
  parent.children = parent.children.filter((c) => c.id !== id);
  for (const k of Object.keys(s.events)) if (ids.has(k.split(":")[0])) delete s.events[k];
  return parent.id;
}

export function duplicateNode(s: ScreenModel, id: string): string | null {
  const parent = parentOf(s, id);
  if (!parent || !hasRoom(parent)) return null;
  const node = findNode(s, id)!;
  const copy = structuredClone(node);
  for (const n of walk(copy)) n.name = "";
  // Avval daraxtga qo'shamiz, shunda har bir yangi nom oldingilarini hisobga oladi.
  parent.children.splice(parent.children.indexOf(node) + 1, 0, copy);
  for (const n of walk(copy)) {
    n.id = newId();
    n.name = uniqueName(s, specOf(n.type).namePrefix);
  }
  return copy.id;
}

export function moveNode(s: ScreenModel, id: string, delta: number): boolean {
  const parent = parentOf(s, id);
  if (!parent) return false;
  const i = parent.children.findIndex((c) => c.id === id);
  const j = i + delta;
  if (j < 0 || j >= parent.children.length) return false;
  const [n] = parent.children.splice(i, 1);
  parent.children.splice(j, 0, n);
  return true;
}

export function wrapNode(s: ScreenModel, id: string, wrapperType: string): string | null {
  const parent = parentOf(s, id);
  if (!parent) return null;
  const node = findNode(s, id)!;
  const w = createNode(s, wrapperType);
  parent.children[parent.children.indexOf(node)] = w;
  w.children.push(node);
  return w.id;
}
