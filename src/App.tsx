import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraModal } from './components/CameraModal';
import type { InspectorTab } from './components/InspectorPanels';
import { EditorWorkspace } from './components/EditorWorkspace';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { t } from './i18n/translations';
import type {
  Language,
  LoadedImageInfo,
  RecentProject,
  RemovalMode,
} from './types/editor';
import {
  detectLikelySignatureOrDocument,
  isSupportedImageFile,
  loadImageFromBlob,
  loadImageFromUrl,
} from './utils/imageProcessing';
import { createBlankCanvasInfo } from './utils/photoshopEngine';
import {
  clearIndexedDbProjects,
  getPersistenceOptIn,
  loadSavedProjects,
  saveProjectToDb,
  setPersistenceOptIn,
} from './utils/storage';

export default function App() {
  const [lang, setLang] = useState<Language>('bn');
  const [activeImage, setActiveImage] = useState<LoadedImageInfo | null>(null);
  const [initialMode, setInitialMode] = useState<RemovalMode>('signature');
  const [inspectorTabRequest, setInspectorTabRequest] =
    useState<InspectorTab | null>(null);

  const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);
  const [persistOptIn, setPersistOptIn] = useState<boolean>(() =>
    getPersistenceOptIn()
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSigModeRef = useRef<boolean>(false);
  const guideRef = useRef<HTMLElement | null>(null);

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Load saved projects only if user opted in
  useEffect(() => {
    if (!persistOptIn) return;
    void loadSavedProjects().then((items) => {
      if (items.length > 0) setRecentProjects(items);
    });
  }, [persistOptIn]);

  const handleFileLoad = useCallback(
    async (file: File | Blob, fileName: string, forceSignatureMode?: boolean) => {
      setErrorMsg(null);

      if (file instanceof File && !isSupportedImageFile(file)) {
        setErrorMsg(t(lang, 'errUnsupportedFormat'));
        return;
      }

      try {
        const info = await loadImageFromBlob(file, fileName);
        const isDocOrSig =
          forceSignatureMode ||
          (await detectLikelySignatureOrDocument(info.originalDataUrl));
        setInitialMode(isDocOrSig ? 'signature' : 'auto-graphic');
        setActiveImage(info);
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        if (code === 'FILE_TOO_LARGE') {
          setErrorMsg(t(lang, 'errFileTooLarge'));
        } else {
          setErrorMsg(t(lang, 'errLoadFailed'));
        }
      }
    },
    [lang]
  );

  const handleOpenProjectFile = useCallback(
    async (file: File) => {
      setErrorMsg(null);
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as {
          app?: string;
          name?: string;
          width?: number;
          height?: number;
          layers?: unknown[];
        };
        if (
          parsed.app !== 'Jamilpix' ||
          !Array.isArray(parsed.layers) ||
          !parsed.width ||
          !parsed.height
        ) {
          setErrorMsg(t(lang, 'errInvalidProject'));
          return;
        }
        setInitialMode('auto-graphic');
        setActiveImage({
          id: `proj-${Date.now()}`,
          name: parsed.name || file.name.replace(/\.jamilpix$/i, ''),
          mimeType: 'application/json',
          originalWidth: parsed.width,
          originalHeight: parsed.height,
          workingWidth: parsed.width,
          workingHeight: parsed.height,
          originalDataUrl: '',
          fileSizeBytes: file.size,
          projectJson: text,
        });
      } catch {
        setErrorMsg(t(lang, 'errInvalidProject'));
      }
    },
    [lang]
  );

  const handleCreateBlankCanvas = useCallback(
    (
      name: string,
      width: number,
      height: number,
      bgFill: string | 'transparent'
    ) => {
      setErrorMsg(null);
      const info = createBlankCanvasInfo(name, width, height, bgFill);
      setInitialMode('auto-graphic');
      setActiveImage(info);
    },
    []
  );

  // Global Ctrl+V / Cmd+V paste listener
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            void handleFileLoad(blob, `pasted-${Date.now()}`, false);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFileLoad]);

  const handlePasteButton = async () => {
    setErrorMsg(null);
    try {
      if (!navigator.clipboard?.read) {
        setErrorMsg(t(lang, 'errClipboardBlocked'));
        return;
      }
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((tp) => tp.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          await handleFileLoad(blob, `pasted-${Date.now()}`, false);
          return;
        }
      }
      setErrorMsg(t(lang, 'errClipboardEmpty'));
    } catch {
      setErrorMsg(t(lang, 'errClipboardBlocked'));
    }
  };

  const handleLoadSample = async (
    sampleUrl: string,
    name: string,
    signatureMode: boolean
  ) => {
    setErrorMsg(null);
    try {
      const info = await loadImageFromUrl(sampleUrl, name);
      setInitialMode(signatureMode ? 'signature' : 'auto-graphic');
      setActiveImage(info);
    } catch {
      setErrorMsg(t(lang, 'errLoadFailed'));
    }
  };

  const handleSaveRecentSnapshot = useCallback(
    (thumbnailDataUrl: string, mode: RemovalMode) => {
      if (!activeImage || !activeImage.originalDataUrl) return;
      const proj: RecentProject = {
        id: activeImage.id,
        name: activeImage.name,
        thumbnailDataUrl,
        originalDataUrl: activeImage.originalDataUrl,
        width: activeImage.workingWidth,
        height: activeImage.workingHeight,
        mode,
        createdAt: Date.now(),
      };
      setRecentProjects((prev) =>
        [proj, ...prev.filter((p) => p.id !== proj.id)].slice(0, 6)
      );
      void saveProjectToDb(proj);
    },
    [activeImage]
  );

  const handleOpenRecent = (proj: RecentProject) => {
    setInitialMode(proj.mode);
    setActiveImage({
      id: proj.id,
      name: proj.name,
      mimeType: 'image/png',
      originalWidth: proj.width,
      originalHeight: proj.height,
      workingWidth: proj.width,
      workingHeight: proj.height,
      originalDataUrl: proj.originalDataUrl,
      fileSizeBytes: 0,
    });
  };

  const handleClearRecent = () => {
    setRecentProjects([]);
    void clearIndexedDbProjects();
  };

  const handleClearCurrentProject = () => {
    setActiveImage(null);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        lang={lang}
        onToggleLang={setLang}
        hasActiveImage={Boolean(activeImage)}
        onGoHome={() => setActiveImage(null)}
        onTriggerUpload={(sigMode = false) => {
          pendingSigModeRef.current = sigMode;
          fileInputRef.current?.click();
        }}
        onScrollToGuide={() => {
          setActiveImage(null);
          window.setTimeout(() => {
            guideRef.current?.scrollIntoView({ behavior: 'smooth' });
          }, 50);
        }}
        onJumpToExport={() => setInspectorTabRequest('export')}
      />

      {/* Hidden global file input for Header Upload & Signature Mode shortcut */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void handleFileLoad(f, f.name, pendingSigModeRef.current);
          }
          e.target.value = '';
        }}
      />

      {activeImage ? (
        <EditorWorkspace
          key={activeImage.id}
          lang={lang}
          imageInfo={activeImage}
          initialMode={initialMode}
          inspectorTabRequest={inspectorTabRequest}
          onClearInspectorTabRequest={() => setInspectorTabRequest(null)}
          onGoHome={() => setActiveImage(null)}
          onClearProject={handleClearCurrentProject}
          onSaveRecentSnapshot={handleSaveRecentSnapshot}
        />
      ) : (
        <HomeView
          lang={lang}
          onFileSelected={(file, sigMode) =>
            void handleFileLoad(file, file.name, sigMode)
          }
          onOpenProjectFile={(file) => void handleOpenProjectFile(file)}
          onCreateBlankCanvas={handleCreateBlankCanvas}
          onOpenCamera={() => setIsCameraOpen(true)}
          onPasteClipboard={() => void handlePasteButton()}
          onLoadSample={(url, name, sigMode) =>
            void handleLoadSample(url, name, sigMode)
          }
          recentProjects={recentProjects}
          onOpenRecent={handleOpenRecent}
          onClearRecent={handleClearRecent}
          persistOptIn={persistOptIn}
          onTogglePersistOptIn={(val) => {
            setPersistOptIn(val);
            setPersistenceOptIn(val);
          }}
          errorMsg={errorMsg}
          onClearError={() => setErrorMsg(null)}
          guideRef={guideRef}
        />
      )}

      <CameraModal
        lang={lang}
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCaptureBlob={(blob) =>
          void handleFileLoad(blob, `camera-${Date.now()}.jpg`, true)
        }
      />

      <OfflineIndicator lang={lang} />
    </div>
  );
}
