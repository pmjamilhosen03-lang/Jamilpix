import React from 'react';
import {
  AlertTriangle,
  Download,
  FolderDown,
  ImagePlus,
  Lock,
  Pipette,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { SIZE_PRESETS, t } from '../i18n/translations';
import type {
  AutoGraphicSettings,
  BackgroundOption,
  BackgroundSettings,
  EditorLayer,
  ExportSettings,
  FitMode,
  InkColorMode,
  KeepRect,
  Language,
  LayerAdjustments,
  LayerFilters,
  RemovalMode,
  ResizeSettings,
  SignatureSettings,
  SizeUnit,
} from '../types/editor';
import { formatBytes, pxToUnit, unitToPx } from '../utils/imageProcessing';
import { AdjustmentsPanel } from './AdjustmentsPanel';
import { LayerPanel } from './LayerPanel';

export type InspectorTab = 'layers' | 'remove' | 'adjust' | 'size' | 'export';

interface InspectorPanelsProps {
  lang: Language;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  // Layers
  layers: EditorLayer[];
  activeLayerId: string;
  compositeImageData: ImageData | null;
  onSelectLayer: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onUpdateLayer: (
    id: string,
    patch: Partial<EditorLayer>,
    commitHistory?: boolean
  ) => void;
  onAddEmptyLayer: () => void;
  onAddImageLayer: (file: File) => void;
  onAddTextLayer: () => void;
  onDuplicateLayer: (id: string) => void;
  onMoveLayerOrder: (id: string, dir: 'up' | 'down') => void;
  onMergeDown: (id: string) => void;
  onFlattenAll: () => void;
  onDeleteLayer: (id: string) => void;
  // Adjustments
  onUpdateAdjustments: (
    adj: LayerAdjustments,
    flt: LayerFilters,
    commitHistory?: boolean
  ) => void;
  onBakeAdjustments: () => void;
  // Remove BG
  removalMode: RemovalMode;
  onChangeRemovalMode: (mode: RemovalMode) => void;
  signatureSettings: SignatureSettings;
  onChangeSignatureSettings: (s: SignatureSettings) => void;
  autoGraphicSettings: AutoGraphicSettings;
  onChangeAutoGraphicSettings: (s: AutoGraphicSettings) => void;
  keepRect: KeepRect | null;
  onClearKeepRect: () => void;
  onStartEyedropper: () => void;
  onRequestCloudAI: () => void;
  isProcessingAI: boolean;
  aiError: string | null;
  // Backdrop & Size
  background: BackgroundSettings;
  onChangeBackground: (b: BackgroundSettings) => void;
  onResetPosition: () => void;
  resize: ResizeSettings;
  onChangeResize: (r: ResizeSettings) => void;
  baseWidthPx: number;
  baseHeightPx: number;
  // Export & Project Save
  exportSettings: ExportSettings;
  onChangeExportSettings: (e: ExportSettings) => void;
  imageHasTransparency: boolean;
  estimatedSizeBytes: number | null;
  isExporting: boolean;
  onDownload: () => void;
  onSaveProjectFile: () => void;
}

const DPI_PRESETS = [72, 96, 150, 300, 600];
const COLOR_SWATCHES = ['#ffffff', '#000000', '#f8fafc', '#dbeafe', '#fee2e2', '#fef3c7'];

export const InspectorPanels: React.FC<InspectorPanelsProps> = ({
  lang,
  activeTab,
  onChangeTab,
  layers,
  activeLayerId,
  compositeImageData,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onUpdateLayer,
  onAddEmptyLayer,
  onAddImageLayer,
  onAddTextLayer,
  onDuplicateLayer,
  onMoveLayerOrder,
  onMergeDown,
  onFlattenAll,
  onDeleteLayer,
  onUpdateAdjustments,
  onBakeAdjustments,
  removalMode,
  onChangeRemovalMode,
  signatureSettings,
  onChangeSignatureSettings,
  autoGraphicSettings,
  onChangeAutoGraphicSettings,
  keepRect,
  onClearKeepRect,
  onStartEyedropper,
  onRequestCloudAI,
  isProcessingAI,
  aiError,
  background,
  onChangeBackground,
  onResetPosition,
  resize,
  onChangeResize,
  baseWidthPx,
  baseHeightPx,
  exportSettings,
  onChangeExportSettings,
  imageHasTransparency,
  estimatedSizeBytes,
  isExporting,
  onDownload,
  onSaveProjectFile,
}) => {
  const aspectRatio = baseWidthPx / Math.max(1, baseHeightPx);
  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[0];

  const handleUnitChange = (newUnit: SizeUnit) => {
    const curPxW = unitToPx(resize.widthValue, resize.unit, resize.dpi);
    const curPxH = unitToPx(resize.heightValue, resize.unit, resize.dpi);
    onChangeResize({
      ...resize,
      unit: newUnit,
      widthValue: pxToUnit(curPxW, newUnit, resize.dpi),
      heightValue: pxToUnit(curPxH, newUnit, resize.dpi),
    });
  };

  const handleDpiChange = (newDpi: number) => {
    const safeDpi = Math.max(10, Math.min(2400, newDpi || 96));
    if (resize.unit === 'px') {
      onChangeResize({ ...resize, dpi: safeDpi });
    } else {
      const curPxW = unitToPx(resize.widthValue, resize.unit, resize.dpi);
      const curPxH = unitToPx(resize.heightValue, resize.unit, resize.dpi);
      onChangeResize({
        ...resize,
        dpi: safeDpi,
        widthValue: pxToUnit(curPxW, resize.unit, safeDpi),
        heightValue: pxToUnit(curPxH, resize.unit, safeDpi),
      });
    }
  };

  const handleWidthInput = (raw: string) => {
    const val = parseFloat(raw);
    if (isNaN(val) || val <= 0) {
      onChangeResize({ ...resize, widthValue: 0 });
      return;
    }
    if (resize.lockAspectRatio) {
      const newH =
        resize.unit === 'px'
          ? Math.max(1, Math.round(val / aspectRatio))
          : Number((val / aspectRatio).toFixed(2));
      onChangeResize({ ...resize, widthValue: val, heightValue: newH });
    } else {
      onChangeResize({ ...resize, widthValue: val });
    }
  };

  const handleHeightInput = (raw: string) => {
    const val = parseFloat(raw);
    if (isNaN(val) || val <= 0) {
      onChangeResize({ ...resize, heightValue: 0 });
      return;
    }
    if (resize.lockAspectRatio) {
      const newW =
        resize.unit === 'px'
          ? Math.max(1, Math.round(val * aspectRatio))
          : Number((val * aspectRatio).toFixed(2));
      onChangeResize({ ...resize, widthValue: newW, heightValue: val });
    } else {
      onChangeResize({ ...resize, heightValue: val });
    }
  };

  const finalOutW = resize.enabled
    ? unitToPx(resize.widthValue, resize.unit, resize.dpi)
    : baseWidthPx;
  const finalOutH = resize.enabled
    ? unitToPx(resize.heightValue, resize.unit, resize.dpi)
    : baseHeightPx;

  return (
    <aside className="flex w-full flex-col border-t border-slate-200 bg-white lg:w-[376px] lg:shrink-0 lg:border-t-0 lg:border-l">
      {/* 5-Tab Photoshop Inspector Navigation */}
      <div
        role="tablist"
        className="grid grid-cols-5 border-b border-slate-200 bg-slate-50 p-1 gap-0.5"
      >
        {(
          [
            ['layers', t(lang, 'tabLayers')],
            ['remove', t(lang, 'tabRemove')],
            ['adjust', t(lang, 'tabAdjust')],
            ['size', t(lang, 'tabResize')],
            ['export', t(lang, 'tabExport')],
          ] as Array<[InspectorTab, string]>
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            role="tab"
            aria-selected={activeTab === tabKey}
            onClick={() => onChangeTab(tabKey)}
            className={`min-h-[40px] rounded-lg px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
              activeTab === tabKey
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* TAB 1: LAYERS */}
        {activeTab === 'layers' && (
          <LayerPanel
            lang={lang}
            layers={layers}
            activeLayerId={activeLayerId}
            onSelectLayer={onSelectLayer}
            onToggleVisibility={onToggleVisibility}
            onToggleLock={onToggleLock}
            onUpdateLayer={onUpdateLayer}
            onAddEmptyLayer={onAddEmptyLayer}
            onAddImageLayer={onAddImageLayer}
            onAddTextLayer={onAddTextLayer}
            onDuplicateLayer={onDuplicateLayer}
            onMoveLayerOrder={onMoveLayerOrder}
            onMergeDown={onMergeDown}
            onFlattenAll={onFlattenAll}
            onDeleteLayer={onDeleteLayer}
          />
        )}

        {/* TAB 2: REMOVE BACKGROUND */}
        {activeTab === 'remove' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
              {(
                [
                  ['signature', t(lang, 'modeSignature')],
                  ['auto-graphic', t(lang, 'modeAutoGraphic')],
                  ['cloud-ai', t(lang, 'modeCloudAI')],
                ] as Array<[RemovalMode, string]>
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => onChangeRemovalMode(modeKey)}
                  className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                    removalMode === modeKey
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {removalMode === 'signature' && (
              <div className="space-y-4">
                <div className="text-xs text-slate-600 leading-relaxed">
                  <span className="font-semibold text-emerald-700">
                    {t(lang, 'localBadge')}
                  </span>{' '}
                  · {t(lang, 'signatureHint')}
                </div>

                <div className="space-y-3.5">
                  <label className="block">
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{t(lang, 'sensitivityLabel')}</span>
                      <span className="font-mono-nums">
                        {signatureSettings.sensitivity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={signatureSettings.sensitivity}
                      onChange={(e) =>
                        onChangeSignatureSettings({
                          ...signatureSettings,
                          sensitivity: Number(e.target.value),
                        })
                      }
                      className="mt-1.5 w-full accent-blue-700 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{t(lang, 'edgeSmoothLabel')}</span>
                      <span className="font-mono-nums">
                        {signatureSettings.edgeSmoothness}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={signatureSettings.edgeSmoothness}
                      onChange={(e) =>
                        onChangeSignatureSettings({
                          ...signatureSettings,
                          edgeSmoothness: Number(e.target.value),
                        })
                      }
                      className="mt-1.5 w-full accent-blue-700 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{t(lang, 'noiseCleanLabel')}</span>
                      <span className="font-mono-nums">
                        {signatureSettings.noiseCleanup}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={signatureSettings.noiseCleanup}
                      onChange={(e) =>
                        onChangeSignatureSettings({
                          ...signatureSettings,
                          noiseCleanup: Number(e.target.value),
                        })
                      }
                      className="mt-1.5 w-full accent-blue-700 cursor-pointer"
                    />
                  </label>
                </div>

                {keepRect && (
                  <div className="space-y-2 border-t border-slate-200 pt-3">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={signatureSettings.isolateKeepBox}
                        onChange={(e) =>
                          onChangeSignatureSettings({
                            ...signatureSettings,
                            isolateKeepBox: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-700"
                      />
                      <span>{t(lang, 'isolateKeepBoxLabel')}</span>
                    </label>
                    <button
                      type="button"
                      onClick={onClearKeepRect}
                      className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                    >
                      {t(lang, 'clearKeepBoxBtn')}
                    </button>
                  </div>
                )}

                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      {t(lang, 'inkAdjustTitle')}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {t(lang, 'inkAdjustHint')}
                    </p>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={signatureSettings.enhanceContrast}
                      onChange={(e) =>
                        onChangeSignatureSettings({
                          ...signatureSettings,
                          enhanceContrast: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    <span>{t(lang, 'enhanceContrastLabel')}</span>
                  </label>

                  {signatureSettings.enhanceContrast && (
                    <label className="block">
                      <div className="flex justify-between text-xs text-slate-600">
                        <span>{t(lang, 'contrastAmountLabel')}</span>
                        <span className="font-mono-nums">
                          {signatureSettings.contrastAmount}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={signatureSettings.contrastAmount}
                        onChange={(e) =>
                          onChangeSignatureSettings({
                            ...signatureSettings,
                            contrastAmount: Number(e.target.value),
                          })
                        }
                        className="mt-1 w-full accent-blue-700 cursor-pointer"
                      />
                    </label>
                  )}

                  <div>
                    <p className="mb-2 text-xs font-medium text-slate-700">
                      {t(lang, 'inkColorLabel')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['original', t(lang, 'inkOriginal')],
                          ['black', t(lang, 'inkBlack')],
                          ['royal-blue', t(lang, 'inkBlue')],
                          ['crimson', t(lang, 'inkCrimson')],
                          ['custom', t(lang, 'inkCustom')],
                        ] as Array<[InkColorMode, string]>
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() =>
                            onChangeSignatureSettings({
                              ...signatureSettings,
                              inkColorMode: mode,
                            })
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            signatureSettings.inkColorMode === mode
                              ? 'border-blue-700 bg-blue-50 text-blue-800'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {signatureSettings.inkColorMode === 'custom' && (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="color"
                          value={signatureSettings.customInkColor}
                          onChange={(e) =>
                            onChangeSignatureSettings({
                              ...signatureSettings,
                              customInkColor: e.target.value,
                            })
                          }
                          className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
                        />
                        <span className="font-mono-nums text-xs text-slate-600">
                          {signatureSettings.customInkColor}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {removalMode === 'auto-graphic' && (
              <div className="space-y-4">
                <div className="text-xs text-slate-600 leading-relaxed">
                  <span className="font-semibold text-emerald-700">
                    {t(lang, 'localBadge')}
                  </span>{' '}
                  · {t(lang, 'autoGraphicHint')}
                </div>

                <label className="block">
                  <div className="flex justify-between text-xs font-medium text-slate-700">
                    <span>{t(lang, 'toleranceLabel')}</span>
                    <span className="font-mono-nums">
                      {autoGraphicSettings.tolerance}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={90}
                    value={autoGraphicSettings.tolerance}
                    onChange={(e) =>
                      onChangeAutoGraphicSettings({
                        ...autoGraphicSettings,
                        tolerance: Number(e.target.value),
                      })
                    }
                    className="mt-1.5 w-full accent-blue-700 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs font-medium text-slate-700">
                    <span>{t(lang, 'featherLabel')}</span>
                    <span className="font-mono-nums">
                      {autoGraphicSettings.edgeFeather}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={autoGraphicSettings.edgeFeather}
                    onChange={(e) =>
                      onChangeAutoGraphicSettings({
                        ...autoGraphicSettings,
                        edgeFeather: Number(e.target.value),
                      })
                    }
                    className="mt-1.5 w-full accent-blue-700 cursor-pointer"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoGraphicSettings.contiguous}
                    onChange={(e) =>
                      onChangeAutoGraphicSettings({
                        ...autoGraphicSettings,
                        contiguous: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span>{t(lang, 'contiguousLabel')}</span>
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onStartEyedropper}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Pipette className="h-3.5 w-3.5" />
                    <span>{t(lang, 'pickBgColorBtn')}</span>
                  </button>
                  {autoGraphicSettings.targetBgColor && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAutoGraphicSettings({
                          ...autoGraphicSettings,
                          targetBgColor: null,
                        })
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <span>{t(lang, 'resetBgColorBtn')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {removalMode === 'cloud-ai' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-amber-700">
                    {t(lang, 'cloudBadge')}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-slate-900">
                    {t(lang, 'cloudAiTitle')}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {t(lang, 'cloudAiDesc')}
                  </p>
                </div>

                {aiError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-2"
                  >
                    <p>{aiError}</p>
                    <button
                      type="button"
                      onClick={onRequestCloudAI}
                      className="font-semibold underline cursor-pointer"
                    >
                      {t(lang, 'retryBtn')}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isProcessingAI}
                  onClick={onRequestCloudAI}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {isProcessingAI
                      ? t(lang, 'processingAiMsg')
                      : t(lang, 'runCloudAiBtn')}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ADJUSTMENTS & FILTERS */}
        {activeTab === 'adjust' && (
          <AdjustmentsPanel
            lang={lang}
            activeLayer={activeLayer}
            compositeImageData={compositeImageData}
            onUpdateAdjustments={onUpdateAdjustments}
            onBakeAdjustments={onBakeAdjustments}
          />
        )}

        {/* TAB 4: BACKDROP & RESIZE CONVERTER */}
        {activeTab === 'size' && (
          <div className="space-y-5">
            {/* Backdrop Section */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-slate-900">
                {t(lang, 'tabBackground')}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['transparent', t(lang, 'bgTransparent')],
                    ['white', t(lang, 'bgWhite')],
                    ['black', t(lang, 'bgBlack')],
                    ['custom-color', t(lang, 'bgCustomColor')],
                  ] as Array<[BackgroundOption, string]>
                ).map(([opt, label]) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      onChangeBackground({ ...background, option: opt })
                    }
                    className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold text-left transition-colors cursor-pointer ${
                      background.option === opt
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {background.option === 'custom-color' && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={background.customColor}
                      onChange={(e) =>
                        onChangeBackground({
                          ...background,
                          customColor: e.target.value,
                        })
                      }
                      className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={background.customColor}
                      onChange={(e) =>
                        onChangeBackground({
                          ...background,
                          customColor: e.target.value,
                        })
                      }
                      className="font-mono-nums w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={hex}
                        onClick={() =>
                          onChangeBackground({
                            ...background,
                            customColor: hex,
                          })
                        }
                        className="h-6 w-6 rounded-md border border-slate-300 cursor-pointer"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{t(lang, 'uploadBgImageBtn')}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          onChangeBackground({
                            ...background,
                            option: 'custom-image',
                            customImageUrl: reader.result,
                          });
                        }
                      };
                      reader.readAsDataURL(file);
                      e.target.value = '';
                    }}
                  />
                </label>

                {background.customImageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBackground({
                        ...background,
                        option: 'transparent',
                        customImageUrl: null,
                      })
                    }
                    className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onResetPosition}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t(lang, 'resetPositionBtn')}</span>
                </button>
              </div>
            </div>

            {/* Resize Converter Section */}
            <div className="space-y-4 border-t border-slate-200 pt-4">
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
                <span className="text-xs font-bold text-slate-900">
                  {t(lang, 'enableCustomSize')}
                </span>
                <input
                  type="checkbox"
                  checked={resize.enabled}
                  onChange={(e) =>
                    onChangeResize({
                      ...resize,
                      enabled: e.target.checked,
                      widthValue:
                        resize.widthValue ||
                        pxToUnit(baseWidthPx, resize.unit, resize.dpi),
                      heightValue:
                        resize.heightValue ||
                        pxToUnit(baseHeightPx, resize.unit, resize.dpi),
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-700"
                />
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t(lang, 'presetLabel')}
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    const preset = SIZE_PRESETS.find((p) => p.id === e.target.value);
                    if (!preset) return;
                    onChangeResize({
                      ...resize,
                      enabled: true,
                      unit: preset.unit,
                      dpi: preset.dpi,
                      widthValue: preset.width,
                      heightValue: preset.height,
                      lockAspectRatio: false,
                    });
                  }}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value="">{t(lang, 'selectPresetPlaceholder')}</option>
                  {SIZE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {lang === 'bn' ? p.labelBn : p.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    {t(lang, 'unitLabel')}
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                    {(['px', 'cm', 'mm'] as SizeUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => handleUnitChange(u)}
                        className={`min-h-[34px] rounded-md text-xs font-semibold uppercase cursor-pointer ${
                          resize.unit === u
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t(lang, 'dpiLabel')}
                  </label>
                  <select
                    value={DPI_PRESETS.includes(resize.dpi) ? resize.dpi : 'custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        handleDpiChange(Number(e.target.value));
                      }
                    }}
                    className="mt-1.5 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono-nums"
                  >
                    {DPI_PRESETS.map((d) => (
                      <option key={d} value={d}>
                        {d} DPI
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-11 items-end gap-2">
                <label className="col-span-5 block">
                  <span className="text-xs font-semibold text-slate-700">
                    {t(lang, 'widthLabel')} ({resize.unit})
                  </span>
                  <input
                    type="number"
                    step={resize.unit === 'px' ? 1 : 0.1}
                    min={resize.unit === 'px' ? 1 : 0.1}
                    value={resize.widthValue || ''}
                    onChange={(e) => handleWidthInput(e.target.value)}
                    onFocus={() => {
                      if (!resize.enabled)
                        onChangeResize({ ...resize, enabled: true });
                    }}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-nums text-sm text-slate-900"
                  />
                </label>

                <div className="col-span-1 flex justify-center pb-1">
                  <button
                    type="button"
                    title={t(lang, 'lockRatioLabel')}
                    aria-label={t(lang, 'lockRatioLabel')}
                    onClick={() =>
                      onChangeResize({
                        ...resize,
                        lockAspectRatio: !resize.lockAspectRatio,
                      })
                    }
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer ${
                      resize.lockAspectRatio
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-300 bg-white text-slate-500'
                    }`}
                  >
                    {resize.lockAspectRatio ? (
                      <Lock className="h-4 w-4" />
                    ) : (
                      <Unlock className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <label className="col-span-5 block">
                  <span className="text-xs font-semibold text-slate-700">
                    {t(lang, 'heightLabel')} ({resize.unit})
                  </span>
                  <input
                    type="number"
                    step={resize.unit === 'px' ? 1 : 0.1}
                    min={resize.unit === 'px' ? 1 : 0.1}
                    value={resize.heightValue || ''}
                    onChange={(e) => handleHeightInput(e.target.value)}
                    onFocus={() => {
                      if (!resize.enabled)
                        onChangeResize({ ...resize, enabled: true });
                    }}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono-nums text-sm text-slate-900"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {t(lang, 'fitModeLabel')}
                </label>
                <select
                  value={resize.fitMode}
                  onChange={(e) =>
                    onChangeResize({
                      ...resize,
                      enabled: true,
                      fitMode: e.target.value as FitMode,
                    })
                  }
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value="contain">{t(lang, 'fitContain')}</option>
                  <option value="cover">{t(lang, 'fitCover')}</option>
                  <option value="pad">{t(lang, 'fitPad')}</option>
                  <option value="crop">{t(lang, 'fitCrop')}</option>
                  <option value="resize-no-stretch">
                    {t(lang, 'fitResizeNoStretch')}
                  </option>
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">{t(lang, 'finalDimLabel')}</span>
                  <span className="font-mono-nums font-semibold text-slate-900">
                    {finalOutW} × {finalOutH} px
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Physical ({resize.dpi} DPI)</span>
                  <span className="font-mono-nums">
                    {pxToUnit(finalOutW, 'cm', resize.dpi)} ×{' '}
                    {pxToUnit(finalOutH, 'cm', resize.dpi)} cm
                  </span>
                </div>
                {estimatedSizeBytes !== null && (
                  <div className="flex justify-between pt-1 border-t border-slate-200">
                    <span className="text-slate-600">
                      {t(lang, 'estimatedSizeLabel')}
                    </span>
                    <span className="font-mono-nums font-semibold text-slate-900">
                      ~{formatBytes(estimatedSizeBytes)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: EXPORT & PROJECT SAVE */}
        {activeTab === 'export' && (
          <div className="space-y-4">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                {t(lang, 'formatLabel')}
              </span>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeExportSettings({ ...exportSettings, format: 'png' })
                  }
                  className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    exportSettings.format === 'png'
                      ? 'border-blue-700 bg-blue-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900">
                    {t(lang, 'pngTitle')}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {t(lang, 'pngDesc')}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChangeExportSettings({ ...exportSettings, format: 'webp' })
                  }
                  className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    exportSettings.format === 'webp'
                      ? 'border-blue-700 bg-blue-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900">
                    {t(lang, 'webpTitle')}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {t(lang, 'webpDesc')}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChangeExportSettings({ ...exportSettings, format: 'jpg' })
                  }
                  className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    exportSettings.format === 'jpg'
                      ? 'border-blue-700 bg-blue-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900">
                    {t(lang, 'jpgTitle')}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {t(lang, 'jpgDesc')}
                  </p>
                </button>
              </div>
            </div>

            {exportSettings.format === 'jpg' &&
              background.option === 'transparent' &&
              imageHasTransparency && (
                <div
                  role="alert"
                  className="flex gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      {t(lang, 'jpgTransparencyWarnTitle')}
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      {t(lang, 'jpgTransparencyWarnDesc')}
                    </p>
                  </div>
                </div>
              )}

            {(exportSettings.format === 'jpg' ||
              exportSettings.format === 'webp') && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                {exportSettings.format === 'jpg' &&
                  background.option === 'transparent' && (
                    <div>
                      <span className="block text-xs font-semibold text-slate-700">
                        {t(lang, 'jpgBgColorLabel')}
                      </span>
                      <div className="mt-1.5 flex items-center gap-2.5">
                        <input
                          type="color"
                          value={exportSettings.jpgBackgroundColor}
                          onChange={(e) =>
                            onChangeExportSettings({
                              ...exportSettings,
                              jpgBackgroundColor: e.target.value,
                            })
                          }
                          className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
                        />
                        {['#ffffff', '#f8fafc', '#000000'].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() =>
                              onChangeExportSettings({
                                ...exportSettings,
                                jpgBackgroundColor: c,
                              })
                            }
                            className="h-7 w-7 rounded border border-slate-300 cursor-pointer"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                <label className="block">
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <span>{t(lang, 'jpgQualityLabel')}</span>
                    <span className="font-mono-nums">
                      {exportSettings.jpgQuality}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={exportSettings.jpgQuality}
                    onChange={(e) =>
                      onChangeExportSettings({
                        ...exportSettings,
                        jpgQuality: Number(e.target.value),
                      })
                    }
                    className="mt-1.5 w-full accent-blue-700 cursor-pointer"
                  />
                </label>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">{t(lang, 'finalDimLabel')}</span>
                <span className="font-mono-nums font-semibold text-slate-900">
                  {finalOutW} × {finalOutH} px
                </span>
              </div>
              {estimatedSizeBytes !== null && (
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    {t(lang, 'estimatedSizeLabel')}
                  </span>
                  <span className="font-mono-nums font-semibold text-slate-900">
                    ~{formatBytes(estimatedSizeBytes)}
                  </span>
                </div>
              )}
            </div>

            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={exportSettings.autoTrim}
                onChange={(e) =>
                  onChangeExportSettings({
                    ...exportSettings,
                    autoTrim: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span>{t(lang, 'autoTrimLabel')}</span>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                {t(lang, 'fileNameLabel')}
              </span>
              <div className="mt-1.5 flex items-center rounded-lg border border-slate-300 bg-white pr-3">
                <input
                  type="text"
                  value={exportSettings.fileName}
                  onChange={(e) =>
                    onChangeExportSettings({
                      ...exportSettings,
                      fileName: e.target.value,
                    })
                  }
                  className="w-full min-h-[42px] rounded-l-lg px-3 py-2 text-sm text-slate-900 focus:outline-none"
                />
                <span className="font-mono-nums text-xs font-semibold uppercase text-slate-500">
                  .{exportSettings.format}
                </span>
              </div>
            </label>

            <button
              type="button"
              disabled={isExporting}
              onClick={onDownload}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>
                {isExporting
                  ? t(lang, 'downloadingMsg')
                  : t(lang, 'downloadNowBtn')}
              </span>
            </button>

            <div className="border-t border-slate-200 pt-3 space-y-2">
              <button
                type="button"
                onClick={onSaveProjectFile}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <FolderDown className="h-4 w-4" />
                <span>{t(lang, 'saveProjectBtn')}</span>
              </button>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {t(lang, 'saveProjectHint')}
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
