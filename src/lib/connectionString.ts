// ══════════════════════════════════════════════════════════════════
// connectionString.ts — сборка параметров SSH-подключения
// ══════════════════════════════════════════════════════════════════
//
// Единственное место, где строится ssh-команда. Ею пользуются и
// TerminalPanel (реальное подключение), и кнопка «Копировать» в диалогах —
// так копируемая строка гарантированно совпадает с тем, что выполняется.

import type { ConsoleConfig, Project, SpawnPtyRequest, StoredSshKey } from "../types";
import { consoleStoredKey } from "./sshVault";

/**
 * Что запускать в терминале консоли. SSH — ssh-команда с ключом, passphrase и
 * паролем для бэкенда; ключ из хранилища — его id (бэкенд достанет ключ из
 * базы и загрузит в агент сессии). Иначе — шелл консоли или проекта в папке
 * консоли или проекта (пусто — шелл ОС и домашняя папка). Переменные проекта,
 * поверх — консоли.
 */
export function launchRequest(
  con: ConsoleConfig | undefined,
  project: Project | undefined,
  storedKeys: StoredSshKey[] = []
): SpawnPtyRequest {
  const envVars = { ...project?.envVars, ...con?.envVars };

  if (con?.connectionType === "ssh") {
    return {
      shell: buildSshCommand(con, consoleStoredKey(con, storedKeys)),
      cwd: "",
      envVars,
      sshKeyPath: (!con.sshKeyId && con.sshKeyPath) || undefined,
      sshKeyId: con.sshKeyId || undefined,
      sshPassphrase: con.sshPassphrase || undefined,
      sshPassword: con.sshPassword || undefined,
    };
  }

  return {
    shell: con?.shellOverride || project?.defaultShell || "",
    cwd: con?.cwdOverride || project?.path || "",
    envVars,
  };
}

/** Стартовые команды консоли: по строке, без пустых */
export function startupLines(startupCmd: string | undefined): string[] {
  return (startupCmd ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/** `user@host` или просто `host`, если пользователь не задан */
export function buildSshTarget(c: Pick<ConsoleConfig, "sshHost" | "sshUser">): string {
  const host = c.sshHost || "";
  const user = c.sshUser || "";

  return user ? `${user}@${host}` : host;
}

/**
 * Готовая ssh-команда — её можно вставить в любой терминал.
 *
 * Ключ из хранилища приложения: `-i` на его публичную часть, приватную ssh
 * возьмёт из агента сессии, который поднимает бэкенд (pty_manager). Без
 * `storedKey` (кнопка «Копировать») ключа в команде нет: вне приложения
 * такого агента нет.
 *
 * `accept-new`: автоматически принимаем ключ нового (неизвестного) хоста и
 * добавляем его в known_hosts без интерактивного вопроса. Без этого при первом
 * подключении ssh спрашивает "Are you sure you want to continue connecting?",
 * а с SSH_ASKPASS_REQUIRE=force (когда задан пароль) этот вопрос уходит в
 * askpass-скрипт, получает пароль вместо "yes" и соединение молча обрывается.
 * Если ключ известного хоста изменился — ssh всё равно откажет (защита от MITM).
 *
 * `IdentitiesOnly=yes` при заданном ключе: без него ssh сначала предлагает
 * серверу все ключи из ssh-agent, и консоль молча входит чужим ключом, даже
 * если её собственный на сервере уже отозван. С ним — только ключ из `-i`
 * (passphrase через агент работает: агент отдаёт тот же ключ). Если
 * IdentitiesOnly задан в доп. аргументах — решает пользователь.
 *
 * Строка выполняется через `sh -c`, а хост, пользователь и путь к ключу могли
 * прийти из чужого импортированного `.dchub`: они экранируются для шелла, а
 * перед адресом стоит `--` — хост вида `-oProxyCommand=…` не станет опцией ssh.
 * Доп. аргументы — как есть: это кусок команды, который пишет сам пользователь.
 */
export function buildSshCommand(
  c: Pick<ConsoleConfig, "sshHost" | "sshPort" | "sshUser" | "sshKeyPath" | "sshExtraArgs" | "sshKeyId">,
  storedKey?: StoredSshKey
): string {
  const port = c.sshPort || 22;

  const identity = c.sshKeyId ? storedKey?.publicKeyPath ?? "" : c.sshKeyPath;

  const onlyOwnKey = Boolean(identity) && !/IdentitiesOnly/i.test(c.sshExtraArgs ?? "");
  const target = buildSshTarget(c);

  const parts = [
    "ssh -o StrictHostKeyChecking=accept-new",
    onlyOwnKey && "-o IdentitiesOnly=yes",
    port !== 22 && `-p ${port}`,
    identity && `-i ${shellQuote(identity)}`,
    c.sshExtraArgs,
    target && "--",
    target && shellQuote(target),
  ];

  return parts.filter(Boolean).join(" ");
}

/**
 * Построчный список параметров — когда нужно перенести настройки руками
 * или переслать их коллеге.
 *
 * Пароль и passphrase сюда НЕ попадают: секреты в буфере обмена оседают
 * в истории clipboard-менеджеров и в общем буфере системы.
 */
export function buildSshParamList(c: ConsoleConfig): string {
  const lines = [
    `Name:   ${c.name}`,
    `ID:     ${c.id}`,
    `Host:   ${c.sshHost || "—"}`,
    `Port:   ${c.sshPort || 22}`,
    `User:   ${c.sshUser || "—"}`,
    !c.sshKeyId && c.sshKeyPath && `Key:    ${c.sshKeyPath}`,
    c.sshKeyId && "Key:    consoles.work vault",
    c.sshExtraArgs && `Args:   ${c.sshExtraArgs}`,
    `Cmd:    ${buildSshCommand(c)}`,
  ];

  return lines.filter(Boolean).join("\n");
}

/** Форматы, доступные в меню кнопки «Копировать» */
export type ConnectionCopyFormat = "command" | "target" | "params";

export function buildConnectionString(
  c: ConsoleConfig,
  format: ConnectionCopyFormat
): string {
  switch (format) {
    case "target": {
      const port = c.sshPort || 22;

      return port !== 22 ? `${buildSshTarget(c)}:${port}` : buildSshTarget(c);
    }
    case "params":
      return buildSshParamList(c);
    case "command":
    default:
      return buildSshCommand(c);
  }
}

// ── Детали ──

/** Слово для `sh -c`: обычное — как есть, со спецсимволами — в одинарных кавычках */
function shellQuote(word: string): string {
  if (/^[\w@%+=:,./-]+$/.test(word)) return word;

  return `'${word.replace(/'/g, `'\\''`)}'`;
}
