import React from 'react';
import { Upload, Download } from 'lucide-react';
import { t } from '../i18n/translations';
import type { Language } from '../types/editor';

interface HeaderProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  hasActiveImage: boolean;
  onGoHome: () => void;
  onTriggerUpload: (signatureMode?: boolean) => void;
  onScrollToGuide: () => void;
  onJumpToExport: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  onToggleLang,
  hasActiveImage,
  onGoHome,
  onTriggerUpload,
  onScrollToGuide,
  onJumpToExport,
}) => {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded-md"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-white"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 17c3-5 6-8 8-8s2 4 4 4 3-3 4-5" />
              <path d="M3 20h18" />
              <rect x="3" y="3" width="18" height="14" rx="2" strokeOpacity="0.4" />
            </svg>
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {t(lang, 'brandName')}
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={onGoHome}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t(lang, 'navHome')}
          </button>
          <button
            type="button"
            onClick={() => onTriggerUpload(true)}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t(lang, 'navSignature')}
          </button>
          {!hasActiveImage && (
            <button
              type="button"
              onClick={onScrollToGuide}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(lang, 'navGuide')}
            </button>
          )}
        </nav>

        {/* Zone 3: Language toggle + Single primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Language"
            className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
          >
            <button
              type="button"
              onClick={() => onToggleLang('bn')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'bn'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('en')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'en'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
          </div>

          {hasActiveImage ? (
            <button
              type="button"
              onClick={onJumpToExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              <Download className="h-4 w-4" />
              <span>{t(lang, 'exportBtn')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onTriggerUpload(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              <Upload className="h-4 w-4" />
              <span className="hidden sm:inline">{t(lang, 'uploadBtn')}</span>
              <span className="sm:hidden">{t(lang, 'navEditor')}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
