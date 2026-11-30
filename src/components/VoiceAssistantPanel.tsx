import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Check,
  Edit3,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  LanguageMode,
  OrbState,
  PaymentMode,
  PendingActionDraft,
  ShopState,
} from '../types';
import { formatINR, formatRelativeTime } from '../lib/businessLogic';
import {
  formatRecordingDuration,
  getSpeechLocale,
  normalizeIndianSpeechTranscript,
  pickSupportedAudioMimeType,
} from '../lib/speechUtils';

const VoiceOrb3D = lazy(() =>
  import('./VoiceOrb3D').then((m) => ({ default: m.VoiceOrb3D })),
);

type SttEngine = 'live' | 'ai_precision';

interface VoiceAssistantPanelProps {
  shopState: ShopState;
  orbState: OrbState;
  messages: ChatMessage[];
  aiConfigured: boolean;
  onSendCommand: (text: string) => Promise<void>;
  onConfirmDraft: (messageId: string, editedDraft: PendingActionDraft) => void;
  onCancelDraft: (messageId: string) => void;
  onOrbStateChange: (state: OrbState) => void;
  onLanguageChange: (lang: LanguageMode) => void;
  onToggleVoiceReply: () => void;
  onClearChat?: () => void;
  compact?: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const QUICK_PROMPTS: Record<
  LanguageMode,
  Array<{ category: string; text: string }>
> = {
  hinglish: [
    { category: 'Sales', text: 'Aaj 1500 rupaye ki sales hui' },
    { category: 'Udhaar', text: 'Rahul ko 300 rupaye udhaar diya' },
    { category: 'Ask AI', text: 'Meri aaj kitni sales hui?' },
    { category: 'Ask AI', text: 'Rahul ka kitna udhaar baaki hai?' },
    { category: 'Stock', text: '5 bag Aashirvaad Atta stock mein add karo' },
  ],
  hindi: [
    { category: 'बिक्री', text: 'आज 1500 रुपये की बिक्री हुई' },
    { category: 'उधार', text: 'राहुल को 300 रुपये उधार दिया' },
    { category: 'सवाल', text: 'मेरी आज कितनी बिक्री हुई?' },
    { category: 'सवाल', text: 'राहुल का कितना उधार बाकी है?' },
  ],
  english: [
    { category: 'Sales', text: 'Record 1500 rupees sales today' },
    { category: 'Udhaar', text: 'Give 300 rupees udhaar to Rahul' },
    { category: 'Ask AI', text: 'What are my sales today?' },
    { category: 'Ask AI', text: 'How much udhaar is pending for Rahul?' },
    { category: 'Stock', text: 'Add 10 packet Tata Salt to stock' },
  ],
};

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function DraftConfirmationCard({
  draft,
  onConfirm,
  onCancel,
}: {
  draft: PendingActionDraft;
  onConfirm: (edited: PendingActionDraft) => void;
  onCancel: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(draft.amount ?? ''));
  const [customerName, setCustomerName] = useState(draft.customerName ?? '');
  const [description, setDescription] = useState(draft.description);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(
    draft.paymentMode ?? 'cash',
  );
  const [productName, setProductName] = useState(draft.productName ?? '');
  const [quantityDelta, setQuantityDelta] = useState(
    String(draft.quantityDelta ?? ''),
  );
  const [error, setError] = useState<string | null>(null);

  const intentHeading: Record<PendingActionDraft['intent'], string> = {
    record_sale: 'Confirm Sale Entry',
    record_expense: 'Confirm Expense Entry',
    record_udhaar_given: 'Confirm Udhaar Credit',
    record_udhaar_payment: 'Confirm Udhaar Payment',
    update_inventory: 'Confirm Inventory Update',
  };

  if (draft.status === 'confirmed') {
    return (
      <div className="mt-3 pt-3 border-t border-emerald-200/80 dark:border-emerald-800/60 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 font-medium">
        <Check className="w-3.5 h-3.5 shrink-0" />
        <span>
          Confirmed & saved
          {draft.amount ? ` · ${formatINR(draft.amount)}` : ''}
          {draft.customerName ? ` · ${draft.customerName}` : ''}
          {draft.productName && draft.quantityDelta
            ? ` · ${draft.quantityDelta > 0 ? '+' : ''}${draft.quantityDelta} ${draft.unit ?? ''} ${draft.productName}`
            : ''}
        </span>
      </div>
    );
  }

  if (draft.status === 'cancelled') {
    return (
      <div className="mt-3 pt-3 border-t border-stone-200 dark:border-slate-700 text-xs text-stone-500 dark:text-slate-400">
        Entry discarded — no ledger changes were made.
      </div>
    );
  }

  const handleSave = () => {
    setError(null);
    if (draft.intent === 'update_inventory') {
      const q = Number(quantityDelta);
      if (!productName.trim()) {
        setError('Please enter a product name.');
        return;
      }
      if (!Number.isFinite(q) || q === 0) {
        setError('Quantity change must be a non-zero number.');
        return;
      }
      onConfirm({
        ...draft,
        productName: productName.trim(),
        quantityDelta: q,
        description:
          description.trim() ||
          `${q > 0 ? 'Added' : 'Reduced'} ${Math.abs(q)} ${draft.unit ?? 'units'} ${productName.trim()}`,
      });
      return;
    }

    const parsedAmt = Number(amount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setError('Please enter a valid positive amount in ₹.');
      return;
    }
    if (
      (draft.intent === 'record_udhaar_given' ||
        draft.intent === 'record_udhaar_payment') &&
      !customerName.trim()
    ) {
      setError('Please specify the customer name.');
      return;
    }

    onConfirm({
      ...draft,
      amount: Math.round(parsedAmt * 100) / 100,
      customerName: customerName.trim() || undefined,
      description: description.trim() || draft.description,
      paymentMode:
        draft.intent === 'record_udhaar_given' ? 'udhaar' : paymentMode,
    });
  };

  return (
    <div className="mt-3 p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-stone-200 dark:border-slate-700">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-semibold text-stone-800 dark:text-slate-100">
          {intentHeading[draft.intent]}
        </span>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
          {editing ? 'Done Editing' : 'Edit Details'}
        </button>
      </div>

      {!editing ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs mb-3">
          {draft.intent !== 'update_inventory' ? (
            <>
              <div>
                <span className="text-stone-500 dark:text-slate-400 block">
                  Amount
                </span>
                <span className="font-mono font-semibold text-sm text-stone-900 dark:text-white tabular-nums">
                  {formatINR(Number(amount) || 0)}
                </span>
              </div>
              <div>
                <span className="text-stone-500 dark:text-slate-400 block">
                  {draft.intent === 'record_udhaar_given' ||
                  draft.intent === 'record_udhaar_payment'
                    ? 'Customer'
                    : 'Payment Mode'}
                </span>
                <span className="font-medium text-stone-900 dark:text-slate-100">
                  {draft.intent === 'record_udhaar_given' ||
                  draft.intent === 'record_udhaar_payment'
                    ? customerName || 'Customer'
                    : paymentMode.toUpperCase()}
                </span>
              </div>
            </>
          ) : (
            <>
              <div>
                <span className="text-stone-500 dark:text-slate-400 block">
                  Product
                </span>
                <span className="font-medium text-stone-900 dark:text-slate-100">
                  {productName}
                </span>
              </div>
              <div>
                <span className="text-stone-500 dark:text-slate-400 block">
                  Stock Change
                </span>
                <span className="font-mono font-semibold text-sm text-stone-900 dark:text-white tabular-nums">
                  {Number(quantityDelta) > 0 ? `+${quantityDelta}` : quantityDelta}{' '}
                  {draft.unit ?? 'units'}
                </span>
              </div>
            </>
          )}
          <div className="col-span-2">
            <span className="text-stone-500 dark:text-slate-400 block">
              Description
            </span>
            <span className="text-stone-800 dark:text-slate-200">
              {description}
            </span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
          {draft.intent !== 'update_inventory' ? (
            <>
              <label className="text-xs text-stone-600 dark:text-slate-300">
                Amount (₹)
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm font-mono text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>
              {(draft.intent === 'record_udhaar_given' ||
                draft.intent === 'record_udhaar_payment') && (
                <label className="text-xs text-stone-600 dark:text-slate-300">
                  Customer Name
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </label>
              )}
              {draft.intent !== 'record_udhaar_given' && (
                <label className="text-xs text-stone-600 dark:text-slate-300">
                  Payment Mode
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI / QR</option>
                    <option value="card">Card</option>
                  </select>
                </label>
              )}
            </>
          ) : (
            <>
              <label className="text-xs text-stone-600 dark:text-slate-300">
                Product Name
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>
              <label className="text-xs text-stone-600 dark:text-slate-300">
                Quantity Change (+ add / - deduct)
                <input
                  type="number"
                  value={quantityDelta}
                  onChange={(e) => setQuantityDelta(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm font-mono text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>
            </>
          )}
          <label className="text-xs text-stone-600 dark:text-slate-300 sm:col-span-2">
            Note / Description
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </label>
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400 mb-2 flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          Confirm & Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          Cancel
        </button>
      </div>
    </div>
  );
}

export function VoiceAssistantPanel({
  shopState,
  orbState,
  messages,
  aiConfigured,
  onSendCommand,
  onConfirmDraft,
  onCancelDraft,
  onOrbStateChange,
  onLanguageChange,
  onToggleVoiceReply,
  onClearChat,
  compact = false,
}: VoiceAssistantPanelProps) {
  const [inputText, setInputText] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [capturedSpeech, setCapturedSpeech] = useState<{
    text: string;
    engineLabel: string;
  } | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [recorderSupported, setRecorderSupported] = useState(false);
  const [sttEngine, setSttEngine] = useState<SttEngine>('live');
  const [reviewBeforeSend, setReviewBeforeSend] = useState(true);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(() =>
    Array.from({ length: 16 }, () => 14),
  );

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const reviewInputRef = useRef<HTMLInputElement | null>(null);

  // Refs synced to latest props/state so async audio callbacks never read stale values
  const reviewBeforeSendRef = useRef(reviewBeforeSend);
  const languageRef = useRef(shopState.settings.language);
  const shopStateRef = useRef(shopState);
  const onSendCommandRef = useRef(onSendCommand);

  useEffect(() => {
    reviewBeforeSendRef.current = reviewBeforeSend;
  }, [reviewBeforeSend]);

  useEffect(() => {
    languageRef.current = shopState.settings.language;
    shopStateRef.current = shopState;
  }, [shopState]);

  useEffect(() => {
    onSendCommandRef.current = onSendCommand;
  }, [onSendCommand]);

  const cleanupAudioHardware = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setRecordingSeconds(0);
    setAudioLevels(Array.from({ length: 16 }, () => 14));
  }, []);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const hasWebSpeech = Boolean(
      win.SpeechRecognition || win.webkitSpeechRecognition,
    );
    const hasMediaRecorder = Boolean(
      typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function' &&
        typeof MediaRecorder !== 'undefined',
    );
    setSpeechSupported(hasWebSpeech);
    setRecorderSupported(hasMediaRecorder);

    if (!hasWebSpeech && hasMediaRecorder) {
      setSttEngine('ai_precision');
    }

    return () => {
      recognitionRef.current?.abort();
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.stop();
      }
      cleanupAudioHardware();
    };
  }, [cleanupAudioHardware]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, interimTranscript, capturedSpeech]);

  const startLiveLevelMeter = (stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const bars: number[] = [];
        for (let i = 0; i < 16; i++) {
          const val = data[i] ?? 0;
          bars.push(Math.max(12, Math.min(100, Math.round((val / 255) * 100))));
        }
        setAudioLevels(bars);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Visual meter is progressive enhancement; never block speech capture
    }
  };

  const startTimer = (onMaxSeconds?: () => void) => {
    setRecordingSeconds(0);
    let elapsed = 0;
    timerRef.current = window.setInterval(() => {
      elapsed += 1;
      setRecordingSeconds(elapsed);
      if (elapsed >= 30 && onMaxSeconds) {
        onMaxSeconds();
      }
    }, 1000);
  };

  const handleCapturedTranscript = useCallback(
    (rawText: string, engineLabel: string) => {
      const normalized = normalizeIndianSpeechTranscript(
        rawText,
        languageRef.current,
      );
      if (!normalized) {
        setSpeechError(
          'No clear speech was detected. Tap Speak Now and talk clearly near the microphone.',
        );
        onOrbStateChange('idle');
        return;
      }

      if (reviewBeforeSendRef.current) {
        setCapturedSpeech({ text: normalized, engineLabel });
        onOrbStateChange('idle');
        window.setTimeout(() => reviewInputRef.current?.focus(), 60);
      } else {
        setCapturedSpeech(null);
        void onSendCommandRef.current(normalized);
      }
    },
    [onOrbStateChange],
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startAiPrecisionStt = async () => {
    if (!recorderSupported) {
      setSpeechError(
        'Microphone audio recording is unavailable in this browser. Use Live Browser STT or type below.',
      );
      onOrbStateChange('error');
      window.setTimeout(() => onOrbStateChange('idle'), 1800);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      const recorder = new MediaRecorder(
        stream,
        MediaRecorder.isTypeSupported(mimeType) ? { mimeType } : undefined,
      );
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstart = () => {
        onOrbStateChange('listening');
        setInterimTranscript('');
        startLiveLevelMeter(stream);
        startTimer(() => {
          if (recorder.state === 'recording') {
            recorder.stop();
          }
        });
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        const resolvedMime = recorder.mimeType || mimeType || 'audio/webm';
        mediaRecorderRef.current = null;
        cleanupAudioHardware();

        const blob = new Blob(chunks, { type: resolvedMime });
        if (blob.size < 400) {
          setSpeechError(
            'Recording was too short. Hold and speak a full command before stopping.',
          );
          onOrbStateChange('idle');
          return;
        }

        setIsTranscribing(true);
        onOrbStateChange('processing');

        try {
          const audioBase64 = await blobToBase64(blob);
          const curShop = shopStateRef.current;
          const vocabularyHint = [
            ...curShop.customers.map((c) => c.name),
            ...curShop.inventory.map((i) => i.name),
          ].slice(0, 35);

          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: resolvedMime,
              language: languageRef.current,
              vocabularyHint,
            }),
          });

          const data = (await res.json().catch(() => ({}))) as {
            transcript?: string;
            engine?: string;
            error?: string;
          };

          if (!res.ok) {
            setSpeechError(
              data.error ||
                'AI transcription could not complete right now. Switch to Live STT or type below.',
            );
            onOrbStateChange('error');
            window.setTimeout(() => onOrbStateChange('idle'), 1800);
            return;
          }

          handleCapturedTranscript(
            data.transcript ?? '',
            'Gemini 3.5 Transcribe',
          );
        } catch {
          setSpeechError(
            'Network error while transcribing audio. Try Live Browser STT or type below.',
          );
          onOrbStateChange('error');
          window.setTimeout(() => onOrbStateChange('idle'), 1800);
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
    } catch (err) {
      cleanupAudioHardware();
      const denied =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      setSpeechError(
        denied
          ? 'Microphone permission was denied. Allow mic access in your browser or type your command below.'
          : 'Could not access microphone. Check your mic connection or type your command below.',
      );
      onOrbStateChange('error');
      window.setTimeout(() => onOrbStateChange('idle'), 1800);
    }
  };

  const startLiveBrowserStt = () => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      if (recorderSupported && aiConfigured) {
        setSttEngine('ai_precision');
        void startAiPrecisionStt();
        return;
      }
      setSpeechError(
        'Live browser Speech-to-Text is not supported here. Switch to AI Precision STT or type below.',
      );
      onOrbStateChange('error');
      window.setTimeout(() => onOrbStateChange('idle'), 1800);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = getSpeechLocale(shopState.settings.language);
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      let finalCaptured = '';
      let latestInterim = '';
      let hadError = false;

      rec.onstart = () => {
        onOrbStateChange('listening');
        setInterimTranscript('');
        startTimer(() => {
          rec.stop();
        });
        // Optional audio level meter alongside Web Speech API if mic stream allowed
        if (typeof navigator.mediaDevices?.getUserMedia === 'function') {
          navigator.mediaDevices
            .getUserMedia({ audio: true })
            .then((stream) => {
              if (recognitionRef.current !== rec) {
                stream.getTracks().forEach((t) => t.stop());
                return;
              }
              mediaStreamRef.current = stream;
              startLiveLevelMeter(stream);
            })
            .catch(() => {
              // SpeechRecognition itself still works without visual meter stream
            });
        }
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalStr = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const t = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalStr += `${t} `;
          } else {
            interim += t;
          }
        }
        finalCaptured = finalStr.trim();
        latestInterim = interim.trim();
        setInterimTranscript(`${finalCaptured} ${latestInterim}`.trim());
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'aborted') return;
        hadError = true;
        cleanupAudioHardware();
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSpeechError(
            'Microphone access was denied. Enable mic permission in browser settings or type below.',
          );
        } else if (event.error === 'no-speech') {
          setSpeechError(
            'No speech heard. Tap Speak Now and talk clearly in Hindi, Hinglish, or English.',
          );
        } else if (event.error === 'network') {
          setSpeechError(
            'Browser speech service unreachable. Try switching to AI Precision STT or type below.',
          );
        } else {
          setSpeechError(
            `Speech capture paused (${event.error}). Try again or type your command below.`,
          );
        }
        onOrbStateChange('error');
        window.setTimeout(() => onOrbStateChange('idle'), 1800);
      };

      rec.onend = () => {
        recognitionRef.current = null;
        cleanupAudioHardware();
        const combined = `${finalCaptured} ${latestInterim}`.trim();
        setInterimTranscript('');
        if (combined) {
          handleCapturedTranscript(combined, 'Live Browser STT');
        } else if (!hadError) {
          onOrbStateChange('idle');
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      cleanupAudioHardware();
      setSpeechError('Could not start speech recognition. Please try AI Precision STT or type below.');
      onOrbStateChange('error');
      window.setTimeout(() => onOrbStateChange('idle'), 1600);
    }
  };

  const toggleListening = () => {
    setSpeechError(null);
    if (isTranscribing || orbState === 'processing') return;

    if (orbState === 'listening') {
      stopListening();
      return;
    }

    setCapturedSpeech(null);
    if (sttEngine === 'ai_precision') {
      void startAiPrecisionStt();
    } else {
      startLiveBrowserStt();
    }
  };

  const handleConfirmCapturedSpeech = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!capturedSpeech) return;
    const finalText = normalizeIndianSpeechTranscript(
      capturedSpeech.text,
      shopState.settings.language,
    );
    if (!finalText) return;
    setCapturedSpeech(null);
    setSpeechError(null);
    await onSendCommand(finalText);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = normalizeIndianSpeechTranscript(
      inputText,
      shopState.settings.language,
    );
    if (!trimmed || orbState === 'processing' || isTranscribing) return;
    setInputText('');
    setCapturedSpeech(null);
    setSpeechError(null);
    await onSendCommand(trimmed);
  };

  const stateBanner: Record<OrbState, { label: string; colorClass: string }> = {
    idle: {
      label:
        sttEngine === 'ai_precision'
          ? 'Ready · Gemini 3.5 Precision Speech-to-Text'
          : aiConfigured
            ? 'Ready · Live Speech-to-Text & Gemini AI'
            : 'Ready · Live Speech-to-Text & Local Parser',
      colorClass: 'text-stone-600 dark:text-slate-400',
    },
    listening: {
      label:
        sttEngine === 'ai_precision'
          ? `Recording audio (${formatRecordingDuration(recordingSeconds)}) — Tap Stop when done`
          : `Listening live (${formatRecordingDuration(recordingSeconds)}) — Tap Stop to capture`,
      colorClass: 'text-blue-700 dark:text-blue-400 font-medium',
    },
    processing: {
      label: isTranscribing
        ? 'Transcribing speech with Gemini 3.5...'
        : 'Understanding your shop command...',
      colorClass: 'text-violet-700 dark:text-violet-400 font-medium',
    },
    speaking: {
      label: 'Speaking answer aloud',
      colorClass: 'text-emerald-700 dark:text-emerald-400 font-medium',
    },
    success: {
      label: 'Updated shop records successfully',
      colorClass: 'text-emerald-700 dark:text-emerald-400 font-medium',
    },
    error: {
      label: 'Needs attention — try again or edit below',
      colorClass: 'text-red-600 dark:text-red-400 font-medium',
    },
  };

  const prompts = QUICK_PROMPTS[shopState.settings.language];

  return (
    <section
      aria-label="DukaanVoice Assistant"
      className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] shadow-sm overflow-hidden"
    >
      <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-12' : 'xl:grid-cols-12'}`}>
        {/* Left: 3D Voice Orb & Speech-to-Text Studio Controls */}
        <div
          className={`${
            compact ? 'lg:col-span-5' : 'xl:col-span-5'
          } p-5 sm:p-6 flex flex-col justify-between bg-gradient-to-b from-[#F7F5EE] to-white dark:from-[#16202B] dark:to-[#131B24] border-b lg:border-b-0 lg:border-r border-[#E6E2D8] dark:border-[#263241]`}
        >
          {/* Studio Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                Voice Command Studio
              </h2>
              <p className={`text-xs mt-0.5 ${stateBanner[orbState].colorClass}`}>
                {stateBanner[orbState].label}
              </p>
            </div>

            <button
              type="button"
              onClick={onToggleVoiceReply}
              aria-label={
                shopState.settings.voiceReplyEnabled
                  ? 'Mute spoken replies'
                  : 'Enable spoken replies'
              }
              title={
                shopState.settings.voiceReplyEnabled
                  ? 'Spoken replies On'
                  : 'Spoken replies Off'
              }
              className="p-2 rounded-lg border border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {shopState.settings.voiceReplyEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* 3D Interactive Voice Orb */}
          <div className="my-2">
            <Suspense
              fallback={
                <div className="h-[220px] flex items-center justify-center text-xs text-stone-500 dark:text-slate-400">
                  Loading 3D voice orb...
                </div>
              }
            >
              <VoiceOrb3D
                state={orbState}
                theme={shopState.settings.theme}
                compact={compact}
                onActivate={toggleListening}
              />
            </Suspense>
          </div>

          {/* Live Microphone Waveform Meter (active while listening) */}
          {orbState === 'listening' && (
            <div
              aria-label="Live microphone audio level"
              className="mb-3 px-4 py-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-900/60"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-blue-800 dark:text-blue-300 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <AudioLines className="w-3.5 h-3.5" />
                  {sttEngine === 'ai_precision'
                    ? 'Capturing high-accuracy audio'
                    : 'Live Speech-to-Text active'}
                </span>
                <span className="font-mono tabular-nums">
                  {formatRecordingDuration(recordingSeconds)} / 00:30
                </span>
              </div>
              <div className="h-7 flex items-end justify-center gap-1">
                {audioLevels.map((level, idx) => (
                  <span
                    key={idx}
                    style={{ height: `${level}%` }}
                    className="w-1.5 rounded-full bg-gradient-to-t from-emerald-600 to-blue-600 dark:from-emerald-400 dark:to-blue-400 transition-[height] duration-75"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Primary Mic CTA + Engine & Language Controls */}
          <div className="space-y-3">
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={toggleListening}
                disabled={orbState === 'processing' || isTranscribing}
                className={`inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  orbState === 'listening'
                    ? 'bg-red-600 hover:bg-red-700 text-white shadow-sm'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm'
                } disabled:opacity-60`}
              >
                {orbState === 'listening' ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    Stop &amp; Capture
                  </>
                ) : orbState === 'processing' || isTranscribing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isTranscribing ? 'Transcribing...' : 'Analyzing...'}
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    Speak Now
                  </>
                )}
              </button>
            </div>

            {/* Dual-Engine STT Selector */}
            <div
              role="group"
              aria-label="Speech-to-text engine selection"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-800/80 max-w-xs mx-auto"
            >
              <button
                type="button"
                disabled={!speechSupported || orbState === 'listening'}
                onClick={() => {
                  setSttEngine('live');
                  setSpeechError(null);
                }}
                title={
                  speechSupported
                    ? 'Instant word-by-word browser speech recognition'
                    : 'Not supported in this browser'
                }
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  sttEngine === 'live'
                    ? 'bg-white dark:bg-slate-900 text-stone-900 dark:text-white shadow-xs font-semibold'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                Live Browser STT
              </button>
              <button
                type="button"
                disabled={!recorderSupported || orbState === 'listening'}
                onClick={() => {
                  setSttEngine('ai_precision');
                  setSpeechError(null);
                }}
                title="High-accuracy Gemini 3.5 Transcribe with shop vocabulary"
                className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  sttEngine === 'ai_precision'
                    ? 'bg-white dark:bg-slate-900 text-stone-900 dark:text-white shadow-xs font-semibold'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                AI Precision STT
              </button>
            </div>

            {/* Language segmented control */}
            <div
              role="group"
              aria-label="Voice language selection"
              className="flex items-center justify-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-800/80 max-w-xs mx-auto"
            >
              {(['hinglish', 'hindi', 'english'] as LanguageMode[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  disabled={orbState === 'listening'}
                  onClick={() => onLanguageChange(lang)}
                  className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    shopState.settings.language === lang
                      ? 'bg-white dark:bg-slate-900 text-stone-900 dark:text-white shadow-xs font-semibold'
                      : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'hinglish'
                    ? 'Hinglish'
                    : lang === 'hindi'
                      ? 'हिन्दी'
                      : 'English'}
                </button>
              ))}
            </div>

            {/* Mistake-Proof Verification Toggle */}
            <label className="flex items-center justify-center gap-2 text-xs text-stone-600 dark:text-slate-300 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={reviewBeforeSend}
                onChange={(e) => setReviewBeforeSend(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
              />
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Review speech text before sending</span>
            </label>

            {/* Live Interim Transcript Preview */}
            {interimTranscript && (
              <div
                aria-live="polite"
                className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-100 leading-relaxed"
              >
                <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 block mb-0.5">
                  Live Transcript
                </span>
                “{interimTranscript}”
              </div>
            )}

            {/* Speech Errors (Honest & Actionable) */}
            {speechError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>{speechError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Conversation Stream, Mistake-Proof Transcript Review & Input */}
        <div
          className={`${
            compact ? 'lg:col-span-7' : 'xl:col-span-7'
          } p-5 sm:p-6 flex flex-col justify-between min-h-[430px]`}
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E2D8] dark:border-[#263241]">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-stone-900 dark:text-white">
                AI Business Conversation
              </h3>
              <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
                Speak or type in Hindi, Hinglish, or English — every ledger update asks for confirmation
              </p>
            </div>
            {onClearChat && messages.length > 1 && (
              <button
                type="button"
                onClick={onClearChat}
                aria-label="Clear conversation history"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {/* Messages */}
          <div
            ref={chatScrollRef}
            className={`flex-1 overflow-y-auto py-4 space-y-3.5 ${
              compact ? 'max-h-[280px]' : 'max-h-[440px]'
            } pr-1`}
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#1D4ED8] text-white'
                      : msg.isError
                        ? 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 border border-red-200 dark:border-red-800'
                        : 'bg-[#F3F1EA] dark:bg-[#1A2430] text-stone-900 dark:text-slate-100 border border-[#E6E2D8] dark:border-[#263241]'
                  }`}
                >
                  <p>{msg.text}</p>

                  {msg.draft && (
                    <DraftConfirmationCard
                      draft={msg.draft}
                      onConfirm={(edited) => onConfirmDraft(msg.id, edited)}
                      onCancel={() => onCancelDraft(msg.id)}
                    />
                  )}
                </div>
                <div className="mt-1 px-1 flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-slate-400">
                  <span>{msg.role === 'user' ? 'You' : 'DukaanVoice AI'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRelativeTime(msg.timestamp)}</span>
                  {msg.role === 'assistant' && msg.aiPowered !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {msg.aiPowered
                          ? 'Gemini AI'
                          : msg.fallbackNote || 'Local Parser'}
                      </span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Mistake-Proof Captured Speech Review Bar */}
          {capturedSpeech && (
            <form
              onSubmit={handleConfirmCapturedSpeech}
              className="mb-3 p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Verify Captured Speech · {capturedSpeech.engineLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setCapturedSpeech(null)}
                  aria-label="Discard captured speech"
                  className="text-xs text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  Discard
                </button>
              </div>
              <input
                ref={reviewInputRef}
                type="text"
                value={capturedSpeech.text}
                onChange={(e) =>
                  setCapturedSpeech({
                    ...capturedSpeech,
                    text: e.target.value,
                  })
                }
                aria-label="Edit captured speech transcript before sending"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0F172A] border border-emerald-300 dark:border-emerald-800 text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={!capturedSpeech.text.trim() || orbState === 'processing'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  Send Verified Command
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCapturedSpeech(null);
                    toggleListening();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#131B24] text-stone-700 dark:text-slate-200 text-xs font-medium hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Re-speak
                </button>
              </div>
            </form>
          )}

          {/* Quick Command Triggers & Manual Input + Inline Mic */}
          <div className="pt-3 border-t border-[#E6E2D8] dark:border-[#263241] space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {prompts.map((sample) => (
                <button
                  key={sample.text}
                  type="button"
                  onClick={() => void onSendCommand(sample.text)}
                  disabled={orbState === 'processing' || isTranscribing}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-[#F3F1EA] dark:bg-[#1A2430] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-stone-700 dark:text-slate-200 hover:text-emerald-800 dark:hover:text-emerald-300 border border-[#E6E2D8] dark:border-[#263241] transition-colors cursor-pointer disabled:opacity-50 text-left"
                >
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mr-1.5">
                    {sample.category}:
                  </span>
                  {sample.text}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <label htmlFor="voice-command-input" className="sr-only">
                Type a voice command or business question
              </label>
              <input
                id="voice-command-input"
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  shopState.settings.language === 'english'
                    ? 'Speak or type: "Record 1500 rupees sales today" or ask a question...'
                    : 'Bolein ya type karein: "Aaj 1500 rupaye ki sales hui" ya sawaal poochein...'
                }
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={toggleListening}
                disabled={orbState === 'processing' || isTranscribing}
                aria-label={
                  orbState === 'listening'
                    ? 'Stop voice dictation'
                    : 'Start voice dictation'
                }
                title={
                  orbState === 'listening'
                    ? 'Stop voice dictation'
                    : 'Dictate with microphone'
                }
                className={`p-2.5 rounded-xl border transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                  orbState === 'listening'
                    ? 'bg-red-600 border-red-600 text-white'
                    : 'border-[#DCD7CA] dark:border-[#2E3C4E] bg-[#FAF9F5] dark:bg-[#0F172A] text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800'
                }`}
              >
                {orbState === 'listening' ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
              <button
                type="submit"
                disabled={
                  !inputText.trim() || orbState === 'processing' || isTranscribing
                }
                aria-label="Send command"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
