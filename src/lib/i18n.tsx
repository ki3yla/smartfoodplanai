import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'ms' | 'en';

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  tr: (ms: string, en: string) => string;
}

const STORAGE_KEY = 'smart_foodplan_lang_v2';

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === 'ms' ? 'ms' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (next: Lang) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'ms' ? 'en' : 'ms'));
  const tr = (ms: string, en: string) => (lang === 'en' ? en : ms);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, tr }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}

export function LanguageSwitch({
  compact = false,
  dark = false,
}: {
  compact?: boolean;
  dark?: boolean;
}) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language switch"
      className={`inline-flex items-center p-0.5 rounded-full shrink-0 border ${
        dark
          ? 'bg-white/10 border-white/15'
          : 'bg-slate-100 border-slate-200'
      } ${compact ? 'text-[11px]' : 'text-xs'}`}
    >
      <button
        type="button"
        onClick={() => setLang('ms')}
        className={`px-2.5 py-1 font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
          lang === 'ms'
            ? dark
              ? 'bg-[#16A34A] text-white'
              : 'bg-white text-[#15803D] shadow-xs'
            : dark
            ? 'text-stone-300 hover:text-white'
            : 'text-slate-600 hover:text-[#0F172A]'
        }`}
      >
        BM
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`px-2.5 py-1 font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
          lang === 'en'
            ? dark
              ? 'bg-[#16A34A] text-white'
              : 'bg-white text-[#15803D] shadow-xs'
            : dark
            ? 'text-stone-300 hover:text-white'
            : 'text-slate-600 hover:text-[#0F172A]'
        }`}
      >
        EN
      </button>
    </div>
  );
}
