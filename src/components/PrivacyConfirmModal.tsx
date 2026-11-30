import React from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { t } from '../i18n/translations';
import type { Language } from '../types/editor';

interface PrivacyConfirmModalProps {
  lang: Language;
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const PrivacyConfirmModal: React.FC<PrivacyConfirmModalProps> = ({
  lang,
  isOpen,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h2
              id="privacy-modal-title"
              className="text-base font-bold text-slate-900"
            >
              {t(lang, 'privacyModalTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          {t(lang, 'privacyModalBody')}
        </p>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {t(lang, 'privacyModalCancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[44px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            {t(lang, 'privacyModalConfirm')}
          </button>
        </div>
      </div>
    </div>
  );
};
