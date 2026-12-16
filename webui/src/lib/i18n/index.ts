import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ar from "./translations/ar.json";
import ca from "./translations/ca.json";
import de from "./translations/de.json";
import en from "./translations/en.json";
import es from "./translations/es.json";
import fr from "./translations/fr.json";
import hi from "./translations/hi.json";
import ja from "./translations/ja.json";
import nl from "./translations/nl.json";
import pl from "./translations/pl.json";
import pt from "./translations/pt.json";
import ru from "./translations/ru.json";
import tr from "./translations/tr.json";
import uk from "./translations/uk.json";
import zh from "./translations/zh.json";

export const LANGUAGE_STORAGE_KEY = "bitmagnet-language";

export const availableLanguages = [
  { id: "ar", label: "العربية", rtl: true },
  { id: "ca", label: "Català", rtl: false },
  { id: "de", label: "Deutsch", rtl: false },
  { id: "en", label: "English", rtl: false },
  { id: "es", label: "Español", rtl: false },
  { id: "fr", label: "Français", rtl: false },
  { id: "hi", label: "हिन्दी", rtl: false },
  { id: "ja", label: "日本語", rtl: false },
  { id: "nl", label: "Nederlands", rtl: false },
  { id: "pl", label: "Polski", rtl: false },
  { id: "pt", label: "Português", rtl: false },
  { id: "ru", label: "Русский", rtl: false },
  { id: "tr", label: "Türkçe", rtl: false },
  { id: "uk", label: "Українська", rtl: false },
  { id: "zh", label: "中文", rtl: false },
] as const;

export type LanguageId = (typeof availableLanguages)[number]["id"];

const languageIds = new Set<string>(availableLanguages.map((l) => l.id));

const isSupportedLanguage = (
  lang: string | null | undefined,
): lang is LanguageId => Boolean(lang && languageIds.has(lang));

export function getInitialLanguage(): LanguageId {
  if (typeof localStorage !== "undefined") {
    try {
      const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (isSupportedLanguage(stored)) {
        return stored;
      }
    } catch {
      // ignore
    }
  }
  if (typeof navigator !== "undefined" && navigator.language) {
    const primary = navigator.language.split("-")[0];
    if (isSupportedLanguage(primary)) {
      return primary;
    }
  }
  return "en";
}

function applyDocumentDirection(lang: string): void {
  if (typeof document === "undefined") {
    return;
  }
  const meta = availableLanguages.find((l) => l.id === lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = meta?.rtl ? "rtl" : "ltr";
}

const resources = {
  ar: { translation: ar },
  ca: { translation: ca },
  de: { translation: de },
  en: { translation: en },
  es: { translation: es },
  fr: { translation: fr },
  hi: { translation: hi },
  ja: { translation: ja },
  nl: { translation: nl },
  pl: { translation: pl },
  pt: { translation: pt },
  ru: { translation: ru },
  tr: { translation: tr },
  uk: { translation: uk },
  zh: { translation: zh },
};

const initialLanguage = getInitialLanguage();

void i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
  returnNull: false,
  showSupportNotice: false,
});

applyDocumentDirection(initialLanguage);

export function setAppLanguage(lang: LanguageId): void {
  void i18n.changeLanguage(lang);
  applyDocumentDirection(lang);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }
}

export default i18n;
