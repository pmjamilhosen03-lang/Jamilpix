import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 10 * 1024 * 1024; // ~7.5MB raw image limit for AI analysis

interface SegmentRequestBody {
  imageBase64?: unknown;
  mimeType?: unknown;
  hint?: unknown;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '14mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim() !== '' &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({ ok: true, aiAvailable: hasKey });
  });

  app.post('/api/ai/segment-subject', async (req, res) => {
    try {
      const body = (req.body || {}) as SegmentRequestBody;
      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const hint = typeof body.hint === 'string' ? body.hint.slice(0, 120) : '';

      if (!imageBase64 || imageBase64.length > MAX_BASE64_LENGTH) {
        return res.status(400).json({
          errorCode: 'INVALID_IMAGE',
          message: 'Please provide a valid image under 7MB for Cloud AI segmentation.',
        });
      }

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        return res.status(400).json({
          errorCode: 'UNSUPPORTED_MIME',
          message: 'Supported formats for AI segmentation are JPG, PNG, and WEBP.',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          errorCode: 'API_KEY_MISSING',
          message: 'Cloud AI service is not configured. Please use the Local Removal Engine or configure GEMINI_API_KEY in Settings > Secrets.',
        });
      }

      const prompt = [
        'Analyze this image for precise background removal.',
        'Identify the primary foreground subject(s) that the user wants to preserve.',
        hint ? `Context hint: ${hint}` : '',
        'Return normalized coordinates on a 0 to 1000 scale (where x=0 is left, x=1000 is right, y=0 is top, y=1000 is bottom).',
        'Provide:',
        '1. subjectLabel: short name of the main foreground subject.',
        '2. isSignatureOrDocument: true if this is primarily handwriting, a signature, a stamp, or text on paper.',
        '3. boundingBox: tight bounding box [ymin, xmin, ymax, xmax] around all foreground subjects.',
        '4. subjectPolygons: 1 or more detailed closed polygons tracing the outer contour of the primary foreground subject(s), each with 12 to 48 [x, y] vertices in clockwise order.',
        '5. holePolygons: any large enclosed background holes inside the subject (e.g. handle loops, gaps between arms/legs), each as [x, y] vertices.',
        '6. foregroundColors: 3 to 6 representative hex colors (e.g. "#1a2b4c") found on the foreground subject.',
        '7. backgroundColors: 3 to 6 representative hex colors found on the background to remove.',
      ].filter(Boolean).join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subjectLabel: { type: Type.STRING },
              isSignatureOrDocument: { type: Type.BOOLEAN },
              boundingBox: {
                type: Type.OBJECT,
                properties: {
                  ymin: { type: Type.NUMBER },
                  xmin: { type: Type.NUMBER },
                  ymax: { type: Type.NUMBER },
                  xmax: { type: Type.NUMBER },
                },
                required: ['ymin', 'xmin', 'ymax', 'xmax'],
              },
              subjectPolygons: {
                type: Type.ARRAY,
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      x: { type: Type.NUMBER },
                      y: { type: Type.NUMBER },
                    },
                    required: ['x', 'y'],
                  },
                },
              },
              holePolygons: {
                type: Type.ARRAY,
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      x: { type: Type.NUMBER },
                      y: { type: Type.NUMBER },
                    },
                    required: ['x', 'y'],
                  },
                },
              },
              foregroundColors: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              backgroundColors: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'subjectLabel',
              'isSignatureOrDocument',
              'boundingBox',
              'subjectPolygons',
              'foregroundColors',
              'backgroundColors',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({
          errorCode: 'EMPTY_AI_RESPONSE',
          message: 'Cloud AI returned an empty segmentation result. Please retry or use Local Mode.',
        });
      }

      const parsed = JSON.parse(rawText);
      return res.json({ result: parsed });
    } catch (err) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj.status === 'number' ? errorObj.status : 500;
      const msg = errorObj.message || 'Cloud AI background segmentation failed.';

      if (status === 403 || status === 401) {
        return res.status(403).json({
          errorCode: 'AUTH_ERROR',
          message: 'Cloud AI access was denied. Please check GEMINI_API_KEY in Settings > Secrets.',
        });
      }
      if (status === 429) {
        return res.status(429).json({
          errorCode: 'RATE_LIMIT',
          message: 'Cloud AI rate limit reached. Please wait a moment and retry, or use the Local Engine.',
        });
      }

      return res.status(500).json({
        errorCode: 'AI_FAILED',
        message: msg,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jamilpix server running on http://localhost:${PORT}`);
  });
}

startServer();
