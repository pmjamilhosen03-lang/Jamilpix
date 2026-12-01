import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  ImagePlus,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Shapes,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  BlendMode,
  EditorLayer,
  Language,
  ShapeKind,
} from '../types/editor';
import { BLEND_MODES } from '../utils/photoshopEngine';

interface LayerPanelProps {
  lang: Language;
  layers: EditorLayer[];
  activeLayerId: string;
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
}

const FONT_FAMILIES = [
  'Hind Siliguri, sans-serif',
  'Inter, sans-serif',
  'Georgia, serif',
  'Courier New, monospace',
  'Impact, sans-serif',
];

export const LayerPanel: React.FC<LayerPanelProps> = ({
  lang,
  layers,
  activeLayerId,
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
}) => {
  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[0];
  const activeIdx = layers.findIndex((l) => l.id === activeLayer?.id);

  // Display top-to-bottom (last rendered = top of Photoshop stack)
  const displayLayers = [...layers].reverse();

  return (
    <div className="space-y-4">
      {/* Add Layer Actions */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onAddEmptyLayer}
          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{t(lang, 'addEmptyLayer')}</span>
        </button>

        <label className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer">
          <ImagePlus className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{t(lang, 'addImageLayer')}</span>
          <input
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onAddImageLayer(file);
              e.target.value = '';
            }}
          />
        </label>

        <button
          type="button"
          onClick={onAddTextLayer}
          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
        >
          <Type className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{t(lang, 'addTextLayer')}</span>
        </button>
      </div>

      {/* Active Layer Blend Mode & Opacity */}
      {activeLayer && (
        <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t(lang, 'blendModeLabel')}
            </span>
            <select
              value={activeLayer.blendMode}
              onChange={(e) =>
                onUpdateLayer(
                  activeLayer.id,
                  { blendMode: e.target.value as BlendMode },
                  true
                )
              }
              className="w-full min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800"
            >
              {BLEND_MODES.map((bm) => (
                <option key={bm.value} value={bm.value}>
                  {lang === 'bn' ? bm.labelBn : bm.labelEn}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
              <span>{t(lang, 'opacityLabel')}</span>
              <span className="font-mono-nums">{activeLayer.opacity}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={activeLayer.opacity}
              onChange={(e) =>
                onUpdateLayer(
                  activeLayer.id,
                  { opacity: Number(e.target.value) },
                  false
                )
              }
              onPointerUp={() =>
                onUpdateLayer(activeLayer.id, {}, true)
              }
              className="mt-1.5 w-full accent-blue-700 cursor-pointer"
            />
          </label>
        </div>
      )}

      {/* Layer Stack List */}
      <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {displayLayers.map((layer) => {
          const isActive = layer.id === activeLayer?.id;
          const origIndex = layers.findIndex((l) => l.id === layer.id);
          return (
            <div
              key={layer.id}
              onClick={() => onSelectLayer(layer.id)}
              className={`flex items-center gap-2 px-2.5 py-2 transition-colors cursor-pointer ${
                isActive ? 'bg-blue-50/90' : 'hover:bg-slate-50'
              }`}
            >
              {/* Visibility toggle */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVisibility(layer.id);
                }}
                aria-label="Toggle layer visibility"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                {layer.visible ? (
                  <Eye className="h-4 w-4 text-slate-700" />
                ) : (
                  <EyeOff className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {/* Layer Type Icon */}
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-600">
                {layer.type === 'text' ? (
                  <Type className="h-4 w-4" />
                ) : layer.type === 'shape' ? (
                  <Shapes className="h-4 w-4" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
              </div>

              {/* Layer Name + Meta */}
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate text-xs font-semibold ${
                    isActive ? 'text-blue-900' : 'text-slate-800'
                  }`}
                >
                  {layer.name}
                </p>
                <p className="text-[11px] text-slate-500 font-mono-nums">
                  {layer.type === 'text'
                    ? t(lang, 'textLayerBadge')
                    : layer.type === 'shape'
                    ? t(lang, 'shapeLayerBadge')
                    : t(lang, 'rasterLayerBadge')}{' '}
                  · {layer.opacity}%
                </p>
              </div>

              {/* Lock toggle */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLock(layer.id);
                }}
                aria-label="Toggle layer lock"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 cursor-pointer"
              >
                {layer.locked ? (
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                ) : (
                  <Unlock className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>

              {/* Order Up/Down */}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={origIndex >= layers.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveLayerOrder(layer.id, 'up');
                  }}
                  aria-label="Move layer up"
                  className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={origIndex <= 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveLayerOrder(layer.id, 'down');
                  }}
                  aria-label="Move layer down"
                  className="flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Layer Stack Operations Bar */}
      {activeLayer && (
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => onDuplicateLayer(activeLayer.id)}
            title={t(lang, 'duplicateLayer')}
            className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t(lang, 'duplicateLayer')}</span>
          </button>

          <button
            type="button"
            disabled={activeIdx <= 0}
            onClick={() => onMergeDown(activeLayer.id)}
            title={t(lang, 'mergeDown')}
            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer truncate"
          >
            {t(lang, 'mergeDown')}
          </button>

          <button
            type="button"
            disabled={layers.length <= 1}
            onClick={onFlattenAll}
            title={t(lang, 'flattenLayers')}
            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer truncate"
          >
            {t(lang, 'flattenLayers')}
          </button>

          <button
            type="button"
            disabled={layers.length <= 1}
            onClick={() => onDeleteLayer(activeLayer.id)}
            title="Delete layer"
            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-red-200 bg-red-50 px-2 text-red-700 hover:bg-red-100 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Inline Text Layer Editor */}
      {activeLayer?.type === 'text' && activeLayer.textProps && (
        <div className="space-y-3 border-t border-slate-200 pt-3">
          <label className="block">
            <span className="text-xs font-bold text-slate-800">
              {t(lang, 'textContentLabel')}
            </span>
            <textarea
              rows={2}
              value={activeLayer.textProps.text}
              onChange={(e) =>
                onUpdateLayer(activeLayer.id, {
                  name: e.target.value.slice(0, 24) || 'Text',
                  textProps: {
                    ...activeLayer.textProps!,
                    text: e.target.value,
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">
                {t(lang, 'fontFamilyLabel')}
              </span>
              <select
                value={activeLayer.textProps.fontFamily}
                onChange={(e) =>
                  onUpdateLayer(
                    activeLayer.id,
                    {
                      textProps: {
                        ...activeLayer.textProps!,
                        fontFamily: e.target.value,
                      },
                    },
                    true
                  )
                }
                className="mt-1 w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                {FONT_FAMILIES.map((ff) => (
                  <option key={ff} value={ff}>
                    {ff.split(',')[0]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                <span>{t(lang, 'fontSizeLabel')}</span>
                <span className="font-mono-nums">
                  {activeLayer.textProps.fontSize}px
                </span>
              </div>
              <input
                type="range"
                min={12}
                max={220}
                value={activeLayer.textProps.fontSize}
                onChange={(e) =>
                  onUpdateLayer(activeLayer.id, {
                    textProps: {
                      ...activeLayer.textProps!,
                      fontSize: Number(e.target.value),
                    },
                  })
                }
                className="mt-2.5 w-full accent-blue-700 cursor-pointer"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="color"
              value={activeLayer.textProps.color}
              aria-label={t(lang, 'textColorLabel')}
              onChange={(e) =>
                onUpdateLayer(activeLayer.id, {
                  textProps: { ...activeLayer.textProps!, color: e.target.value },
                })
              }
              className="h-9 w-11 rounded border border-slate-300 cursor-pointer"
            />
            <button
              type="button"
              onClick={() =>
                onUpdateLayer(
                  activeLayer.id,
                  {
                    textProps: {
                      ...activeLayer.textProps!,
                      bold: !activeLayer.textProps!.bold,
                    },
                  },
                  true
                )
              }
              className={`h-9 min-w-[36px] rounded-lg border px-2.5 text-xs font-bold cursor-pointer ${
                activeLayer.textProps.bold
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              B
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateLayer(
                  activeLayer.id,
                  {
                    textProps: {
                      ...activeLayer.textProps!,
                      italic: !activeLayer.textProps!.italic,
                    },
                  },
                  true
                )
              }
              className={`h-9 min-w-[36px] rounded-lg border px-2.5 text-xs italic font-semibold cursor-pointer ${
                activeLayer.textProps.italic
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              I
            </button>

            <label className="flex items-center gap-1.5 text-xs text-slate-700 ml-auto">
              <span>{t(lang, 'textStrokeLabel')}</span>
              <input
                type="number"
                min={0}
                max={20}
                value={activeLayer.textProps.strokeWidth}
                onChange={(e) =>
                  onUpdateLayer(activeLayer.id, {
                    textProps: {
                      ...activeLayer.textProps!,
                      strokeWidth: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className="w-14 rounded border border-slate-300 px-1.5 py-1 text-xs font-mono-nums"
              />
            </label>
          </div>
        </div>
      )}

      {/* Inline Shape Layer Editor */}
      {activeLayer?.type === 'shape' && activeLayer.shapeProps && (
        <div className="space-y-3 border-t border-slate-200 pt-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">
                {t(lang, 'shapeKindLabel')}
              </span>
              <select
                value={activeLayer.shapeProps.shapeKind}
                onChange={(e) =>
                  onUpdateLayer(
                    activeLayer.id,
                    {
                      shapeProps: {
                        ...activeLayer.shapeProps!,
                        shapeKind: e.target.value as ShapeKind,
                      },
                    },
                    true
                  )
                }
                className="mt-1 w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                <option value="rect">Rectangle</option>
                <option value="rounded-rect">Rounded Rect</option>
                <option value="ellipse">Ellipse / Circle</option>
                <option value="line">Line</option>
                <option value="arrow">Arrow</option>
              </select>
            </label>

            <label className="block">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                <span>Stroke</span>
                <span className="font-mono-nums">
                  {activeLayer.shapeProps.strokeWidth}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                value={activeLayer.shapeProps.strokeWidth}
                onChange={(e) =>
                  onUpdateLayer(activeLayer.id, {
                    shapeProps: {
                      ...activeLayer.shapeProps!,
                      strokeWidth: Number(e.target.value),
                    },
                  })
                }
                className="mt-2.5 w-full accent-blue-700 cursor-pointer"
              />
            </label>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <span>{t(lang, 'shapeFillLabel')}</span>
              <input
                type="color"
                value={activeLayer.shapeProps.fillColor}
                onChange={(e) =>
                  onUpdateLayer(activeLayer.id, {
                    shapeProps: {
                      ...activeLayer.shapeProps!,
                      fillColor: e.target.value,
                    },
                  })
                }
                className="h-8 w-10 rounded border border-slate-300 cursor-pointer"
              />
            </label>

            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <span>{t(lang, 'shapeStrokeLabel')}</span>
              <input
                type="color"
                value={activeLayer.shapeProps.strokeColor}
                onChange={(e) =>
                  onUpdateLayer(activeLayer.id, {
                    shapeProps: {
                      ...activeLayer.shapeProps!,
                      strokeColor: e.target.value,
                    },
                  })
                }
                className="h-8 w-10 rounded border border-slate-300 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* Transform Controls for Active Layer */}
      {activeLayer && (
        <div className="space-y-3 border-t border-slate-200 pt-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900">
              {t(lang, 'transformTitle')}
            </h3>
            <button
              type="button"
              onClick={() =>
                onUpdateLayer(
                  activeLayer.id,
                  {
                    x: 0,
                    y: 0,
                    scaleX: 1,
                    scaleY: 1,
                    rotation: 0,
                    flipX: false,
                    flipY: false,
                  },
                  true
                )
              }
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t(lang, 'resetTransformBtn')}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-medium text-slate-600">
                {t(lang, 'posXLabel')} (px)
              </span>
              <input
                type="number"
                value={Math.round(activeLayer.x)}
                onChange={(e) =>
                  onUpdateLayer(activeLayer.id, {
                    x: Number(e.target.value) || 0,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-nums text-xs"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-medium text-slate-600">
                {t(lang, 'posYLabel')} (px)
              </span>
              <input
                type="number"
                value={Math.round(activeLayer.y)}
                onChange={(e) =>
                  onUpdateLayer(activeLayer.id, {
                    y: Number(e.target.value) || 0,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-nums text-xs"
              />
            </label>
          </div>

          <label className="block">
            <div className="flex justify-between text-[11px] font-medium text-slate-600">
              <span>{t(lang, 'scaleLabel')}</span>
              <span className="font-mono-nums">
                {Math.round(activeLayer.scaleX * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={300}
              value={Math.round(activeLayer.scaleX * 100)}
              onChange={(e) => {
                const s = Number(e.target.value) / 100;
                onUpdateLayer(activeLayer.id, { scaleX: s, scaleY: s });
              }}
              className="mt-1 w-full accent-blue-700 cursor-pointer"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-[11px] font-medium text-slate-600">
              <span>{t(lang, 'rotationLabel')}</span>
              <span className="font-mono-nums">{activeLayer.rotation}°</span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={activeLayer.rotation}
              onChange={(e) =>
                onUpdateLayer(activeLayer.id, {
                  rotation: Number(e.target.value),
                })
              }
              className="mt-1 w-full accent-blue-700 cursor-pointer"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateLayer(
                  activeLayer.id,
                  { flipX: !activeLayer.flipX },
                  true
                )
              }
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                activeLayer.flipX
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FlipHorizontal className="h-3.5 w-3.5" />
              <span>{t(lang, 'flipHorizontal')}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateLayer(
                  activeLayer.id,
                  { flipY: !activeLayer.flipY },
                  true
                )
              }
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                activeLayer.flipY
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FlipVertical className="h-3.5 w-3.5" />
              <span>{t(lang, 'flipVertical')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
