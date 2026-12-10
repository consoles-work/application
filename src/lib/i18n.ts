import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ru from "../locales/ru.json";
import en from "../locales/en.json";
import zh from "../locales/zh.json";
import fr from "../locales/fr.json";
import kk from "../locales/kk.json";

/** Язык, пока пользователь не выбрал свой в настройках (`ui.language` нет) */
export const DEFAULT_LANGUAGE = "en";

i18n.use(initReactI18next).init({
  resources: {
    ru: { translation: ru },
    en: { translation: en },
    zh: { translation: zh },
    fr: { translation: fr },
    kk: { translation: kk },
  },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
