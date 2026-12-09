// Дерево: плоский список и перетаскивание (docs/TESTING.md, F-TR-01, 02, 05…09)
import { describe, expect, it } from "vitest";
import { project, sshConsole, workspace } from "../test/fixtures";
import type { TreeNode, Workspace } from "../types";
import { allConsoles, allProjects, findConsole, findProject, flattenTree } from "./tree";
import { applyPlacement, dropLine, dropTarget, placement, type DropTarget } from "./treeOrder";

/** w1 { p1 { c1, c2 }, p2 { c3 } }, w2 { p3 {} } — всё раскрыто */
function sample(): Workspace[] {
  return [
    workspace({
      id: "w1",
      name: "W1",
      projects: [
        project({ id: "p1", workspaceId: "w1", name: "P1", consoles: [sshConsole({ id: "c1", projectId: "p1" }), sshConsole({ id: "c2", projectId: "p1", sortOrder: 1 })] }),
        project({ id: "p2", workspaceId: "w1", name: "P2", sortOrder: 1, consoles: [sshConsole({ id: "c3", projectId: "p2" })] }),
      ],
    }),
    workspace({ id: "w2", name: "W2", sortOrder: 1, projects: [project({ id: "p3", workspaceId: "w2", name: "P3" })] }),
  ];
}

const ids = (nodes: TreeNode[]) => nodes.map((n) => n.id);

const node = (tree: Workspace[], id: string) => flattenTree(tree).find((n) => n.id === id) as TreeNode;

const rowOf = (nodes: TreeNode[], id: string) => nodes.findIndex((n) => n.id === id);

describe("flattenTree и поиск узлов", () => {
  // F-TR-01
  it("раскрытые узлы показывают детей, свёрнутые — нет; глубина 0/1/2", () => {
    const tree = sample();

    expect(ids(flattenTree(tree))).toEqual(["w1", "p1", "c1", "c2", "p2", "c3", "w2", "p3"]);
    expect(flattenTree(tree).map((n) => n.depth)).toEqual([0, 1, 2, 2, 1, 2, 0, 1]);

    tree[0].projects[0].isExpanded = false;
    tree[1].isExpanded = false;

    const flat = flattenTree(tree);

    expect(ids(flat)).toEqual(["w1", "p1", "p2", "c3", "w2"]);
    expect(flat.find((n) => n.id === "p1")?.hasChildren).toBe(true);
    expect(flat.find((n) => n.id === "p3")).toBeUndefined();
    expect(node(sample(), "p3").hasChildren).toBe(false);
  });

  // F-TR-02
  it("поиск консоли и проекта по всему дереву", () => {
    const tree = sample();

    expect(findConsole(tree, "c3")).toMatchObject({ project: { id: "p2" }, workspace: { id: "w1" } });
    expect(findProject(tree, "p3")?.workspace.id).toBe("w2");
    expect(findConsole(tree, "nope")).toBeUndefined();
    expect(allConsoles(tree)).toHaveLength(3);
    expect(allProjects(tree)).toHaveLength(3);
  });
});

describe("dropTarget", () => {
  const flat = flattenTree(sample());

  // F-TR-05
  it("строка того же уровня — до или после по половине строки", () => {
    expect(dropTarget("console", flat, rowOf(flat, "c2"), false)).toMatchObject({ node: { id: "c2" }, place: "before" });
    expect(dropTarget("console", flat, rowOf(flat, "c2"), true)).toMatchObject({ node: { id: "c2" }, place: "after" });
  });

  it("строка уровнем выше — внутрь", () => {
    expect(dropTarget("project", flat, rowOf(flat, "w2"), false)).toMatchObject({ node: { id: "w2" }, place: "inside" });
    expect(dropTarget("console", flat, rowOf(flat, "p3"), true)).toMatchObject({ node: { id: "p3" }, place: "inside" });
  });

  it("проект над консолью соседа — после этого соседа целиком", () => {
    expect(dropTarget("project", flat, rowOf(flat, "c2"), false)).toMatchObject({ node: { id: "p1" }, place: "after" });
  });

  it("консоль над воркспейсом — некуда", () => {
    expect(dropTarget("console", flat, rowOf(flat, "w1"), true)).toBeNull();
  });
});

describe("dropLine", () => {
  const flat = flattenTree(sample());

  // F-TR-06
  it("«после» раскрытого узла — под последним его потомком", () => {
    expect(dropLine({ node: node(sample(), "p1"), place: "after" }, flat)).toEqual({ rowId: "c2", edge: "bottom", depth: 1 });
    expect(dropLine({ node: node(sample(), "w1"), place: "after" }, flat)).toEqual({ rowId: "c3", edge: "bottom", depth: 0 });
  });

  it("«до» — над строкой, «внутрь» — рамка", () => {
    expect(dropLine({ node: node(sample(), "c2"), place: "before" }, flat)).toEqual({ rowId: "c2", edge: "top", depth: 2 });
    expect(dropLine({ node: node(sample(), "w2"), place: "inside" }, flat)).toEqual({ rowId: "w2", edge: "inside", depth: 0 });
  });
});

describe("placement и applyPlacement", () => {
  const drop = (tree: Workspace[], dragged: string, target: string, place: DropTarget["place"]) =>
    placement(tree, node(tree, dragged), { node: node(tree, target), place });

  // F-TR-07
  it("тот же родитель и тот же порядок — бросать некуда; на себя — тоже", () => {
    const tree = sample();

    expect(drop(tree, "c1", "c2", "before")).toBeNull();
    expect(drop(tree, "c2", "c1", "after")).toBeNull();
    expect(drop(tree, "c1", "c1", "after")).toBeNull();
  });

  it("перестановка внутри родителя", () => {
    expect(drop(sample(), "c1", "c2", "after")).toEqual({
      type: "console",
      id: "c1",
      parentId: "p1",
      parentName: "P1",
      parentChanged: false,
      orderedIds: ["c2", "c1"],
    });

    expect(drop(sample(), "w2", "w1", "before")?.orderedIds).toEqual(["w2", "w1"]);
  });

  it("в другой родитель — parentChanged (диалог подтверждения), узел в конец при «внутрь»", () => {
    expect(drop(sample(), "c1", "p3", "inside")).toMatchObject({ parentId: "p3", parentName: "P3", parentChanged: true, orderedIds: ["c1"] });

    expect(drop(sample(), "c1", "c3", "before")).toMatchObject({ parentId: "p2", parentChanged: true, orderedIds: ["c1", "c3"] });
  });

  // F-TR-08: дерево после броска — то, что запишет бэкенд (родитель + sortOrder = позиция)
  it("applyPlacement переносит узел, переписывает родителя и sortOrder", () => {
    const tree = sample();

    const moved = applyPlacement(tree, drop(tree, "c1", "c3", "after")!);

    const p2 = findProject(moved, "p2")!.project;

    expect(p2.consoles.map((c) => [c.id, c.projectId, c.sortOrder])).toEqual([
      ["c3", "p2", 0],
      ["c1", "p2", 1],
    ]);

    expect(findProject(moved, "p1")!.project.consoles.map((c) => c.id)).toEqual(["c2"]);

    const project = applyPlacement(tree, drop(tree, "p1", "w2", "inside")!);

    expect(project[1].projects.map((p) => [p.id, p.workspaceId, p.sortOrder])).toEqual([
      ["p3", "w2", 0],
      ["p1", "w2", 1],
    ]);

    // Исходное дерево не изменилось — стор получает новое
    expect(ids(flattenTree(tree))).toEqual(["w1", "p1", "c1", "c2", "p2", "c3", "w2", "p3"]);
  });

  // F-TR-09: случайные броски не теряют и не дублируют узлы
  it("1000 случайных бросков — дерево целое", () => {
    let seed = 42;

    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;

      return seed / 2 ** 31;
    };

    let tree = sample();

    const all = (t: Workspace[]) => ids(flattenTree(t.map((w) => ({ ...w, isExpanded: true, projects: w.projects.map((p) => ({ ...p, isExpanded: true })) })))).sort();

    const before = all(tree);

    for (let i = 0; i < 1000; i++) {
      const flat = flattenTree(tree);

      const dragged = flat[Math.floor(random() * flat.length)];

      const target = dropTarget(dragged.type, flat, Math.floor(random() * flat.length), random() > 0.5);

      const p = target && placement(tree, dragged, target);

      if (p) tree = applyPlacement(tree, p);
    }

    expect(all(tree)).toEqual(before);

    for (const { project: p, workspace: w } of allProjects(tree)) {
      expect(p.workspaceId).toBe(w.id);

      expect(p.consoles.every((c) => c.projectId === p.id)).toBe(true);
    }
  });
});
