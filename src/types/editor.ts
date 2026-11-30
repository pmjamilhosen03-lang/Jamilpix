export type Language = 'bn' | 'en';

export type RemovalMode = 'signature' | 'auto-graphic' | 'cloud-ai';

export type ToolType =
  | 'pan'
  | 'brush-restore'
  | 'brush-erase'
  | 'keep-box'
  | 'crop'
  | 'eyedropper';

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

export type ExportFormat = 'png' | 'jpg';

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
