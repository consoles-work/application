// Строка SSH-подключения — то, что реально выполняется через `sh -c` (docs/TESTING.md, F-CS-*)
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { localConsole, project, sshConsole, storedKey } from "../test/fixtures";
import { buildConnectionString, buildSshCommand, buildSshParamList, launchRequest, startupLines } from "./connectionString";

/** Как `sh -c` разберёт строку на аргументы: сам шелл печатает их по одному в строке */
function shellArgs(command: string): string[] {
  const out = execFileSync("sh", ["-c", `set -- ${command.replace(/^ssh /, "")}; for a; do printf '%s\\n' "$a"; done`]);

  return out.toString().split("\n").slice(0, -1);
}

describe("buildSshCommand", () => {
  // F-CS-01, F-CS-04
  it("порт 22 не пишется, другой — через -p; проверка ключа хоста — всегда accept-new", () => {
    expect(buildSshCommand(sshConsole())).toBe("ssh -o StrictHostKeyChecking=accept-new -- deploy@example.com");

    expect(buildSshCommand(sshConsole({ sshPort: 2222, sshUser: "" }))).toBe(
      "ssh -o StrictHostKeyChecking=accept-new -p 2222 -- example.com"
    );
  });

  // F-CS-02
  it("ключ-файл — только он (IdentitiesOnly), если пользователь не решил иначе", () => {
    const withKey = buildSshCommand(sshConsole({ sshKeyPath: "/home/me/.ssh/id_ed25519" }));

    expect(withKey).toContain("-o IdentitiesOnly=yes -i /home/me/.ssh/id_ed25519 --");

    const own = buildSshCommand(sshConsole({ sshKeyPath: "/k", sshExtraArgs: "-o identitiesonly=no" }));

    expect(own).not.toContain("IdentitiesOnly=yes");
    expect(own).toContain("-o identitiesonly=no --");
  });

  // F-CS-03
  it("ключ хранилища — публичная часть в -i; без ключа (кнопка «Копировать») — ни -i, ни IdentitiesOnly", () => {
    const con = sshConsole({ sshKeyId: "key-1", sshKeyPath: "/ignored" });

    expect(buildSshCommand(con, storedKey())).toContain("-o IdentitiesOnly=yes -i /data/ssh-keys/key-1.pub --");

    const copied = buildSshCommand(con);

    expect(copied).not.toContain("-i");
    expect(copied).not.toContain("IdentitiesOnly");
  });

  // F-CS-09 — поля из импортированного файла не могут выполнить свой код
  it("хост, пользователь и путь к ключу экранируются для шелла", () => {
    const evil = sshConsole({
      sshHost: "example.com; touch /tmp/pwned",
      sshUser: "a'b$(id)",
      sshKeyPath: "/my keys/it's `id`",
    });

    const args = shellArgs(buildSshCommand(evil));

    expect(args).toEqual([
      "-o",
      "StrictHostKeyChecking=accept-new",
      "-o",
      "IdentitiesOnly=yes",
      "-i",
      "/my keys/it's `id`",
      "--",
      "a'b$(id)@example.com; touch /tmp/pwned",
    ]);
  });

  it("хост, похожий на опцию ssh, остаётся адресом — после --", () => {
    const args = shellArgs(buildSshCommand(sshConsole({ sshUser: "", sshHost: "-oProxyCommand=touch /tmp/x" })));

    expect(args.slice(-2)).toEqual(["--", "-oProxyCommand=touch /tmp/x"]);
  });

  it("доп. аргументы — как написал пользователь, до адреса", () => {
    const cmd = buildSshCommand(sshConsole({ sshExtraArgs: "-L 8080:localhost:80 -A" }));

    expect(cmd).toBe("ssh -o StrictHostKeyChecking=accept-new -L 8080:localhost:80 -A -- deploy@example.com");
  });
});

describe("кнопка «Копировать»", () => {
  // F-CS-05
  it("список параметров без пароля и passphrase; ключ хранилища — не путь", () => {
    const con = sshConsole({ sshPassword: "s3cret-pass", sshPassphrase: "s3cret-phrase", sshKeyId: "key-1" });

    const text = buildSshParamList(con);

    expect(text).not.toContain("s3cret");
    expect(text).toContain("Key:    consoles.work vault");
  });

  // F-CS-06
  it("адрес с портом, команда по умолчанию", () => {
    expect(buildConnectionString(sshConsole({ sshPort: 2222 }), "target")).toBe("deploy@example.com:2222");

    expect(buildConnectionString(sshConsole(), "target")).toBe("deploy@example.com");

    expect(buildConnectionString(sshConsole(), "command")).toBe(buildSshCommand(sshConsole()));
  });

  it("ни один формат не выдаёт секреты", () => {
    const con = sshConsole({ sshPassword: "s3cret-pass", sshPassphrase: "s3cret-phrase" });

    for (const format of ["command", "target", "params"] as const) {
      expect(buildConnectionString(con, format)).not.toContain("s3cret");
    }
  });
});

describe("launchRequest", () => {
  // F-CS-07
  it("SSH: секреты уходят бэкенду, путь к файлу — только без ключа хранилища", () => {
    const fileKey = launchRequest(sshConsole({ sshKeyPath: "/k", sshPassword: "p", sshPassphrase: "pp" }), project());

    expect(fileKey).toMatchObject({ cwd: "", sshKeyPath: "/k", sshPassword: "p", sshPassphrase: "pp" });

    const vaultKey = launchRequest(sshConsole({ sshKeyPath: "/k", sshKeyId: "key-1" }), project(), [storedKey()]);

    expect(vaultKey.sshKeyPath).toBeUndefined();
    expect(vaultKey.sshKeyId).toBe("key-1");
    expect(vaultKey.shell).toContain("-i /data/ssh-keys/key-1.pub");
  });

  it("локальная: шелл и папка консоли важнее проекта, переменные консоли — поверх", () => {
    const proj = project({ defaultShell: "bash", path: "/proj", envVars: { A: "proj", B: "proj" } });

    const own = launchRequest(localConsole({ shellOverride: "zsh", cwdOverride: "/con", envVars: { B: "con" } }), proj);

    expect(own).toEqual({ shell: "zsh", cwd: "/con", envVars: { A: "proj", B: "con" } });

    expect(launchRequest(localConsole(), proj)).toMatchObject({ shell: "bash", cwd: "/proj" });

    expect(launchRequest(undefined, undefined)).toEqual({ shell: "", cwd: "", envVars: {} });
  });
});

// F-CS-08
it("стартовые команды — по строке, без пустых", () => {
  expect(startupLines("cd /app\r\n\n  git pull  \n")).toEqual(["cd /app", "git pull"]);

  expect(startupLines(undefined)).toEqual([]);
});
