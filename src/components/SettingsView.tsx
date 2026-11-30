import { useEffect, useState } from 'react';
import {
  Check,
  Database,
  Download,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { LanguageMode, ShopSettings, StorageStatus } from '../types';
import { WordReveal } from './WordReveal';
import {
  DUKAANVOICE_LOGO_SVG_STRING,
  DukaanVoiceBrand,
} from './DukaanVoiceLogo';

interface SettingsViewProps {
  settings: ShopSettings;
  storageStatus: StorageStatus;
  onUpdateSettings: (updates: Partial<ShopSettings>) => void;
  onExportData: () => void;
  onResetDemoData: () => void;
  onReplayOnboarding: () => void;
}

export function SettingsView({
  settings,
  storageStatus,
  onUpdateSettings,
  onExportData,
  onResetDemoData,
  onReplayOnboarding,
}: SettingsViewProps) {
  const [shopName, setShopName] = useState(settings.shopName);
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [upiId, setUpiId] = useState(settings.upiId);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setShopName(settings.shopName);
    setOwnerName(settings.ownerName);
    setUpiId(settings.upiId);
  }, [settings.shopName, settings.ownerName, settings.upiId]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      shopName: shopName.trim() || settings.shopName,
      ownerName: ownerName.trim() || settings.ownerName,
      upiId: upiId.trim() || settings.upiId,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleDownloadLogo = () => {
    const blob = new Blob([DUKAANVOICE_LOGO_SVG_STRING], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dukaanvoice-ai-logo.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <WordReveal
            as="h1"
            text="Shop Settings & Preferences"
            className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white"
          />
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Configure your shop profile, UPI payment ID, voice language, theme, and storage mode
          </p>
        </div>
      </div>

      {/* Brand Identity & Downloadable SVG Logo */}
      <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <DukaanVoiceBrand
          size="lg"
          subtitle="Custom vector emblem · Ready for QR standees & invoices"
        />
        <button
          type="button"
          onClick={handleDownloadLogo}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-[#DCD7CA] dark:border-[#2E3C4E] bg-[#FAF9F5] dark:bg-[#0F172A] hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold text-stone-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Download SVG Logo
        </button>
      </section>

      {/* Shop Profile & UPI */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-stone-900 dark:text-white">
          Shop Profile & UPI Settlement
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
            Shop Name
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
            />
          </label>
          <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
            Owner Name
            <input
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
            />
          </label>
          <label className="text-xs font-medium text-stone-700 dark:text-slate-300 sm:col-span-2">
            Merchant UPI ID (used for in-dashboard QR payments)
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="yourshop@okicici"
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm font-mono text-stone-900 dark:text-white"
            />
          </label>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            {savedNotice ? 'Profile saved successfully.' : ''}
          </span>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Save Changes
          </button>
        </div>
      </form>

      {/* Voice, Language & Theme */}
      <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-6 space-y-5">
        <h2 className="text-base font-semibold text-stone-900 dark:text-white">
          Voice, Language & Appearance
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#ECE8DF] dark:border-[#222D3B]">
          <div>
            <p className="text-sm font-medium text-stone-900 dark:text-white">
              Preferred Language
            </p>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Controls speech recognition locale and AI response style
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EA] dark:bg-[#1A2430]">
            {(['hinglish', 'hindi', 'english'] as LanguageMode[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => onUpdateSettings({ language: lang })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  settings.language === lang
                    ? 'bg-white dark:bg-slate-900 text-stone-900 dark:text-white shadow-xs'
                    : 'text-stone-600 dark:text-slate-400'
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
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#ECE8DF] dark:border-[#222D3B]">
          <div>
            <p className="text-sm font-medium text-stone-900 dark:text-white">
              Display Theme
            </p>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Warm ivory light mode (default) or deep slate dark mode
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EA] dark:bg-[#1A2430]">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                settings.theme === 'light'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                settings.theme === 'dark'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-stone-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-stone-900 dark:text-white">
              Spoken AI Replies (Text-to-Speech)
            </p>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Read answers and confirmations aloud after each command
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.voiceReplyEnabled}
            onClick={() =>
              onUpdateSettings({
                voiceReplyEnabled: !settings.voiceReplyEnabled,
              })
            }
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
              settings.voiceReplyEnabled
                ? 'bg-emerald-700'
                : 'bg-stone-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                settings.voiceReplyEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Storage Mode & Data Controls */}
      <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-6 space-y-4">
        <h2 className="text-base font-semibold text-stone-900 dark:text-white">
          Storage Mode & Data Backup
        </h2>

        <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#E6E2D8] dark:border-[#263241] space-y-1.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-stone-900 dark:text-white">
            <Database className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>{storageStatus.label}</span>
          </div>
          <p className="text-stone-600 dark:text-slate-400">
            {storageStatus.mode === 'local_demo'
              ? 'Running in Local Demo Mode because Supabase environment credentials are not configured. All transactions, udhaar accounts, and stock changes persist automatically in your browser storage.'
              : 'Connected to Supabase cloud storage for multi-device synchronization.'}
          </p>
          <p className="text-stone-600 dark:text-slate-400 pt-1">
            AI Engine:{' '}
            <strong className="text-stone-800 dark:text-slate-200">
              {storageStatus.aiConfigured
                ? 'Server-side Gemini AI Active'
                : 'Local Deterministic Hinglish Parser (Fallback)'}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onExportData}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-800 dark:text-slate-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Ledger JSON
          </button>

          <button
            type="button"
            onClick={onReplayOnboarding}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-800 dark:text-slate-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Replay Setup Guide
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Demo Data
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs">
              <span className="text-red-600 dark:text-red-400 font-medium">
                Restore default kirana dataset?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-stone-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
