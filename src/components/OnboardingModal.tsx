import { useState } from 'react';
import { ArrowRight, Check, Mic, ShieldCheck, Store } from 'lucide-react';
import type { LanguageMode } from '../types';
import { WordReveal } from './WordReveal';
import { DukaanVoiceBrand } from './DukaanVoiceLogo';

interface OnboardingModalProps {
  initialLanguage: LanguageMode;
  initialShopName: string;
  onComplete: (config: { language: LanguageMode; shopName: string }) => void;
}

export function OnboardingModal({
  initialLanguage,
  initialShopName,
  onComplete,
}: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [language, setLanguage] = useState<LanguageMode>(initialLanguage);
  const [shopName, setShopName] = useState(initialShopName);
  const [micStatus, setMicStatus] = useState<
    'idle' | 'granted' | 'denied' | 'unsupported'
  >('idle');

  const requestMicrophone = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicStatus('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus('granted');
    } catch {
      setMicStatus('denied');
    }
  };

  const finish = () => {
    onComplete({
      language,
      shopName: shopName.trim() || initialShopName,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F5]/95 dark:bg-[#0B1117]/95 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-heading"
    >
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] shadow-xl p-6 sm:p-8 my-8">
        {/* Progress bar & Skip */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <DukaanVoiceBrand size="md" />
          <div className="flex items-center gap-4">
            <span className="text-xs font-medium text-stone-500 dark:text-slate-400">
              Step {step} of 3
            </span>
            <button
              type="button"
              onClick={finish}
              className="text-xs font-medium text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white underline cursor-pointer"
            >
              Skip to Dashboard
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-stone-100 dark:bg-slate-800 mb-7 overflow-hidden">
          <div
            className="h-full bg-emerald-700 transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {step === 1 && (
          <div className="space-y-6">
            <div>
              <WordReveal
                as="h1"
                text="Speak Your Business. Manage Your Business."
                className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white leading-tight"
              />
              <p className="mt-2.5 text-sm text-stone-600 dark:text-slate-300">
                Choose your preferred language and shop name. DukaanVoice understands natural Hindi, Hinglish, and English.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <span className="block text-xs font-semibold text-stone-700 dark:text-slate-300 mb-2">
                  Preferred Voice Language
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'hinglish',
                        title: 'Hinglish',
                        sub: 'Aaj 1500 ki sales',
                      },
                      {
                        id: 'hindi',
                        title: 'हिन्दी',
                        sub: 'आज 1500 की बिक्री',
                      },
                      {
                        id: 'english',
                        title: 'English',
                        sub: '1500 rupees sales',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLanguage(opt.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        language === opt.id
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-700 text-stone-900 dark:text-white'
                          : 'bg-[#FAF9F5] dark:bg-[#1A2430] border-[#E6E2D8] dark:border-[#263241] text-stone-700 dark:text-slate-300 hover:border-stone-400'
                      }`}
                    >
                      <span className="block text-sm font-semibold">
                        {opt.title}
                      </span>
                      <span className="block text-[11px] text-stone-500 dark:text-slate-400 mt-0.5 truncate">
                        {opt.sub}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                Your Shop Name
                <div className="relative mt-1.5">
                  <Store className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="e.g. Shree Ganesh Kirana Store"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2
                id="onboarding-heading"
                className="text-2xl font-bold text-stone-900 dark:text-white"
              >
                Speak naturally like talking to a munshi
              </h2>
              <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">
                Every financial entry shows a clear preview card so you can review or edit before saving.
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  label: 'Record Sales',
                  example: '“Aaj 1500 rupaye ki sales hui”',
                  detail: 'Extracts amount, cash/UPI mode, and updates daily totals.',
                },
                {
                  label: 'Track Udhaar Khata',
                  example: '“Rahul ko 300 rupaye udhaar diya”',
                  detail: 'Matches customer account and updates outstanding credit safely.',
                },
                {
                  label: 'Ask Live Questions',
                  example: '“Meri aaj kitni sales hui?” or “Rahul ka kitna udhaar baaki hai?”',
                  detail: 'Answers strictly from your real saved ledger — zero guesswork.',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#1A2430] border border-[#E6E2D8] dark:border-[#263241]"
                >
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {item.label}
                  </div>
                  <div className="text-sm font-semibold text-stone-900 dark:text-white mt-0.5">
                    {item.example}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-slate-400 mt-1">
                    {item.detail}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 text-sm font-medium cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Next: Microphone Setup
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-stone-900 dark:text-white">
                Enable Microphone for Hands-Free Billing
              </h2>
              <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">
                Allow microphone access so you can tap the 3D Voice Orb and speak while serving customers. You can also type commands anytime.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#FAF9F5] dark:bg-[#1A2430] border border-[#E6E2D8] dark:border-[#263241] text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-700 text-white flex items-center justify-center mx-auto">
                <Mic className="w-6 h-6" />
              </div>

              {micStatus === 'granted' ? (
                <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 flex items-center justify-center gap-1.5">
                  <Check className="w-4 h-4" />
                  Microphone connected and ready
                </div>
              ) : micStatus === 'denied' || micStatus === 'unsupported' ? (
                <p className="text-xs text-amber-800 dark:text-amber-300 max-w-md mx-auto">
                  Microphone access was not enabled. No problem — you can still use every DukaanVoice AI feature via quick prompts and text commands.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => void requestMicrophone()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  Allow Microphone Access
                </button>
              )}

              <div className="flex items-center justify-center gap-1.5 text-xs text-stone-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Audio is only captured when you tap Speak Now.</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 text-sm font-medium cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={finish}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Start Managing Shop
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
