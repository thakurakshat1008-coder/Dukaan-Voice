import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  normalizeIndianSpeechTranscript,
  sanitizeAudioMimeType,
} from './src/lib/speechUtils';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function hasValidGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.length > 10);
}

function createGeminiClient(): GoogleGenAI | null {
  if (!hasValidGeminiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  if (req.path === '/api/ai/transcribe') {
    next();
    return;
  }
  express.json({ limit: '256kb' })(req, res, next);
});

// Lightweight per-IP sliding window rate limiter for transcription routes
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}

app.get('/api/status', (_req, res) => {
  res.json({
    mode: 'local_demo',
    label: 'Local Demo Mode (Browser Storage)',
    aiConfigured: hasValidGeminiKey(),
  });
});

app.post(
  '/api/ai/transcribe',
  express.json({ limit: '8mb' }),
  async (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`stt:${ip}`, 30, 60_000)) {
      res.status(429).json({
        error: 'Too many voice transcription requests. Please wait briefly.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const { audioBase64, mimeType, language, vocabularyHint } = req.body ?? {};
    const safeMime = sanitizeAudioMimeType(mimeType);
    if (!safeMime) {
      res.status(400).json({
        error: 'Unsupported audio format. Please record using your browser microphone.',
        code: 'INVALID_AUDIO',
      });
      return;
    }

    if (typeof audioBase64 !== 'string' || audioBase64.length < 100) {
      res.status(400).json({
        error: 'No audio was captured. Tap Speak and talk clearly into the microphone.',
        code: 'EMPTY_AUDIO',
      });
      return;
    }

    if (audioBase64.length > 7_500_000) {
      res.status(413).json({
        error: 'Audio clip is too long. Keep voice commands under 30 seconds.',
        code: 'AUDIO_TOO_LARGE',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI transcription requires GEMINI_API_KEY on the server.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const allowedLanguages = new Set(['hinglish', 'hindi', 'english']);
    const safeLang = allowedLanguages.has(language) ? language : 'hinglish';
    const vocabList = Array.isArray(vocabularyHint)
      ? vocabularyHint
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          .slice(0, 35)
          .map((v) => v.trim().slice(0, 50))
      : [];

    const langDirective =
      safeLang === 'hindi'
        ? 'Transcribe accurately in Hindi (Devanagari script) using standard digits (e.g. 1500, 300) for numbers.'
        : safeLang === 'english'
          ? 'Transcribe accurately in Indian English using standard digits (e.g. 1500, 300) for numbers.'
          : 'Transcribe accurately in natural Hinglish (Roman script for Hindi words, e.g. "Aaj 1500 rupaye ki sales hui" or "Rahul ko 300 rupaye udhaar diya") using standard digits for numbers.';

    const promptText = `Transcribe this Indian kirana shopkeeper voice command verbatim with zero extra commentary, no quotes, and no timestamps.
${langDirective}
${vocabList.length > 0 ? `Known shop customer and product names for accurate spelling: ${vocabList.join(', ')}.` : ''}
If only silence or noise is heard, return an empty string.`;

    try {
      const audioPart = {
        inlineData: {
          mimeType: safeMime,
          data: audioBase64,
        },
      };

      const callTranscribe = () =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: { parts: [audioPart, { text: promptText }] },
        });

      let response;
      try {
        response = await callTranscribe();
      } catch {
        await new Promise((r) => setTimeout(r, 350));
        response = await callTranscribe();
      }

      const rawTranscript = (response.text ?? '')
        .trim()
        .replace(/^["']|["']$/g, '')
        .trim();

      const normalized = normalizeIndianSpeechTranscript(
        rawTranscript,
        safeLang as 'hinglish' | 'hindi' | 'english',
      );

      res.json({
        transcript: normalized,
        rawTranscript,
        engine: 'gemini-3.5-transcribe',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transcription error';
      console.error('Gemini transcribe error:', msg);
      res.status(502).json({
        error: 'Could not transcribe audio right now. Switch to Live Browser STT or type your command.',
        code: 'STT_UPSTREAM_ERROR',
      });
    }
  },
);

app.post('/api/payments/upi-intent', (req, res) => {
  const { amount, upiId, shopName, note } = req.body ?? {};
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 1_000_000) {
    res.status(400).json({ error: 'Amount must be a positive number up to ₹10,00,000.' });
    return;
  }
  const cleanUpi = typeof upiId === 'string' ? upiId.trim() : '';
  if (!/^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,32}$/.test(cleanUpi)) {
    res.status(400).json({ error: 'Please configure a valid UPI ID (e.g., shop@okicici) in Settings.' });
    return;
  }
  const cleanShop = typeof shopName === 'string' && shopName.trim() ? shopName.trim().slice(0, 60) : 'DukaanVoice Shop';
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 80) : 'Shop Payment';
  const referenceId = `DV${Date.now().toString().slice(-6)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const params = new URLSearchParams({
    pa: cleanUpi,
    pn: cleanShop,
    am: parsedAmount.toFixed(2),
    cu: 'INR',
    tn: cleanNote,
    tr: referenceId,
  });

  res.json({
    referenceId,
    upiUri: `upi://pay?${params.toString()}`,
    amount: Math.round(parsedAmount * 100) / 100,
    upiId: cleanUpi,
    createdAt: new Date().toISOString(),
  });
});

app.post('/api/ai/interpret', async (req, res) => {
  const { transcript, language, snapshot } = req.body ?? {};

  if (typeof transcript !== 'string' || transcript.trim().length === 0) {
    res.status(400).json({ error: 'Transcript text is required.' });
    return;
  }
  if (transcript.length > 1000) {
    res.status(400).json({ error: 'Input is too long. Please keep commands under 1000 characters.' });
    return;
  }

  const allowedLanguages = new Set(['hinglish', 'hindi', 'english']);
  const safeLang = allowedLanguages.has(language) ? language : 'hinglish';

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI key is not configured on the server.',
      code: 'AI_UNAVAILABLE',
    });
    return;
  }

  try {
    const safeSnapshot = {
      shopName: typeof snapshot?.shopName === 'string' ? snapshot.shopName.slice(0, 80) : 'Kirana Store',
      todaySales: Number(snapshot?.todaySales) || 0,
      todayExpenses: Number(snapshot?.todayExpenses) || 0,
      todayNet: Number(snapshot?.todayNet) || 0,
      todayUpiTotal: Number(snapshot?.todayUpiTotal) || 0,
      todayCashTotal: Number(snapshot?.todayCashTotal) || 0,
      totalUdhaarOutstanding: Number(snapshot?.totalUdhaarOutstanding) || 0,
      customers: Array.isArray(snapshot?.customers)
        ? snapshot.customers.slice(0, 40).map((c: Record<string, unknown>) => ({
            name: String(c.name ?? '').slice(0, 60),
            balance: Number(c.balance) || 0,
          }))
        : [],
      inventory: Array.isArray(snapshot?.inventory)
        ? snapshot.inventory.slice(0, 50).map((i: Record<string, unknown>) => ({
            name: String(i.name ?? '').slice(0, 80),
            quantity: Number(i.quantity) || 0,
            unit: String(i.unit ?? 'unit').slice(0, 20),
            price: Number(i.price) || 0,
            lowStockThreshold: Number(i.lowStockThreshold) || 0,
          }))
        : [],
      recentTransactions: Array.isArray(snapshot?.recentTransactions)
        ? snapshot.recentTransactions.slice(0, 15).map((t: Record<string, unknown>) => ({
            type: String(t.type ?? '').slice(0, 24),
            amount: Number(t.amount) || 0,
            description: String(t.description ?? '').slice(0, 80),
            paymentMode: String(t.paymentMode ?? '').slice(0, 16),
            customerName: t.customerName ? String(t.customerName).slice(0, 60) : undefined,
          }))
        : [],
    };

    const langInstruction =
      safeLang === 'hindi'
        ? 'Reply naturally in warm, respectful Hindi (Devanagari script) suitable for an Indian shopkeeper.'
        : safeLang === 'english'
          ? 'Reply concisely in friendly, clear Indian English using ₹ currency formatting.'
          : 'Reply naturally in warm, clear Hinglish (Hindi written in Roman script, e.g., "Aaj ki kul sales ₹6,050 hui hai") suitable for an Indian kirana shopkeeper.';

    const systemInstruction = `You are DukaanVoice AI, a trustworthy voice-first business assistant for an Indian kirana shopkeeper.
Your job is to parse natural Hindi, Hinglish, or English speech/text commands into structured intents OR answer business questions strictly using the provided real shop data snapshot.
CRITICAL RULES:
1. NEVER fabricate or guess financial numbers. When intent is "business_query", compute or read numbers ONLY from the JSON snapshot provided below.
2. For financial or stock mutations ("record_sale", "record_expense", "record_udhaar_given", "record_udhaar_payment", "update_inventory"), set requiresConfirmation to true and politely ask the user to review & confirm the extracted details.
3. Match existing customer names or inventory item names from the snapshot when close (e.g., "Rahul" -> "Rahul Sharma" if present in customers).
4. Detect paymentMode as "upi" when UPI/PhonePe/GPay/Paytm/QR/online is mentioned, "card" for card, "udhaar" for udhaar_given, otherwise "cash".
5. ${langInstruction}
6. Keep replyText concise (1-2 sentences max, friendly and clear for voice readout).`;

    const callGemini = () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `SHOP DATA SNAPSHOT:\n${JSON.stringify(safeSnapshot)}\n\nSHOPKEEPER INPUT:\n"${transcript.trim()}"`,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: {
                type: Type.STRING,
                enum: [
                  'record_sale',
                  'record_expense',
                  'record_udhaar_given',
                  'record_udhaar_payment',
                  'update_inventory',
                  'business_query',
                  'unknown',
                ],
              },
              confidence: { type: Type.NUMBER },
              amount: { type: Type.NUMBER },
              description: { type: Type.STRING },
              customerName: { type: Type.STRING },
              paymentMode: {
                type: Type.STRING,
                enum: ['cash', 'upi', 'card', 'udhaar'],
              },
              productName: { type: Type.STRING },
              quantityDelta: { type: Type.NUMBER },
              unit: { type: Type.STRING },
              replyText: { type: Type.STRING },
              requiresConfirmation: { type: Type.BOOLEAN },
            },
            required: ['intent', 'confidence', 'replyText', 'requiresConfirmation'],
          },
        },
      });

    let response;
    try {
      response = await callGemini();
    } catch {
      await new Promise((r) => setTimeout(r, 350));
      response = await callGemini();
    }

    const rawText = (response.text ?? '').trim();
    const cleanedJson = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!cleanedJson) {
      throw new Error('Empty response from Gemini model.');
    }
    const parsed = JSON.parse(cleanedJson);

    res.json({
      intent: parsed.intent ?? 'unknown',
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.85,
      amount: typeof parsed.amount === 'number' && parsed.amount > 0 ? parsed.amount : undefined,
      description:
        typeof parsed.description === 'string' && parsed.description.trim()
          ? parsed.description.trim().slice(0, 120)
          : transcript.trim().slice(0, 120),
      customerName: typeof parsed.customerName === 'string' ? parsed.customerName.slice(0, 60) : undefined,
      paymentMode: ['cash', 'upi', 'card', 'udhaar'].includes(parsed.paymentMode) ? parsed.paymentMode : undefined,
      productName: typeof parsed.productName === 'string' ? parsed.productName.slice(0, 80) : undefined,
      quantityDelta:
        typeof parsed.quantityDelta === 'number' && parsed.quantityDelta !== 0
          ? parsed.quantityDelta
          : undefined,
      unit: typeof parsed.unit === 'string' ? parsed.unit.slice(0, 20) : undefined,
      replyText: typeof parsed.replyText === 'string' && parsed.replyText.trim()
        ? parsed.replyText.trim()
        : 'Command samajh liya gaya hai.',
      requiresConfirmation: Boolean(parsed.requiresConfirmation),
      aiPowered: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI service temporarily unavailable.';
    console.error('Gemini interpret error:', message);
    res.status(502).json({
      error: 'Could not reach Gemini AI right now.',
      code: 'AI_UPSTREAM_ERROR',
    });
  }
});

app.post('/api/ai/reminder', async (req, res) => {
  const { customerName, amount, shopName, upiId, includeUpi, language, tone, daysPending } =
    req.body ?? {};

  if (typeof customerName !== 'string' || !customerName.trim()) {
    res.status(400).json({ error: 'Customer name is required.' });
    return;
  }
  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 100_000_000) {
    res.status(400).json({ error: 'Pending amount must be a positive number.' });
    return;
  }

  const allowedLanguages = new Set(['hinglish', 'hindi', 'english']);
  const allowedTones = new Set(['polite', 'friendly', 'urgent']);
  const safeLang = allowedLanguages.has(language) ? language : 'hinglish';
  const safeTone = allowedTones.has(tone) ? tone : 'polite';
  const safeName = customerName.trim().slice(0, 60);
  const safeShop =
    typeof shopName === 'string' && shopName.trim()
      ? shopName.trim().slice(0, 80)
      : 'Our Store';
  const safeUpi =
    includeUpi !== false &&
    typeof upiId === 'string' &&
    /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,32}$/.test(upiId.trim())
      ? upiId.trim()
      : '';
  const safeDays =
    typeof daysPending === 'number' && Number.isFinite(daysPending) && daysPending >= 0
      ? Math.min(365, Math.floor(daysPending))
      : 0;

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI key is not configured on the server.',
      code: 'AI_UNAVAILABLE',
    });
    return;
  }

  try {
    const formattedAmt = `₹${Math.round(parsedAmount).toLocaleString('en-IN')}`;
    const langRule =
      safeLang === 'hindi'
        ? 'Write in warm, natural Hindi (Devanagari script).'
        : safeLang === 'english'
          ? 'Write in clear, respectful Indian English.'
          : 'Write in warm, natural Hinglish (Hindi in Roman script, e.g. "Namaste Rahul ji...").';

    const toneRule =
      safeTone === 'urgent'
        ? 'Tone: firm yet respectful urgent reminder requesting settlement today.'
        : safeTone === 'friendly'
          ? 'Tone: warm, neighborly friendly reminder.'
          : 'Tone: polite, courteous traditional shopkeeper reminder.';

    const callReminder = () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a concise SMS/WhatsApp payment reminder message for a kirana store customer.
Customer Name: ${safeName}
Exact Pending Amount: ${formattedAmt}
Shop Name: ${safeShop}
Days Since Last Activity: ${safeDays}
${safeUpi ? `Include this exact UPI ID on a new line: UPI ID: ${safeUpi}` : 'Do not include any UPI ID.'}`,
        config: {
          systemInstruction: `You write short, authentic SMS/WhatsApp udhaar payment reminders for Indian kirana shopkeepers.
${langRule}
${toneRule}
Rules:
1. Use the EXACT amount ${formattedAmt}, customer name ${safeName}, and shop name ${safeShop}. Never alter numbers.
2. Keep the message under 320 characters, clean plain text without markdown formatting or quotes around the message.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

    let response;
    try {
      response = await callReminder();
    } catch {
      await new Promise((r) => setTimeout(r, 350));
      response = await callReminder();
    }

    const message = (response.text ?? '').trim().replace(/^["']|["']$/g, '');
    if (!message) {
      throw new Error('Empty reminder response.');
    }

    res.json({ message, aiPowered: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI service error';
    console.error('Gemini reminder error:', msg);
    res.status(502).json({
      error: 'Could not reach Gemini AI right now.',
      code: 'AI_UPSTREAM_ERROR',
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DukaanVoice AI server listening on http://localhost:${PORT}`);
  });
}

startServer();
