// Публичный отчёт по серверам — без секретов (docs/TESTING.md, F-SM-*)
import { describe, expect, it } from "vitest";
import { localConsole, project, sshConsole, workspace } from "../test/fixtures";
import { buildServersMarkdown } from "./serversMarkdown";

const t = ((key: string) => key) as Parameters<typeof buildServersMarkdown>[1];

describe("buildServersMarkdown", () => {
  // F-SM-01
  it("в отчёте нет паролей, passphrase, путей к ключам и аргументов", () => {
    const con = sshConsole({
      sshPassword: "SECRET-PASS",
      sshPassphrase: "SECRET-PHRASE",
      sshKeyPath: "/home/me/.ssh/SECRET-KEY",
      sshExtraArgs: "-o SECRET-ARG",
      envVars: { TOKEN: "SECRET-ENV" },
      note: "SECRET-NOTE",
    });

    const md = buildServersMarkdown({ type: "project", data: project({ consoles: [con] }) }, t) ?? "";

    expect(md).toContain("`example.com`");
    expect(md).not.toMatch(/SECRET/);
  });

  it("только SSH-консоли с хостом; серверов нет — null", () => {
    const proj = project({ consoles: [localConsole(), sshConsole({ id: "c2", sshHost: "  " })] });

    expect(buildServersMarkdown({ type: "project", data: proj }, t)).toBeNull();
  });

  it("ячейки экранированы: | и переводы строк не ломают таблицу", () => {
    const con = sshConsole({ name: "a|b\nc", hosting: "Hetzner | DE" });

    const md = buildServersMarkdown({ type: "project", data: project({ consoles: [con] }) }, t) ?? "";

    const row = md.split("\n").find((l) => l.includes("a\\|b c"));

    expect(row).toBe("| a\\|b c | `example.com` | 22 | deploy | Hetzner \\| DE |");
  });

  // F-SM-02
  it("колонка «Хостинг» — только если заполнена хоть у одного; у воркспейса — раздел на проект", () => {
    const ws = workspace({
      projects: [project({ name: "A", consoles: [sshConsole()] }), project({ id: "p2", name: "B", consoles: [] })],
    });

    const md = buildServersMarkdown({ type: "workspace", data: ws }, t) ?? "";

    expect(md).toContain("## A");
    expect(md).not.toContain("## B");
    expect(md).not.toContain("serversReport.hosting");
  });
});
