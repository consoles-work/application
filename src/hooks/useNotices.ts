// ══════════════════════════════════════
// useNotices — состояние уведомлений с сайта, общее для карточки и списка
// ══════════════════════════════════════
// Своего состояния нет: последний ответ сайта и прочитанные id лежат в
// настройках, поэтому карточка, число на колокольчике и список всегда
// согласованы, а после перезапуска работают и без сети.
//
// Запрос — при запуске и дальше всё время работы, по сроку следующего запроса.
// Срок сверяется с часами по таймеру и при возврате в окно: после сна или из
// трея таймеры WebKit могут не тикать, а часы остаются честными.
//  1. Сайт не ответил — молча: уведомления не повод отвлекать ошибкой,
//     остаются прежние, повтор раньше обычного (после сна сеть поднимается не
//     сразу). Первый запуск при этом ещё впереди.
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
const REFRESH_MS = 30 * 60_000;

/** Шаг 1: через сколько повторить неудачный запрос */
const RETRY_MS = 5 * 60_000;

/** Как часто сверять срок с часами */
const CHECK_MS = 60_000;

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
    let nextAt = 0;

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

    const check = () => {
      if (Date.now() < nextAt) return;

      nextAt = Date.now() + REFRESH_MS;

      // 1. Ошибка — только в лог.
      refresh().catch((e) => {
        console.warn("server notices", e);

        nextAt = Date.now() + RETRY_MS;
      });
    };

    check();

    const timer = setInterval(check, CHECK_MS);

    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);

    return () => {
      stopped = true;

      clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
}
