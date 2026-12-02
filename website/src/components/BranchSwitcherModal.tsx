import React, { useEffect, useState } from 'react';
import { Building2, Check, Layers, MapPin, Save, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Branch } from '../types';
import { ALL_BRANCHES_ID } from './BranchSelectionScreen';

interface BranchSwitcherModalProps {
  open: boolean;
  branches: Branch[];
  currentBranchId: string;
  onClose: () => void;
  onSaveBranch: (branchId: string) => void;
}

export const BranchSwitcherModal: React.FC<BranchSwitcherModalProps> = ({
  open,
  branches,
  currentBranchId,
  onClose,
  onSaveBranch,
}) => {
  const [draftBranchId, setDraftBranchId] = useState<string>(currentBranchId);

  useEffect(() => {
    if (open) {
      setDraftBranchId(currentBranchId);
    }
  }, [open, currentBranchId]);

  const handleSave = () => {
    onSaveBranch(draftBranchId);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0B0D11] border-t sm:border border-zinc-200 dark:border-white/[0.1] shadow-2xl text-right overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 pt-3 sm:pt-5 pb-4 border-b border-zinc-200/80 dark:border-white/[0.07]">
              <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                    تغيير الفرع المدار
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    اختار الفرع اللي عايز تعرض بياناته واضغط حفظ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-w-[36px] min-h-[36px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                  aria-label="اقفل"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Branch List */}
            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2">
              <button
                type="button"
                onClick={() => setDraftBranchId(ALL_BRANCHES_ID)}
                className={`w-full p-3.5 rounded-xl border flex items-center justify-between gap-3 text-right transition-colors cursor-pointer ${
                  draftBranchId === ALL_BRANCHES_ID
                    ? 'bg-[#FF5A1F]/[0.06] dark:bg-[#FF5A1F]/[0.1] border-[#FF5A1F]/70'
                    : 'bg-[#FAFAFB] dark:bg-[#10131A] border-zinc-200/80 dark:border-white/[0.07] hover:border-zinc-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      draftBranchId === ALL_BRANCHES_ID
                        ? 'bg-[#FF5A1F] text-white'
                        : 'bg-white dark:bg-[#161A24] text-zinc-500 dark:text-zinc-400 border border-zinc-200/70 dark:border-white/[0.07]'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-950 dark:text-white truncate">
                      كل الفروع
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      عرض إجمالي بيانات الصالون بالكامل
                    </p>
                  </div>
                </div>

                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    draftBranchId === ALL_BRANCHES_ID
                      ? 'border-[#FF5A1F] bg-[#FF5A1F] text-white'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {draftBranchId === ALL_BRANCHES_ID && <Check className="w-3 h-3" />}
                </div>
              </button>

              {branches.map((branch) => {
                const selected = draftBranchId === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => setDraftBranchId(branch.id)}
                    className={`w-full p-3.5 rounded-xl border flex items-center justify-between gap-3 text-right transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#FF5A1F]/[0.06] dark:bg-[#FF5A1F]/[0.1] border-[#FF5A1F]/70'
                        : 'bg-[#FAFAFB] dark:bg-[#10131A] border-zinc-200/80 dark:border-white/[0.07] hover:border-zinc-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#FF5A1F] text-white'
                            : 'bg-white dark:bg-[#161A24] text-zinc-500 dark:text-zinc-400 border border-zinc-200/70 dark:border-white/[0.07]'
                        }`}
                      >
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-zinc-950 dark:text-white truncate">
                          فرع {branch.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{branch.address}</span>
                        </p>
                      </div>
                    </div>

                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        selected
                          ? 'border-[#FF5A1F] bg-[#FF5A1F] text-white'
                          : 'border-zinc-300 dark:border-zinc-700'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer Save / Cancel */}
            <div className="px-5 py-4 border-t border-zinc-200/80 dark:border-white/[0.07] bg-[#FAFAFB] dark:bg-[#080A0E] grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#14171F] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-sm font-semibold transition-colors cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
