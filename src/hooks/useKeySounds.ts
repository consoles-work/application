// ══════════════════════════════════════
// useKeySounds — щелчки клавиш при наборе в любом месте главного окна
// ══════════════════════════════════════
// Один слушатель на окно: консоль (у xterm скрытое поле ввода), wiki, AI-чат,
// поиск, поля диалогов. Тренажёр печати — отдельное окно со своим звуком.
//  1. Звучит нажатие клавиши, а не появление текста: вставка, быстрые команды и
//     вывод терминала молчат.
//  2. Только там, где можно печатать: горячая клавиша или Enter на кнопке — молча.
//  3. Настройки (включён, громкость) читаются на каждом нажатии — действуют сразу.

import { useEffect } from "react";
import { keyPressChar, playKey, setKeyVolume } from "../lib/typing/sound";
import { useAppStore } from "../stores/appStore";

/** По умолчанию включено. Имя — с тех пор, когда звучала только консоль: сменить — потерять выбор пользователя */
export const KEY_SOUND_KEY = "terminal.keySound";

/** Громкость щелчков, % — общая с тренажёром печати */
export const KEY_VOLUME_KEY = "terminal.keySoundVolume";

/** Шаг 2: поля ввода; галочки, ползунки и прочие input без текста — нет */
const TYPING_TARGET = [
  "textarea:not([readonly])",
  `input:not([readonly])${["checkbox", "radio", "range", "color", "file", "button", "submit"].map((type) => `:not([type="${type}"])`).join("")}`,
  '[contenteditable="true"]',
].join(", ");

export function useKeySounds(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    const onKey = (e: KeyboardEvent) => {
      const ch = keyPressChar(e);

      if (ch === null || !(e.target instanceof Element) || !e.target.closest(TYPING_TARGET)) return;

      const { settings } = useAppStore.getState();

      if (settings[KEY_SOUND_KEY] === "false") return;

      setKeyVolume(settings[KEY_VOLUME_KEY]);
      playKey(ch);
    };

    // capture: xterm и редактор wiki останавливают всплытие обработанных клавиш
    window.addEventListener("keydown", onKey, true);

    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled]);
}
