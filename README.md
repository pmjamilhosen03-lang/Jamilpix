# Jamilpix

Smart Background Remover, Handwritten Signature Extractor, and Custom-Size Image Converter (Bengali & English).

## Features

- **Multi-Source Image Upload**: File browser, mobile phone gallery, live camera capture, drag-and-drop, and clipboard paste (`Ctrl+V`) for JPG, JPEG, PNG, and WEBP (up to 25 MB).
- **Local Signature & Document Extraction (Private / On-Device)**: Multi-scale paper illumination normalization and soft alpha edge matting remove paper texture, creases, and shadows while preserving handwriting strokes and original ink color.
- **Local Auto / Logo Extractor**: Border color clustering, contiguous/global flood-fill, eyedropper color picking, and edge feathering.
- **Optional Cloud AI Subject Segmentation**: Server-side `/api/ai/segment-subject` endpoint powered by Gemini Vision with explicit user privacy consent before upload.
- **Editing Tools**: Brush (Restore), Eraser (Remove), Manual Keep-Area Selection Box, Crop, Trim Transparent Edges, Reposition, Zoom, Before/After Compare Slider, Side-by-Side Desktop View, Mobile Tab Switcher, and Undo/Redo.
- **Custom Size Converter & Export**: Convert to `px`, `cm`, or `mm` at `72`–`600` DPI with aspect-ratio lock, non-stretching fit modes (`Contain`, `Cover`, `Pad`, `Crop`), real alpha-transparent PNG export, and solid-backdrop JPG export with transparency warning.

## Installation & Running Locally

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`.

### Environment Variables

Configure optional Cloud AI credentials in `.env` (see `.env.example`):

- `GEMINI_API_KEY`: Required only for the optional Cloud AI Subject Segmentation endpoint (`/api/ai/segment-subject`). Local Signature Mode and Local Auto/Logo Mode work without an API key.

## Production Build

```bash
npm run build
npm start
```
