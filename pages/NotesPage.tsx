/* صفحة الملاحظات (نظام ProCashier) - بتصميم مسطر مطابق لتطبيق ملاحظات الآيفون Apple Notes */
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { FileText, Plus, Trash2, Printer, Search, X, Check, Clock, User, Download, RefreshCw, Sparkles } from '../components/Icons';
import { Note } from '../types';
import { escapeHtml, sanitizeRichHtml } from '../lib/escapeHtml';

export const NotesPage: React.FC = () => {
    const { state, t, language, addNote, updateNote, deleteNote, addToast, currentUser, formatDate, formatTime, formatDateTime } = useApp();
    const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [autoNumbering, setAutoNumbering] = useState(true);
    const [isLinedPaper, setIsLinedPaper] = useState(true); // نمط الورق المسطر مثل ملاحظات الآيفون
    
    // تأكيد الحذف عبر نافذة احترافية
    const [noteToDelete, setNoteToDelete] = useState<Note | null>(null);

    // حالة الحفظ التلقائي
    const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');

    // Editor State
    const [editorContent, setEditorContent] = useState('');
    const [noteTitle, setNoteTitle] = useState('');
    const [fontSize, setFontSize] = useState('15px');
    const [fontFamily, setFontFamily] = useState('inherit');
    const [textColor, setTextColor] = useState('#000000');
    
    const editorRef = useRef<HTMLDivElement | null>(null);
    const autoSaveTimerRef = useRef<any>(null);

    // تصفية وترتيب الملاحظات (الأحدث تعديلاً أولاً)
    const filteredNotes = useMemo(() => {
        return (state.notes || [])
            .filter(n => !n.isDeleted && 
                ((n.title || '').toLowerCase().includes(search.toLowerCase()) || 
                 (n.content || '').toLowerCase().includes(search.toLowerCase()))
            )
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }, [state.notes, search]);

    const selectedNote = useMemo(() => {
        return (state.notes || []).find(n => String(n.id) === String(selectedNoteId));
    }, [state.notes, selectedNoteId]);

    // تحديد أول ملاحظة تلقائياً إذا لم تكن هناك ملاحظة مختارة
    useEffect(() => {
        if (!selectedNoteId && filteredNotes.length > 0) {
            setSelectedNoteId(filteredNotes[0].id);
        }
    }, [filteredNotes.length]);

    // تحميل الملاحظة المختارة في المحرر
    useEffect(() => {
        if (selectedNote) {
            const safeContent = sanitizeRichHtml(selectedNote.content || '');
            setNoteTitle(selectedNote.title || '');
            setEditorContent(safeContent);
            if (editorRef.current) {
                editorRef.current.innerHTML = safeContent;
            }
            setSaveStatus('saved');
        } else {
            setNoteTitle('');
            setEditorContent('');
            if (editorRef.current) {
                editorRef.current.innerHTML = '';
            }
            setSaveStatus('saved');
        }
    }, [selectedNoteId]);

    // الحفظ اليدوي والتلقائي
    const handleSave = () => {
        if (!selectedNoteId) return;
        
        // التحقق من أن الملاحظة ما زالت موجودة في النظام
        const exists = (state.notes || []).some(n => String(n.id) === String(selectedNoteId));
        if (!exists) return;

        const content = editorRef.current?.innerHTML || '';
        const titleToSave = noteTitle.trim() || t('note_title') || 'ملاحظة بدون عنوان';
        
        const updatedNote: Note = {
            id: selectedNoteId,
            title: titleToSave,
            content: content,
            createdAt: selectedNote?.createdAt || Date.now(),
            updatedAt: Date.now(),
            createdBy: selectedNote?.createdBy || currentUser?.name || 'كاشير'
        };

        setSaveStatus('saving');
        updateNote(updatedNote);
        setTimeout(() => setSaveStatus('saved'), 400);
    };

    // مراقبة التغييرات للحفظ التلقائي مع تفادي التضارب
    useEffect(() => {
        if (!selectedNoteId) return;
        
        if (selectedNote && (selectedNote.content !== editorContent || selectedNote.title !== noteTitle)) {
            setSaveStatus('unsaved');
            if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
            autoSaveTimerRef.current = setTimeout(() => {
                handleSave();
            }, 1500); // حفظ تلقائي ذكي بعد 1.5 ثانية من توقف الكتابة
        }

        return () => {
            if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        };
    }, [editorContent, noteTitle, selectedNoteId]);

    // إنشاء ملاحظة جديدة
    const handleCreateNew = () => {
        const count = (state.notes || []).filter(n => !n.isDeleted).length + 1;
        const newNote: Note = {
            id: crypto.randomUUID(),
            title: autoNumbering ? `ملاحظة رقم ${count}` : 'ملاحظة جديدة',
            content: '',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            createdBy: currentUser?.name || 'كاشير'
        };
        addNote(newNote);
        setSelectedNoteId(newNote.id);
        addToast('تم إنشاء ملاحظة جديدة بنجاح', 'success');
    };

    // فتح نافذة تأكيد الحذف
    const handleOpenDeleteModal = (note: Note) => {
        setNoteToDelete(note);
    };

    // تنفيذ الحذف الفعلي بعد ضغط المستخدم على تأكيد
    const handleConfirmDelete = () => {
        if (!noteToDelete) return;
        const targetId = noteToDelete.id;

        // 1. إلغاء أي مؤقت حفظ تلقائي نشط
        if (autoSaveTimerRef.current) {
            clearTimeout(autoSaveTimerRef.current);
            autoSaveTimerRef.current = null;
        }

        // 2. إذا كانت الملاحظة المحذوفة هي المفتوحة حالياً، تصفير المحرر فوراً
        if (String(selectedNoteId) === String(targetId)) {
            setSelectedNoteId(null);
            setNoteTitle('');
            setEditorContent('');
            if (editorRef.current) {
                editorRef.current.innerHTML = '';
            }
        }

        // 3. حذف الملاحظة من الحالة وتحديث النظام
        deleteNote(targetId);
        setNoteToDelete(null);
        addToast('تم حذف الملاحظة بنجاح', 'success');
    };

    // أوامر تنسيق النص
    const execCmd = (command: string, value: string = '') => {
        document.execCommand(command, false, value);
        if (editorRef.current) {
            setEditorContent(editorRef.current.innerHTML);
            editorRef.current.focus();
        }
    };

    // إدراج صورة في الملاحظة
    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (uploadEvent) => {
                const img = `<img src="${uploadEvent.target?.result}" style="max-width: 100%; height: auto; border-radius: 12px; margin: 12px 0; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" />`;
                execCmd('insertHTML', img);
            };
            reader.readAsDataURL(file);
        }
    };

    // طباعة حرارية احترافية 80mm
    const handlePrint = () => {
        if (!selectedNote) return;
        const printWindow = window.open('', '_blank');
        if (printWindow) {
            printWindow.document.write(`
                <!DOCTYPE html>
                <html dir="rtl" lang="ar">
                <head>
                    <meta charset="utf-8">
                    <title>${escapeHtml(selectedNote.title)}</title>
                    <style>
                        @media print {
                            @page { size: 80mm auto; margin: 0; }
                            body { margin: 0; padding: 4px; width: 76mm; }
                        }
                        * { box-sizing: border-box; }
                        body { 
                            font-family: 'Tahoma', 'Cairo', Arial, sans-serif; font-weight: 700;
                            padding: 8px 4px; 
                            width: 76mm; 
                            margin: 0 auto; 
                            color: #000; 
                            font-size: 11px; 
                            line-height: 1.45;
                        }
                        .header { 
                            text-align: center; 
                            margin-bottom: 8px; 
                            border-bottom: 1.5px dashed #000; 
                            padding-bottom: 6px; 
                        }
                        .header h1 { font-size: 14px; margin: 0 0 4px 0; font-weight: 800; }
                        .header p { font-size: 9.5px; margin: 0; color: #444; font-family: monospace; }
                        .content { 
                            min-height: 120px; 
                            font-size: 11.5px; 
                            word-break: break-word;
                            padding: 6px 0;
                        }
                        .footer { 
                            margin-top: 16px; 
                            border-top: 1px dashed #000; 
                            padding-top: 6px; 
                            font-size: 9px; 
                            color: #444; 
                            display: flex; 
                            justify-content: space-between; 
                        }
                    </style>
                </head>
                <body>
                    <div class="header">
                        <h1>${escapeHtml(selectedNote.title)}</h1>
                        <p>${escapeHtml(formatDateTime(selectedNote.updatedAt))}</p>
                    </div>
                    <div class="content">
                        ${sanitizeRichHtml(selectedNote.content || '')}
                    </div>
                    <div class="footer">
                        <span>المسؤول: ${escapeHtml(selectedNote.createdBy)}</span>
                        <span>${escapeHtml(state.settings?.shopName || 'فلير وان')}</span>
                    </div>
                </body>
                </html>
            `);
            printWindow.document.close();
            setTimeout(() => {
                printWindow.focus();
                printWindow.print();
            }, 250);
        }
    };

    // تصدير كملف نصي أو وورد
    const handleExport = (format: 'txt' | 'doc') => {
        if (!selectedNote) return;
        let content = selectedNote.content || '';
        let mimeType = 'text/plain;charset=utf-8';
        let extension = 'txt';

        if (format === 'doc') {
            content = `
                <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
                <head><meta charset='utf-8'><title>${escapeHtml(selectedNote.title)}</title></head>
                <body dir='rtl' style="font-family: 'Tahoma', 'Cairo', Arial, sans-serif; font-weight: 700; padding: 20px;">
                    <h2 style='color: #d97706;'>${escapeHtml(selectedNote.title)}</h2>
                    <p style='color: #666; font-size: 11px;'>${escapeHtml(formatDateTime(selectedNote.updatedAt))} - ${escapeHtml(selectedNote.createdBy)}</p>
                    <hr />
                    <div style='line-height: 1.6; font-size: 14px;'>${sanitizeRichHtml(selectedNote.content || '')}</div>
                </body></html>
            `;
            mimeType = 'application/msword;charset=utf-8';
            extension = 'doc';
        } else {
            const tmp = document.createElement("DIV");
            tmp.innerHTML = sanitizeRichHtml(content || '');
            content = `${selectedNote.title}\n${formatDateTime(selectedNote.updatedAt)}\n${'='.repeat(30)}\n\n` + (tmp.textContent || tmp.innerText || "");
        }

        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${selectedNote.title || 'ملاحظة'}.${extension}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    // استخراج نص ملخص للمعاينة في القائمة الجانبية
    const getSnippet = (html: string) => {
        const tmp = document.createElement('DIV');
        tmp.innerHTML = sanitizeRichHtml(html || '');
        const text = tmp.textContent || tmp.innerText || '';
        return text.trim() || 'ملاحظة فارغة...';
    };

    return (
        <div className="flex flex-col lg:flex-row h-[calc(100vh-140px)] min-h-[520px] gap-4 animate-fade-in text-right font-sans" dir="rtl">
            {/* 1. القائمة الجانبية للملاحظات (بارتفاع كامل متطابق مع المحرر) */}
            <div className="w-full lg:w-80 flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-800/80 overflow-hidden shrink-0">
                {/* رأس الشريط الجانبي */}
                <div className="flex justify-between items-center p-3.5 border-b border-slate-200 dark:border-slate-700/70">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-primary-600/10 dark:bg-primary-500/15 border border-primary-500/20 flex items-center justify-center text-primary-600 dark:text-primary-400">
                            <FileText size={18} />
                        </div>
                        <div>
                            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">الملاحظات</h2>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                {filteredNotes.length} ملاحظة
                            </span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleCreateNew}
                        className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs rounded-xl transition-colors shadow-xs flex items-center gap-1 cursor-pointer"
                        title="إنشاء ملاحظة جديدة"
                    >
                        <Plus size={15} />
                        <span>جديدة</span>
                    </button>
                </div>

                {/* حقل البحث والترقيم التلقائي */}
                <div className="p-3 border-b border-slate-100 dark:border-slate-700/60 space-y-2.5">
                    <div className="relative">
                        <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="بحث في الملاحظات..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full pr-9 pl-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch('')}
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <label className="flex items-center gap-2 px-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={autoNumbering}
                            onChange={(e) => setAutoNumbering(e.target.checked)}
                            className="w-3.5 h-3.5 rounded accent-primary-600 cursor-pointer"
                        />
                        <span>ترقيم تلقائي للملاحظات الجديدة</span>
                    </label>
                </div>

                {/* قائمة الملاحظات */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2">
                    {filteredNotes.map(note => {
                        const isSelected = selectedNoteId === note.id;
                        return (
                            <div
                                key={note.id}
                                onClick={() => setSelectedNoteId(note.id)}
                                className={`p-3 rounded-xl border cursor-pointer transition-colors group relative text-right ${
                                    isSelected
                                        ? 'bg-primary-50/80 border-primary-500/40 dark:bg-primary-950/35 dark:border-primary-500/40'
                                        : 'bg-slate-50/60 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-700/60 hover:border-primary-400/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/80'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <h3 className={`font-bold text-xs truncate flex-1 ${isSelected ? 'text-primary-700 dark:text-primary-300' : 'text-slate-900 dark:text-white'}`}>
                                        {note.title || 'ملاحظة بدون عنوان'}
                                    </h3>

                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleOpenDeleteModal(note);
                                        }}
                                        className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer opacity-70 group-hover:opacity-100"
                                        title="حذف الملاحظة"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>

                                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                                    {getSnippet(note.content)}
                                </p>

                                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 font-mono">
                                    <span>{formatDate(new Date(note.updatedAt))}</span>
                                    <span>{formatTime(new Date(note.updatedAt), { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                            </div>
                        );
                    })}

                    {filteredNotes.length === 0 && (
                        <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4 text-slate-400">
                            <FileText size={32} className="mb-2 opacity-30" />
                            <p className="text-xs font-medium">
                                {search.trim() ? 'لا توجد ملاحظات مطابقة للبحث' : 'لا توجد ملاحظات محفوظة بعد'}
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* 2. مساحة المحرر */}
            <div className="flex-1 flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/70 overflow-hidden bg-white dark:bg-slate-800/80">
                {selectedNote ? (
                    <>
                        {/* شريط أدوات التنسيق */}
                        <div className="p-2.5 border-b border-slate-200 dark:border-slate-700/70 flex flex-wrap gap-2 items-center justify-between bg-slate-50 dark:bg-slate-900/60 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 rounded-xl">
                                    <button type="button" onClick={() => execCmd('bold')} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-serif font-black cursor-pointer" title="عريض (Bold)">B</button>
                                    <button type="button" onClick={() => execCmd('italic')} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-serif italic font-bold cursor-pointer" title="مائل (Italic)">I</button>
                                    <button type="button" onClick={() => execCmd('underline')} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 underline font-bold cursor-pointer" title="تحته خط (Underline)">U</button>
                                </div>

                                <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 rounded-xl">
                                    <button type="button" onClick={() => execCmd('justifyRight')} className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer" title="محاذاة لليمين">يمين</button>
                                    <button type="button" onClick={() => execCmd('justifyCenter')} className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer" title="توسيط">وسط</button>
                                    <button type="button" onClick={() => execCmd('justifyLeft')} className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer" title="محاذاة لليسار">يسار</button>
                                </div>

                                <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 rounded-xl">
                                    <button type="button" onClick={() => execCmd('insertUnorderedList')} className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer" title="قائمة نقطية">• قائمة</button>
                                    <button type="button" onClick={() => execCmd('insertOrderedList')} className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer" title="قائمة رقمية">1. أرقام</button>
                                </div>

                                <div className="flex items-center gap-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-1 rounded-xl">
                                    <input
                                        type="color"
                                        value={textColor}
                                        onChange={(e) => { setTextColor(e.target.value); execCmd('foreColor', e.target.value); }}
                                        className="w-5 h-5 p-0 border-0 rounded-full cursor-pointer overflow-hidden"
                                        title="لون الخط"
                                    />
                                    <label className="cursor-pointer text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-primary-500" title="إدراج صورة في الملاحظة">
                                        <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                                        <span>+ صورة</span>
                                    </label>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setIsLinedPaper(!isLinedPaper)}
                                    className={`px-3 py-1 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                                        isLinedPaper
                                            ? 'bg-primary-600 text-white border-primary-600'
                                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                    }`}
                                    title="تبديل نمط الورق (مسطر / عادي)"
                                >
                                    {isLinedPaper ? 'مسطر' : 'عادي'}
                                </button>
                            </div>

                            <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-mono text-slate-400 ml-2 hidden sm:inline">
                                    {saveStatus === 'saving' ? 'جاري الحفظ...' : saveStatus === 'unsaved' ? 'تعديلات غير محفوظة' : 'تم الحفظ تلقائياً'}
                                </span>

                                <button
                                    type="button"
                                    onClick={handlePrint}
                                    className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                    title="طباعة"
                                >
                                    <Printer size={15} />
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleExport('doc')}
                                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-primary-600 dark:text-primary-400 font-bold text-xs transition-colors cursor-pointer"
                                    title="تصدير كملف Word DOC"
                                >
                                    Word
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleExport('txt')}
                                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer"
                                    title="تصدير كملف نصي TXT"
                                >
                                    TXT
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleOpenDeleteModal(selectedNote)}
                                    className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-500 transition-colors cursor-pointer"
                                    title="حذف هذه الملاحظة"
                                >
                                    <Trash2 size={15} />
                                </button>
                            </div>
                        </div>

                        {/* جسم ورقة الملاحظة */}
                        <div className={`flex-1 relative overflow-hidden flex flex-col transition-colors ${
                            isLinedPaper
                                ? 'bg-[#FCF9F2] dark:bg-slate-900'
                                : 'bg-white dark:bg-slate-900'
                        }`}>
                            <div className="pt-5 pb-3 px-6 sm:px-8 border-b border-slate-200/80 dark:border-slate-800">
                                <input
                                    type="text"
                                    value={noteTitle}
                                    onChange={(e) => setNoteTitle(e.target.value)}
                                    className="bg-transparent font-black text-xl text-slate-900 dark:text-white outline-none w-full placeholder:text-slate-400 mb-1"
                                    placeholder="عنوان الملاحظة..."
                                />

                                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono">
                                    <span>{formatDateTime(selectedNote.updatedAt)}</span>
                                    <span>•</span>
                                    <span>المسؤول: {selectedNote.createdBy}</span>
                                </div>
                            </div>

                            <div
                                className="flex-1 px-6 sm:px-8 py-4 overflow-y-auto custom-scrollbar relative"
                                style={{
                                    ...(isLinedPaper ? {
                                        backgroundImage: 'repeating-linear-gradient(to bottom, transparent, transparent 31px, rgba(148, 163, 184, 0.2) 31px, rgba(148, 163, 184, 0.2) 32px)',
                                        backgroundSize: '100% 32px',
                                        backgroundAttachment: 'local',
                                    } : {})
                                }}
                            >
                                <div
                                    ref={editorRef}
                                    contentEditable
                                    className="outline-none min-h-[420px] text-slate-900 dark:text-slate-100 font-medium [&>div]:m-0 [&>p]:m-0"
                                    style={{
                                        fontFamily: fontFamily,
                                        fontSize: fontSize,
                                        color: textColor !== '#000000' ? textColor : undefined,
                                        lineHeight: '32px',
                                        marginTop: isLinedPaper ? '-7px' : '0px',
                                    }}
                                    onInput={(e) => setEditorContent(e.currentTarget.innerHTML)}
                                    data-placeholder="اكتب ملاحظاتك وتفاصيلك هنا..."
                                ></div>
                            </div>

                            <div className="py-2.5 px-6 sm:px-8 border-t border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-400 flex justify-between items-center bg-slate-50/80 dark:bg-slate-900/90 select-none font-mono">
                                <span>آخر تعديل: {formatTime(new Date(selectedNote.updatedAt))}</span>
                                <div className="flex items-center gap-2">
                                    <span className="truncate max-w-[180px]">{selectedNote.title}</span>
                                    <span>•</span>
                                    <span>{state.settings?.shopName || 'فلير وان'}</span>
                                </div>
                            </div>
                        </div>
                    </>
                ) : (
                    /* شاشة البدء عند عدم اختيار أي ملاحظة */
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center">
                        <div className="w-16 h-16 rounded-2xl bg-primary-600/10 dark:bg-primary-500/15 border border-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center mb-4">
                            <FileText size={30} />
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1.5">
                            اختر ملاحظة أو أنشئ ملاحظة جديدة
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mb-5 leading-relaxed">
                            مساحة ملاحظات لتدوين الاتفاقات والمذكرات الداخلية والملحوظات اليومية مع حفظ تلقائي.
                        </p>
                        <button
                            type="button"
                            onClick={handleCreateNew}
                            className="px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5"
                        >
                            <Plus size={16} />
                            <span>إنشاء ملاحظة جديدة</span>
                        </button>
                    </div>
                )}
            </div>

            {/* =========================================================================
                3. نافذة تأكيد حذف الملاحظة (Confirmation Modal)
               ========================================================================= */}
            {noteToDelete && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
                    <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 text-right" dir="rtl">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 border border-rose-500/20 flex items-center justify-center shrink-0">
                                <Trash2 size={24} />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-slate-900 dark:text-white">تأكيد حذف الملاحظة</h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">سيتم حذف الملاحظة نهائياً من السجلات</p>
                            </div>
                        </div>

                        <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 mb-6">
                            <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">الملاحظة المراد حذفها:</span>
                            <h4 className="font-bold text-sm text-rose-500 truncate">{noteToDelete.title || 'ملاحظة بدون عنوان'}</h4>
                            <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                                {getSnippet(noteToDelete.content)}
                            </p>
                        </div>

                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={handleConfirmDelete}
                                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95"
                            >
                                <Trash2 size={16} />
                                <span>تأكيد الحذف</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setNoteToDelete(null)}
                                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs border border-slate-300 dark:border-slate-700 transition-all cursor-pointer"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
export default NotesPage;
