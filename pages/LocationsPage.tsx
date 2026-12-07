/* نظام إدارة الفروع المتعددة والربط السحابي (فلير وان - Flare One) */
import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Plus, Trash2, Globe, Check, MapPin, Building, Users, FileText, Phone, Edit } from '../components/Icons';
import { Location } from '../types';
import { isMainBranch } from '../lib/branchUtils';
import { Card, Button, Input, ModalShell, ConfirmModal } from '../components/ui';
import { testSupabaseConnection, pullFromSupabase, pushBranchToSupabase } from '../lib/supabaseSync';

export const LocationsPage = () => {
    const { state, t, addLocation, updateLocation, deleteLocation, updateSettings, addToast, language } = useApp();
    const [showModal, setShowModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [form, setForm] = useState({ id: '', name: '', address: '', phone: '', active: true } as Location);
    const [isSyncing, setIsSyncing] = useState(false);
    const [locationToDelete, setLocationToDelete] = useState<Location | null>(null);

    // تحديث وتزامن تلقائي للفروع بمجرد فتح الصفحة (فقط إذا كان المستخدم قد أعد بيانات الربط السحابي)
    useEffect(() => {
        let mounted = true;
        const autoSync = async () => {
            try {
                if (!state.settings.supabaseUrl) return;
                const pulled = await pullFromSupabase(state.settings.supabaseUrl, state.settings.supabaseKey);
                if (mounted && pulled.ok && pulled.branches && pulled.branches.length > 0) {
                    for (const remoteBranch of pulled.branches) {
                        if (!state.locations.some(l => String(l.id) === String(remoteBranch.id))) {
                            addLocation({
                                id: String(remoteBranch.id),
                                name: remoteBranch.name,
                                address: remoteBranch.address || '',
                                phone: remoteBranch.phone || '',
                                active: remoteBranch.active !== false
                            });
                        }
                    }
                }
            } catch (e) {
                // صامت في الخلفية
            }
        };
        autoSync();
        return () => { mounted = false; };
    }, [state.settings.supabaseUrl, state.settings.supabaseKey]);

    const handleManualSync = async () => {
        setIsSyncing(true);
        try {
            const testRes = await testSupabaseConnection(state.settings.supabaseUrl, state.settings.supabaseKey);
            if (!testRes.ok) {
                addToast(testRes.message, 'error');
                return;
            }
            // رفع الفروع المحلية لسوبابيس
            for (const loc of state.locations) {
                await pushBranchToSupabase(loc, state.settings.supabaseUrl, state.settings.supabaseKey);
            }
            // سحب الفروع المسجلة على السحابة
            const pulled = await pullFromSupabase(state.settings.supabaseUrl, state.settings.supabaseKey);
            if (pulled.ok && pulled.branches && pulled.branches.length > 0) {
                for (const remoteBranch of pulled.branches) {
                    if (!state.locations.some(l => String(l.id) === String(remoteBranch.id))) {
                        addLocation({
                            id: String(remoteBranch.id),
                            name: remoteBranch.name,
                            address: remoteBranch.address || '',
                            phone: remoteBranch.phone || '',
                            active: remoteBranch.active !== false
                        });
                    }
                }
            }
            addToast(language === 'ar' ? 'تمت مزامنة جميع الفروع مع السحابة اللحظية بنجاح' : 'All branches synced with Supabase Realtime!', 'success');
        } catch (e: any) {
            addToast(language === 'ar' ? 'فشل إتمام المزامنة' : 'Sync failed', 'error');
        } finally {
            setIsSyncing(false);
        }
    };

    const activeLocationId = state.settings.currentLocationId || (state.locations[0]?.id || '1');

    const handleSetActive = (loc: Location) => {
        const isTargetMain = isMainBranch(loc.id, state.locations);
        updateSettings({ currentLocationId: loc.id });
        if (!isTargetMain) {
            addToast(language === 'ar' ? 'تنبيه: هذا ليس الفرع الرئيسي يرجي الحذر لعدم تداخل الفواتير' : 'Warning: This is not the main branch. Please be careful to avoid invoice conflicts.', 'warning');
        } else {
            addToast(language === 'ar' ? `تم تحويل الجهاز للعمل على فرع «${loc.name}»` : `Active branch set to ${loc.name}`, 'success');
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = form.name.trim();
        if (!trimmedName) {
            addToast(language === 'ar' ? 'يرجى كتابة اسم الفرع' : 'Please enter branch name', 'error');
            return;
        }

        if (isEditing) {
            updateLocation({
                ...form,
                name: trimmedName,
                address: form.address.trim(),
                phone: form.phone.trim()
            });
            addToast(language === 'ar' ? `تم تحديث بيانات فرع «${trimmedName}»` : 'Branch updated successfully', 'success');
        } else {
            const newId = `branch_${Date.now()}`;
            addLocation({
                ...form,
                id: newId,
                name: trimmedName,
                address: form.address.trim(),
                phone: form.phone.trim(),
                active: true
            });
            // إذا كان هذا الفرع الثاني وكان الفرع الأول هو الوحيد، تفعيل التعدد
            addToast(language === 'ar' ? `تم إضافة فرع «${trimmedName}» بنجاح` : 'New branch added successfully', 'success');
        }
        setShowModal(false);
        setForm({ id: '', name: '', address: '', phone: '', active: true });
    };

    const handleDelete = (loc: Location) => {
        if (state.locations.length <= 1) {
            addToast(language === 'ar' ? 'لا يمكن حذف الفرع الوحيد في النظام!' : 'Cannot delete the only branch!', 'error');
            return;
        }
        setLocationToDelete(loc);
    };

    const confirmDeleteBranch = () => {
        if (!locationToDelete) return;
        const loc = locationToDelete;
        deleteLocation(loc.id);
        if (activeLocationId === loc.id) {
            const remaining = state.locations.filter(l => l.id !== loc.id);
            if (remaining.length > 0) {
                updateSettings({ currentLocationId: remaining[0].id });
            }
        }
        addToast(language === 'ar' ? 'تم حذف الفرع' : 'Branch deleted', 'info');
        setLocationToDelete(null);
    };

    const activeBranchName = state.locations.find(l => l.id === activeLocationId)?.name || (language === 'ar' ? 'الفرع الرئيسي' : 'Main Branch');

    return (
        <div className="space-y-5 animate-fade-in pb-10">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-primary-600/10 dark:bg-primary-500/15 border border-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                        <MapPin size={22} />
                    </div>
                    <div>
                        <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                            {language === 'ar' ? 'إدارة الفروع' : 'Branch Management'}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                            {language === 'ar'
                                ? 'إدارة فروع المتجر، تحديد الفرع النشط لهذا الجهاز، والمزامنة السحابية.'
                                : 'Manage shop branches, set active terminal branch, and cloud sync.'}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2.5 w-full sm:w-auto">
                    <Button
                        variant="secondary"
                        disabled={isSyncing}
                        onClick={handleManualSync}
                        className="h-10 font-bold cursor-pointer flex items-center justify-center gap-2 px-4 text-xs sm:text-sm flex-1 sm:flex-initial"
                    >
                        <Globe size={16} className={isSyncing ? 'animate-spin text-primary-500' : 'text-primary-500'} />
                        <span>{isSyncing ? (language === 'ar' ? 'جاري المزامنة...' : 'Syncing...') : (language === 'ar' ? 'مزامنة الفروع' : 'Sync Branches')}</span>
                    </Button>

                    <Button
                        variant="primary"
                        onClick={() => {
                            setForm({ id: '', name: '', address: '', phone: '', active: true });
                            setIsEditing(false);
                            setShowModal(true);
                        }}
                        className="h-10 font-bold shadow-sm cursor-pointer flex items-center justify-center gap-2 px-4 text-xs sm:text-sm flex-1 sm:flex-initial"
                    >
                        <Plus size={17} />
                        <span>{language === 'ar' ? 'إضافة فرع جديد' : 'Add Branch'}</span>
                    </Button>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <Card className="p-4 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                        <Building size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                            {language === 'ar' ? 'إجمالي الفروع' : 'Total Branches'}
                        </div>
                        <div className="text-2xl font-black text-slate-900 dark:text-white font-mono leading-tight mt-0.5">
                            {state.locations.length}
                        </div>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Check size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                            {language === 'ar' ? 'الفروع النشطة' : 'Active Branches'}
                        </div>
                        <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono leading-tight mt-0.5">
                            {state.locations.filter(l => l.active).length}
                        </div>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                        <Users size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                            {language === 'ar' ? 'الكاشير والموظفين' : 'Assigned Staff'}
                        </div>
                        <div className="text-2xl font-black text-slate-900 dark:text-white font-mono leading-tight mt-0.5">
                            {state.users.filter(u => u.locationId).length}
                        </div>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                        <MapPin size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                            {language === 'ar' ? 'الفرع المدار حالياً' : 'Current Terminal'}
                        </div>
                        <div className="text-sm sm:text-base font-extrabold text-primary-600 dark:text-primary-400 truncate mt-0.5" title={activeBranchName}>
                            {activeBranchName}
                        </div>
                    </div>
                </Card>
            </div>

            {/* Branches Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {state.locations.map((loc, idx) => {
                    const isCurrent = loc.id === activeLocationId;
                    const isMain = isMainBranch(loc.id, state.locations);
                    const assignedStaffCount = state.users.filter(u => u.locationId === loc.id).length;
                    const branchInvoicesCount = state.invoices.filter(i => i.locationId === loc.id).length;

                    return (
                        <Card
                            key={loc.id}
                            className={`relative flex flex-col justify-between p-5 rounded-2xl border transition-all duration-200 ${
                                isCurrent
                                    ? 'border-primary-500/80 ring-1 ring-primary-500/25 shadow-md bg-white dark:bg-slate-800/95'
                                    : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-600 shadow-xs'
                            }`}
                        >
                            {/* Card Top */}
                            <div>
                                <div className="flex justify-between items-start gap-3 mb-4">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                            isCurrent
                                                ? 'bg-primary-600 text-white shadow-sm'
                                                : 'bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300'
                                        }`}>
                                            <Building size={19} />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="font-extrabold text-base text-slate-900 dark:text-white truncate" title={loc.name}>
                                                {loc.name}
                                            </h3>
                                            <span className="text-[11px] font-medium text-slate-400 block">
                                                {isMain
                                                    ? (language === 'ar' ? 'الفرع الرئيسي' : 'Main Branch')
                                                    : (language === 'ar' ? `فرع #${idx + 1}` : `Branch #${idx + 1}`)}
                                            </span>
                                        </div>
                                    </div>
                                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                                        loc.active
                                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                            : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                    }`}>
                                        {loc.active ? (language === 'ar' ? 'نشط' : 'Active') : (language === 'ar' ? 'معطل' : 'Inactive')}
                                    </span>
                                </div>

                                {/* Details List */}
                                <div className="space-y-2 py-3 border-t border-slate-100 dark:border-slate-700/60 text-xs">
                                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                                        <MapPin size={14} className="text-slate-400 shrink-0" />
                                        <span className={`truncate ${!loc.address ? 'text-slate-400 dark:text-slate-500' : ''}`}>
                                            {loc.address || (language === 'ar' ? 'العنوان غير محدد' : 'No address')}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                                        <Phone size={14} className="text-slate-400 shrink-0" />
                                        <span className={`font-mono ${!loc.phone ? 'text-slate-400 dark:text-slate-500 font-sans' : ''}`}>
                                            {loc.phone || (language === 'ar' ? 'الهاتف غير محدد' : 'No phone')}
                                        </span>
                                    </div>
                                </div>

                                {/* Mini Stats Bar */}
                                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/50 mb-4 text-[11px]">
                                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                        <Users size={13} className="text-primary-500 shrink-0" />
                                        <span className="font-bold font-mono">{assignedStaffCount}</span>
                                        <span className="text-slate-400 truncate">{language === 'ar' ? 'موظف' : 'Staff'}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                        <FileText size={13} className="text-primary-500 shrink-0" />
                                        <span className="font-bold font-mono">{branchInvoicesCount}</span>
                                        <span className="text-slate-400 truncate">{language === 'ar' ? 'فاتورة' : 'Invoices'}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="space-y-2">
                                {isCurrent ? (
                                    <div className="w-full h-9 rounded-xl bg-primary-500/10 border border-primary-500/25 text-primary-600 dark:text-primary-400 flex items-center justify-center gap-1.5 text-xs font-bold">
                                        <Check size={14} />
                                        <span>{language === 'ar' ? 'الفرع النشط على هذا الجهاز' : 'Active on this terminal'}</span>
                                    </div>
                                ) : (
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={() => handleSetActive(loc)}
                                        className="w-full h-9 justify-center text-xs font-bold hover:border-primary-500/40 hover:text-primary-600 dark:hover:text-primary-400 cursor-pointer"
                                    >
                                        <span className="flex items-center justify-center gap-1.5">
                                            <MapPin size={14} />
                                            {language === 'ar' ? 'تفعيل العمل على هذا الفرع' : 'Switch to this branch'}
                                        </span>
                                    </Button>
                                )}

                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="secondary"
                                        onClick={() => { setForm(loc); setIsEditing(true); setShowModal(true); }}
                                        className="flex-1 h-9 justify-center text-xs font-bold cursor-pointer flex items-center gap-1.5"
                                    >
                                        <Edit size={13} />
                                        <span>{t('edit')}</span>
                                    </Button>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(loc)}
                                        disabled={state.locations.length <= 1}
                                        className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700/80 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 hover:border-rose-500/30 transition-colors flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                                        title={state.locations.length <= 1 ? (language === 'ar' ? 'لا يمكن حذف الفرع الوحيد' : 'Cannot delete sole branch') : t('delete')}
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                </div>
                            </div>
                        </Card>
                    );
                })}
            </div>

            {/* Modal for Add / Edit Branch */}
            {showModal && (
                <ModalShell
                    title={isEditing ? (language === 'ar' ? 'تعديل بيانات الفرع' : 'Edit Branch') : (language === 'ar' ? 'إضافة فرع جديد' : 'Add New Branch')}
                    onClose={() => setShowModal(false)}
                    maxWidth="max-w-md"
                >
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <Input
                            label={language === 'ar' ? 'اسم الفرع *' : 'Branch Name *'}
                            placeholder={language === 'ar' ? 'مثال: فرع المعادي، فرع مدينة نصر...' : 'e.g. Downtown Branch'}
                            value={form.name}
                            onChange={(e: any) => setForm({ ...form, name: e.target.value })}
                            required
                            autoFocus
                        />
                        <Input
                            label={language === 'ar' ? 'العنوان (اختياري)' : 'Address (Optional)'}
                            placeholder={language === 'ar' ? 'مثال: شارع النصر، المعادي، القاهرة' : 'Full address'}
                            value={form.address}
                            onChange={(e: any) => setForm({ ...form, address: e.target.value })}
                        />
                        <Input
                            label={language === 'ar' ? 'رقم الهاتف أو الخط الساخن (اختياري)' : 'Phone (Optional)'}
                            placeholder="01xxxxxxxxx"
                            value={form.phone}
                            onChange={(e: any) => setForm({ ...form, phone: e.target.value })}
                        />
                        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                            <div>
                                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 block">
                                    {language === 'ar' ? 'الفرع نشط ومتاح للعمل' : 'Branch is Active'}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                                    {language === 'ar' ? 'يمكن تسجيل الدخول والبيع من هذا الفرع' : 'Allows login and sales from this branch'}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setForm({ ...form, active: !form.active })}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                                    form.active ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'
                                }`}
                                aria-label={language === 'ar' ? 'تفعيل الفرع' : 'Toggle active'}
                            >
                                <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                        form.active ? '-translate-x-6' : '-translate-x-1'
                                    }`}
                                />
                            </button>
                        </div>
                        <div className="flex gap-2.5 pt-2">
                            <Button variant="primary" type="submit" className="flex-1 justify-center py-2.5 font-bold cursor-pointer">
                                {t('save')}
                            </Button>
                            <Button variant="secondary" type="button" onClick={() => setShowModal(false)} className="py-2.5 px-4 cursor-pointer">
                                {t('cancel')}
                            </Button>
                        </div>
                    </form>
                </ModalShell>
            )}

            <ConfirmModal
                isOpen={!!locationToDelete}
                title={language === 'ar' ? 'تأكيد حذف الفرع' : 'Confirm Delete Branch'}
                message={locationToDelete ? (language === 'ar' ? `هل أنت متأكد من حذف فرع «${locationToDelete.name}»؟ سيتم إزالته من قائمة الفروع المتاحة.` : `Are you sure you want to delete branch "${locationToDelete.name}"?`) : ''}
                confirmText={language === 'ar' ? 'نعم، احذف الفرع' : 'Delete Branch'}
                cancelText={t('cancel')}
                variant="danger"
                onConfirm={confirmDeleteBranch}
                onCancel={() => setLocationToDelete(null)}
            />
        </div>
    );
};

export default LocationsPage;
