import React, { useMemo } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  EditorLayer,
  Language,
  LayerAdjustments,
  LayerFilters,
} from '../types/editor';
import {
  ADJUSTMENT_PRESETS,
  computeRgbHistogram,
  createDefaultAdjustments,
  createDefaultFilters,
  hasAdjustmentsOrFilters,
} from '../utils/photoshopEngine';

interface AdjustmentsPanelProps {
  lang: Language;
  activeLayer: EditorLayer | undefined;
  compositeImageData: ImageData | null;
  onUpdateAdjustments: (
    adj: LayerAdjustments,
    flt: LayerFilters,
    commitHistory?: boolean
  ) => void;
  onBakeAdjustments: () => void;
}

function buildHistogramPath(values: number[], w: number, h: number): string {
  if (values.length === 0) return '';
  const step = w / Math.max(1, values.length - 1);
  let d = `M 0 ${h}`;
  values.forEach((v, i) => {
    const x = i * step;
    const y = h - Math.max(0, Math.min(1, v)) * (h - 4);
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  d += ` L ${w} ${h} Z`;
  return d;
}

export const AdjustmentsPanel: React.FC<AdjustmentsPanelProps> = ({
  lang,
  activeLayer,
  compositeImageData,
  onUpdateAdjustments,
  onBakeAdjustments,
}) => {
  const histogram = useMemo(() => {
    const src = compositeImageData || activeLayer?.imageData;
    if (!src) return null;
    return computeRgbHistogram(src);
  }, [compositeImageData, activeLayer?.imageData]);

  if (!activeLayer || activeLayer.type !== 'raster') {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed">
        {t(lang, 'adjustRasterOnly')}
      </div>
    );
  }

  const adj = activeLayer.adjustments;
  const flt = activeLayer.filters;
  const isDirty = hasAdjustmentsOrFilters(adj, flt);

  const setAdj = (key: keyof LayerAdjustments, value: number) => {
    onUpdateAdjustments({ ...adj, [key]: value }, flt, false);
  };

  const setFlt = (patch: Partial<LayerFilters>, commit = false) => {
    onUpdateAdjustments(adj, { ...flt, ...patch }, commit);
  };

  const renderSlider = (
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (val: number) => void
  ) => (
    <label className="block">
      <div className="flex justify-between text-xs font-medium text-slate-700">
        <span>{label}</span>
        <span className="font-mono-nums text-slate-500">
          {value > 0 ? `+${value}` : value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-blue-700 cursor-pointer"
      />
    </label>
  );

  return (
    <div className="space-y-4">
      {/* Live RGB Histogram */}
      {histogram && (
        <div className="rounded-xl border border-slate-200 bg-slate-900 p-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-300">
            <span>{t(lang, 'histogramLabel')}</span>
            <span className="font-mono-nums text-slate-400">RGB</span>
          </div>
          <svg
            viewBox="0 0 240 64"
            className="h-16 w-full overflow-hidden rounded bg-slate-950"
            preserveAspectRatio="none"
          >
            <path
              d={buildHistogramPath(histogram.r, 240, 64)}
              fill="rgba(239,68,68,0.35)"
            />
            <path
              d={buildHistogramPath(histogram.g, 240, 64)}
              fill="rgba(34,197,94,0.35)"
            />
            <path
              d={buildHistogramPath(histogram.b, 240, 64)}
              fill="rgba(59,130,246,0.35)"
            />
            <path
              d={buildHistogramPath(histogram.lum, 240, 64)}
              fill="rgba(248,250,252,0.22)"
            />
          </svg>
        </div>
      )}

      {/* 1-Click Presets */}
      <div>
        <span className="block text-xs font-bold text-slate-800 mb-2">
          {t(lang, 'presetsLabel')}
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {ADJUSTMENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onUpdateAdjustments(
                  { ...createDefaultAdjustments(), ...preset.adjustments },
                  { ...createDefaultFilters(), ...preset.filters },
                  true
                )
              }
              className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:border-blue-600 hover:bg-blue-50/50 cursor-pointer truncate"
            >
              {lang === 'bn' ? preset.labelBn : preset.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* Tone & Exposure */}
      <div className="space-y-3 border-t border-slate-200 pt-3">
        {renderSlider(t(lang, 'brightnessLabel'), adj.brightness, -100, 100, (v) =>
          setAdj('brightness', v)
        )}
        {renderSlider(t(lang, 'contrastLabel'), adj.contrast, -100, 100, (v) =>
          setAdj('contrast', v)
        )}
        {renderSlider(t(lang, 'exposureLabel'), adj.exposure, -100, 100, (v) =>
          setAdj('exposure', v)
        )}
        {renderSlider(t(lang, 'highlightsLabel'), adj.highlights, -100, 100, (v) =>
          setAdj('highlights', v)
        )}
        {renderSlider(t(lang, 'shadowsLabel'), adj.shadows, -100, 100, (v) =>
          setAdj('shadows', v)
        )}
      </div>

      {/* Color & White Balance */}
      <div className="space-y-3 border-t border-slate-200 pt-3">
        {renderSlider(t(lang, 'saturationLabel'), adj.saturation, -100, 100, (v) =>
          setAdj('saturation', v)
        )}
        {renderSlider(t(lang, 'vibranceLabel'), adj.vibrance, -100, 100, (v) =>
          setAdj('vibrance', v)
        )}
        {renderSlider(t(lang, 'hueLabel'), adj.hue, -180, 180, (v) =>
          setAdj('hue', v)
        )}
        {renderSlider(
          t(lang, 'temperatureLabel'),
          adj.temperature,
          -100,
          100,
          (v) => setAdj('temperature', v)
        )}
        {renderSlider(t(lang, 'tintLabel'), adj.tint, -100, 100, (v) =>
          setAdj('tint', v)
        )}
      </div>

      {/* RGB Color Balance */}
      <div className="space-y-2.5 border-t border-slate-200 pt-3">
        <span className="block text-xs font-bold text-slate-800">
          {t(lang, 'colorBalanceTitle')}
        </span>
        {renderSlider('Red / Cyan', adj.redBalance, -50, 50, (v) =>
          setAdj('redBalance', v)
        )}
        {renderSlider('Green / Magenta', adj.greenBalance, -50, 50, (v) =>
          setAdj('greenBalance', v)
        )}
        {renderSlider('Blue / Yellow', adj.blueBalance, -50, 50, (v) =>
          setAdj('blueBalance', v)
        )}
      </div>

      {/* Filters & Effects */}
      <div className="space-y-3 border-t border-slate-200 pt-3">
        <span className="block text-xs font-bold text-slate-800">
          {t(lang, 'filtersTitle')}
        </span>
        {renderSlider(`${t(lang, 'blurLabel')} (px)`, flt.blur, 0, 20, (v) =>
          setFlt({ blur: v })
        )}
        {renderSlider(t(lang, 'sharpenLabel'), flt.sharpen, 0, 100, (v) =>
          setFlt({ sharpen: v })
        )}
        {renderSlider(t(lang, 'vignetteLabel'), flt.vignette, 0, 100, (v) =>
          setFlt({ vignette: v })
        )}

        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setFlt({ grayscale: !flt.grayscale }, true)}
            className={`min-h-[36px] rounded-lg border px-2 text-xs font-medium cursor-pointer truncate ${
              flt.grayscale
                ? 'border-blue-700 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {t(lang, 'grayscaleLabel')}
          </button>
          <button
            type="button"
            onClick={() => setFlt({ sepia: !flt.sepia }, true)}
            className={`min-h-[36px] rounded-lg border px-2 text-xs font-medium cursor-pointer truncate ${
              flt.sepia
                ? 'border-blue-700 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {t(lang, 'sepiaLabel')}
          </button>
          <button
            type="button"
            onClick={() => setFlt({ invert: !flt.invert }, true)}
            className={`min-h-[36px] rounded-lg border px-2 text-xs font-medium cursor-pointer truncate ${
              flt.invert
                ? 'border-blue-700 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {t(lang, 'invertLabel')}
          </button>
        </div>
      </div>

      {/* Action Buttons: Reset & Bake */}
      {isDirty && (
        <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() =>
              onUpdateAdjustments(
                createDefaultAdjustments(),
                createDefaultFilters(),
                true
              )
            }
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t(lang, 'resetAdjustBtn')}</span>
          </button>
          <button
            type="button"
            onClick={onBakeAdjustments}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span className="truncate">{t(lang, 'applyAdjustBtn')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
