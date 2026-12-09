// Дерево: поиск не выдаёт секреты (docs/TESTING.md, F-TR-03, F-TR-04)
import { describe, expect, it } from "vitest";
import { project, sshConsole, treeWith, workspace } from "../test/fixtures";
import { searchIndex, searchTree } from "./tree";

describe("searchIndex", () => {
  // F-TR-03
  it("в индексе нет паролей, passphrase, пути к ключу и значений переменных", () => {
    const con = sshConsole({
      sshPassword: "SECRET-PASS",
      sshPassphrase: "SECRET-PHRASE",
      sshKeyPath: "/k/SECRET-KEY",
      envVars: { API_TOKEN: "SECRET-ENV" },
    });

    const tree = [workspace({ projects: [project({ envVars: { DB_PASS: "SECRET-PROJ" }, consoles: [con] })] })];

    const indexed = JSON.stringify(searchIndex(tree));

    expect(indexed).not.toMatch(/SECRET/);
    expect(indexed).toContain("API_TOKEN");
    expect(indexed).toContain("DB_PASS");
  });

  it("поиск по паролю ничего не находит", () => {
    const tree = treeWith(sshConsole({ sshPassword: "hunter2" }));

    expect(searchTree(searchIndex(tree), "hunter2")).toEqual([]);
  });
});

describe("searchTree", () => {
  // F-TR-04
  it("регистр не важен, по имени — первыми, по полю — со строкой, где нашлось", () => {
    const tree = treeWith(
      sshConsole({ id: "a", name: "backup", note: "старая\nсм. PROD-db тут" }),
      sshConsole({ id: "b", name: "prod-db" })
    );

    const hits = searchTree(searchIndex(tree), "Prod-DB");

    expect(hits.map((h) => h.id)).toEqual(["b", "a"]);
    expect(hits[1].match).toBe("см. PROD-db тут");

    expect(searchTree(searchIndex(tree), "   ")).toEqual([]);
  });
});
