import React, { useState } from 'react';
import {
  Camera,
  ClipboardPaste,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  PenTool,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type { Language, RecentProject } from '../types/editor';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  lang: Language;
  onFileSelected: (file: File, forceSignatureMode?: boolean) => void;
  onOpenProjectFile: (file: File) => void;
  onCreateBlankCanvas: (
    name: string,
    width: number,
    height: number,
    bgFill: string | 'transparent'
  ) => void;
  onOpenCamera: () => void;
  onPasteClipboard: () => void;
  onLoadSample: (sampleUrl: string, name: string, signatureMode: boolean) => void;
  recentProjects: RecentProject[];
  onOpenRecent: (project: RecentProject) => void;
  onClearRecent: () => void;
  persistOptIn: boolean;
  onTogglePersistOptIn: (val: boolean) => void;
  errorMsg: string | null;
  onClearError: () => void;
  guideRef: React.RefObject<HTMLElement | null>;
}

const SAMPLE_SIGNATURE_URL =
  '/src/assets/images/sample_handwritten_signature_1796055194707.jpg';
const SAMPLE_OBJECT_URL =
  '/src/assets/images/sample_studio_object_1796055195668.jpg';

const BLANK_PRESETS = [
  { id: 'sq-1080', label: 'Square Social (1080 × 1080)', w: 1080, h: 1080 },
  { id: 'hd-1920', label: 'Full HD Banner (1920 × 1080)', w: 1920, h: 1080 },
  { id: 'a4-300', label: 'A4 Print 300DPI (2480 × 3508)', w: 2480, h: 3508 },
  { id: 'passport', label: 'Passport / Form (300 × 300)', w: 300, h: 300 },
];

export const HomeView: React.FC<HomeViewProps> = ({
  lang,
  onFileSelected,
  onOpenProjectFile,
  onCreateBlankCanvas,
  onOpenCamera,
  onPasteClipboard,
  onLoadSample,
  recentProjects,
  onOpenRecent,
  onClearRecent,
  persistOptIn,
  onTogglePersistOptIn,
  errorMsg,
  onClearError,
  guideRef,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isBlankModalOpen, setIsBlankModalOpen] = useState(false);
  const [docName, setDocName] = useState('jamilpix-design');
  const [docW, setDocW] = useState(1080);
  const [docH, setDocH] = useState(1080);
  const [fillMode, setFillMode] = useState<
    'white' | 'transparent' | 'black' | 'custom'
  >('white');
  const [customFill, setCustomFill] = useState('#f8fafc');

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.jamilpix')) {
      onOpenProjectFile(file);
    } else {
      onFileSelected(file, false);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.max(16, Math.min(4096, Math.round(docW) || 1080));
    const h = Math.max(16, Math.min(4096, Math.round(docH) || 1080));
    const bg =
      fillMode === 'transparent'
        ? 'transparent'
        : fillMode === 'white'
        ? '#ffffff'
        : fillMode === 'black'
        ? '#000000'
        : customFill;
    setIsBlankModalOpen(false);
    onCreateBlankCanvas(docName.trim() || 'jamilpix-design', w, h, bg);
  };

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:py-12">
      {/* Hero & Primary Workspace Entry */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-bold leading-[1.2] tracking-tight text-slate-900 text-balance">
              {t(lang, 'heroTitle')}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-slate-600">
              {t(lang, 'heroSubtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <PWAInstallButton lang={lang} />
              <button
                type="button"
                onClick={() => setIsBlankModalOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <FilePlus2 className="h-4 w-4 text-blue-700" />
                <span>{t(lang, 'newBlankCanvasBtn')}</span>
              </button>

              <label className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer">
                <Layers className="h-4 w-4 text-slate-600" />
                <span>{t(lang, 'openProjectBtn')}</span>
                <input
                  type="file"
                  accept=".jamilpix,.json,application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onOpenProjectFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {/* Drag & Drop Upload Box */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`relative rounded-2xl border-2 border-dashed p-6 sm:p-8 transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-slate-300 bg-white hover:border-slate-400'
            }`}
          >
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
                <Upload className="h-6 w-6" />
              </div>
              <p className="mt-4 text-base font-semibold text-slate-900">
                {t(lang, 'dropTitle')}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                {t(lang, 'dropHint')}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <label className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer">
                  <FolderOpen className="h-4 w-4" />
                  <span>{t(lang, 'browseComputer')}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onFileSelected(f, false);
                      e.target.value = '';
                    }}
                  />
                </label>

                <label className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer sm:hidden">
                  <ImageIcon className="h-4 w-4" />
                  <span>{t(lang, 'galleryMobile')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onFileSelected(f, false);
                      e.target.value = '';
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={onOpenCamera}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  <span>{t(lang, 'openCamera')}</span>
                </button>

                <button
                  type="button"
                  onClick={onPasteClipboard}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="h-4 w-4" />
                  <span>{t(lang, 'pasteClipboard')}</span>
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={onClearError}
                className="text-xs font-semibold underline cursor-pointer shrink-0"
              >
                OK
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Signature Extraction Shortcut + Quick Sample Testing */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-6">
          <div>
            <div className="flex items-center gap-2.5 text-blue-700">
              <PenTool className="h-5 w-5" />
              <h2 className="text-lg font-bold text-slate-900">
                {t(lang, 'signatureShortcutTitle')}
              </h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t(lang, 'signatureShortcutDesc')}
            </p>

            <label className="mt-4 inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer">
              <PenTool className="h-4 w-4" />
              <span>{t(lang, 'signatureShortcutBtn')}</span>
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onFileSelected(f, true);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold text-slate-500">
              {t(lang, 'trySampleLabel')}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  onLoadSample(SAMPLE_SIGNATURE_URL, 'sample-signature', true)
                }
                className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left hover:border-blue-500 transition-colors cursor-pointer"
              >
                <div className="aspect-video w-full overflow-hidden bg-slate-100">
                  <img
                    src={SAMPLE_SIGNATURE_URL}
                    alt={t(lang, 'sampleSignature')}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                </div>
                <p className="p-2.5 text-xs font-medium text-slate-700 line-clamp-2">
                  {t(lang, 'sampleSignature')}
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  onLoadSample(SAMPLE_OBJECT_URL, 'vintage-camera', false)
                }
                className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left hover:border-blue-500 transition-colors cursor-pointer"
              >
                <div className="aspect-video w-full overflow-hidden bg-slate-100">
                  <img
                    src={SAMPLE_OBJECT_URL}
                    alt={t(lang, 'sampleObject')}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                </div>
                <p className="p-2.5 text-xs font-medium text-slate-700 line-clamp-2">
                  {t(lang, 'sampleObject')}
                </p>
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2.5 border-t border-slate-200 pt-4 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
            <span>{t(lang, 'privacyNoteShort')}</span>
          </div>
        </div>
      </section>

      {/* Recent Projects Section */}
      <section className="mt-12 border-t border-slate-200 pt-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t(lang, 'recentProjectsTitle')}
            </h2>
            <label className="mt-1 inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={persistOptIn}
                onChange={(e) => onTogglePersistOptIn(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>{t(lang, 'saveLocalLabel')}</span>
            </label>
          </div>

          {recentProjects.length > 0 && (
            <button
              type="button"
              onClick={onClearRecent}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t(lang, 'clearHistoryBtn')}</span>
            </button>
          )}
        </div>

        {recentProjects.length === 0 ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white px-6 py-8 text-center text-sm text-slate-500">
            {t(lang, 'recentEmpty')}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {recentProjects.map((proj) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => onOpenRecent(proj)}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left hover:border-blue-600 transition-colors cursor-pointer"
              >
                <div className="checkerboard-light aspect-square w-full overflow-hidden p-2">
                  <img
                    src={proj.thumbnailDataUrl}
                    alt={proj.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain group-hover:scale-105 transition-transform"
                  />
                </div>
                <div className="border-t border-slate-100 px-3 py-2">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {proj.name}
                  </p>
                  <p className="mt-0.5 font-mono-nums text-[11px] text-slate-500">
                    {proj.width} × {proj.height} px
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Guide */}
      <section ref={guideRef} className="mt-12 border-t border-slate-200 pt-8">
        <h2 className="text-lg font-bold text-slate-900">
          {t(lang, 'guideTitle')}
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">
              {t(lang, 'step1Title')}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t(lang, 'step1Desc')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">
              {t(lang, 'step2Title')}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t(lang, 'step2Desc')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">
              {t(lang, 'step3Title')}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t(lang, 'step3Desc')}
            </p>
          </div>
        </div>
      </section>

      {/* Blank Canvas Modal */}
      {isBlankModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {t(lang, 'blankModalTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setIsBlankModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                {t(lang, 'blankDocNameLabel')}
              </span>
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm"
              />
            </label>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t(lang, 'blankPresetLabel')}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {BLANK_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setDocW(p.w);
                      setDocH(p.h);
                    }}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium cursor-pointer ${
                      docW === p.w && docH === p.h
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  {t(lang, 'widthLabel')} (px)
                </span>
                <input
                  type="number"
                  min={16}
                  max={4096}
                  value={docW}
                  onChange={(e) => setDocW(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 font-mono-nums text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  {t(lang, 'heightLabel')} (px)
                </span>
                <input
                  type="number"
                  min={16}
                  max={4096}
                  value={docH}
                  onChange={(e) => setDocH(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 font-mono-nums text-sm"
                />
              </label>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t(lang, 'blankFillLabel')}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['white', t(lang, 'bgWhite')],
                    ['transparent', t(lang, 'bgTransparent')],
                    ['black', t(lang, 'bgBlack')],
                    ['custom', t(lang, 'inkCustom')],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFillMode(k)}
                    className={`min-h-[36px] rounded-lg border px-2 text-xs font-medium cursor-pointer truncate ${
                      fillMode === k
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              {fillMode === 'custom' && (
                <input
                  type="color"
                  value={customFill}
                  onChange={(e) => setCustomFill(e.target.value)}
                  className="mt-2 h-9 w-14 rounded border border-slate-300 cursor-pointer"
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBlankModalOpen(false)}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t(lang, 'cancelBtn')}
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-blue-700 px-5 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                {t(lang, 'blankCreateBtn')}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
