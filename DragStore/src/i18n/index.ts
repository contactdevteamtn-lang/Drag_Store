import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { fr } from "./fr";
import { ar } from "./ar";

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: { fr: { translation: fr }, ar: { translation: ar } },
    lng: "fr",
    fallbackLng: "fr",
    interpolation: { escapeValue: false },
    initAsync: false,
  });
}

export default i18n;
