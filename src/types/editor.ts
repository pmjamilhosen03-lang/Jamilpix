export type Language = 'bn' | 'en';

export type RemovalMode = 'signature' | 'auto-graphic' | 'cloud-ai';

export type ToolType =
  | 'pan'
  | 'move-layer'
  | 'marquee-rect'
  | 'lasso'
  | 'magic-wand'
  | 'crop'
  | 'eyedropper'
  | 'brush-paint'
  | 'brush-restore'
  | 'brush-erase'
  | 'clone-stamp'
  | 'spot-heal'
  | 'paint-bucket'
  | 'dodge'
  | 'burn'
  | 'text'
  | 'shape'
  | 'keep-box';

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export type LayerType = 'raster' | 'text' | 'shape';

export type ShapeKind = 'rect' | 'rounded-rect' | 'ellipse' | 'line' | 'arrow';

export interface LayerAdjustments {
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  exposure: number; // -100 to 100
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  saturation: number; // -100 to 100
  vibrance: number; // -100 to 100
  hue: number; // -180 to 180
  temperature: number; // -100 to 100
  tint: number; // -100 to 100
  redBalance: number; // -50 to 50
  greenBalance: number; // -50 to 50
  blueBalance: number; // -50 to 50
}

export interface LayerFilters {
  blur: number; // 0 to 20 px
  sharpen: number; // 0 to 100
  vignette: number; // 0 to 100
  grayscale: boolean;
  sepia: boolean;
  invert: boolean;
}

export interface TextLayerProps {
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  strokeColor: string;
  strokeWidth: number;
  shadowBlur: number;
}

export interface ShapeLayerProps {
  shapeKind: ShapeKind;
  width: number;
  height: number;
  fillColor: string;
  fillOpacity: number; // 0 to 100
  strokeColor: string;
  strokeWidth: number;
  cornerRadius: number;
}

export interface EditorLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 to 100
  blendMode: BlendMode;
  x: number;
  y: number;
  scaleX: number; // 1 = 100%
  scaleY: number;
  rotation: number; // degrees -180 to 180
  flipX: boolean;
  flipY: boolean;
  // Raster layer pixel store (in document or layer intrinsic size)
  imageData?: ImageData;
  // Original untouched pixel buffer for mask-restore brush & BG removal on base/imported raster layers
  sourceData?: ImageData;
  adjustments: LayerAdjustments;
  filters: LayerFilters;
  textProps?: TextLayerProps;
  shapeProps?: ShapeLayerProps;
}

export interface SelectionMask {
  width: number;
  height: number;
  mask: Uint8Array; // 0..255 selection strength per pixel
  bounds: CropRect;
}

export interface BrushToolOptions {
  size: number; // 2..200 px
  hardness: number; // 0..100
  opacity: number; // 5..100
  tolerance: number; // 5..120 (magic wand & bucket)
  contiguous: boolean;
  shapeKind: ShapeKind;
  fillShape: boolean;
}

export type PreviewMode = 'side-by-side' | 'compare' | 'edited' | 'original';

export type BackgroundOption =
  | 'transparent'
  | 'white'
  | 'black'
  | 'custom-color'
  | 'custom-image';

export type SizeUnit = 'px' | 'cm' | 'mm';

export type FitMode =
  | 'contain'
  | 'cover'
  | 'pad'
  | 'crop'
  | 'resize-no-stretch';

export type ExportFormat = 'png' | 'jpg' | 'webp';

export type InkColorMode = 'original' | 'black' | 'royal-blue' | 'crimson' | 'custom';

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface KeepRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SignatureSettings {
  sensitivity: number; // 0-100
  edgeSmoothness: number; // 0-100
  noiseCleanup: number; // 0-100
  enhanceContrast: boolean; // false by default so original signature is untouched unless requested
  contrastAmount: number; // 0-100
  inkColorMode: InkColorMode;
  customInkColor: string;
  isolateKeepBox: boolean;
}

export interface AutoGraphicSettings {
  tolerance: number; // 0-100
  edgeFeather: number; // 0-100
  contiguous: boolean;
  despeckle: number; // 0-100
  targetBgColor: string | null; // null = auto-detect from edges
}

export interface AISegmentationPayload {
  subjectLabel: string;
  isSignatureOrDocument: boolean;
  boundingBox: {
    ymin: number;
    xmin: number;
    ymax: number;
    xmax: number;
  };
  subjectPolygons: NormalizedPoint[][];
  holePolygons?: NormalizedPoint[][];
  foregroundColors: string[];
  backgroundColors: string[];
}

export interface ResizeSettings {
  enabled: boolean;
  unit: SizeUnit;
  dpi: number;
  widthValue: number; // in current unit
  heightValue: number; // in current unit
  lockAspectRatio: boolean;
  fitMode: FitMode;
}

export interface BackgroundSettings {
  option: BackgroundOption;
  customColor: string;
  customImageUrl: string | null;
}

export interface ExportSettings {
  format: ExportFormat;
  jpgBackgroundColor: string;
  jpgQuality: number; // 10 - 100
  fileName: string;
  autoTrim: boolean;
}

export interface SubjectTransform {
  offsetX: number;
  offsetY: number;
}

export interface LoadedImageInfo {
  id: string;
  name: string;
  mimeType: string;
  originalWidth: number;
  originalHeight: number;
  workingWidth: number;
  workingHeight: number;
  originalDataUrl: string;
  fileSizeBytes: number;
  isBlankCanvas?: boolean;
  projectJson?: string;
}

export interface RecentProject {
  id: string;
  name: string;
  thumbnailDataUrl: string;
  originalDataUrl: string;
  width: number;
  height: number;
  mode: RemovalMode;
  createdAt: number;
}

export interface SizePreset {
  id: string;
  labelBn: string;
  labelEn: string;
  width: number;
  height: number;
  unit: SizeUnit;
  dpi: number;
}
