// ══════════════════════════════════════
// Фабрики тестовых данных: разумные значения по умолчанию + то, что важно тесту
// ══════════════════════════════════════

import type { ConsoleConfig, Project, QuickCommand, SshConfigHost, SshKeyFile, SshKeysReport, StoredSshKey, Workspace } from "../types";

export function workspace(over: Partial<Workspace> = {}): Workspace {
  return { id: "ws-1", name: "Work", icon: "📁", color: "#58a6ff", sortOrder: 0, isExpanded: true, projects: [], ...over };
}

export function project(over: Partial<Project> = {}): Project {
  return {
    id: "proj-1",
    workspaceId: "ws-1",
    name: "Site",
    icon: "📁",
    color: "#58a6ff",
    path: "",
    defaultShell: "bash",
    envVars: {},
    sortOrder: 0,
    isExpanded: true,
    isDanger: false,
    dangerLabel: "PRODUCTION",
    consoles: [],
    ...over,
  };
}

export function sshConsole(over: Partial<ConsoleConfig> = {}): ConsoleConfig {
  return {
    id: "con-1",
    projectId: "proj-1",
    name: "prod",
    sortOrder: 0,
    isDanger: false,
    dangerLabel: "PRODUCTION",
    connectionType: "ssh",
    sshHost: "example.com",
    sshPort: 22,
    sshUser: "deploy",
    sshKeyPath: "",
    sshExtraArgs: "",
    sshPassphrase: "",
    sshPassword: "",
    ...over,
  };
}

export function localConsole(over: Partial<ConsoleConfig> = {}): ConsoleConfig {
  return sshConsole({ connectionType: "local", sshHost: "", sshUser: "", ...over });
}

export function quickCommand(over: Partial<QuickCommand> = {}): QuickCommand {
  return { id: "qc-1", label: "ls", command: "ls -la", ...over };
}

export function storedKey(over: Partial<StoredSshKey> = {}): StoredSshKey {
  return {
    id: "key-1",
    name: "deploy key",
    createdAt: "2026-12-01T10:00:00Z",
    publicKeyPath: "/data/ssh-keys/key-1.pub",
    keyType: "ED25519",
    bits: 256,
    fingerprint: "SHA256:abc",
    comment: "deploy@example",
    publicKey: "ssh-ed25519 AAAA deploy@example",
    encrypted: true,
    privateFormat: "openssh",
    randomart: "",
    ...over,
  };
}

/** Дерево из одного воркспейса и одного проекта с этими консолями */
export function treeWith(...consoles: ConsoleConfig[]): Workspace[] {
  return [workspace({ projects: [project({ consoles })] })];
}

/** Ключ-файл в ~/.ssh: ED25519 с passphrase, права 600 — проблем нет */
export function sshKeyFile(over: Partial<SshKeyFile> = {}): SshKeyFile {
  const name = over.name ?? "id_ed25519";

  return {
    path: `/home/me/.ssh/${name}`,
    displayPath: `~/.ssh/${name}`,
    name,
    privateExists: true,
    publicExists: true,
    inSshDir: true,
    keyType: "ED25519",
    bits: 256,
    fingerprint: `SHA256:${name}`,
    comment: "",
    publicKey: "",
    encrypted: true,
    privateFormat: "openssh",
    agentLoaded: false,
    hasCertificate: false,
    mode: 0o600,
    modified: null,
    randomart: "",
    error: "",
    ...over,
  };
}

/** Блок `Host …` из ~/.ssh/config без директив */
export function configHost(over: Partial<SshConfigHost> = {}): SshConfigHost {
  return {
    patterns: ["example.com"],
    isGlobal: false,
    isMatch: false,
    file: "~/.ssh/config",
    line: 1,
    hostName: "",
    user: "",
    port: "",
    identityFiles: [],
    forwardAgent: "",
    strictHostKeyChecking: "",
    userKnownHostsFile: "",
    identitiesOnly: "",
    passwordAuthentication: "",
    ...over,
  };
}

/** Отчёт scan_ssh_keys: ~/.ssh с правами 700, агент пуст */
export function sshReport(over: Partial<SshKeysReport> = {}): SshKeysReport {
  return {
    home: "/home/me",
    sshDir: "/home/me/.ssh",
    sshDirExists: true,
    sshDirMode: 0o700,
    keys: [],
    configPath: "/home/me/.ssh/config",
    configExists: false,
    configHosts: [],
    agentStatus: "empty",
    agentFingerprints: [],
    defaultIdentities: [],
    ...over,
  };
}
