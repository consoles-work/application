import type { TFunction } from "i18next";
import type { ConsoleConfig, SshKeyFile, StoredSshKey } from "../types";

// ══════════════════════════════════════
// sshVault — ключи из хранилища приложения на стороне фронта
// ══════════════════════════════════════
// Хранилище живёт в бэкенде (ssh_vault.rs), сюда приходят ключи без приватной
// части. Здесь — чистые функции: какой ключ у консоли, ключ хранилища в виде
// строки аудита (окно «SSH-ключи» показывает их вместе с файлами) и текст
// ошибки по коду бэкенда.

/** Путь ключа хранилища в аудите — у файла такого пути быть не может */
const VAULT_PATH_PREFIX = "vault:";

/** Ключ хранилища, который консоль использует; ключ удалили или ещё не загрузили — undefined */
export function consoleStoredKey(c: Pick<ConsoleConfig, "sshKeyId">, keys: StoredSshKey[]): StoredSshKey | undefined {
  return c.sshKeyId ? keys.find((k) => k.id === c.sshKeyId) : undefined;
}

export function vaultKeyPath(id: string): string {
  return VAULT_PATH_PREFIX + id;
}

/** id ключа хранилища по пути из аудита; ключ-файл — undefined */
export function vaultKeyId(path: string): string | undefined {
  return path.startsWith(VAULT_PATH_PREFIX) ? path.slice(VAULT_PATH_PREFIX.length) : undefined;
}

/**
 * Ключ хранилища как ключ-файл для аудита: приватная часть всегда есть, права
 * не применимы (null — «не слишком открыты»), агент пользователя его не видит.
 */
export function storedKeyAsFile(k: StoredSshKey): SshKeyFile {
  return {
    path: vaultKeyPath(k.id),
    displayPath: k.name,
    name: k.name,
    privateExists: true,
    publicExists: true,
    inSshDir: false,
    keyType: k.keyType,
    bits: k.bits,
    fingerprint: k.fingerprint,
    comment: k.comment,
    publicKey: k.publicKey,
    encrypted: k.encrypted,
    privateFormat: k.privateFormat,
    agentLoaded: false,
    hasCertificate: false,
    mode: null,
    modified: k.createdAt ? Math.floor(Date.parse(k.createdAt) / 1000) : null,
    randomart: k.randomart,
    error: "",
  };
}

/** Ошибка бэкенда хранилища: известный код — переведённый текст, иначе как есть */
export function vaultErrorText(error: unknown, t: TFunction): string {
  const code = String(error);

  return t(`sshVault.err.${code}`, { defaultValue: code });
}
