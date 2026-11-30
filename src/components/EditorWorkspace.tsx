import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brush,
  Crop,
  Eraser,
  Grid,
  Maximize2,
  Move,
  Redo2,
  RotateCcw,
  Scissors,
  SquareDashed,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  AISegmentationPayload,
  AutoGraphicSettings,
  BackgroundSettings,
  CropRect,
  ExportSettings,
  KeepRect,
  Language,
  LoadedImageInfo,
  PreviewMode,
  RemovalMode,
  ResizeSettings,
  SignatureSettings,
  SubjectTransform,
  ToolType,
} from '../types/editor';
import {
  applyGuidedAISegmentation,
  applyManualMaskDelta,
  dataUrlToImageData,
  exportCanvasToBlob,
  extractAutoGraphicMask,
  extractSignatureMask,
  findTransparentTrimBounds,
  hasTransparency,
  pxToUnit,
  renderExportCanvas,
} from '../utils/imageProcessing';
import { EditorCanvas } from './EditorCanvas';
import { InspectorPanels, type InspectorTab } from './InspectorPanels';
import { PrivacyConfirmModal } from './PrivacyConfirmModal';

interface EditorWorkspaceProps {
  lang: Language;
  imageInfo: LoadedImageInfo;
  initialMode: RemovalMode;
  inspectorTabRequest: InspectorTab | null;
  onClearInspectorTabRequest: () => void;
  onGoHome: () => void;
  onClearProject: () => void;
  onSaveRecentSnapshot: (thumbnailDataUrl: string, mode: RemovalMode) => void;
}

interface HistoryState {
  manualMask: Int8Array;
  cropRect: CropRect | null;
  keepRect: KeepRect | null;
  subjectTransform: SubjectTransform;
}

const DEFAULT_SIGNATURE: SignatureSettings = {
  sensitivity: 50,
  edgeSmoothness: 45,
  noiseCleanup: 30,
  enhanceContrast: false,
  contrastAmount: 35,
  inkColorMode: 'original',
  customInkColor: '#0f172a',
  isolateKeepBox: false,
};

const DEFAULT_AUTO_GRAPHIC: AutoGraphicSettings = {
  tolerance: 34,
  edgeFeather: 20,
  contiguous: true,
  despeckle: 25,
  targetBgColor: null,
};

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  lang,
  imageInfo,
  initialMode,
  inspectorTabRequest,
  onClearInspectorTabRequest,
  onGoHome,
  onClearProject,
  onSaveRecentSnapshot,
}) => {
  const [srcImageData, setSrcImageData] = useState<ImageData | null>(null);
  const [autoMaskData, setAutoMaskData] = useState<ImageData | null>(null);
  const [editedImageData, setEditedImageData] = useState<ImageData | null>(null);
  const [isProcessing, setIsProcessing] = useState(true);

  const [removalMode, setRemovalMode] = useState<RemovalMode>(initialMode);
  const [signatureSettings, setSignatureSettings] =
    useState<SignatureSettings>(DEFAULT_SIGNATURE);
  const [autoGraphicSettings, setAutoGraphicSettings] =
    useState<AutoGraphicSettings>(DEFAULT_AUTO_GRAPHIC);
  const [aiPayload, setAiPayload] = useState<AISegmentationPayload | null>(null);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // Preview & Canvas Tools
  const [previewMode, setPreviewMode] = useState<PreviewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'edited'
      : 'side-by-side'
  );
  const [checkerTheme, setCheckerTheme] = useState<'light' | 'dark'>('light');
  const [zoom, setZoom] = useState(1);
  const [activeTool, setActiveTool] = useState<ToolType>('pan');
  const [brushSize, setBrushSize] = useState(24);
  const [activeTab, setActiveTab] = useState<InspectorTab>('remove');

  // Edits with History
  const manualMaskRef = useRef<Int8Array>(
    new Int8Array(imageInfo.workingWidth * imageInfo.workingHeight)
  );
  const [maskVersion, setMaskVersion] = useState(0);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const [keepRect, setKeepRect] = useState<KeepRect | null>(null);
  const [subjectTransform, setSubjectTransform] = useState<SubjectTransform>({
    offsetX: 0,
    offsetY: 0,
  });

  const [history, setHistory] = useState<HistoryState[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  // Background, Resize, Export
  const [background, setBackground] = useState<BackgroundSettings>({
    option: 'transparent',
    customColor: '#ffffff',
    customImageUrl: null,
  });

  const [resize, setResize] = useState<ResizeSettings>({
    enabled: false,
    unit: 'px',
    dpi: 300,
    widthValue: imageInfo.workingWidth,
    heightValue: imageInfo.workingHeight,
    lockAspectRatio: true,
    fitMode: 'contain',
  });

  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    format: 'png',
    jpgBackgroundColor: '#ffffff',
    jpgQuality: 92,
    fileName: `${imageInfo.name}-jamilpix`,
    autoTrim: initialMode === 'signature',
  });

  const [estimatedSizeBytes, setEstimatedSizeBytes] = useState<number | null>(
    null
  );
  const [isExporting, setIsExporting] = useState(false);
  const snapshotSavedRef = useRef(false);

  // Respond to Header "Download" button click
  useEffect(() => {
    if (inspectorTabRequest) {
      setActiveTab(inspectorTabRequest);
      onClearInspectorTabRequest();
    }
  }, [inspectorTabRequest, onClearInspectorTabRequest]);

  // Helper to push an undoable snapshot
  const pushHistory = useCallback(
    (
      nextCrop: CropRect | null,
      nextKeep: KeepRect | null,
      nextTransform: SubjectTransform
    ) => {
      const snap: HistoryState = {
        manualMask: new Int8Array(manualMaskRef.current),
        cropRect: nextCrop ? { ...nextCrop } : null,
        keepRect: nextKeep ? { ...nextKeep } : null,
        subjectTransform: { ...nextTransform },
      };
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        const updated = [...sliced, snap].slice(-25);
        setHistoryIdx(updated.length - 1);
        return updated;
      });
    },
    [historyIdx]
  );

  // Load ImageData when imageInfo changes
  useEffect(() => {
    let cancelled = false;
    setIsProcessing(true);
    snapshotSavedRef.current = false;
    manualMaskRef.current = new Int8Array(
      imageInfo.workingWidth * imageInfo.workingHeight
    );
    setCropRect(null);
    setKeepRect(null);
    setSubjectTransform({ offsetX: 0, offsetY: 0 });
    setAiPayload(null);
    setAiError(null);
    setRemovalMode(initialMode);

    dataUrlToImageData(imageInfo.originalDataUrl)
      .then((imgData) => {
        if (cancelled) return;
        setSrcImageData(imgData);
        const initSnap: HistoryState = {
          manualMask: new Int8Array(imgData.width * imgData.height),
          cropRect: null,
          keepRect: null,
          subjectTransform: { offsetX: 0, offsetY: 0 },
        };
        setHistory([initSnap]);
        setHistoryIdx(0);
      })
      .catch(() => {
        if (!cancelled) setIsProcessing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [imageInfo, initialMode]);

  // Run automatic extraction pass whenever srcImageData, mode, settings, or keepRect changes
  useEffect(() => {
    if (!srcImageData) return;
    setIsProcessing(true);

    const timer = window.setTimeout(() => {
      let autoResult: ImageData;
      if (removalMode === 'signature') {
        autoResult = extractSignatureMask(
          srcImageData,
          signatureSettings,
          keepRect
        );
      } else if (removalMode === 'auto-graphic') {
        autoResult = extractAutoGraphicMask(
          srcImageData,
          autoGraphicSettings,
          keepRect
        );
      } else if (removalMode === 'cloud-ai' && aiPayload) {
        autoResult = applyGuidedAISegmentation(
          srcImageData,
          aiPayload,
          keepRect
        );
      } else {
        autoResult = extractAutoGraphicMask(
          srcImageData,
          autoGraphicSettings,
          keepRect
        );
      }
      setAutoMaskData(autoResult);
      setIsProcessing(false);
    }, 30);

    return () => window.clearTimeout(timer);
  }, [
    srcImageData,
    removalMode,
    signatureSettings,
    autoGraphicSettings,
    aiPayload,
    keepRect,
  ]);

  // Composite manual brush/eraser delta onto autoMaskData
  useEffect(() => {
    if (!srcImageData || !autoMaskData) return;
    const composed = applyManualMaskDelta(
      srcImageData,
      autoMaskData,
      manualMaskRef.current
    );
    setEditedImageData(composed);
  }, [srcImageData, autoMaskData, maskVersion]);

  // Save a thumbnail snapshot to Recent Projects once first extraction finishes
  useEffect(() => {
    if (!editedImageData || snapshotSavedRef.current) return;
    snapshotSavedRef.current = true;
    const thumbCanvas = document.createElement('canvas');
    const maxThumb = 240;
    const scale = Math.min(
      1,
      maxThumb / Math.max(editedImageData.width, editedImageData.height)
    );
    thumbCanvas.width = Math.max(1, Math.round(editedImageData.width * scale));
    thumbCanvas.height = Math.max(1, Math.round(editedImageData.height * scale));

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = editedImageData.width;
    srcCanvas.height = editedImageData.height;
    const sCtx = srcCanvas.getContext('2d');
    const tCtx = thumbCanvas.getContext('2d');
    if (sCtx && tCtx) {
      sCtx.putImageData(editedImageData, 0, 0);
      tCtx.drawImage(srcCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      onSaveRecentSnapshot(thumbCanvas.toDataURL('image/png'), removalMode);
    }
  }, [editedImageData, removalMode, onSaveRecentSnapshot]);

  // Compute cropped/trimmed base dimensions
  const trimmedBounds = useMemo(() => {
    if (cropRect || !exportSettings.autoTrim || !editedImageData) return null;
    return findTransparentTrimBounds(editedImageData, 10);
  }, [cropRect, exportSettings.autoTrim, editedImageData]);

  const baseWidthPx = cropRect
    ? cropRect.width
    : trimmedBounds
    ? trimmedBounds.width
    : imageInfo.workingWidth;
  const baseHeightPx = cropRect
    ? cropRect.height
    : trimmedBounds
    ? trimmedBounds.height
    : imageInfo.workingHeight;

  const imageHasTransparency = useMemo(() => {
    if (!editedImageData) return false;
    return hasTransparency(editedImageData);
  }, [editedImageData]);

  // Debounced output file size estimation
  useEffect(() => {
    if (!editedImageData) return;
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        const { canvas } = await renderExportCanvas({
          processedImageData: editedImageData,
          cropRect,
          subjectTransform,
          background,
          resize,
          exportSettings,
        });
        const blob = await exportCanvasToBlob(
          canvas,
          exportSettings.format,
          exportSettings.jpgQuality
        );
        if (!cancelled) {
          setEstimatedSizeBytes(blob.size);
        }
      } catch {
        if (!cancelled) setEstimatedSizeBytes(null);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    editedImageData,
    cropRect,
    subjectTransform,
    background,
    resize,
    exportSettings,
  ]);

  // Brush stroke handler
  const handleBrushStroke = useCallback(
    (
      points: Array<{ x: number; y: number }>,
      mode: 'restore' | 'erase',
      radius: number
    ) => {
      const w = imageInfo.workingWidth;
      const h = imageInfo.workingHeight;
      const mask = manualMaskRef.current;
      const rSq = radius * radius;
      const targetVal = mode === 'restore' ? 100 : -100;

      for (const pt of points) {
        const minX = Math.max(0, Math.floor(pt.x - radius));
        const maxX = Math.min(w - 1, Math.ceil(pt.x + radius));
        const minY = Math.max(0, Math.floor(pt.y - radius));
        const maxY = Math.min(h - 1, Math.ceil(pt.y + radius));

        for (let y = minY; y <= maxY; y++) {
          const dy = y - pt.y;
          for (let x = minX; x <= maxX; x++) {
            const dx = x - pt.x;
            const dSq = dx * dx + dy * dy;
            if (dSq <= rSq) {
              const falloff = 1 - Math.sqrt(dSq) / Math.max(1, radius);
              const step = Math.round(falloff * 100);
              const pi = y * w + x;
              if (mode === 'restore') {
                mask[pi] = Math.min(100, Math.max(mask[pi], step > 35 ? 100 : step));
              } else {
                mask[pi] = Math.max(
                  -100,
                  Math.min(mask[pi], step > 35 ? targetVal : -step)
                );
              }
            }
          }
        }
      }

      setMaskVersion((v) => v + 1);
    },
    [imageInfo.workingWidth, imageInfo.workingHeight]
  );

  const handleBrushStrokeEnd = useCallback(() => {
    pushHistory(cropRect, keepRect, subjectTransform);
  }, [pushHistory, cropRect, keepRect, subjectTransform]);

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const prev = history[historyIdx - 1];
    manualMaskRef.current = new Int8Array(prev.manualMask);
    setCropRect(prev.cropRect ? { ...prev.cropRect } : null);
    setKeepRect(prev.keepRect ? { ...prev.keepRect } : null);
    setSubjectTransform({ ...prev.subjectTransform });
    setHistoryIdx(historyIdx - 1);
    setMaskVersion((v) => v + 1);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    const next = history[historyIdx + 1];
    manualMaskRef.current = new Int8Array(next.manualMask);
    setCropRect(next.cropRect ? { ...next.cropRect } : null);
    setKeepRect(next.keepRect ? { ...next.keepRect } : null);
    setSubjectTransform({ ...next.subjectTransform });
    setHistoryIdx(historyIdx + 1);
    setMaskVersion((v) => v + 1);
  };

  const handleResetEditing = () => {
    manualMaskRef.current = new Int8Array(
      imageInfo.workingWidth * imageInfo.workingHeight
    );
    setCropRect(null);
    setKeepRect(null);
    setSubjectTransform({ offsetX: 0, offsetY: 0 });
    setSignatureSettings(DEFAULT_SIGNATURE);
    setAutoGraphicSettings(DEFAULT_AUTO_GRAPHIC);
    setBackground({
      option: 'transparent',
      customColor: '#ffffff',
      customImageUrl: null,
    });
    setZoom(1);
    setActiveTool('pan');
    pushHistory(null, null, { offsetX: 0, offsetY: 0 });
    setMaskVersion((v) => v + 1);
  };

  const handleTrimTransparent = () => {
    if (!editedImageData) return;
    const trimmed = findTransparentTrimBounds(editedImageData, 6);
    setCropRect(trimmed);
    if (!resize.enabled) {
      setResize((prev) => ({
        ...prev,
        widthValue: pxToUnit(trimmed.width, prev.unit, prev.dpi),
        heightValue: pxToUnit(trimmed.height, prev.unit, prev.dpi),
      }));
    }
    pushHistory(trimmed, keepRect, subjectTransform);
  };

  const executeCloudAISegmentation = async () => {
    setShowPrivacyModal(false);
    setIsProcessingAI(true);
    setAiError(null);

    try {
      // Prepare resized max-1024 JPEG/PNG copy for fast network segmentation
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('LOAD_FAILED'));
        img.src = imageInfo.originalDataUrl;
      });

      const maxEdge = 1024;
      const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));

      const tmpCanvas = document.createElement('canvas');
      tmpCanvas.width = w;
      tmpCanvas.height = h;
      const ctx = tmpCanvas.getContext('2d');
      if (!ctx) throw new Error('CANVAS_ERROR');
      ctx.drawImage(img, 0, 0, w, h);

      const dataUrl = tmpCanvas.toDataURL('image/jpeg', 0.88);
      const base64 = dataUrl.split(',')[1];

      const res = await fetch('/api/ai/segment-subject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: 'image/jpeg',
          hint: initialMode === 'signature' ? 'handwritten signature or document' : '',
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || 'Cloud AI segmentation failed.');
      }

      setAiPayload(json.result as AISegmentationPayload);
      setRemovalMode('cloud-ai');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Cloud AI segmentation failed. Please try again.';
      setAiError(msg);
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleDownload = async () => {
    if (!editedImageData) return;
    setIsExporting(true);
    try {
      const { canvas } = await renderExportCanvas({
        processedImageData: editedImageData,
        cropRect,
        subjectTransform,
        background,
        resize,
        exportSettings,
      });
      const blob = await exportCanvasToBlob(
        canvas,
        exportSettings.format,
        exportSettings.jpgQuality
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName =
        exportSettings.fileName.trim().replace(/[\\/:*?"<>|]/g, '_') ||
        'jamilpix-export';
      a.href = url;
      a.download = `${safeName}.${exportSettings.format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-slate-100">
      {/* Top Workspace Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-5">
        {/* Left: Back + History + Clear */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t(lang, 'backHome')}</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIdx <= 0}
            title={t(lang, 'undoBtn')}
            aria-label={t(lang, 'undoBtn')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIdx >= history.length - 1}
            title={t(lang, 'redoBtn')}
            aria-label={t(lang, 'redoBtn')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleResetEditing}
            title={t(lang, 'resetBtn')}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t(lang, 'resetBtn')}</span>
          </button>

          <button
            type="button"
            onClick={onClearProject}
            title={t(lang, 'clearProjectBtn')}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t(lang, 'clearProjectBtn')}</span>
          </button>
        </div>

        {/* Center: View Mode Switcher (Side-by-Side on Desktop, Tab Switch on Mobile) */}
        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setPreviewMode('side-by-side')}
            className={`hidden md:inline-flex min-h-[32px] items-center rounded-md px-2.5 text-xs font-semibold cursor-pointer ${
              previewMode === 'side-by-side'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t(lang, 'viewSideBySide')}
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('edited')}
            className={`inline-flex min-h-[32px] items-center rounded-md px-2.5 text-xs font-semibold cursor-pointer ${
              previewMode === 'edited'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t(lang, 'viewEdited')}
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('original')}
            className={`inline-flex min-h-[32px] items-center rounded-md px-2.5 text-xs font-semibold cursor-pointer ${
              previewMode === 'original'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t(lang, 'viewOriginal')}
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('compare')}
            className={`inline-flex min-h-[32px] items-center rounded-md px-2.5 text-xs font-semibold cursor-pointer ${
              previewMode === 'compare'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t(lang, 'viewCompare')}
          </button>
        </div>

        {/* Right: Checkerboard theme + Zoom */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setCheckerTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
            }
            title={
              checkerTheme === 'light'
                ? t(lang, 'checkerDark')
                : t(lang, 'checkerLight')
            }
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Grid className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">
              {checkerTheme === 'light'
                ? t(lang, 'checkerLight')
                : t(lang, 'checkerDark')}
            </span>
          </button>

          <div className="flex items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
              aria-label={t(lang, 'zoomOut')}
              className="flex h-9 w-8 items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title={t(lang, 'zoomFit')}
              className="px-1.5 font-mono-nums text-xs font-medium text-slate-700 cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
              aria-label={t(lang, 'zoomIn')}
              className="flex h-9 w-8 items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label={t(lang, 'zoomFit')}
              className="hidden sm:flex h-9 w-8 items-center justify-center border-l border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex flex-1 flex-col lg:flex-row min-h-0">
        {/* Left/Top Tool Strip */}
        <div className="flex flex-row lg:flex-col items-center gap-1.5 overflow-x-auto border-b lg:border-b-0 lg:border-r border-slate-200 bg-white p-2 lg:w-16 lg:shrink-0">
          {(
            [
              ['pan', Move, t(lang, 'toolPan')],
              ['brush-restore', Brush, t(lang, 'toolBrushRestore')],
              ['brush-erase', Eraser, t(lang, 'toolBrushErase')],
              ['keep-box', SquareDashed, t(lang, 'toolKeepBox')],
              ['crop', Crop, t(lang, 'toolCrop')],
            ] as Array<[ToolType, React.FC<{ className?: string }>, string]>
          ).map(([toolKey, Icon, label]) => (
            <button
              key={toolKey}
              type="button"
              title={label}
              aria-label={label}
              onClick={() => setActiveTool(toolKey)}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                activeTool === toolKey
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-5 w-5" />
            </button>
          ))}

          <div className="h-6 w-px lg:h-px lg:w-8 bg-slate-200 mx-1 lg:my-1 shrink-0" />

          <button
            type="button"
            onClick={handleTrimTransparent}
            title={t(lang, 'trimTransparentBtn')}
            aria-label={t(lang, 'trimTransparentBtn')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <Scissors className="h-5 w-5" />
          </button>
        </div>

        {/* Center Canvas + Brush Size Sub-bar */}
        <div className="relative flex flex-1 flex-col min-w-0">
          {(activeTool === 'brush-restore' || activeTool === 'brush-erase') && (
            <div className="flex items-center justify-center gap-3 border-b border-slate-200 bg-white px-4 py-2 text-xs">
              <span className="font-semibold text-slate-700">
                {activeTool === 'brush-restore'
                  ? t(lang, 'toolBrushRestore')
                  : t(lang, 'toolBrushErase')}
              </span>
              <span className="text-slate-400">·</span>
              <label className="flex items-center gap-2">
                <span className="text-slate-600">{t(lang, 'brushSizeLabel')}</span>
                <input
                  type="range"
                  min={4}
                  max={100}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-28 sm:w-36 accent-blue-700 cursor-pointer"
                />
                <span className="font-mono-nums w-10 text-slate-700">
                  {brushSize}px
                </span>
              </label>
            </div>
          )}

          {isProcessing && (
            <div className="absolute inset-x-0 top-3 z-20 flex justify-center pointer-events-none">
              <div className="rounded-lg border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-800 shadow-sm">
                {t(lang, 'processingMsg')}
              </div>
            </div>
          )}

          <EditorCanvas
            lang={lang}
            originalDataUrl={imageInfo.originalDataUrl}
            editedImageData={editedImageData}
            imageWidth={imageInfo.workingWidth}
            imageHeight={imageInfo.workingHeight}
            previewMode={previewMode}
            checkerTheme={checkerTheme}
            zoom={zoom}
            activeTool={activeTool}
            brushSize={brushSize}
            background={background}
            cropRect={cropRect}
            keepRect={keepRect}
            subjectTransform={subjectTransform}
            onBrushStroke={handleBrushStroke}
            onBrushStrokeEnd={handleBrushStrokeEnd}
            onUpdateKeepRect={(rect) => {
              setKeepRect(rect);
              pushHistory(cropRect, rect, subjectTransform);
            }}
            onApplyCrop={(rect) => {
              setCropRect(rect);
              setActiveTool('pan');
              if (!resize.enabled) {
                setResize((prev) => ({
                  ...prev,
                  widthValue: pxToUnit(rect.width, prev.unit, prev.dpi),
                  heightValue: pxToUnit(rect.height, prev.unit, prev.dpi),
                }));
              }
              pushHistory(rect, keepRect, subjectTransform);
            }}
            onUpdateSubjectTransform={(tr) => {
              setSubjectTransform(tr);
            }}
            onPickBgColor={(hex) => {
              setAutoGraphicSettings((prev) => ({
                ...prev,
                targetBgColor: hex,
              }));
              setRemovalMode('auto-graphic');
              setActiveTool('pan');
            }}
            onCancelTool={() => setActiveTool('pan')}
          />
        </div>

        {/* Right Inspector Panel */}
        <InspectorPanels
          lang={lang}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          removalMode={removalMode}
          onChangeRemovalMode={(mode) => {
            if (mode === 'cloud-ai' && !aiPayload) {
              setShowPrivacyModal(true);
            } else {
              setRemovalMode(mode);
            }
          }}
          signatureSettings={signatureSettings}
          onChangeSignatureSettings={setSignatureSettings}
          autoGraphicSettings={autoGraphicSettings}
          onChangeAutoGraphicSettings={setAutoGraphicSettings}
          keepRect={keepRect}
          onClearKeepRect={() => {
            setKeepRect(null);
            pushHistory(cropRect, null, subjectTransform);
          }}
          onStartEyedropper={() => setActiveTool('eyedropper')}
          onRequestCloudAI={() => setShowPrivacyModal(true)}
          isProcessingAI={isProcessingAI}
          aiError={aiError}
          background={background}
          onChangeBackground={setBackground}
          onResetPosition={() => {
            const zero = { offsetX: 0, offsetY: 0 };
            setSubjectTransform(zero);
            pushHistory(cropRect, keepRect, zero);
          }}
          resize={resize}
          onChangeResize={setResize}
          baseWidthPx={baseWidthPx}
          baseHeightPx={baseHeightPx}
          exportSettings={exportSettings}
          onChangeExportSettings={setExportSettings}
          imageHasTransparency={imageHasTransparency}
          estimatedSizeBytes={estimatedSizeBytes}
          isExporting={isExporting}
          onDownload={handleDownload}
        />
      </div>

      <PrivacyConfirmModal
        lang={lang}
        isOpen={showPrivacyModal}
        onCancel={() => setShowPrivacyModal(false)}
        onConfirm={executeCloudAISegmentation}
      />
    </div>
  );
};
