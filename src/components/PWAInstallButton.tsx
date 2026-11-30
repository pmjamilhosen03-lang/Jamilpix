import React, { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/editor';

interface PWAInstallButtonProps {
  lang: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100 transition-colors cursor-pointer"
      >
        <Smartphone className="h-4 w-4" />
        <span>
          {lang === 'bn' ? 'ফোনে অ্যাপ ইনস্টল করুন' : 'Install Jamilpix App'}
        </span>
      </button>
    );
  }

  // Fallback guided install modal (for iOS Safari or browsers before prompt fires)
  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
      >
        <Smartphone className="h-4 w-4 text-blue-700" />
        <span>
          {lang === 'bn' ? 'মোবাইল অ্যাপ হিসেবে সেভ করুন' : 'Add to Home Screen'}
        </span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {lang === 'bn'
                  ? 'ফোনে Jamilpix অ্যাপ ইনস্টল করুন'
                  : 'Install Jamilpix on Your Device'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2 text-sm text-slate-600 list-decimal pl-5">
                <li>
                  {lang === 'bn'
                    ? 'Safari ব্রাউজারের নিচে Share আইকনে ট্যাপ করুন।'
                    : 'Tap the Share icon in the Safari toolbar.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'নিচে স্ক্রল করে "Add to Home Screen" বেছে নিন।'
                    : 'Scroll down and tap "Add to Home Screen".'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'উপরে "Add" বাটনে ট্যাপ করুন।'
                    : 'Tap "Add" to install Jamilpix.'}
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2 text-sm text-slate-600 list-decimal pl-5">
                <li>
                  {lang === 'bn'
                    ? 'Chrome ব্রাউজারের উপরের ডানদিকের মেনু (⋮) আইকনে ট্যাপ করুন।'
                    : 'Tap the browser menu (⋮) in Chrome.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? '"Install app" অথবা "Add to Home screen" অপশনে ট্যাপ করুন।'
                    : 'Tap "Install app" or "Add to Home screen".'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'ইনস্টল নিশ্চিত করলে ফোনের হোম স্ক্রিনে Jamilpix অ্যাপ চলে আসবে।'
                    : 'Confirm to install Jamilpix directly on your home screen.'}
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full min-h-[44px] rounded-lg bg-blue-700 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              {lang === 'bn' ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
