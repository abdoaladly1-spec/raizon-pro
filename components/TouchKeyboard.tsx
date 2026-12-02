import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { Keypad, X, Check, ArrowLeft, Globe } from './Icons';

const NON_TEXT_TYPES = new Set([
  'checkbox', 'radio', 'file', 'range', 'color',
  'date', 'datetime-local', 'time', 'month', 'week',
  'hidden', 'submit', 'button', 'reset', 'image'
]);

const AR_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'],
  ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط'],
  ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'ذ'],
];

const EN_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', '@', '.'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '-', '_', '/'],
];

const NUM_ROWS = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['0', '00', '.'],
];

const setNativeValue = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement
    ? window.HTMLTextAreaElement.prototype
    : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor && descriptor.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
};

const isEditableTextTarget = (
  target: Element | null
): target is HTMLInputElement | HTMLTextAreaElement => {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
    return false;
  }
  if (target.readOnly || target.disabled) return false;
  const t = (target instanceof HTMLInputElement ? target.type : 'text').toLowerCase();
  return !NON_TEXT_TYPES.has(t);
};

export const TouchKeyboard: React.FC = () => {
  const { state } = useApp();
  const touchMode = Boolean(state.settings?.touchMode);
  const keyboardMode: 'on_type' | 'on_click' = state.settings?.touchKeyboardMode || 'on_type';

  const [isOpen, setIsOpen] = useState(false);
  const [layout, setLayout] = useState<'ar' | 'en' | 'num'>('ar');
  const [shift, setShift] = useState(false);
  const [fieldLabel, setFieldLabel] = useState('');
  const activeElRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!touchMode) {
      setIsOpen(false);
      activeElRef.current = null;
      return;
    }

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-touch-keyboard]')) return;

      if (isEditableTextTarget(target)) {
        const t = (target instanceof HTMLInputElement ? target.type : 'text').toLowerCase();
        activeElRef.current = target;
        const isNumeric =
          t === 'number' ||
          t === 'tel' ||
          target.inputMode === 'numeric' ||
          target.inputMode === 'decimal';
        setLayout(isNumeric ? 'num' : 'ar');
        setFieldLabel(target.placeholder || target.getAttribute('aria-label') || '');

        if (keyboardMode === 'on_type') {
          setIsOpen(true);

          // ضمان ظهور الحقل فوق الكيبورد
          setTimeout(() => {
            try {
              target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch {}
          }, 80);
        }
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (target.closest('[data-touch-keyboard]')) return;
      if (isEditableTextTarget(target)) return;
      setIsOpen(false);
    };

    const handleFocusOut = (e: FocusEvent) => {
      const related = e.relatedTarget as Element | null;
      if (related?.closest('[data-touch-keyboard]')) return;
      if (isEditableTextTarget(related)) return;

      setTimeout(() => {
        const active = document.activeElement;
        if (active?.closest('[data-touch-keyboard]')) return;
        if (isEditableTextTarget(active)) return;
        setIsOpen(false);
      }, 0);
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('focusout', handleFocusOut, true);
    return () => {
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('focusout', handleFocusOut, true);
    };
  }, [touchMode, keyboardMode]);

  if (!touchMode || typeof document === 'undefined') return null;

  const insertText = (txt: string) => {
    const el = activeElRef.current;
    if (!el || !document.body.contains(el)) return;
    const ch = layout === 'en' && shift ? txt.toUpperCase() : txt;

    // input[type=number] does not support selectionStart in browsers
    if (el instanceof HTMLInputElement && el.type === 'number') {
      const next = (el.value || '') + ch;
      if (ch === '.' && (el.value || '').includes('.')) return;
      setNativeValue(el, next);
      return;
    }

    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = el.value.slice(0, start) + ch + el.value.slice(end);
    setNativeValue(el, next);
    const caret = start + ch.length;
    try {
      el.setSelectionRange(caret, caret);
    } catch {}
  };

  const handleBackspace = () => {
    const el = activeElRef.current;
    if (!el || !document.body.contains(el)) return;

    if (el instanceof HTMLInputElement && el.type === 'number') {
      setNativeValue(el, (el.value || '').slice(0, -1));
      return;
    }

    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    if (start !== end) {
      const next = el.value.slice(0, start) + el.value.slice(end);
      setNativeValue(el, next);
      try { el.setSelectionRange(start, start); } catch {}
    } else if (start > 0) {
      const next = el.value.slice(0, start - 1) + el.value.slice(start);
      setNativeValue(el, next);
      try { el.setSelectionRange(start - 1, start - 1); } catch {}
    }
  };

  const handleClear = () => {
    const el = activeElRef.current;
    if (!el || !document.body.contains(el)) return;
    setNativeValue(el, '');
  };

  const handleEnter = () => {
    const el = activeElRef.current;
    if (el && document.body.contains(el)) {
      if (el instanceof HTMLTextAreaElement) {
        insertText('\n');
        return;
      }
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      el.blur();
    }
    setIsOpen(false);
  };

  const preventFocusLoss = (e: React.SyntheticEvent) => {
    e.preventDefault();
  };

  const keyboardUi = (
    <div data-touch-keyboard="true" dir="rtl">
      {!isOpen ? (
        <button
          type="button"
          onMouseDown={preventFocusLoss}
          onClick={() => {
            setIsOpen(true);
            const el = activeElRef.current;
            if (el && document.body.contains(el)) {
              setTimeout(() => {
                try {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                } catch {}
              }, 80);
            }
          }}
          className="fixed bottom-4 left-4 z-[10050] px-4 py-3 rounded-2xl bg-slate-900/95 dark:bg-slate-800 text-white border border-slate-700 shadow-xl flex items-center gap-2 text-xs font-bold cursor-pointer hover:bg-slate-800"
          title="فتح لوحة المفاتيح الافتراضية"
        >
          <Keypad size={18} className="text-emerald-400" />
          <span>لوحة المفاتيح</span>
        </button>
      ) : (
        <div
          onMouseDown={preventFocusLoss}
          className="fixed bottom-0 inset-x-0 z-[10050] bg-slate-900/98 border-t border-slate-700 shadow-2xl p-2.5 sm:p-3 select-none animate-slide-up"
        >
          <div className="max-w-4xl mx-auto space-y-2">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onMouseDown={preventFocusLoss}
                  onClick={() => setLayout(layout === 'ar' ? 'en' : 'ar')}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe size={14} className="text-emerald-400" />
                  <span>{layout === 'ar' ? 'EN' : 'عربي'}</span>
                </button>
                <button
                  type="button"
                  onMouseDown={preventFocusLoss}
                  onClick={() => setLayout(layout === 'num' ? 'ar' : 'num')}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    layout === 'num'
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                >
                  <Keypad size={14} />
                  <span>123</span>
                </button>
                {layout === 'en' && (
                  <button
                    type="button"
                    onMouseDown={preventFocusLoss}
                    onClick={() => setShift(s => !s)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      shift
                        ? 'bg-primary-600 text-white border-primary-500'
                        : 'bg-slate-800 text-slate-200 border-slate-700'
                    }`}
                  >
                    Shift
                  </button>
                )}
              </div>

              <span className="hidden sm:block text-[11px] text-slate-400 truncate max-w-[240px]">
                {fieldLabel || 'وضع اللمس — لوحة المفاتيح'}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onMouseDown={preventFocusLoss}
                  onClick={handleClear}
                  className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-bold cursor-pointer"
                >
                  مسح الكل
                </button>
                <button
                  type="button"
                  onMouseDown={preventFocusLoss}
                  onClick={() => setIsOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <X size={14} />
                  <span>إخفاء</span>
                </button>
              </div>
            </div>

            {/* Keys */}
            {layout === 'num' ? (
              <div className="max-w-sm mx-auto grid grid-cols-4 gap-2" dir="ltr">
                <div className="col-span-3 grid grid-cols-3 gap-2">
                  {NUM_ROWS.flat().map(key => (
                    <button
                      key={key}
                      type="button"
                      onMouseDown={preventFocusLoss}
                      onClick={() => insertText(key)}
                      className="h-12 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-white font-mono font-bold text-lg border border-slate-700 cursor-pointer"
                    >
                      {key}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onMouseDown={preventFocusLoss}
                    onClick={handleBackspace}
                    className="h-12 rounded-xl bg-slate-700 hover:bg-slate-600 text-rose-300 font-bold text-sm border border-slate-600 flex items-center justify-center cursor-pointer"
                    title="حذف"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onMouseDown={preventFocusLoss}
                    onClick={handleClear}
                    className="h-12 rounded-xl bg-rose-900/50 hover:bg-rose-800/60 text-rose-200 font-bold text-xs border border-rose-700/50 cursor-pointer"
                  >
                    C
                  </button>
                  <button
                    type="button"
                    onMouseDown={preventFocusLoss}
                    onClick={handleEnter}
                    className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Check size={18} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5" dir="ltr">
                {(layout === 'ar' ? AR_ROWS : EN_ROWS).map((row, rIdx) => (
                  <div key={rIdx} className="flex justify-center gap-1 sm:gap-1.5">
                    {row.map(key => {
                      const display = layout === 'en' && shift ? key.toUpperCase() : key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onMouseDown={preventFocusLoss}
                          onClick={() => insertText(key)}
                          className="flex-1 max-w-[68px] h-11 sm:h-12 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-white font-bold text-sm sm:text-base border border-slate-700 cursor-pointer"
                        >
                          {display}
                        </button>
                      );
                    })}
                    {rIdx === 0 && (
                      <button
                        type="button"
                        onMouseDown={preventFocusLoss}
                        onClick={handleBackspace}
                        className="px-3.5 h-11 sm:h-12 rounded-xl bg-slate-700 hover:bg-slate-600 text-rose-300 font-bold text-xs border border-slate-600 flex items-center justify-center cursor-pointer"
                        title="حذف"
                      >
                        <ArrowLeft size={16} />
                      </button>
                    )}
                  </div>
                ))}

                {/* Space + Done Row */}
                <div className="flex justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onMouseDown={preventFocusLoss}
                    onClick={() => insertText(' ')}
                    className="flex-1 max-w-md h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-300 font-bold text-xs border border-slate-700 cursor-pointer"
                  >
                    مسافة
                  </button>
                  <button
                    type="button"
                    onMouseDown={preventFocusLoss}
                    onClick={handleEnter}
                    className="px-6 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check size={15} />
                    <span>تم</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(keyboardUi, document.body);
};
