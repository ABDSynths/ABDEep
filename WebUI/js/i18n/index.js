/**
 * ABDEep -- js/i18n/index.js
 * Live ES/EN internationalization for the ABDEep WebUI (shared 2-tier i18n).
 */

import { DEFAULT_STORAGE_KEY, createSynthI18n } from '@abdsynths/shared/i18n';
import { en } from './en.js';
import { es } from './es.js';

export const SUPPORTED_LOCALES = Object.freeze(['es', 'en']);

export const i18n = createSynthI18n({
  locales: { en, es },
  storageKey: DEFAULT_STORAGE_KEY,
  legacyStorageKeys: ['abdeep.locale'],
  defaultLocale: 'en',
  detectBrowserLocale: false,
});

i18n.initI18n();

function syncDocumentLang(locale) {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale;
  }
}

export const t = (key, vars) => i18n.t(key, vars);
export const getLocale = () => i18n.getLocale();

export const setLocale = (locale) => {
  const next = SUPPORTED_LOCALES.includes(locale) ? locale : getLocale();
  i18n.setLocale(next);
  syncDocumentLang(next);
  return next;
};

export const initI18n = (preferredLocale) => {
  const saved = preferredLocale || getLocale();
  return setLocale(SUPPORTED_LOCALES.includes(saved) ? saved : 'en');
};

export const onLocaleChange = (callback) => i18n.onLocaleChange(callback);

syncDocumentLang(getLocale());

export { en, es };
