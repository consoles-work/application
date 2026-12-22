import { useTranslation } from "react-i18next";
import { KEY_SOUND_KEY, KEY_VOLUME_KEY } from "../hooks/useKeySounds";
import { KEY_VOLUME, keyVolume, playKey, setKeyVolume } from "../lib/typing/sound";
import { Toggle } from "./Toggle";

// ══════════════════════════════════════
// KeySoundSetting — звук клавиш в «Настройки → Интерфейс»
// ══════════════════════════════════════
// 1. Переключатель: по умолчанию включено.
// 2. Звук включён — ползунок громкости; каждый шаг играет пробный щелчок.

export function KeySoundSetting({ settings, onChange }: { settings: Record<string, string>; onChange: (key: string, value: string) => void }) {
  const { t } = useTranslation();
  const enabled = settings[KEY_SOUND_KEY] !== "false";
  const volume = keyVolume(settings[KEY_VOLUME_KEY]);
  const volumeLabel = t("settings.keySoundVolume", { percent: volume });

  const changeVolume = (value: string) => {
    setKeyVolume(value);
    playKey("a");
    onChange(KEY_VOLUME_KEY, value);
  };

  return (
    <div>
      <label className="flex items-center justify-between cursor-pointer">
        <span className="text-xs font-medium text-text-secondary">{t("settings.keySound")}</span>
        <Toggle on={enabled} onClick={() => onChange(KEY_SOUND_KEY, String(!enabled))} />
      </label>
      <p className="text-2xs text-text-muted mt-1">{t("settings.keySoundNote")}</p>

      {enabled && (
        <div className="mt-2">
          <span className="block text-2xs text-text-muted mb-1">{volumeLabel}</span>
          <input
            type="range"
            aria-label={volumeLabel}
            min={KEY_VOLUME.min}
            max={KEY_VOLUME.max}
            step={KEY_VOLUME.step}
            value={volume}
            onChange={(e) => changeVolume(e.target.value)}
            className="w-full accent-accent"
          />
        </div>
      )}
    </div>
  );
}
