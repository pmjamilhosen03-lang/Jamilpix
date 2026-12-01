import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bandage,
  Brush,
  CheckSquare,
  CopyPlus,
  Crop,
  Droplet,
  Eraser,
  Flame,
  FlipHorizontal,
  FlipVertical,
  Grid,
  Hand,
  Lasso,
  Maximize2,
  Move,
  PaintBucket,
  Paintbrush,
  Pipette,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Shapes,
  SquareDashed,
  Stamp,
  SunMedium,
  Trash2,
  Type,
  Undo2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  AISegmentationPayload,
  AutoGraphicSettings,
  BackgroundSettings,
  BrushToolOptions,
  CropRect,
  EditorLayer,
  ExportSettings,
  KeepRect,
  Language,
  LayerAdjustments,
  LayerFilters,
  LoadedImageInfo,
  PreviewMode,
  RemovalMode,
  ResizeSettings,
  SelectionMask,
  ShapeKind,
  SignatureSettings,
  SubjectTransform,
  ToolType,
} from '../types/editor';
import {
  applyGuidedAISegmentation,
  dataUrlToImageData,
  exportCanvasToBlob,
  extractAutoGraphicMask,
  extractSignatureMask,
  findTransparentTrimBounds,
  hasTransparency,
  loadImageFromBlob,
  pxToUnit,
  renderExportCanvas,
} from '../utils/imageProcessing';
import {
  applyAdjustmentsAndFilters,
  cloneImageData,
  compositeAllLayersToImageData,
  createDefaultAdjustments,
  createDefaultFilters,
  createPolygonSelectionMask,
  createRectSelectionMask,
  deleteSelectionFromImageData,
  deserializeProjectFromJson,
  extractSelectionAsImageData,
  floodFillOnImageData,
  invertSelectionMask,
  magicWandSelection,
  paintBrushStrokeInPlace,
  serializeProjectToJson,
} from '../utils/photoshopEngine';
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

interface HistorySnapshot {
  layers: EditorLayer[];
  activeLayerId: string;
  docWidth: number;
  docHeight: number;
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

const DEFAULT_BRUSH_OPTIONS: BrushToolOptions = {
  size: 26,
  hardness: 75,
  opacity: 100,
  tolerance: 32,
  contiguous: true,
  shapeKind: 'rect',
  fillShape: true,
};

function rotateImageData90(
  src: ImageData,
  dir: 'cw' | 'ccw'
): ImageData {
  const c1 = document.createElement('canvas');
  c1.width = src.width;
  c1.height = src.height;
  const ctx1 = c1.getContext('2d');
  if (!ctx1) return src;
  ctx1.putImageData(src, 0, 0);

  const c2 = document.createElement('canvas');
  c2.width = src.height;
  c2.height = src.width;
  const ctx2 = c2.getContext('2d');
  if (!ctx2) return src;

  ctx2.translate(c2.width / 2, c2.height / 2);
  ctx2.rotate(dir === 'cw' ? Math.PI / 2 : -Math.PI / 2);
  ctx2.drawImage(c1, -src.width / 2, -src.height / 2);
  return ctx2.getImageData(0, 0, c2.width, c2.height);
}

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
  const [docWidth, setDocWidth] = useState(imageInfo.workingWidth);
  const [docHeight, setDocHeight] = useState(imageInfo.workingHeight);
  const [layers, setLayers] = useState<EditorLayer[]>([]);
  const [activeLayerId, setActiveLayerId] = useState<string>('');
  const [editedImageData, setEditedImageData] = useState<ImageData | null>(null);
  const [isProcessing, setIsProcessing] = useState(true);

  const [bgRemovalEnabled, setBgRemovalEnabled] = useState(
    !imageInfo.isBlankCanvas && !imageInfo.projectJson
  );
  const [removalMode, setRemovalMode] = useState<RemovalMode>(initialMode);
  const [signatureSettings, setSignatureSettings] =
    useState<SignatureSettings>(DEFAULT_SIGNATURE);
  const [autoGraphicSettings, setAutoGraphicSettings] =
    useState<AutoGraphicSettings>(DEFAULT_AUTO_GRAPHIC);
  const [aiPayload, setAiPayload] = useState<AISegmentationPayload | null>(null);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // Photoshop Tools & Swatches
  const [previewMode, setPreviewMode] = useState<PreviewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'edited'
      : 'side-by-side'
  );
  const [checkerTheme, setCheckerTheme] = useState<'light' | 'dark'>('light');
  const [zoom, setZoom] = useState(1);
  const [activeTool, setActiveTool] = useState<ToolType>('move-layer');
  const [fgColor, setFgColor] = useState('#2563eb');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [brushOptions, setBrushOptions] = useState<BrushToolOptions>(
    DEFAULT_BRUSH_OPTIONS
  );
  const [selectionMask, setSelectionMask] = useState<SelectionMask | null>(null);
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(
    null
  );
  const [isPickingCloneSource, setIsPickingCloneSource] = useState(false);
  const [activeTab, setActiveTab] = useState<InspectorTab>('layers');
  const [lockedNotice, setLockedNotice] = useState(false);

  // Crop, Keep Box, Pan Transform
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const [keepRect, setKeepRect] = useState<KeepRect | null>(null);
  const [subjectTransform, setSubjectTransform] = useState<SubjectTransform>({
    offsetX: 0,
    offsetY: 0,
  });

  // Undo / Redo History
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  // Background, Resize, Export
  const [background, setBackground] = useState<BackgroundSettings>({
    option: imageInfo.isBlankCanvas ? 'white' : 'transparent',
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
    autoTrim: !imageInfo.isBlankCanvas && !imageInfo.projectJson && initialMode === 'signature',
  });

  const [estimatedSizeBytes, setEstimatedSizeBytes] = useState<number | null>(
    null
  );
  const [isExporting, setIsExporting] = useState(false);
  const snapshotSavedRef = useRef(false);

  // Live refs for smooth 60fps stroke & layer drag
  const layersRef = useRef<EditorLayer[]>(layers);
  layersRef.current = layers;
  const historyIdxRef = useRef(historyIdx);
  historyIdxRef.current = historyIdx;

  const brushWorkingImgRef = useRef<ImageData | null>(null);
  const brushCloneSnapRef = useRef<ImageData | null>(null);
  const cloneDeltaRef = useRef<{ dx: number; dy: number } | null>(null);
  const moveStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) || layers[0],
    [layers, activeLayerId]
  );

  // Respond to Header "Download" button click
  useEffect(() => {
    if (inspectorTabRequest) {
      setActiveTab(inspectorTabRequest);
      onClearInspectorTabRequest();
    }
  }, [inspectorTabRequest, onClearInspectorTabRequest]);

  const pushHistory = useCallback(
    (snapData: {
      layers: EditorLayer[];
      activeLayerId: string;
      docWidth: number;
      docHeight: number;
      cropRect: CropRect | null;
      keepRect: KeepRect | null;
      subjectTransform: SubjectTransform;
    }) => {
      const snap: HistorySnapshot = {
        layers: snapData.layers.map((l) => ({ ...l })),
        activeLayerId: snapData.activeLayerId,
        docWidth: snapData.docWidth,
        docHeight: snapData.docHeight,
        cropRect: snapData.cropRect ? { ...snapData.cropRect } : null,
        keepRect: snapData.keepRect ? { ...snapData.keepRect } : null,
        subjectTransform: { ...snapData.subjectTransform },
      };
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdxRef.current + 1);
        const updated = [...sliced, snap].slice(-20);
        historyIdxRef.current = updated.length - 1;
        setHistoryIdx(updated.length - 1);
        return updated;
      });
    },
    []
  );

  // Initial Document Load (Image, Blank Canvas, or .jamilpix Project)
  useEffect(() => {
    let cancelled = false;
    setIsProcessing(true);
    snapshotSavedRef.current = false;
    setCropRect(null);
    setKeepRect(null);
    setSelectionMask(null);
    setSubjectTransform({ offsetX: 0, offsetY: 0 });
    setAiPayload(null);
    setAiError(null);
    setRemovalMode(initialMode);

    if (imageInfo.projectJson) {
      deserializeProjectFromJson(imageInfo.projectJson)
        .then((proj) => {
          if (cancelled) return;
          setDocWidth(proj.width);
          setDocHeight(proj.height);
          setLayers(proj.layers);
          const topId = proj.layers[proj.layers.length - 1]?.id || '';
          setActiveLayerId(topId);
          setBgRemovalEnabled(false);
          setPreviewMode('edited');
          setActiveTab('layers');
          setHistory([
            {
              layers: proj.layers.map((l) => ({ ...l })),
              activeLayerId: topId,
              docWidth: proj.width,
              docHeight: proj.height,
              cropRect: null,
              keepRect: null,
              subjectTransform: { offsetX: 0, offsetY: 0 },
            },
          ]);
          setHistoryIdx(0);
          setIsProcessing(false);
        })
        .catch(() => {
          if (!cancelled) setIsProcessing(false);
        });
      return () => {
        cancelled = true;
      };
    }

    dataUrlToImageData(imageInfo.originalDataUrl)
      .then((imgData) => {
        if (cancelled) return;
        const baseLayer: EditorLayer = {
          id: 'layer-base',
          name: imageInfo.isBlankCanvas
            ? lang === 'bn'
              ? 'ক্যানভাস'
              : 'Canvas'
            : lang === 'bn'
            ? 'মূল ছবি'
            : 'Background Layer',
          type: 'raster',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          flipX: false,
          flipY: false,
          imageData: imgData,
          sourceData: cloneImageData(imgData),
          adjustments: createDefaultAdjustments(),
          filters: createDefaultFilters(),
        };

        setDocWidth(imgData.width);
        setDocHeight(imgData.height);
        setLayers([baseLayer]);
        setActiveLayerId(baseLayer.id);
        setBgRemovalEnabled(!imageInfo.isBlankCanvas);
        if (imageInfo.isBlankCanvas) {
          setPreviewMode('edited');
          setActiveTool('brush-paint');
          setActiveTab('layers');
        } else {
          setActiveTab('remove');
        }

        setHistory([
          {
            layers: [{ ...baseLayer }],
            activeLayerId: baseLayer.id,
            docWidth: imgData.width,
            docHeight: imgData.height,
            cropRect: null,
            keepRect: null,
            subjectTransform: { offsetX: 0, offsetY: 0 },
          },
        ]);
        setHistoryIdx(0);
        if (imageInfo.isBlankCanvas) setIsProcessing(false);
      })
      .catch(() => {
        if (!cancelled) setIsProcessing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [imageInfo, initialMode, lang]);

  // Automatic Background Removal Pass on the base/target raster layer when enabled
  useEffect(() => {
    if (!bgRemovalEnabled || layersRef.current.length === 0) return;

    const targetLayer =
      layersRef.current.find(
        (l) => l.id === activeLayerId && l.type === 'raster' && l.sourceData
      ) || layersRef.current.find((l) => l.type === 'raster' && l.sourceData);

    if (!targetLayer?.sourceData) {
      setIsProcessing(false);
      return;
    }

    setIsProcessing(true);
    const timer = window.setTimeout(() => {
      const src = targetLayer.sourceData!;
      let autoResult: ImageData;
      if (removalMode === 'signature') {
        autoResult = extractSignatureMask(src, signatureSettings, keepRect);
      } else if (removalMode === 'auto-graphic') {
        autoResult = extractAutoGraphicMask(src, autoGraphicSettings, keepRect);
      } else if (removalMode === 'cloud-ai' && aiPayload) {
        autoResult = applyGuidedAISegmentation(src, aiPayload, keepRect);
      } else {
        autoResult = extractAutoGraphicMask(src, autoGraphicSettings, keepRect);
      }

      setLayers((prev) =>
        prev.map((l) =>
          l.id === targetLayer.id ? { ...l, imageData: autoResult } : l
        )
      );
      setIsProcessing(false);
    }, 25);

    return () => window.clearTimeout(timer);
    // Intentionally exclude layersRef/activeLayerId to avoid re-running on paint/opacity edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bgRemovalEnabled,
    removalMode,
    signatureSettings,
    autoGraphicSettings,
    aiPayload,
    keepRect,
  ]);

  // Composite all visible layers whenever layers, docWidth, or docHeight change
  useEffect(() => {
    if (layers.length === 0) return;
    const composed = compositeAllLayersToImageData(layers, docWidth, docHeight);
    setEditedImageData(composed);
  }, [layers, docWidth, docHeight]);

  // Save thumbnail snapshot once first composition completes
  useEffect(() => {
    if (!editedImageData || snapshotSavedRef.current || imageInfo.isBlankCanvas)
      return;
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
  }, [editedImageData, removalMode, onSaveRecentSnapshot, imageInfo.isBlankCanvas]);

  // Compute cropped/trimmed base dimensions
  const trimmedBounds = useMemo(() => {
    if (cropRect || !exportSettings.autoTrim || !editedImageData) return null;
    return findTransparentTrimBounds(editedImageData, 10);
  }, [cropRect, exportSettings.autoTrim, editedImageData]);

  const baseWidthPx = cropRect
    ? cropRect.width
    : trimmedBounds
    ? trimmedBounds.width
    : docWidth;
  const baseHeightPx = cropRect
    ? cropRect.height
    : trimmedBounds
    ? trimmedBounds.height
    : docHeight;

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
        if (!cancelled) setEstimatedSizeBytes(blob.size);
      } catch {
        if (!cancelled) setEstimatedSizeBytes(null);
      }
    }, 320);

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

  // Check if active layer is editable raster
  const ensureEditableRasterLayer = useCallback((): EditorLayer | null => {
    const cur = layersRef.current.find((l) => l.id === activeLayerId);
    if (!cur) return null;
    if (cur.locked) {
      setLockedNotice(true);
      window.setTimeout(() => setLockedNotice(false), 2200);
      return null;
    }
    if (cur.type === 'raster' && cur.imageData) {
      return cur;
    }
    // If user tries painting while a Text/Shape layer is selected, find top unlocked raster layer or create one
    const fallback = [...layersRef.current]
      .reverse()
      .find((l) => l.type === 'raster' && !l.locked && l.imageData);
    if (fallback) {
      setActiveLayerId(fallback.id);
      return fallback;
    }
    return null;
  }, [activeLayerId]);

  // Brush Stroke lifecycle
  const handleBrushStart = useCallback(() => {
    const target = ensureEditableRasterLayer();
    if (!target?.imageData) {
      brushWorkingImgRef.current = null;
      return;
    }
    brushWorkingImgRef.current = cloneImageData(target.imageData);
    brushCloneSnapRef.current = cloneImageData(target.imageData);
    cloneDeltaRef.current = null;
  }, [ensureEditableRasterLayer]);

  const handleBrushStroke = useCallback(
    (
      points: Array<{ x: number; y: number }>,
      mode: 'paint' | 'restore' | 'erase' | 'clone' | 'heal' | 'dodge' | 'burn'
    ) => {
      const target = layersRef.current.find(
        (l) => l.id === activeLayerId && l.type === 'raster'
      );
      if (!target || !brushWorkingImgRef.current) return;

      const localPts = points.map((p) => ({
        x: p.x - target.x,
        y: p.y - target.y,
      }));

      if (mode === 'clone' && cloneSource && !cloneDeltaRef.current && localPts[0]) {
        cloneDeltaRef.current = {
          dx: cloneSource.x - target.x - localPts[0].x,
          dy: cloneSource.y - target.y - localPts[0].y,
        };
      }

      paintBrushStrokeInPlace({
        target: brushWorkingImgRef.current,
        sourceData: target.sourceData,
        snapshotForCloneOrHeal: brushCloneSnapRef.current || undefined,
        points: localPts,
        mode,
        radius: brushOptions.size / 2,
        hardness: brushOptions.hardness,
        opacity: brushOptions.opacity,
        colorHex: fgColor,
        cloneDelta: cloneDeltaRef.current,
        selection: selectionMask,
        layerOffsetX: target.x,
        layerOffsetY: target.y,
      });

      const updatedImg = brushWorkingImgRef.current;
      setLayers((prev) =>
        prev.map((l) =>
          l.id === target.id ? { ...l, imageData: updatedImg } : l
        )
      );
    },
    [activeLayerId, brushOptions, cloneSource, fgColor, selectionMask]
  );

  const handleBrushStrokeEnd = useCallback(() => {
    if (!brushWorkingImgRef.current) return;
    const finalized = cloneImageData(brushWorkingImgRef.current);
    brushWorkingImgRef.current = null;
    brushCloneSnapRef.current = null;
    cloneDeltaRef.current = null;

    const nextLayers = layersRef.current.map((l) =>
      l.id === activeLayerId ? { ...l, imageData: finalized } : l
    );
    setLayers(nextLayers);
    pushHistory({
      layers: nextLayers,
      activeLayerId,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
    });
  }, [
    activeLayerId,
    docWidth,
    docHeight,
    cropRect,
    keepRect,
    subjectTransform,
    pushHistory,
  ]);

  const handleMoveLayer = useCallback(
    (dx: number, dy: number, isFinal: boolean) => {
      const target = layersRef.current.find((l) => l.id === activeLayerId);
      if (!target || target.locked) {
        if (target?.locked) {
          setLockedNotice(true);
          window.setTimeout(() => setLockedNotice(false), 2000);
        }
        return;
      }

      if (!moveStartPosRef.current) {
        moveStartPosRef.current = { x: target.x, y: target.y };
      }

      const nextX = Math.round(moveStartPosRef.current.x + dx);
      const nextY = Math.round(moveStartPosRef.current.y + dy);

      const nextLayers = layersRef.current.map((l) =>
        l.id === activeLayerId ? { ...l, x: nextX, y: nextY } : l
      );
      setLayers(nextLayers);

      if (isFinal) {
        moveStartPosRef.current = null;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          pushHistory({
            layers: nextLayers,
            activeLayerId,
            docWidth,
            docHeight,
            cropRect,
            keepRect,
            subjectTransform,
          });
        }
      }
    },
    [
      activeLayerId,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
      pushHistory,
    ]
  );

  // Selection operations
  const handleMagicWandSelect = useCallback(
    (x: number, y: number) => {
      if (!editedImageData) return;
      const sel = magicWandSelection(
        editedImageData,
        x,
        y,
        brushOptions.tolerance,
        brushOptions.contiguous
      );
      setSelectionMask(sel);
    },
    [editedImageData, brushOptions.tolerance, brushOptions.contiguous]
  );

  const handlePaintBucket = useCallback(
    (x: number, y: number) => {
      const target = ensureEditableRasterLayer();
      if (!target?.imageData) return;
      const localX = x - target.x;
      const localY = y - target.y;
      if (
        localX < 0 ||
        localY < 0 ||
        localX >= target.imageData.width ||
        localY >= target.imageData.height
      ) {
        return;
      }
      const filled = floodFillOnImageData(
        target.imageData,
        localX,
        localY,
        fgColor,
        brushOptions.tolerance,
        brushOptions.contiguous,
        brushOptions.opacity,
        selectionMask
      );
      const nextLayers = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, imageData: filled } : l
      );
      setLayers(nextLayers);
      pushHistory({
        layers: nextLayers,
        activeLayerId: target.id,
        docWidth,
        docHeight,
        cropRect,
        keepRect,
        subjectTransform,
      });
    },
    [
      ensureEditableRasterLayer,
      fgColor,
      brushOptions.tolerance,
      brushOptions.contiguous,
      brushOptions.opacity,
      selectionMask,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
      pushHistory,
    ]
  );

  const handleDeleteSelection = useCallback(() => {
    if (!selectionMask) return;
    const target = ensureEditableRasterLayer();
    if (!target?.imageData) return;
    const cleared = deleteSelectionFromImageData(
      target.imageData,
      selectionMask,
      target.x,
      target.y
    );
    const nextLayers = layersRef.current.map((l) =>
      l.id === target.id ? { ...l, imageData: cleared } : l
    );
    setLayers(nextLayers);
    pushHistory({
      layers: nextLayers,
      activeLayerId: target.id,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
    });
  }, [
    selectionMask,
    ensureEditableRasterLayer,
    docWidth,
    docHeight,
    cropRect,
    keepRect,
    subjectTransform,
    pushHistory,
  ]);

  const handleSelectionToNewLayer = useCallback(() => {
    if (!selectionMask) return;
    const target = layersRef.current.find((l) => l.id === activeLayerId);
    if (!target || target.type !== 'raster' || !target.imageData) return;
    const extracted = extractSelectionAsImageData(
      target.imageData,
      selectionMask,
      target.x,
      target.y
    );
    const newLayer: EditorLayer = {
      id: `layer-${Date.now()}`,
      name: `${target.name} (Cut)`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: target.x,
      y: target.y,
      scaleX: target.scaleX,
      scaleY: target.scaleY,
      rotation: target.rotation,
      flipX: target.flipX,
      flipY: target.flipY,
      imageData: extracted,
      sourceData: cloneImageData(extracted),
      adjustments: createDefaultAdjustments(),
      filters: createDefaultFilters(),
    };
    const nextLayers = [...layersRef.current, newLayer];
    setLayers(nextLayers);
    setActiveLayerId(newLayer.id);
    setSelectionMask(null);
    pushHistory({
      layers: nextLayers,
      activeLayerId: newLayer.id,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
    });
  }, [
    selectionMask,
    activeLayerId,
    docWidth,
    docHeight,
    cropRect,
    keepRect,
    subjectTransform,
    pushHistory,
  ]);

  // Text & Shape creation on canvas
  const handlePlaceText = useCallback(
    (x: number, y: number) => {
      const fontSize = Math.max(24, Math.round(Math.min(docWidth, docHeight) * 0.065));
      const newLayer: EditorLayer = {
        id: `text-${Date.now()}`,
        name: 'Text Layer',
        type: 'text',
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: 'source-over',
        x: Math.round(x),
        y: Math.round(y),
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        flipX: false,
        flipY: false,
        adjustments: createDefaultAdjustments(),
        filters: createDefaultFilters(),
        textProps: {
          text: lang === 'bn' ? 'নতুন টেক্সট' : 'New Text',
          fontFamily: 'Hind Siliguri, sans-serif',
          fontSize,
          color: fgColor,
          bold: true,
          italic: false,
          align: 'left',
          letterSpacing: 0,
          strokeColor: '#ffffff',
          strokeWidth: 0,
          shadowBlur: 0,
        },
      };
      const nextLayers = [...layersRef.current, newLayer];
      setLayers(nextLayers);
      setActiveLayerId(newLayer.id);
      setActiveTab('layers');
      setActiveTool('move-layer');
      pushHistory({
        layers: nextLayers,
        activeLayerId: newLayer.id,
        docWidth,
        docHeight,
        cropRect,
        keepRect,
        subjectTransform,
      });
    },
    [
      docWidth,
      docHeight,
      lang,
      fgColor,
      cropRect,
      keepRect,
      subjectTransform,
      pushHistory,
    ]
  );

  const handleCreateShape = useCallback(
    (
      rect: { x: number; y: number; width: number; height: number },
      kind: ShapeKind
    ) => {
      const newLayer: EditorLayer = {
        id: `shape-${Date.now()}`,
        name: `Shape (${kind})`,
        type: 'shape',
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: 'source-over',
        x: rect.x,
        y: rect.y,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        flipX: false,
        flipY: false,
        adjustments: createDefaultAdjustments(),
        filters: createDefaultFilters(),
        shapeProps: {
          shapeKind: kind,
          width: rect.width,
          height: rect.height,
          fillColor: fgColor,
          fillOpacity: brushOptions.fillShape ? 100 : 0,
          strokeColor: bgColor === '#ffffff' ? '#0f172a' : bgColor,
          strokeWidth: brushOptions.fillShape ? 0 : 4,
          cornerRadius: 16,
        },
      };
      const nextLayers = [...layersRef.current, newLayer];
      setLayers(nextLayers);
      setActiveLayerId(newLayer.id);
      setActiveTab('layers');
      setActiveTool('move-layer');
      pushHistory({
        layers: nextLayers,
        activeLayerId: newLayer.id,
        docWidth,
        docHeight,
        cropRect,
        keepRect,
        subjectTransform,
      });
    },
    [
      fgColor,
      bgColor,
      brushOptions.fillShape,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
      pushHistory,
    ]
  );

  // Layer Stack Management
  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<EditorLayer>, commitHistory = false) => {
      const nextLayers = layersRef.current.map((l) =>
        l.id === id ? { ...l, ...patch } : l
      );
      setLayers(nextLayers);
      if (commitHistory) {
        pushHistory({
          layers: nextLayers,
          activeLayerId,
          docWidth,
          docHeight,
          cropRect,
          keepRect,
          subjectTransform,
        });
      }
    },
    [
      activeLayerId,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
      pushHistory,
    ]
  );

  const handleAddEmptyLayer = useCallback(() => {
    const empty = new ImageData(docWidth, docHeight);
    const newLayer: EditorLayer = {
      id: `layer-${Date.now()}`,
      name: `Layer ${layersRef.current.length + 1}`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      imageData: empty,
      sourceData: cloneImageData(empty),
      adjustments: createDefaultAdjustments(),
      filters: createDefaultFilters(),
    };
    const nextLayers = [...layersRef.current, newLayer];
    setLayers(nextLayers);
    setActiveLayerId(newLayer.id);
    pushHistory({
      layers: nextLayers,
      activeLayerId: newLayer.id,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
    });
  }, [docWidth, docHeight, cropRect, keepRect, subjectTransform, pushHistory]);

  const handleAddImageLayer = useCallback(
    async (file: File) => {
      try {
        const info = await loadImageFromBlob(file, file.name);
        const imgData = await dataUrlToImageData(info.originalDataUrl);
        const newLayer: EditorLayer = {
          id: `img-${Date.now()}`,
          name: info.name.slice(0, 22),
          type: 'raster',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          x: Math.round((docWidth - imgData.width) / 2),
          y: Math.round((docHeight - imgData.height) / 2),
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          flipX: false,
          flipY: false,
          imageData: imgData,
          sourceData: cloneImageData(imgData),
          adjustments: createDefaultAdjustments(),
          filters: createDefaultFilters(),
        };
        const nextLayers = [...layersRef.current, newLayer];
        setLayers(nextLayers);
        setActiveLayerId(newLayer.id);
        pushHistory({
          layers: nextLayers,
          activeLayerId: newLayer.id,
          docWidth,
          docHeight,
          cropRect,
          keepRect,
          subjectTransform,
        });
      } catch {
        // Ignore invalid overlays cleanly
      }
    },
    [docWidth, docHeight, cropRect, keepRect, subjectTransform, pushHistory]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const idx = layersRef.current.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const orig = layersRef.current[idx];
      const copy: EditorLayer = {
        ...orig,
        id: `dup-${Date.now()}`,
        name: `${orig.name} Copy`,
        x: orig.x + 12,
        y: orig.y + 12,
        imageData: orig.imageData ? cloneImageData(orig.imageData) : undefined,
        sourceData: orig.sourceData ? cloneImageData(orig.sourceData) : undefined,
        adjustments: { ...orig.adjustments },
        filters: { ...orig.filters },
        textProps: orig.textProps ? { ...orig.textProps } : undefined,
        shapeProps: orig.shapeProps ? { ...orig.shapeProps } : undefined,
      };
      const nextLayers = [...layersRef.current];
      nextLayers.splice(idx + 1, 0, copy);
      setLayers(nextLayers);
      setActiveLayerId(copy.id);
      pushHistory({
        layers: nextLayers,
        activeLayerId: copy.id,
        docWidth,
        docHeight,
        cropRect,
        keepRect,
        subjectTransform,
      });
    },
    [docWidth, docHeight, cropRect, keepRect, subjectTransform, pushHistory]
  );

  const handleMoveLayerOrder = useCallback(
    (id: string, dir: 'up' | 'down') => {
      const idx = layersRef.current.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= layersRef.current.length) return;
      const nextLayers = [...layersRef.current];
      const [item] = nextLayers.splice(idx, 1);
      nextLayers.splice(targetIdx, 0, item);
      setLayers(nextLayers);
      pushHistory({
        layers: nextLayers,
        activeLayerId,
        docWidth,
        docHeight,
        cropRect,
        keepRect,
        subjectTransform,
      });
    },
    [
      activeLayerId,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
      pushHistory,
    ]
  );

  const handleMergeDown = useCallback(
    (id: string) => {
      const idx = layersRef.current.findIndex((l) => l.id === id);
      if (idx <= 0) return;
      const upper = layersRef.current[idx];
      const lower = layersRef.current[idx - 1];
      const mergedImg = compositeAllLayersToImageData(
        [lower, upper],
        docWidth,
        docHeight
      );
      const mergedLayer: EditorLayer = {
        id: lower.id,
        name: lower.name,
        type: 'raster',
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: 'source-over',
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        flipX: false,
        flipY: false,
        imageData: mergedImg,
        sourceData: cloneImageData(mergedImg),
        adjustments: createDefaultAdjustments(),
        filters: createDefaultFilters(),
      };
      const nextLayers = [...layersRef.current];
      nextLayers.splice(idx - 1, 2, mergedLayer);
      setLayers(nextLayers);
      setActiveLayerId(mergedLayer.id);
      pushHistory({
        layers: nextLayers,
        activeLayerId: mergedLayer.id,
        docWidth,
        docHeight,
        cropRect,
        keepRect,
        subjectTransform,
      });
    },
    [docWidth, docHeight, cropRect, keepRect, subjectTransform, pushHistory]
  );

  const handleFlattenAll = useCallback(() => {
    if (layersRef.current.length <= 1) return;
    const flatImg = compositeAllLayersToImageData(
      layersRef.current,
      docWidth,
      docHeight
    );
    const flatLayer: EditorLayer = {
      id: `flat-${Date.now()}`,
      name: 'Flattened Layer',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      imageData: flatImg,
      sourceData: cloneImageData(flatImg),
      adjustments: createDefaultAdjustments(),
      filters: createDefaultFilters(),
    };
    setLayers([flatLayer]);
    setActiveLayerId(flatLayer.id);
    pushHistory({
      layers: [flatLayer],
      activeLayerId: flatLayer.id,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
    });
  }, [docWidth, docHeight, cropRect, keepRect, subjectTransform, pushHistory]);

  const handleDeleteLayer = useCallback(
    (id: string) => {
      if (layersRef.current.length <= 1) return;
      const nextLayers = layersRef.current.filter((l) => l.id !== id);
      const nextActive = nextLayers[nextLayers.length - 1].id;
      setLayers(nextLayers);
      setActiveLayerId(nextActive);
      pushHistory({
        layers: nextLayers,
        activeLayerId: nextActive,
        docWidth,
        docHeight,
        cropRect,
        keepRect,
        subjectTransform,
      });
    },
    [docWidth, docHeight, cropRect, keepRect, subjectTransform, pushHistory]
  );

  // Rotate entire canvas 90 deg CW / CCW
  const handleRotateDocument90 = useCallback(
    (dir: 'cw' | 'ccw') => {
      const nextW = docHeight;
      const nextH = docWidth;
      const nextLayers = layersRef.current.map((l) => {
        if (l.type === 'raster' && l.imageData) {
          const rotImg = rotateImageData90(l.imageData, dir);
          const rotSrc = l.sourceData
            ? rotateImageData90(l.sourceData, dir)
            : undefined;
          const newX =
            dir === 'cw'
              ? docHeight - (l.y + l.imageData.height)
              : l.y;
          const newY =
            dir === 'cw'
              ? l.x
              : docWidth - (l.x + l.imageData.width);
          return {
            ...l,
            x: Math.round(newX),
            y: Math.round(newY),
            imageData: rotImg,
            sourceData: rotSrc,
          };
        }
        return {
          ...l,
          x: dir === 'cw' ? docHeight - l.y : l.y,
          y: dir === 'cw' ? l.x : docWidth - l.x,
          rotation: l.rotation + (dir === 'cw' ? 90 : -90),
        };
      });

      setDocWidth(nextW);
      setDocHeight(nextH);
      setLayers(nextLayers);
      setCropRect(null);
      setSelectionMask(null);
      pushHistory({
        layers: nextLayers,
        activeLayerId,
        docWidth: nextW,
        docHeight: nextH,
        cropRect: null,
        keepRect,
        subjectTransform,
      });
    },
    [docWidth, docHeight, activeLayerId, keepRect, subjectTransform, pushHistory]
  );

  // Adjustments & Filters updates + Bake
  const handleUpdateAdjustments = useCallback(
    (adj: LayerAdjustments, flt: LayerFilters, commit = false) => {
      const nextLayers = layersRef.current.map((l) =>
        l.id === activeLayerId ? { ...l, adjustments: adj, filters: flt } : l
      );
      setLayers(nextLayers);
      if (commit) {
        pushHistory({
          layers: nextLayers,
          activeLayerId,
          docWidth,
          docHeight,
          cropRect,
          keepRect,
          subjectTransform,
        });
      }
    },
    [
      activeLayerId,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
      pushHistory,
    ]
  );

  const handleBakeAdjustments = useCallback(() => {
    const target = layersRef.current.find(
      (l) => l.id === activeLayerId && l.type === 'raster' && l.imageData
    );
    if (!target?.imageData) return;
    const baked = applyAdjustmentsAndFilters(
      target.imageData,
      target.adjustments,
      target.filters
    );
    const nextLayers = layersRef.current.map((l) =>
      l.id === target.id
        ? {
            ...l,
            imageData: baked,
            adjustments: createDefaultAdjustments(),
            filters: createDefaultFilters(),
          }
        : l
    );
    setLayers(nextLayers);
    pushHistory({
      layers: nextLayers,
      activeLayerId: target.id,
      docWidth,
      docHeight,
      cropRect,
      keepRect,
      subjectTransform,
    });
  }, [
    activeLayerId,
    docWidth,
    docHeight,
    cropRect,
    keepRect,
    subjectTransform,
    pushHistory,
  ]);

  // Undo / Redo
  const handleUndo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    const prev = history[historyIdxRef.current - 1];
    setLayers(prev.layers.map((l) => ({ ...l })));
    setActiveLayerId(prev.activeLayerId);
    setDocWidth(prev.docWidth);
    setDocHeight(prev.docHeight);
    setCropRect(prev.cropRect ? { ...prev.cropRect } : null);
    setKeepRect(prev.keepRect ? { ...prev.keepRect } : null);
    setSubjectTransform({ ...prev.subjectTransform });
    const nextIdx = historyIdxRef.current - 1;
    historyIdxRef.current = nextIdx;
    setHistoryIdx(nextIdx);
  }, [history]);

  const handleRedo = useCallback(() => {
    if (historyIdxRef.current >= history.length - 1) return;
    const next = history[historyIdxRef.current + 1];
    setLayers(next.layers.map((l) => ({ ...l })));
    setActiveLayerId(next.activeLayerId);
    setDocWidth(next.docWidth);
    setDocHeight(next.docHeight);
    setCropRect(next.cropRect ? { ...next.cropRect } : null);
    setKeepRect(next.keepRect ? { ...next.keepRect } : null);
    setSubjectTransform({ ...next.subjectTransform });
    const nextIdx = historyIdxRef.current + 1;
    historyIdxRef.current = nextIdx;
    setHistoryIdx(nextIdx);
  }, [history]);

  // Keyboard shortcuts (Photoshop-aligned, skipped when typing in inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (
        (mod && e.key.toLowerCase() === 'y') ||
        (mod && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setSelectionMask(null);
        return;
      }
      if (mod && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        handleSelectionToNewLayer();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectionMask) {
          e.preventDefault();
          handleDeleteSelection();
        }
        return;
      }

      if (mod || e.altKey) return;
      const shortcutMap: Record<string, ToolType> = {
        h: 'pan',
        v: 'move-layer',
        m: 'marquee-rect',
        l: 'lasso',
        w: 'magic-wand',
        c: 'crop',
        i: 'eyedropper',
        b: 'brush-paint',
        e: 'brush-erase',
        s: 'clone-stamp',
        j: 'spot-heal',
        g: 'paint-bucket',
        o: 'dodge',
        t: 'text',
        u: 'shape',
        k: 'keep-box',
      };
      const tool = shortcutMap[e.key.toLowerCase()];
      if (tool) {
        setActiveTool(tool);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleSelectionToNewLayer,
    handleDeleteSelection,
    selectionMask,
  ]);

  const handleResetEditing = () => {
    if (history.length === 0) return;
    const init = history[0];
    setLayers(init.layers.map((l) => ({ ...l })));
    setActiveLayerId(init.activeLayerId);
    setDocWidth(init.docWidth);
    setDocHeight(init.docHeight);
    setCropRect(null);
    setKeepRect(null);
    setSelectionMask(null);
    setSubjectTransform({ offsetX: 0, offsetY: 0 });
    setSignatureSettings(DEFAULT_SIGNATURE);
    setAutoGraphicSettings(DEFAULT_AUTO_GRAPHIC);
    setBackground({
      option: imageInfo.isBlankCanvas ? 'white' : 'transparent',
      customColor: '#ffffff',
      customImageUrl: null,
    });
    setZoom(1);
    setActiveTool('move-layer');
    pushHistory(init);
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
    pushHistory({
      layers,
      activeLayerId,
      docWidth,
      docHeight,
      cropRect: trimmed,
      keepRect,
      subjectTransform,
    });
  };

  const executeCloudAISegmentation = async () => {
    setShowPrivacyModal(false);
    setIsProcessingAI(true);
    setAiError(null);

    try {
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
      setBgRemovalEnabled(true);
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

  const handleSaveProjectFile = () => {
    const json = serializeProjectToJson(
      layers,
      docWidth,
      docHeight,
      exportSettings.fileName || imageInfo.name
    );
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName =
      exportSettings.fileName.trim().replace(/[\\/:*?"<>|]/g, '_') ||
      'jamilpix-project';
    a.href = url;
    a.download = `${safeName}.jamilpix`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const showBrushOptions =
    activeTool === 'brush-paint' ||
    activeTool === 'brush-restore' ||
    activeTool === 'brush-erase' ||
    activeTool === 'clone-stamp' ||
    activeTool === 'spot-heal' ||
    activeTool === 'dodge' ||
    activeTool === 'burn';

  const showWandBucketOptions =
    activeTool === 'magic-wand' || activeTool === 'paint-bucket';

  const toolsGroup1: Array<[ToolType, React.FC<{ className?: string }>, string]> = [
    ['move-layer', Move, t(lang, 'toolMoveLayer')],
    ['pan', Hand, t(lang, 'toolPan')],
  ];
  const toolsGroup2: Array<[ToolType, React.FC<{ className?: string }>, string]> = [
    ['marquee-rect', CheckSquare, t(lang, 'toolMarquee')],
    ['lasso', Lasso, t(lang, 'toolLasso')],
    ['magic-wand', Wand2, t(lang, 'toolMagicWand')],
    ['keep-box', SquareDashed, t(lang, 'toolKeepBox')],
  ];
  const toolsGroup3: Array<[ToolType, React.FC<{ className?: string }>, string]> = [
    ['brush-paint', Paintbrush, t(lang, 'toolBrushPaint')],
    ['brush-restore', Brush, t(lang, 'toolBrushRestore')],
    ['brush-erase', Eraser, t(lang, 'toolBrushErase')],
    ['clone-stamp', Stamp, t(lang, 'toolCloneStamp')],
    ['spot-heal', Bandage, t(lang, 'toolSpotHeal')],
    ['paint-bucket', PaintBucket, t(lang, 'toolPaintBucket')],
    ['dodge', SunMedium, t(lang, 'toolDodge')],
    ['burn', Flame, t(lang, 'toolBurn')],
  ];
  const toolsGroup4: Array<[ToolType, React.FC<{ className?: string }>, string]> = [
    ['text', Type, t(lang, 'toolText')],
    ['shape', Shapes, t(lang, 'toolShape')],
    ['eyedropper', Pipette, t(lang, 'toolEyedropper')],
    ['crop', Crop, t(lang, 'toolCrop')],
  ];

  const renderToolBtn = ([toolKey, Icon, label]: [
    ToolType,
    React.FC<{ className?: string }>,
    string,
  ]) => (
    <button
      key={toolKey}
      type="button"
      title={label}
      aria-label={label}
      onClick={() => {
        setActiveTool(toolKey);
        if (toolKey !== 'clone-stamp') setIsPickingCloneSource(false);
      }}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
        activeTool === toolKey
          ? 'bg-blue-700 text-white'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-slate-100">
      {/* Top Workspace Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-4">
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
            title={`${t(lang, 'undoBtn')} (Ctrl+Z)`}
            aria-label={t(lang, 'undoBtn')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIdx >= history.length - 1}
            title={`${t(lang, 'redoBtn')} (Ctrl+Y)`}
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

        {/* View Mode Switcher */}
        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
          {!imageInfo.isBlankCanvas && (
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
          )}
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
          {!imageInfo.isBlankCanvas && (
            <>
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
            </>
          )}
        </div>

        {/* Checkerboard + Zoom */}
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

      {/* Main Photoshop Studio Layout */}
      <div className="flex flex-1 flex-col lg:flex-row min-h-0">
        {/* Left Vertical Photoshop Toolbar (Horizontal scroll on Mobile) */}
        <div className="flex flex-row lg:flex-col items-center gap-1 overflow-x-auto border-b lg:border-b-0 lg:border-r border-slate-200 bg-white p-1.5 lg:w-[60px] lg:shrink-0">
          {toolsGroup1.map(renderToolBtn)}
          <div className="h-6 w-px lg:h-px lg:w-8 bg-slate-200 mx-0.5 lg:my-0.5 shrink-0" />
          {toolsGroup2.map(renderToolBtn)}
          <div className="h-6 w-px lg:h-px lg:w-8 bg-slate-200 mx-0.5 lg:my-0.5 shrink-0" />
          {toolsGroup3.map(renderToolBtn)}
          <div className="h-6 w-px lg:h-px lg:w-8 bg-slate-200 mx-0.5 lg:my-0.5 shrink-0" />
          {toolsGroup4.map(renderToolBtn)}

          <button
            type="button"
            onClick={handleTrimTransparent}
            title={t(lang, 'trimTransparentBtn')}
            aria-label={t(lang, 'trimTransparentBtn')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <Scissors className="h-[18px] w-[18px]" />
          </button>

          <div className="h-6 w-px lg:h-px lg:w-8 bg-slate-200 mx-0.5 lg:my-1 shrink-0" />

          {/* Foreground / Background Photoshop Color Swatches */}
          <div className="flex flex-row lg:flex-col items-center gap-1 shrink-0 px-1">
            <div className="relative h-9 w-9 shrink-0">
              <input
                type="color"
                value={bgColor}
                title={t(lang, 'bgColorLabel')}
                aria-label={t(lang, 'bgColorLabel')}
                onChange={(e) => setBgColor(e.target.value)}
                className="absolute bottom-0 right-0 h-5 w-5 rounded border border-slate-300 cursor-pointer p-0"
              />
              <input
                type="color"
                value={fgColor}
                title={t(lang, 'fgColorLabel')}
                aria-label={t(lang, 'fgColorLabel')}
                onChange={(e) => setFgColor(e.target.value)}
                className="absolute top-0 left-0 h-6 w-6 rounded border-2 border-white shadow-xs cursor-pointer p-0"
              />
            </div>
            <button
              type="button"
              title={t(lang, 'fgBgSwapTitle')}
              aria-label={t(lang, 'fgBgSwapTitle')}
              onClick={() => {
                const prevFg = fgColor;
                setFgColor(bgColor);
                setBgColor(prevFg);
              }}
              className="flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              <ArrowLeftRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Center Canvas + Dynamic Tool Options Strip */}
        <div className="relative flex flex-1 flex-col min-w-0">
          {/* Dynamic Tool Options Strip */}
          {showBrushOptions && (
            <div className="flex flex-wrap items-center justify-center gap-3 border-b border-slate-200 bg-white px-4 py-2 text-xs">
              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-600">{t(lang, 'brushSizeLabel')}</span>
                <input
                  type="range"
                  min={2}
                  max={160}
                  value={brushOptions.size}
                  onChange={(e) =>
                    setBrushOptions({ ...brushOptions, size: Number(e.target.value) })
                  }
                  className="w-24 sm:w-28 accent-blue-700 cursor-pointer"
                />
                <span className="font-mono-nums w-9 text-slate-700">
                  {brushOptions.size}px
                </span>
              </label>

              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-600">{t(lang, 'brushHardness')}</span>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={brushOptions.hardness}
                  onChange={(e) =>
                    setBrushOptions({
                      ...brushOptions,
                      hardness: Number(e.target.value),
                    })
                  }
                  className="w-20 accent-blue-700 cursor-pointer"
                />
                <span className="font-mono-nums w-8 text-slate-700">
                  {brushOptions.hardness}%
                </span>
              </label>

              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-600">{t(lang, 'brushOpacity')}</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={brushOptions.opacity}
                  onChange={(e) =>
                    setBrushOptions({
                      ...brushOptions,
                      opacity: Number(e.target.value),
                    })
                  }
                  className="w-20 accent-blue-700 cursor-pointer"
                />
                <span className="font-mono-nums w-8 text-slate-700">
                  {brushOptions.opacity}%
                </span>
              </label>

              {activeTool === 'clone-stamp' && (
                <button
                  type="button"
                  onClick={() => setIsPickingCloneSource((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold cursor-pointer ${
                    isPickingCloneSource || !cloneSource
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Stamp className="h-3.5 w-3.5" />
                  <span>{t(lang, 'setCloneSourceBtn')}</span>
                </button>
              )}
            </div>
          )}

          {showWandBucketOptions && (
            <div className="flex flex-wrap items-center justify-center gap-4 border-b border-slate-200 bg-white px-4 py-2 text-xs">
              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-600">{t(lang, 'wandTolerance')}</span>
                <input
                  type="range"
                  min={4}
                  max={120}
                  value={brushOptions.tolerance}
                  onChange={(e) =>
                    setBrushOptions({
                      ...brushOptions,
                      tolerance: Number(e.target.value),
                    })
                  }
                  className="w-28 accent-blue-700 cursor-pointer"
                />
                <span className="font-mono-nums w-8 text-slate-700">
                  {brushOptions.tolerance}
                </span>
              </label>

              <label className="flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={brushOptions.contiguous}
                  onChange={(e) =>
                    setBrushOptions({
                      ...brushOptions,
                      contiguous: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                <span>{t(lang, 'wandContiguous')}</span>
              </label>
            </div>
          )}

          {activeTool === 'shape' && (
            <div className="flex flex-wrap items-center justify-center gap-3 border-b border-slate-200 bg-white px-4 py-2 text-xs">
              <span className="font-semibold text-slate-700">
                {t(lang, 'shapeKindLabel')}:
              </span>
              {(
                ['rect', 'rounded-rect', 'ellipse', 'line', 'arrow'] as ShapeKind[]
              ).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() =>
                    setBrushOptions({ ...brushOptions, shapeKind: kind })
                  }
                  className={`rounded-lg border px-2.5 py-1 font-medium capitalize cursor-pointer ${
                    brushOptions.shapeKind === kind
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {kind}
                </button>
              ))}
            </div>
          )}

          {activeTool === 'crop' && (
            <div className="flex flex-wrap items-center justify-center gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs">
              <button
                type="button"
                onClick={() => handleRotateDocument90('ccw')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t(lang, 'rotateLeft90')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleRotateDocument90('cw')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>{t(lang, 'rotateRight90')}</span>
              </button>
              {activeLayer && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateLayer(
                        activeLayer.id,
                        { flipX: !activeLayer.flipX },
                        true
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FlipHorizontal className="h-3.5 w-3.5" />
                    <span>{t(lang, 'flipHorizontal')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateLayer(
                        activeLayer.id,
                        { flipY: !activeLayer.flipY },
                        true
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FlipVertical className="h-3.5 w-3.5" />
                    <span>{t(lang, 'flipVertical')}</span>
                  </button>
                </>
              )}
            </div>
          )}

          {/* Active Selection Actions Bar */}
          {selectionMask && (
            <div className="flex flex-wrap items-center justify-center gap-2 border-b border-blue-200 bg-blue-50 px-4 py-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSelectionMask(null)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t(lang, 'selDeselect')}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectionMask(invertSelectionMask(selectionMask))}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t(lang, 'selInvert')}
              </button>
              <button
                type="button"
                onClick={handleDeleteSelection}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t(lang, 'selDelete')}</span>
              </button>
              <button
                type="button"
                onClick={handleSelectionToNewLayer}
                className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <CopyPlus className="h-3.5 w-3.5" />
                <span>{t(lang, 'selToLayer')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const b = selectionMask.bounds;
                  setCropRect(b);
                  setSelectionMask(null);
                  pushHistory({
                    layers,
                    activeLayerId,
                    docWidth,
                    docHeight,
                    cropRect: b,
                    keepRect,
                    subjectTransform,
                  });
                }}
                className="rounded-md border border-blue-300 bg-white px-2.5 py-1 font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
              >
                {t(lang, 'selCrop')}
              </button>
            </div>
          )}

          {lockedNotice && (
            <div className="absolute inset-x-0 top-3 z-30 flex justify-center pointer-events-none">
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 shadow-sm">
                {t(lang, 'layerLockedTip')}
              </div>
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
            imageWidth={docWidth}
            imageHeight={docHeight}
            previewMode={previewMode}
            checkerTheme={checkerTheme}
            zoom={zoom}
            activeTool={activeTool}
            brushOptions={brushOptions}
            activeLayer={activeLayer}
            selectionMask={selectionMask}
            cloneSource={cloneSource}
            isPickingCloneSource={isPickingCloneSource}
            background={background}
            cropRect={cropRect}
            keepRect={keepRect}
            subjectTransform={subjectTransform}
            onBrushStart={handleBrushStart}
            onBrushStroke={handleBrushStroke}
            onBrushStrokeEnd={handleBrushStrokeEnd}
            onPickCloneSource={(pt) => {
              setCloneSource(pt);
              setIsPickingCloneSource(false);
            }}
            onMoveLayer={handleMoveLayer}
            onCreateRectSelection={(rect) =>
              setSelectionMask(createRectSelectionMask(docWidth, docHeight, rect))
            }
            onCreateLassoSelection={(pts) => {
              const mask = createPolygonSelectionMask(docWidth, docHeight, pts);
              if (mask) setSelectionMask(mask);
            }}
            onMagicWandSelect={handleMagicWandSelect}
            onPaintBucket={handlePaintBucket}
            onPlaceText={handlePlaceText}
            onCreateShape={handleCreateShape}
            onUpdateKeepRect={(rect) => {
              setKeepRect(rect);
              setBgRemovalEnabled(true);
              pushHistory({
                layers,
                activeLayerId,
                docWidth,
                docHeight,
                cropRect,
                keepRect: rect,
                subjectTransform,
              });
            }}
            onApplyCrop={(rect) => {
              setCropRect(rect);
              setActiveTool('move-layer');
              if (!resize.enabled) {
                setResize((prev) => ({
                  ...prev,
                  widthValue: pxToUnit(rect.width, prev.unit, prev.dpi),
                  heightValue: pxToUnit(rect.height, prev.unit, prev.dpi),
                }));
              }
              pushHistory({
                layers,
                activeLayerId,
                docWidth,
                docHeight,
                cropRect: rect,
                keepRect,
                subjectTransform,
              });
            }}
            onUpdateSubjectTransform={setSubjectTransform}
            onPickColor={(hex) => {
              if (activeTab === 'remove' && removalMode === 'auto-graphic') {
                setAutoGraphicSettings((prev) => ({
                  ...prev,
                  targetBgColor: hex,
                }));
                setBgRemovalEnabled(true);
              } else {
                setFgColor(hex);
              }
              setActiveTool('brush-paint');
            }}
            onCancelTool={() => setActiveTool('move-layer')}
          />
        </div>

        {/* Right Photoshop Inspector Panel */}
        <InspectorPanels
          lang={lang}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          layers={layers}
          activeLayerId={activeLayerId}
          compositeImageData={editedImageData}
          onSelectLayer={setActiveLayerId}
          onToggleVisibility={(id) =>
            handleUpdateLayer(
              id,
              { visible: !layersRef.current.find((l) => l.id === id)?.visible },
              true
            )
          }
          onToggleLock={(id) =>
            handleUpdateLayer(
              id,
              { locked: !layersRef.current.find((l) => l.id === id)?.locked },
              true
            )
          }
          onUpdateLayer={handleUpdateLayer}
          onAddEmptyLayer={handleAddEmptyLayer}
          onAddImageLayer={(file) => void handleAddImageLayer(file)}
          onAddTextLayer={() =>
            handlePlaceText(docWidth * 0.35, docHeight * 0.42)
          }
          onDuplicateLayer={handleDuplicateLayer}
          onMoveLayerOrder={handleMoveLayerOrder}
          onMergeDown={handleMergeDown}
          onFlattenAll={handleFlattenAll}
          onDeleteLayer={handleDeleteLayer}
          onUpdateAdjustments={handleUpdateAdjustments}
          onBakeAdjustments={handleBakeAdjustments}
          removalMode={removalMode}
          onChangeRemovalMode={(mode) => {
            if (mode === 'cloud-ai' && !aiPayload) {
              setShowPrivacyModal(true);
            } else {
              setBgRemovalEnabled(true);
              setRemovalMode(mode);
            }
          }}
          signatureSettings={signatureSettings}
          onChangeSignatureSettings={(s) => {
            setBgRemovalEnabled(true);
            setSignatureSettings(s);
          }}
          autoGraphicSettings={autoGraphicSettings}
          onChangeAutoGraphicSettings={(s) => {
            setBgRemovalEnabled(true);
            setAutoGraphicSettings(s);
          }}
          keepRect={keepRect}
          onClearKeepRect={() => {
            setKeepRect(null);
            pushHistory({
              layers,
              activeLayerId,
              docWidth,
              docHeight,
              cropRect,
              keepRect: null,
              subjectTransform,
            });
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
            pushHistory({
              layers,
              activeLayerId,
              docWidth,
              docHeight,
              cropRect,
              keepRect,
              subjectTransform: zero,
            });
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
          onSaveProjectFile={handleSaveProjectFile}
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
