// ══════════════════════════════════════
// useNotices — состояние уведомлений с сайта, общее для карточки и списка
// ══════════════════════════════════════
// Своего состояния нет: последний ответ сайта и прочитанные id лежат в
// настройках, поэтому карточка, число на колокольчике и список всегда
// согласованы, а после перезапуска работают и без сети.
//
// Запрос — при запуске и дальше раз в несколько часов:
//  1. Сайт не ответил — молча: уведомления не повод отвлекать ошибкой,
//     остаются прежние. Первый запуск при этом ещё впереди.
//  2. Первый удачный ответ — старые сообщения сразу считаются прочитанными.
//  3. Ответ заменяет прежний: удалённое на сайте исчезает и здесь.

import { useEffect } from "react";
import { APP_VERSION } from "../lib/appInfo";
import {
  NOTICES_CACHE_KEY,
  NOTICES_DISMISSED_KEY,
  addDismissed,
  fetchServerInfo,
  parseDismissed,
  parseNotices,
  parseNoticesCache,
  readOnFirstRun,
  suitableNotices,
} from "../lib/serverInfo";
import { useAppStore } from "../stores/appStore";

/** Как часто спрашивать сайт (срок назван в подсказке настройки, settings.noticesNote) */
const REFRESH_MS = 6 * 60 * 60 * 1000;

/** Подходящие этой версии уведомления, новые первыми, и непрочитанные из них */
export function useNotices() {
  const cache = useAppStore((s) => s.settings[NOTICES_CACHE_KEY]);
  const dismissed = parseDismissed(useAppStore((s) => s.settings[NOTICES_DISMISSED_KEY]));

  const notices = suitableNotices(parseNoticesCache(cache), APP_VERSION, Date.now());

  return { notices, unread: notices.filter((n) => !dismissed.includes(n.id)) };
}

export function markNoticesRead(ids: string[]) {
  const { settings, saveSetting } = useAppStore.getState();

  saveSetting(NOTICES_DISMISSED_KEY, addDismissed(settings[NOTICES_DISMISSED_KEY], ids));
}

/** Запрос к сайту, пока компонент смонтирован; нужен один на приложение */
export function useNoticesRefresh() {
  useEffect(() => {
    let stopped = false;

    const refresh = async () => {
      const { rawNotices } = await fetchServerInfo();

      // Пока ждали ответа, уведомления выключили
      if (stopped) return;

      const { settings, saveSetting } = useAppStore.getState();

      // 2. Раньше самого ответа — иначе на миг непрочитанными стали бы все.
      if (settings[NOTICES_DISMISSED_KEY] === undefined) markNoticesRead(readOnFirstRun(parseNotices(rawNotices), APP_VERSION, Date.now()));

      // 3. Новый ответ вместо прежнего.
      saveSetting(NOTICES_CACHE_KEY, JSON.stringify(rawNotices));
    };

    // 1. Ошибка — только в лог.
    const run = () => void refresh().catch((e) => console.warn("server notices", e));

    run();

    const timer = setInterval(run, REFRESH_MS);

    return () => {
      stopped = true;

      clearInterval(timer);
    };
  }, []);
}
