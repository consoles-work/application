// Аудит SSH-ключей, консолей и ~/.ssh/config (docs/TESTING.md, F-SA-*, F-SV-01)
import { describe, expect, it } from "vitest";
import { configHost, project, sshConsole, sshKeyFile, sshReport, storedKey, treeWith, workspace } from "../test/fixtures";
import type { ConsoleConfig, SshKeysReport, Workspace } from "../types";
import i18n from "./i18n";
import { auditSsh, consoleKeyPaths, expandKeyPath, formatMode, hostMatches, keyScore, permsTooOpen, scoreLevel, worst } from "./sshAudit";
import { consoleStoredKey, storedKeyAsFile, vaultErrorText, vaultKeyId, vaultKeyPath } from "./sshVault";

const KEY = "/home/me/.ssh/id_ed25519";

/** Коды проблем аудита — по порядку */
function codes(report: SshKeysReport, tree: Workspace[] = []): string[] {
  return auditSsh(report, tree).issues.map((i) => i.code);
}

/** Консоль со своим ключом-файлом, которым она «пользуется» — ключ не «лишний» */
const withKey = (over: Partial<ConsoleConfig> = {}) => treeWith(sshConsole({ sshKeyPath: "~/.ssh/id_ed25519", ...over }));

describe("проблемы ключа", () => {
  // F-SA-01
  it("здоровый ключ, которым пользуется консоль, — проблем нет", () => {
    expect(codes(sshReport({ keys: [sshKeyFile()] }), withKey({ sshPassphrase: "pp" }))).toEqual([]);
  });

  it.each([
    [0o644, true],
    [0o640, true],
    [0o604, true],
    [0o600, false],
    [0o400, false],
  ])("права %o — открытые: %s", (mode, open) => {
    const issues = auditSsh(sshReport({ keys: [sshKeyFile({ mode })] }), withKey({ sshPassphrase: "pp" })).issues;

    const perms = issues.find((i) => i.code === "keyPermsOpen");

    expect(Boolean(perms)).toBe(open);

    if (perms) expect(perms).toMatchObject({ severity: "critical", fixPermissions: KEY });
  });

  it("без passphrase — предупреждение", () => {
    expect(codes(sshReport({ keys: [sshKeyFile({ encrypted: false })] }), withKey())).toEqual(["keyNoPassphrase"]);
  });

  it.each([
    ["DSA", 1024, "keyDsa", "critical"],
    ["RSA", 1024, "keyRsaShort", "critical"],
    ["RSA", 2048, "keyRsa2048", "info"],
  ])("алгоритм %s %i — %s", (keyType, bits, code, severity) => {
    const issues = auditSsh(sshReport({ keys: [sshKeyFile({ keyType, bits })] }), withKey({ sshPassphrase: "pp" })).issues;

    expect(issues.map((i) => [i.code, i.severity])).toEqual([[code, severity]]);
  });

  it("RSA 3072+ и неизвестная длина — без замечаний об алгоритме", () => {
    for (const bits of [3072, 4096, 0]) {
      expect(codes(sshReport({ keys: [sshKeyFile({ keyType: "RSA", bits })] }), withKey({ sshPassphrase: "pp" }))).toEqual([]);
    }
  });

  it("дубль по отпечатку — одно сообщение, у ключа с меньшим путём", () => {
    const keys = [sshKeyFile({ name: "b", fingerprint: "SHA256:same" }), sshKeyFile({ name: "a", fingerprint: "SHA256:same" })];

    const audit = auditSsh(sshReport({ keys }), []);

    const dupes = audit.issues.filter((i) => i.code === "keyDuplicate");

    expect(dupes).toHaveLength(1);
    expect(dupes[0]).toMatchObject({ keyPath: "/home/me/.ssh/a", params: { others: "b" } });
  });

  it("один ключ в двух воркспейсах — предупреждение", () => {
    const con = (id: string, projectId: string) => sshConsole({ id, projectId, sshKeyPath: "~/.ssh/id_ed25519", sshPassphrase: "pp" });

    const tree = [
      workspace({ id: "w1", projects: [project({ id: "p1", consoles: [con("c1", "p1")] })] }),
      workspace({ id: "w2", projects: [project({ id: "p2", workspaceId: "w2", consoles: [con("c2", "p2")] })] }),
    ];

    expect(codes(sshReport({ keys: [sshKeyFile()] }), tree)).toEqual(["keyMultiWorkspace"]);
  });

  it("ключ в ~/.ssh, которым никто не ходит, — к сведению", () => {
    expect(codes(sshReport({ keys: [sshKeyFile()] }))).toEqual(["keyUnused"]);

    expect(codes(sshReport({ keys: [sshKeyFile({ inSshDir: false })] }))).toEqual([]);
  });

  it("только .pub, а консоль им ходит и в агенте его нет — нет приватной части", () => {
    const report = sshReport({ keys: [sshKeyFile({ privateExists: false, encrypted: null })] });

    expect(codes(report, withKey()).sort()).toEqual(["consoleKeyNoPrivate", "keyPrivateMissing"]);

    const inAgent = sshReport({ keys: [sshKeyFile({ privateExists: false, encrypted: null, agentLoaded: true })] });

    expect(codes(inAgent, withKey())).toEqual([]);
  });

  it("файл не читается — предупреждение с текстом ошибки", () => {
    const issues = auditSsh(sshReport({ keys: [sshKeyFile({ fingerprint: "", error: "permission denied", encrypted: null })] }), withKey()).issues;

    expect(issues.map((i) => i.code)).toContain("keyUnreadable");
    expect(issues.find((i) => i.code === "keyUnreadable")?.params.error).toBe("permission denied");
  });
});

describe("проблемы консоли", () => {
  // F-SA-02
  it("вход только по паролю — предупреждение; ключи по умолчанию — к сведению", () => {
    expect(codes(sshReport(), treeWith(sshConsole({ sshPassword: "pw" })))).toEqual(["consolePasswordOnly"]);

    const defaults = auditSsh(sshReport({ defaultIdentities: [KEY], keys: [sshKeyFile()] }), treeWith(sshConsole())).issues;

    expect(defaults.map((i) => [i.code, i.params.count])).toEqual([["consoleDefaultKeys", 1]]);
  });

  it("слабый ключ у опасной консоли или проекта — критично", () => {
    const report = sshReport({ keys: [sshKeyFile({ encrypted: false })] });

    expect(codes(report, withKey({ isDanger: true }))).toContain("consoleDangerWeakKey");

    const dangerProject = [workspace({ projects: [project({ isDanger: true, consoles: [sshConsole({ sshKeyPath: "~/.ssh/id_ed25519" })] })] })];

    expect(codes(report, dangerProject)).toContain("consoleDangerWeakKey");

    expect(codes(report, withKey())).not.toContain("consoleDangerWeakKey");
  });

  it.each(["-A", "-tA", "-o ForwardAgent=yes", "-oForwardAgent=yes"])("проброс агента в аргументах %s", (args) => {
    expect(codes(sshReport({ keys: [sshKeyFile()] }), withKey({ sshPassphrase: "pp", sshExtraArgs: args }))).toEqual(["consoleForwardAgent"]);
  });

  it.each(["-o ForwardAgent=no", "-L 8080:localhost:80", "-v"])("без проброса агента: %s", (args) => {
    expect(codes(sshReport({ keys: [sshKeyFile()] }), withKey({ sshPassphrase: "pp", sshExtraArgs: args }))).toEqual([]);
  });

  it.each(["-o StrictHostKeyChecking=no", "-o UserKnownHostsFile=/dev/null"])("отключённая проверка ключа хоста: %s", (args) => {
    expect(codes(sshReport({ keys: [sshKeyFile()] }), withKey({ sshPassphrase: "pp", sshExtraArgs: args }))).toEqual(["consoleNoHostCheck"]);
  });

  it("свой ключ консоли не найден — критично", () => {
    expect(codes(sshReport(), withKey())).toEqual(["consoleKeyMissing"]);
  });

  it("passphrase задана зря / нужна, но не задана", () => {
    expect(codes(sshReport({ keys: [sshKeyFile({ encrypted: false })] }), withKey({ sshPassphrase: "pp" }))).toEqual([
      "keyNoPassphrase",
      "consolePassphraseUnused",
    ]);

    expect(codes(sshReport({ keys: [sshKeyFile()] }), withKey())).toEqual(["consolePassphraseMissing"]);

    expect(codes(sshReport({ keys: [sshKeyFile({ agentLoaded: true })] }), withKey())).toEqual([]);
  });
});

describe("проблемы ~/.ssh/config и общие", () => {
  // F-SA-03
  it("проброс агента: на один хост — предупреждение, на все — критично", () => {
    expect(codes(sshReport({ configHosts: [configHost({ forwardAgent: "yes" })] }))).toEqual(["configForwardAgent"]);

    expect(codes(sshReport({ configHosts: [configHost({ patterns: ["*"], forwardAgent: "yes" })] }))).toEqual(["configForwardAgentAll"]);

    expect(codes(sshReport({ configHosts: [configHost({ forwardAgent: "no" })] }))).toEqual([]);
  });

  it("отключённая проверка хоста и IdentityFile на несуществующий файл", () => {
    const host = configHost({
      strictHostKeyChecking: "no",
      identityFiles: [
        { raw: "~/.ssh/gone", path: "/home/me/.ssh/gone", exists: false },
        { raw: "~/.ssh/%h", path: "", exists: false },
      ],
    });

    expect(codes(sshReport({ configHosts: [host] }))).toEqual(["configNoHostCheck", "configIdentityMissing"]);
  });

  // F-SA-04
  it("права ~/.ssh и слишком много ключей в агенте", () => {
    const issues = auditSsh(sshReport({ sshDirMode: 0o755, agentFingerprints: ["1", "2", "3", "4", "5", "6"] }), []).issues;

    expect(issues.map((i) => [i.code, i.severity])).toEqual([
      ["sshDirPerms", "warning"],
      ["agentManyKeys", "info"],
    ]);

    expect(issues[0].fixPermissions).toBe("~/.ssh");

    expect(codes(sshReport({ agentFingerprints: ["1", "2", "3", "4", "5"] }))).toEqual([]);
  });
});

describe("какими ключами пойдёт консоль", () => {
  // F-SA-05
  it("свой ключ → IdentityFile подходящих блоков → ключи по умолчанию", () => {
    const report = sshReport({
      keys: [sshKeyFile(), sshKeyFile({ name: "cfg" }), sshKeyFile({ name: "id_rsa" })],
      defaultIdentities: ["/home/me/.ssh/id_rsa"],
      configHosts: [
        configHost({ patterns: ["*.example.com", "!bastion.example.com"], identityFiles: [{ raw: "~/.ssh/cfg", path: "/home/me/.ssh/cfg", exists: true }] }),
      ],
    });

    const via = (con: ConsoleConfig) => auditSsh(report, treeWith(con)).consoles[0].effective.map((e) => [e.via, e.path]);

    expect(via(sshConsole({ sshHost: "api.example.com", sshKeyPath: "~/.ssh/id_ed25519" }))).toEqual([
      ["console", KEY],
      ["config", "/home/me/.ssh/cfg"],
    ]);

    expect(via(sshConsole({ sshHost: "api.example.com" }))).toEqual([["config", "/home/me/.ssh/cfg"]]);
    expect(via(sshConsole({ sshHost: "bastion.example.com" }))).toEqual([["default", "/home/me/.ssh/id_rsa"]]);
  });

  it("hostMatches: шаблоны, отрицание, регистр, глобальный блок и Match", () => {
    const h = configHost({ patterns: ["*.prod", "db?", "!db9"] });

    expect(hostMatches(h, "API.prod")).toBe(true);
    expect(hostMatches(h, "db1")).toBe(true);
    expect(hostMatches(h, "db9")).toBe(false);
    expect(hostMatches(h, "db10")).toBe(false);
    expect(hostMatches(h, "")).toBe(false);
    expect(hostMatches(configHost({ isGlobal: true, patterns: [] }), "any")).toBe(true);
    expect(hostMatches(configHost({ isMatch: true, patterns: ["*"] }), "any")).toBe(false);
  });

  // F-SA-06
  it("ключ хранилища — как ключ-файл vault:<id>, без проблем прав и агента", () => {
    const audit = auditSsh(sshReport(), treeWith(sshConsole({ sshKeyId: "key-1", sshPassphrase: "pp" })), [storedKey({ encrypted: false })]);

    expect(audit.keys.map((k) => k.key.path)).toEqual(["vault:key-1"]);
    expect(audit.consoles[0].effective[0]).toMatchObject({ via: "console", path: "vault:key-1" });
    expect(audit.issues.map((i) => i.code).sort()).toEqual(["consolePassphraseUnused", "keyNoPassphrase"]);
  });
});

describe("сортировка и сводка", () => {
  // F-SA-07
  it("проблемы — по серьёзности; ключи с проблемами — сверху", () => {
    const report = sshReport({
      sshDirMode: 0o755,
      keys: [sshKeyFile({ name: "a_ok" }), sshKeyFile({ name: "z_bad", mode: 0o644 })],
    });

    const audit = auditSsh(report, []);

    const severities = audit.issues.map((i) => i.severity);

    expect(severities).toEqual([...severities].sort((a, b) => ["critical", "warning", "info"].indexOf(a) - ["critical", "warning", "info"].indexOf(b)));
    expect(audit.keys[0].key.name).toBe("z_bad");
    expect(audit.counts.critical).toBe(1);
    expect(audit.summary).toMatchObject({ keys: 2, withPrivate: 2, noPassphrase: 0 });
    expect(worst([])).toBe(3);
  });
});

describe("детали", () => {
  // F-SA-08
  it("оценка стойкости и уровень", () => {
    expect(keyScore({ keyType: "ED25519", bits: 256, encrypted: true })).toBe(95);
    expect(keyScore({ keyType: "ed25519-sk", bits: 256, encrypted: null })).toBe(95);
    expect(keyScore({ keyType: "RSA", bits: 2048, encrypted: false })).toBe(45);
    expect(keyScore({ keyType: "DSA", bits: 1024, encrypted: false })).toBe(0);
    expect(keyScore({ keyType: "ECDSA", bits: 256, encrypted: true })).toBe(75);

    expect([95, 85, 60, 59, 30, 29].map(scoreLevel)).toEqual(["strong", "strong", "ok", "weak", "weak", "unsafe"]);
  });

  it("права и пути", () => {
    expect(permsTooOpen(null)).toBe(false);
    expect(formatMode(0o600)).toBe("600");
    expect(formatMode(null)).toBe("—");

    expect(expandKeyPath("~/.ssh/id.pub", "/home/me")).toBe("/home/me/.ssh/id");
    expect(expandKeyPath("%d/k", "/home/me")).toBe("/home/me/k");
    expect(expandKeyPath(".ssh/k", "/home/me")).toBe("/home/me/.ssh/k");
    expect(expandKeyPath(" /abs/k ", "/home/me")).toBe("/abs/k");
    expect(expandKeyPath("~", "/home/me")).toBe("/home/me");
  });

  it("пути ключей консолей для сканирования — без дублей, без хранилища и локальных консолей", () => {
    const tree = treeWith(
      sshConsole({ id: "a", sshKeyPath: "~/.ssh/k" }),
      sshConsole({ id: "b", sshKeyPath: " ~/.ssh/k " }),
      sshConsole({ id: "c", sshKeyPath: "~/.ssh/vault", sshKeyId: "key-1" }),
      sshConsole({ id: "d", connectionType: "local", sshKeyPath: "~/.ssh/local" })
    );

    expect(consoleKeyPaths(tree)).toEqual(["~/.ssh/k"]);
  });
});

describe("sshVault", () => {
  // F-SV-01
  it("ключ консоли, путь хранилища туда и обратно, ключ как файл, текст ошибки", () => {
    const key = storedKey();

    expect(consoleStoredKey({ sshKeyId: "key-1" }, [key])).toBe(key);
    expect(consoleStoredKey({ sshKeyId: "gone" }, [key])).toBeUndefined();
    expect(consoleStoredKey({ sshKeyId: "" }, [key])).toBeUndefined();

    expect(vaultKeyId(vaultKeyPath("key-1"))).toBe("key-1");
    expect(vaultKeyId("/home/me/.ssh/id")).toBeUndefined();

    expect(storedKeyAsFile(key)).toMatchObject({ path: "vault:key-1", privateExists: true, mode: null, agentLoaded: false, inSshDir: false });
    expect(storedKeyAsFile(key).modified).toBe(Date.parse("2026-12-01T10:00:00Z") / 1000);

    const t = i18n.t.bind(i18n);

    expect(vaultErrorText("puttyKey", t)).toMatch(/PuTTY/);
    expect(vaultErrorText("disk exploded", t)).toBe("disk exploded");
  });
});
