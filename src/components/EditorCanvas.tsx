import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, MoveHorizontal, X } from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  BackgroundSettings,
  CropRect,
  KeepRect,
  Language,
  PreviewMode,
  SubjectTransform,
  ToolType,
} from '../types/editor';

interface EditorCanvasProps {
  lang: Language;
  originalDataUrl: string;
  editedImageData: ImageData | null;
  imageWidth: number;
  imageHeight: number;
  previewMode: PreviewMode;
  checkerTheme: 'light' | 'dark';
  zoom: number;
  activeTool: ToolType;
  brushSize: number;
  background: BackgroundSettings;
  cropRect: CropRect | null;
  keepRect: KeepRect | null;
  subjectTransform: SubjectTransform;
  onBrushStroke: (
    points: Array<{ x: number; y: number }>,
    mode: 'restore' | 'erase',
    radius: number
  ) => void;
  onBrushStrokeEnd: () => void;
  onUpdateKeepRect: (rect: KeepRect | null) => void;
  onApplyCrop: (rect: CropRect) => void;
  onUpdateSubjectTransform: (transform: SubjectTransform) => void;
  onPickBgColor: (hex: string) => void;
  onCancelTool: () => void;
}

export const EditorCanvas: React.FC<EditorCanvasProps> = ({
  lang,
  originalDataUrl,
  editedImageData,
  imageWidth,
  imageHeight,
  previewMode,
  checkerTheme,
  zoom,
  activeTool,
  brushSize,
  background,
  cropRect,
  keepRect,
  subjectTransform,
  onBrushStroke,
  onBrushStrokeEnd,
  onUpdateKeepRect,
  onApplyCrop,
  onUpdateSubjectTransform,
  onPickBgColor,
  onCancelTool,
}) => {
  const editedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const [compareRatio, setCompareRatio] = useState(0.5);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  // Pointer interaction state
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const [draftBox, setDraftBox] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const [pendingCrop, setPendingCrop] = useState<CropRect | null>(null);
  const [cursorHover, setCursorHover] = useState<{ x: number; y: number } | null>(
    null
  );

  // Sync pending crop when entering crop tool
  useEffect(() => {
    if (activeTool === 'crop') {
      setPendingCrop(
        cropRect || { x: 0, y: 0, width: imageWidth, height: imageHeight }
      );
    } else {
      setPendingCrop(null);
    }
  }, [activeTool, cropRect, imageWidth, imageHeight]);

  // Render original image onto original canvas
  useEffect(() => {
    const canvas = originalCanvasRef.current;
    if (!canvas || !originalDataUrl) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = imageWidth;
      canvas.height = imageHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, imageWidth, imageHeight);
        ctx.drawImage(img, 0, 0, imageWidth, imageHeight);
      }
    };
    img.src = originalDataUrl;
  }, [originalDataUrl, imageWidth, imageHeight, previewMode]);

  // Render edited ImageData onto edited canvas
  useEffect(() => {
    const canvas = editedCanvasRef.current;
    if (!canvas || !editedImageData) return;
    canvas.width = editedImageData.width;
    canvas.height = editedImageData.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.putImageData(editedImageData, 0, 0);
  }, [editedImageData, previewMode]);

  // Convert client pointer coordinates to image pixel coordinates
  const toImageCoords = useCallback(
    (clientX: number, clientY: number, el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      const nx = (clientX - rect.left) / Math.max(1, rect.width);
      const ny = (clientY - rect.top) / Math.max(1, rect.height);
      return {
        x: Math.max(0, Math.min(imageWidth, nx * imageWidth)),
        y: Math.max(0, Math.min(imageHeight, ny * imageHeight)),
        rectWidth: rect.width,
      };
    },
    [imageWidth, imageHeight]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const pt = toImageCoords(e.clientX, e.clientY, canvas);

    if (activeTool === 'eyedropper') {
      const origCanvas = originalCanvasRef.current;
      const ctx = origCanvas?.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const px = Math.min(imageWidth - 1, Math.max(0, Math.floor(pt.x)));
        const py = Math.min(imageHeight - 1, Math.max(0, Math.floor(pt.y)));
        const d = ctx.getImageData(px, py, 1, 1).data;
        const hex = `#${[d[0], d[1], d[2]]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')}`;
        onPickBgColor(hex);
      }
      return;
    }

    if (activeTool === 'brush-restore' || activeTool === 'brush-erase') {
      isDrawingRef.current = true;
      lastPointRef.current = { x: pt.x, y: pt.y };
      const mode = activeTool === 'brush-restore' ? 'restore' : 'erase';
      onBrushStroke([{ x: pt.x, y: pt.y }], mode, brushSize / 2);
      return;
    }

    if (activeTool === 'keep-box' || activeTool === 'crop') {
      isDrawingRef.current = true;
      setDraftBox({
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
      });
      return;
    }

    if (activeTool === 'pan') {
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        origOffsetX: subjectTransform.offsetX,
        origOffsetY: subjectTransform.offsetY,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const pt = toImageCoords(e.clientX, e.clientY, canvas);
    setCursorHover({ x: pt.x, y: pt.y });

    if (
      isDrawingRef.current &&
      (activeTool === 'brush-restore' || activeTool === 'brush-erase')
    ) {
      const prev = lastPointRef.current || pt;
      const dx = pt.x - prev.x;
      const dy = pt.y - prev.y;
      const dist = Math.hypot(dx, dy);
      const step = Math.max(2, brushSize * 0.25);
      const count = Math.max(1, Math.ceil(dist / step));
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 1; i <= count; i++) {
        pts.push({
          x: prev.x + (dx * i) / count,
          y: prev.y + (dy * i) / count,
        });
      }
      lastPointRef.current = { x: pt.x, y: pt.y };
      const mode = activeTool === 'brush-restore' ? 'restore' : 'erase';
      onBrushStroke(pts, mode, brushSize / 2);
      return;
    }

    if (
      isDrawingRef.current &&
      (activeTool === 'keep-box' || activeTool === 'crop') &&
      draftBox
    ) {
      setDraftBox({ ...draftBox, curX: pt.x, curY: pt.y });
      return;
    }

    if (activeTool === 'pan' && panStartRef.current) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = imageWidth / Math.max(1, rect.width);
      const scaleY = imageHeight / Math.max(1, rect.height);
      const dx = (e.clientX - panStartRef.current.clientX) * scaleX;
      const dy = (e.clientY - panStartRef.current.clientY) * scaleY;
      onUpdateSubjectTransform({
        offsetX: Math.round(panStartRef.current.origOffsetX + dx),
        offsetY: Math.round(panStartRef.current.origOffsetY + dy),
      });
    }
  };

  const handlePointerUp = () => {
    if (
      isDrawingRef.current &&
      (activeTool === 'brush-restore' || activeTool === 'brush-erase')
    ) {
      isDrawingRef.current = false;
      lastPointRef.current = null;
      onBrushStrokeEnd();
    }

    if (isDrawingRef.current && draftBox) {
      isDrawingRef.current = false;
      const x = Math.round(Math.min(draftBox.startX, draftBox.curX));
      const y = Math.round(Math.min(draftBox.startY, draftBox.curY));
      const width = Math.round(Math.abs(draftBox.curX - draftBox.startX));
      const height = Math.round(Math.abs(draftBox.curY - draftBox.startY));
      setDraftBox(null);

      if (width > 8 && height > 8) {
        if (activeTool === 'keep-box') {
          onUpdateKeepRect({ x, y, width, height });
        } else if (activeTool === 'crop') {
          setPendingCrop({ x, y, width, height });
        }
      }
    }

    panStartRef.current = null;
  };

  // Compute background CSS style for the edited stage
  const getStageBackdropStyle = (): React.CSSProperties => {
    if (background.option === 'white') return { backgroundColor: '#ffffff' };
    if (background.option === 'black') return { backgroundColor: '#000000' };
    if (background.option === 'custom-color')
      return { backgroundColor: background.customColor || '#ffffff' };
    if (background.option === 'custom-image' && background.customImageUrl) {
      return {
        backgroundImage: `url(${background.customImageUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    return {};
  };

  const checkerClass =
    background.option === 'transparent'
      ? checkerTheme === 'light'
        ? 'checkerboard-light'
        : 'checkerboard-dark'
      : '';

  const activeBoxOverlay = draftBox
    ? {
        x: Math.min(draftBox.startX, draftBox.curX),
        y: Math.min(draftBox.startY, draftBox.curY),
        width: Math.abs(draftBox.curX - draftBox.startX),
        height: Math.abs(draftBox.curY - draftBox.startY),
      }
    : null;

  const displayCrop =
    activeTool === 'crop' && activeBoxOverlay
      ? activeBoxOverlay
      : pendingCrop || cropRect;

  const cursorClass =
    activeTool === 'brush-restore' || activeTool === 'brush-erase'
      ? 'cursor-crosshair'
      : activeTool === 'keep-box' || activeTool === 'crop'
      ? 'cursor-crosshair'
      : activeTool === 'eyedropper'
      ? 'cursor-cell'
      : 'cursor-grab active:cursor-grabbing';

  // Render the interactive edited canvas block (reused in Side-by-Side and Edited modes)
  const renderEditedStage = (isHalfWidth: boolean) => (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0">
      <div className="mb-1.5 flex w-full items-center justify-between px-1 text-xs font-medium text-slate-500">
        <span>{t(lang, 'editedLabel')}</span>
        <span className="font-mono-nums">
          {cropRect ? `${cropRect.width} × ${cropRect.height}` : `${imageWidth} × ${imageHeight}`} px
        </span>
      </div>

      <div
        className={`relative overflow-hidden rounded-xl border border-slate-300 shadow-xs ${checkerClass}`}
        style={{
          ...getStageBackdropStyle(),
          aspectRatio: `${imageWidth} / ${imageHeight}`,
          width: isHalfWidth ? '100%' : undefined,
          maxWidth: '100%',
          maxHeight: isHalfWidth ? '60vh' : '64vh',
          transform: `scale(${zoom})`,
          transformOrigin: 'center center',
        }}
      >
        <canvas
          ref={editedCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            setCursorHover(null);
            handlePointerUp();
          }}
          style={{
            transform: `translate(${(subjectTransform.offsetX / imageWidth) * 100}%, ${(subjectTransform.offsetY / imageHeight) * 100}%)`,
          }}
          className={`block h-full w-full touch-none ${cursorClass}`}
        />

        {/* Manual Keep Box Overlay */}
        {(keepRect || (activeTool === 'keep-box' && activeBoxOverlay)) && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute border-2 border-dashed border-emerald-500 bg-emerald-500/10"
            style={{
              left: `${(((activeTool === 'keep-box' && activeBoxOverlay ? activeBoxOverlay.x : keepRect!.x) / imageWidth) * 100).toFixed(2)}%`,
              top: `${(((activeTool === 'keep-box' && activeBoxOverlay ? activeBoxOverlay.y : keepRect!.y) / imageHeight) * 100).toFixed(2)}%`,
              width: `${(((activeTool === 'keep-box' && activeBoxOverlay ? activeBoxOverlay.width : keepRect!.width) / imageWidth) * 100).toFixed(2)}%`,
              height: `${(((activeTool === 'keep-box' && activeBoxOverlay ? activeBoxOverlay.height : keepRect!.height) / imageHeight) * 100).toFixed(2)}%`,
            }}
          />
        )}

        {/* Crop Overlay */}
        {displayCrop &&
          (activeTool === 'crop' ||
            displayCrop.width < imageWidth ||
            displayCrop.height < imageHeight) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute border-2 border-blue-600 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]"
              style={{
                left: `${(displayCrop.x / imageWidth) * 100}%`,
                top: `${(displayCrop.y / imageHeight) * 100}%`,
                width: `${(displayCrop.width / imageWidth) * 100}%`,
                height: `${(displayCrop.height / imageHeight) * 100}%`,
              }}
            />
          )}

        {/* Brush Circle Cursor Preview */}
        {cursorHover &&
          (activeTool === 'brush-restore' || activeTool === 'brush-erase') && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${
                activeTool === 'brush-restore'
                  ? 'border-emerald-600 bg-emerald-500/15'
                  : 'border-red-600 bg-red-500/15'
              }`}
              style={{
                left: `${(cursorHover.x / imageWidth) * 100}%`,
                top: `${(cursorHover.y / imageHeight) * 100}%`,
                width: `${(brushSize / imageWidth) * 100}%`,
                height: `${(brushSize / imageHeight) * 100}%`,
              }}
            />
          )}
      </div>
    </div>
  );

  const renderOriginalStage = (isHalfWidth: boolean) => (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0">
      <div className="mb-1.5 flex w-full items-center justify-between px-1 text-xs font-medium text-slate-500">
        <span>{t(lang, 'originalLabel')}</span>
        <span className="font-mono-nums">
          {imageWidth} × {imageHeight} px
        </span>
      </div>

      <div
        className="relative overflow-hidden rounded-xl border border-slate-300 bg-slate-100 shadow-xs"
        style={{
          aspectRatio: `${imageWidth} / ${imageHeight}`,
          width: isHalfWidth ? '100%' : undefined,
          maxWidth: '100%',
          maxHeight: isHalfWidth ? '60vh' : '64vh',
          transform: `scale(${zoom})`,
          transformOrigin: 'center center',
        }}
      >
        <canvas
          ref={originalCanvasRef}
          onPointerDown={activeTool === 'eyedropper' ? handlePointerDown : undefined}
          className={`block h-full w-full ${
            activeTool === 'eyedropper' ? 'cursor-cell' : ''
          }`}
        />
      </div>
    </div>
  );

  // Compare Slider Stage
  const renderCompareStage = () => (
    <div className="flex flex-col items-center justify-center w-full h-full">
      <div className="mb-1.5 flex w-full max-w-3xl items-center justify-between px-1 text-xs font-medium text-slate-500">
        <span>{t(lang, 'originalLabel')}</span>
        <span>{t(lang, 'editedLabel')}</span>
      </div>
      <div
        ref={stageContainerRef}
        onPointerMove={(e) => {
          if (!isDraggingSplit || !stageContainerRef.current) return;
          const rect = stageContainerRef.current.getBoundingClientRect();
          const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
          setCompareRatio(Math.max(0.05, Math.min(0.95, ratio)));
        }}
        onPointerUp={() => setIsDraggingSplit(false)}
        onPointerLeave={() => setIsDraggingSplit(false)}
        className={`relative overflow-hidden rounded-xl border border-slate-300 shadow-xs select-none ${checkerClass}`}
        style={{
          ...getStageBackdropStyle(),
          aspectRatio: `${imageWidth} / ${imageHeight}`,
          maxWidth: '100%',
          maxHeight: '64vh',
          transform: `scale(${zoom})`,
        }}
      >
        {/* Right/Bottom Layer: Edited */}
        <canvas ref={editedCanvasRef} className="block h-full w-full" />

        {/* Left Layer: Original clipped to compareRatio */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${(1 - compareRatio) * 100}% 0 0)` }}
        >
          <canvas ref={originalCanvasRef} className="block h-full w-full" />
        </div>

        {/* Interactive Split Line */}
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            setIsDraggingSplit(true);
          }}
          className="absolute inset-y-0 z-10 w-0.5 bg-blue-600 cursor-ew-resize"
          style={{ left: `${compareRatio * 100}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-blue-700 text-white shadow-md">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>
      </div>
    </div>
  );

  // Hidden original canvas reference when in 'edited'-only mode so eyedropper still works cleanly
  const needsHiddenOriginalCanvas = previewMode === 'edited';

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-auto bg-slate-100/80 p-3 sm:p-6 min-h-[340px] lg:min-h-[540px]">
      {/* Tool Hint Banner */}
      {(activeTool === 'keep-box' ||
        activeTool === 'crop' ||
        activeTool === 'eyedropper') && (
        <div className="mb-3 flex flex-wrap items-center justify-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-900">
          <span>
            {activeTool === 'keep-box'
              ? t(lang, 'keepBoxInstruction')
              : activeTool === 'crop'
              ? t(lang, 'cropInstruction')
              : t(lang, 'eyedropperInstruction')}
          </span>
          {activeTool === 'crop' && pendingCrop && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onApplyCrop(pendingCrop)}
                className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{t(lang, 'applyCropBtn')}</span>
              </button>
              <button
                type="button"
                onClick={onCancelTool}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t(lang, 'cancelCropBtn')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {previewMode === 'side-by-side' && (
        <div className="grid w-full max-w-5xl grid-cols-1 gap-4 md:grid-cols-2 items-center">
          {renderOriginalStage(true)}
          {renderEditedStage(true)}
        </div>
      )}

      {previewMode === 'edited' && renderEditedStage(false)}
      {previewMode === 'original' && renderOriginalStage(false)}
      {previewMode === 'compare' && renderCompareStage()}

      {needsHiddenOriginalCanvas && (
        <canvas ref={originalCanvasRef} className="hidden" />
      )}
    </div>
  );
};
