import { printStaffPayslipThermal, printStaffStatementThermal } from '../lib/thermalPrinter';
/* صفحة إدارة الموظفين وفريق العمل - نظام Flare One */
import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { printReportElement } from '../lib/printBridge';
import { exportToCSV } from '../lib/exportUtils';
import {
    Users, Plus, Trash2, Printer, DollarSign, Clock, Search, Award, X,
    User, ArrowLeft, Wallet, Banknote, Calendar, FileText, Package,
    Check, Phone, CheckCircle2, XCircle, AlertCircle, RefreshCw, Scissors,
    CreditCard, ArrowUpRight, ChevronRight, BarChart2, AlertTriangle,
    WhatsAppIcon, StatementIcon, CustomEditIcon, TimeIcon, PhotoIcon,
    CustomTrashIcon, CustomPrinterIcon, Edit, Download
} from '../components/Icons';
import { Staff, StaffPayment } from '../types';
import { Card, Button, Input, ModalShell, ConfirmModal, EmptyState } from '../components/ui';

// قائمة المسميات الوظيفية الشائعة لتسهيل وتنسيق الاختيار
const PRESET_ROLES = [
    { id: 'Cashier', labelAr: 'كاشير / صراف', labelEn: 'Cashier', color: 'bg-primary-500/10 text-primary-500 border-primary-500/20' },
    { id: 'Sales', labelAr: 'بائع / موظف مبيعات', labelEn: 'Sales Representative', color: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' },
    { id: 'Barber', labelAr: 'مصفف / حلاق', labelEn: 'Barber / Stylist', color: 'bg-primary-500/10 text-primary-500 border-primary-500/20' },
    { id: 'Technician', labelAr: 'فني / صنايعي', labelEn: 'Technician', color: 'bg-rose-500/10 text-rose-500 border-rose-500/20' },
    { id: 'Receptionist', labelAr: 'استقبال وخدمة عملاء', labelEn: 'Receptionist', color: 'bg-sky-500/10 text-sky-500 border-sky-500/20' },
    { id: 'Manager', labelAr: 'مشرف / مدير فرع', labelEn: 'Manager / Supervisor', color: 'bg-rose-500/10 text-rose-500 border-rose-500/20' },
    { id: 'Accountant', labelAr: 'محاسب', labelEn: 'Accountant', color: 'bg-primary-500/10 text-primary-500 border-primary-500/20' },
    { id: 'Storekeeper', labelAr: 'أمين مخزن', labelEn: 'Storekeeper', color: 'bg-rose-500/10 text-rose-500 border-rose-500/20' },
    { id: 'Assistant', labelAr: 'مساعد / خدمات مساندة', labelEn: 'Assistant', color: 'bg-slate-500/10 text-slate-400 border-slate-500/20' },
];

export const StaffPage = () => {
    const { state, t, language, addStaff, updateStaff, deleteStaff, addStaffPayment, deleteStaffPayment, currentUser, addToast, formatDate, formatNumber } = useApp();
    const isAr = language === 'ar';

    // التبديل بين العرض العام (القائمة) والملف المالي والشخصي للموظف
    const [view, setView] = useState<'list' | 'profile'>('list');
    const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);

    // البحث والفلترة في القائمة الرئيسية
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'has_due' | 'has_advances'>('all');
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const layoutMode = 'table' as 'cards' | 'table';

    // تبويب العرض داخل الملف الشخصي للموظف
    const [profileTab, setProfileTab] = useState<'payroll' | 'invoices' | 'reservations' | 'custody'>('payroll');
    const [payrollTypeFilter, setPayrollTypeFilter] = useState<'all' | 'advance' | 'salary' | 'commission' | 'deduction'>('all');
    const [profileInvoiceSearch, setProfileInvoiceSearch] = useState('');

    // نموذج إضافة وتعديل موظف
    const [showStaffModal, setShowStaffModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const initialStaffForm = {
        id: '',
        name: '',
        phone: '',
        role: 'Cashier',
        services: [] as string[],
        locationIds: [] as string[],
        active: true,
        commissionType: 'none' as 'none' | 'daily' | 'percent' | 'fixed' | 'salary_commission',
        commissionValue: '' as string | number,
        baseSalary: '' as string | number,
        nationalId: '',
        address: ''
    };
    const [staffForm, setStaffForm] = useState(initialStaffForm);
    const [confirmModalData, setConfirmModalData] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

    // نموذج سحب السلفة (Advance Modal)
    const [showAdvanceModal, setShowAdvanceModal] = useState(false);
    const [advanceStaffId, setAdvanceStaffId] = useState<string>('');
    const [advanceAmount, setAdvanceAmount] = useState('');
    const [advanceMethod, setAdvanceMethod] = useState<'cash' | 'transfer' | 'card'>('cash');
    const [advanceNotes, setAdvanceNotes] = useState('');

    // نموذج تسجيل دفعة / راتب / تسوية (Payment Modal)
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [paymentStaffId, setPaymentStaffId] = useState<string>('');
    const [paymentAmount, setPaymentAmount] = useState('');
    const [paymentType, setPaymentType] = useState<'salary' | 'commission' | 'bonus' | 'advance'>('salary');
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer' | 'card'>('cash');
    const [paymentNotes, setPaymentNotes] = useState('');

    const [showDeductionModal, setShowDeductionModal] = useState(false);
    const [deductionStaffId, setDeductionStaffId] = useState<string>('');
    const [deductionAmount, setDeductionAmount] = useState('');
    const [deductionReason, setDeductionReason] = useState('');
    const [deductionDate, setDeductionDate] = useState('');

    // كشف حساب موظف للطباعة (Statement Print Modal)
    const [showStatementModal, setShowStatementModal] = useState(false);
    const [statementStaffId, setStatementStaffId] = useState<string>('');

    // إدارة العهدة والأدوات
    const [showToolsModal, setShowToolsModal] = useState(false);
    const [toolForm, setToolForm] = useState({ name: '', condition: 'New', notes: '' });
    const [staffTools, setStaffTools] = useState<Array<{ id: string; staffId: string; name: string; condition: string; assignedDate: string }>>(() => {
        try {
            const saved = localStorage.getItem('pro_staff_tools_v1');
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });

    React.useEffect(() => {
        try {
            localStorage.setItem('pro_staff_tools_v1', JSON.stringify(staffTools));
        } catch {}
    }, [staffTools]);

    // تقرير مسير الرواتب والمستحقات المجمعة
    const [showPayrollReports, setShowPayrollReports] = useState(false);

    // الموظف المختار حالياً
    const selectedStaff = useMemo(() => {
        return (state.staff || []).find(s => s.id === selectedStaffId) || null;
    }, [state.staff, selectedStaffId]);

    // حساب الحسابات المالية لكل موظف بشكل لحظي
    const staffFinancials = useMemo(() => {
        const map = new Map<string, {
            totalCommissions: number;
            totalAdvances: number;
            totalDeductions: number;
            totalSalaries: number;
            netDue: number;
            invoicesCount: number;
            invoicesTotal: number;
        }>();

        const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
        (state.staff || []).forEach(st => {
            const payments = (state.staffPayments || []).filter(p => p.staffId === st.id && (!p.locationId || String(p.locationId) === activeLocationId));
            const invoices = (state.invoices || []).filter(inv => inv.staffId === st.id && String(inv.locationId || '1') === activeLocationId);

            const totalCommissions = payments
                .filter(p => p.type === 'commission' || p.type === 'commission_reversal')
                .reduce((acc, p) => acc + (p.type === 'commission_reversal' ? -p.amount : p.amount), 0);

            const totalAdvances = payments
                .filter(p => p.type === 'advance')
                .reduce((acc, p) => acc + p.amount, 0);

            const totalDeductions = payments
                .filter(p => p.type === 'deduction')
                .reduce((acc, p) => acc + p.amount, 0);

            const totalSalaries = payments
                .filter(p => p.type === 'salary' || p.type === 'bonus')
                .reduce((acc, p) => acc + p.amount, 0);

            // صافي المستحق = العمولات المكتسبة - (السلف + الجزاءات + الرواتب والدفعات المصروفة)
            const netDue = Math.max(0, totalCommissions - (totalAdvances + totalDeductions + totalSalaries));
            const invoicesTotal = invoices.reduce((acc, inv) => acc + (inv.total || 0), 0);

            map.set(st.id, {
                totalCommissions,
                totalAdvances,
                totalDeductions,
                totalSalaries,
                netDue,
                invoicesCount: invoices.length,
                invoicesTotal
            });
        });

        return map;
    }, [state.staff, state.staffPayments, state.invoices]);

    // الإحصائيات العامة للمنشأة ككل (فريق العمل)
    const teamSummary = useMemo(() => {
        const total = (state.staff || []).length;
        const active = (state.staff || []).filter(s => s.active).length;

        let totalCommissions = 0;
        let totalAdvances = 0;
        let totalDeductions = 0;
        let totalNetDue = 0;
        let staffWithDue = 0;
        let staffWithAdvances = 0;

        staffFinancials.forEach(val => {
            totalCommissions += val.totalCommissions;
            totalAdvances += val.totalAdvances;
            totalDeductions += (val.totalDeductions || 0);
            totalNetDue += val.netDue;
            if (val.netDue > 0) staffWithDue++;
            if (val.totalAdvances > 0) staffWithAdvances++;
        });

        return {
            total,
            active,
            inactive: total - active,
            totalCommissions,
            totalAdvances,
            totalDeductions,
            totalNetDue,
            staffWithDue,
            staffWithAdvances
        };
    }, [state.staff, staffFinancials]);

    // فلترة الموظفين بالقائمة
    const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const filteredStaff = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return (state.staff || []).filter(s => {
            if (s.locationIds && s.locationIds.length > 0 && !s.locationIds.includes(activeLocationId)) return false;
            const fin = staffFinancials.get(s.id);
            if (statusFilter === 'active' && !s.active) return false;
            if (statusFilter === 'inactive' && s.active) return false;
            if (statusFilter === 'has_due' && (!fin || fin.netDue <= 0)) return false;
            if (statusFilter === 'has_advances' && (!fin || fin.totalAdvances <= 0)) return false;
            if (roleFilter !== 'all' && s.role !== roleFilter) return false;
            if (!q) return true;
            return (
                (s.name || '').toLowerCase().includes(q) ||
                (s.phone || '').includes(q) ||
                (s.role || '').toLowerCase().includes(q)
            );
        });
    }, [state.staff, searchQuery, statusFilter, roleFilter, staffFinancials, activeLocationId]);

    // فتح مودال إضافة موظف
    const handleOpenAddModal = () => {
        setIsEditing(false);
        setStaffForm(initialStaffForm);
        setShowStaffModal(true);
    };

    // فتح مودال التعديل
    const handleOpenEditModal = (staff: Staff) => {
        const hasComm = Number(staff.commissionValue) > 0;
        setStaffForm({
            id: staff.id,
            name: staff.name,
            phone: staff.phone || '',
            role: staff.role || 'Cashier',
            services: staff.services || [],
            locationIds: staff.locationIds || [],
            active: staff.active !== false,
            commissionType: (staff.commissionType || (hasComm ? 'percent' : 'none')) as any,
            commissionValue: hasComm ? staff.commissionValue! : '',
            baseSalary: Number(staff.baseSalary) > 0 ? staff.baseSalary! : '',
            nationalId: staff.nationalId || '',
            address: staff.address || ''
        });
        setIsEditing(true);
        setShowStaffModal(true);
    };

    // حفظ بيانات الموظف
    const handleSaveStaff = () => {
        if (!staffForm.name.trim()) {
            addToast(isAr ? 'يرجى كتابة اسم الموظف' : 'Staff name is required', 'error');
            return;
        }

        const commVal = staffForm.commissionType === 'none'
            ? 0
            : (parseFloat(String(staffForm.commissionValue)) || 0);

        const payload: Staff = {
            id: isEditing ? staffForm.id : crypto.randomUUID(),
            name: staffForm.name.trim(),
            phone: staffForm.phone.trim(),
            role: staffForm.role || 'Cashier',
            services: staffForm.services,
            locationIds: staffForm.locationIds,
            active: staffForm.active,
            commissionType: staffForm.commissionType === 'none' ? undefined : staffForm.commissionType,
            commissionValue: commVal,
            baseSalary: staffForm.commissionType === 'salary_commission' ? (parseFloat(String(staffForm.baseSalary)) || 0) : undefined,
            dailyRate: staffForm.commissionType === 'daily' ? commVal : undefined,
            nationalId: staffForm.nationalId?.trim(),
            address: staffForm.address?.trim()
        };

        if (isEditing) {
            updateStaff(payload);
            addToast(isAr ? 'تم تحديث بيانات الموظف بنجاح' : 'Staff updated successfully', 'success');
        } else {
            addStaff(payload);
            addToast(isAr ? 'تم إضافة الموظف الجديد بنجاح' : 'Staff added successfully', 'success');
        }

        setShowStaffModal(false);
        setIsEditing(false);
        setStaffForm(initialStaffForm);
    };

    // حذف موظف مع تأكيد
    const handleDeleteStaff = (staff: Staff) => {
        setConfirmModalData({
            title: isAr ? 'تأكيد حذف الموظف' : 'Confirm Delete Staff',
            message: isAr ? `هل أنت متأكد من حذف الموظف "${staff.name}" نهائياً من النظام؟` : `Delete staff member "${staff.name}"?`,
            onConfirm: () => {
                deleteStaff(staff.id);
                addToast(isAr ? 'تم حذف الموظف من النظام' : 'Staff deleted', 'info');
                if (selectedStaffId === staff.id) {
                    setView('list');
                    setSelectedStaffId(null);
                }
                setConfirmModalData(null);
            }
        });
    };

    // تبديل حالة نشط / غير نشط بنقرة واحدة سريعة
    const handleToggleActive = (staff: Staff) => {
        const nextActive = !staff.active;
        updateStaff({ ...staff, active: nextActive });
        addToast(
            nextActive
                ? (isAr ? `الموظف "${staff.name}" أصبح الآن نشطاً` : `${staff.name} is now active`)
                : (isAr ? `تم تحويل الموظف "${staff.name}" إلى غير نشط` : `${staff.name} is now inactive`),
            'info'
        );
    };

    // فتح مودال سحب سلفة
    const handleOpenAdvanceModal = (staffId?: string) => {
        const defaultId = staffId || selectedStaffId || (filteredStaff[0]?.id || (state.staff && state.staff[0]?.id) || '');
        setAdvanceStaffId(defaultId);
        setAdvanceAmount('');
        setAdvanceMethod('cash');
        setAdvanceNotes('');
        setShowAdvanceModal(true);
    };

    // تنفيذ سحب سلفة
    const handleConfirmAdvance = () => {
        const amt = parseFloat(advanceAmount);
        const targetStaff = (state.staff || []).find(s => s.id === (advanceStaffId || (state.staff && state.staff[0]?.id))) || selectedStaff || (state.staff && state.staff[0]);

        if (!targetStaff) {
            addToast(isAr ? 'يرجى اختيار الموظف أولاً' : 'Select staff member', 'error');
            return;
        }
        if (!amt || amt <= 0) {
            addToast(isAr ? 'يرجى إدخال مبلغ السلفة بشكل صحيح' : 'Enter valid advance amount', 'error');
            return;
        }

        addStaffPayment({
            id: crypto.randomUUID(),
            staffId: targetStaff.id,
            staffName: targetStaff.name,
            amount: amt,
            type: 'advance',
            method: advanceMethod,
            notes: advanceNotes.trim() || (isAr ? 'سحب سلفة نقدية' : 'Advance payment'),
            date: new Date().toISOString().split('T')[0],
            timestamp: Date.now(),
            createdBy: currentUser?.username || 'Admin'
        });

        setShowAdvanceModal(false);
        setAdvanceAmount('');
        setAdvanceNotes('');
        addToast(
            isAr
                ? `تم تسجيل سلفة بمبلغ ${formatNumber(amt)} ج.م للموظف "${targetStaff.name}"`
                : `Advance of ${amt} EGP recorded for ${targetStaff.name}`,
            'success'
        );
    };

    // فتح مودال تسجيل دفعة / راتب / تسوية
    const handleOpenPaymentModal = (staffId?: string, defaultType: 'salary' | 'commission' | 'bonus' = 'salary', prefilledAmount?: number) => {
        const targetId = staffId || selectedStaffId || (filteredStaff[0]?.id || (state.staff && state.staff[0]?.id) || '');
        setPaymentStaffId(targetId);
        setPaymentType(defaultType);
        setPaymentAmount(prefilledAmount && prefilledAmount > 0 ? String(prefilledAmount) : '');
        setPaymentMethod('cash');
        setPaymentNotes(
            prefilledAmount && prefilledAmount > 0
                ? (isAr ? 'تصفية عمولات ومستحقات المبيعات' : 'Due balance settlement')
                : defaultType === 'commission'
                    ? (isAr ? 'تصفية عمولات ومستحقات المبيعات' : 'Commission settlement')
                    : ''
        );
        setShowPaymentModal(true);
    };

    // تنفيذ تسجيل الدفعة
    const handleConfirmPayment = () => {
        const amt = parseFloat(paymentAmount);
        const targetStaff = (state.staff || []).find(s => s.id === (paymentStaffId || (state.staff && state.staff[0]?.id))) || selectedStaff || (state.staff && state.staff[0]);

        if (!targetStaff) {
            addToast(isAr ? 'يرجى اختيار الموظف أولاً' : 'Select staff member', 'error');
            return;
        }

        if (!amt || amt <= 0) {
            addToast(isAr ? 'يرجى كتابة المبلغ المصروف' : 'Enter valid amount', 'error');
            return;
        }

        addStaffPayment({
            id: crypto.randomUUID(),
            staffId: targetStaff.id,
            staffName: targetStaff.name,
            amount: amt,
            type: paymentType,
            method: paymentMethod,
            notes: paymentNotes.trim(),
            date: new Date().toISOString().split('T')[0],
            timestamp: Date.now(),
            createdBy: currentUser?.username || 'Admin'
        });

        setShowPaymentModal(false);
        setPaymentAmount('');
        setPaymentNotes('');
        addToast(
            isAr
                ? `تم تسجيل صرف ${formatNumber(amt)} ج.م للموظف "${targetStaff.name}"`
                : `Payment of ${amt} EGP recorded for ${targetStaff.name}`,
            'success'
        );
    };

    // فتح مودال تسجيل جزاء / خصم
    const handleOpenDeductionModal = (staffId?: string) => {
        const defaultId = staffId || selectedStaffId || (filteredStaff[0]?.id || (state.staff && state.staff[0]?.id) || '');
        setDeductionStaffId(defaultId);
        setDeductionAmount('');
        setDeductionReason('');
        setDeductionDate(new Date().toISOString().split('T')[0]);
        setShowDeductionModal(true);
    };

    // تنفيذ تسجيل الجزاء / الخصم
    const handleConfirmDeduction = () => {
        const amt = parseFloat(deductionAmount);
        const targetStaff = (state.staff || []).find(s => s.id === (deductionStaffId || (state.staff && state.staff[0]?.id))) || selectedStaff || (state.staff && state.staff[0]);

        if (!targetStaff) {
            addToast(isAr ? 'يرجى اختيار الموظف أولاً' : 'Select staff member', 'error');
            return;
        }
        if (!amt || amt <= 0) {
            addToast(isAr ? 'يرجى إدخال مبلغ الجزاء بشكل صحيح' : 'Enter valid deduction amount', 'error');
            return;
        }

        const dateObj = deductionDate ? new Date(deductionDate) : new Date();

        addStaffPayment({
            id: crypto.randomUUID(),
            staffId: targetStaff.id,
            staffName: targetStaff.name,
            amount: amt,
            type: 'deduction',
            method: 'cash',
            notes: deductionReason.trim() || (isAr ? 'جزاء / خصم إداري' : 'Administrative penalty/deduction'),
            date: deductionDate || new Date().toISOString().split('T')[0],
            timestamp: dateObj.getTime() || Date.now(),
            createdBy: currentUser?.username || 'Admin'
        });

        setShowDeductionModal(false);
        setDeductionAmount('');
        setDeductionReason('');
        addToast(
            isAr
                ? `تم تسجيل جزاء بمبلغ ${formatNumber(amt)} ج.م على الموظف "${targetStaff.name}" بنجاح`
                : `Deduction of ${amt} EGP recorded for ${targetStaff.name}`,
            'success'
        );
    };

    // طباعة فاتورة / إيصال مسير راتب واستحقاقات الموظف (Salary Slip)
    const handlePrintSalarySlip = (staff: Staff) => {
        const fin = staffFinancials.get(staff.id);
        const payments = (state.staffPayments || []).filter(p => p.staffId === staff.id && (!p.locationId || String(p.locationId) === activeLocationId));
        const advances = payments.filter(p => p.type === 'advance');
        const deductions = payments.filter(p => p.type === 'deduction');

        printStaffPayslipThermal(
            {
                staff: {
                    id: staff.id,
                    name: staff.name,
                    role: getRoleLabel(staff.role),
                    phone: staff.phone,
                    nationalId: staff.nationalId,
                    commissionValue: staff.commissionValue,
                    commissionType: staff.commissionType,
                },
                totalSalaries: fin?.totalSalaries || 0,
                totalCommissions: fin?.totalCommissions || 0,
                totalAdvances: fin?.totalAdvances || 0,
                totalDeductions: fin?.totalDeductions || 0,
                netDue: fin?.netDue || 0,
                invoicesCount: fin?.invoicesCount || 0,
                advancesList: advances.map(a => ({ amount: a.amount, notes: a.notes, date: a.date })),
                deductionsList: deductions.map(d => ({ amount: d.amount, notes: d.notes, date: d.date })),
            },
            {
                shopName: state.settings.shopName,
                phone: state.settings.phone,
                address: state.settings.address,
            }
        );
    };

    // فتح مودال كشف الحساب
    const handleOpenStatement = (staffId?: string) => {
        const targetId = staffId || selectedStaffId || (filteredStaff[0]?.id || (state.staff && state.staff[0]?.id) || '');
        setStatementStaffId(targetId);
        setShowStatementModal(true);
    };

    // إضافة عهدة
    const handleAddTool = () => {
        const targetId = selectedStaffId || statementStaffId || (state.staff && state.staff[0]?.id);
        if (!targetId || !toolForm.name.trim()) {
            addToast(isAr ? 'يرجى إدخال اسم الأداة أو العهدة' : 'Enter tool name', 'error');
            return;
        }
        const newTool = {
            id: crypto.randomUUID(),
            staffId: targetId,
            name: toolForm.name.trim(),
            condition: toolForm.condition,
            assignedDate: new Date().toISOString().split('T')[0]
        };
        setStaffTools(prev => [...prev, newTool]);
        setToolForm({ name: '', condition: 'New', notes: '' });
        setShowToolsModal(false);
        addToast(isAr ? 'تم تسليم العهدة وتسجيلها للموظف' : 'Tool assigned to staff', 'success');
    };

    // حذف عهدة
    const handleDeleteTool = (toolId: string) => {
        setConfirmModalData({
            title: isAr ? 'تأكيد استرجاع / إزالة العهدة' : 'Confirm Custody Removal',
            message: isAr ? 'هل أنت متأكد من استرجاع / إزالة هذه العهدة المسجلة للموظف؟' : 'Return / remove this custody item?',
            onConfirm: () => {
                setStaffTools(prev => prev.filter(t => t.id !== toolId));
                addToast(isAr ? 'تم إزالة العهدة' : 'Custody item removed', 'info');
                setConfirmModalData(null);
            }
        });
    };

    // بيانات الموظف المختار التفصيلية (معزولة على مستوى الفرع الحالي)
    const staffPaymentsList = useMemo(() => {
        if (!selectedStaffId) return [];
        let list = (state.staffPayments || []).filter(p => p.staffId === selectedStaffId && (!p.locationId || String(p.locationId) === activeLocationId));
        if (payrollTypeFilter !== 'all') {
            list = list.filter(p => p.type === payrollTypeFilter);
        }
        return list.sort((a, b) => b.timestamp - a.timestamp);
    }, [state.staffPayments, selectedStaffId, payrollTypeFilter, activeLocationId]);

    const staffInvoicesList = useMemo(() => {
        if (!selectedStaffId) return [];
        let list = (state.invoices || []).filter(i => i.staffId === selectedStaffId && String(i.locationId || '1') === activeLocationId);
        if (profileInvoiceSearch.trim()) {
            const q = profileInvoiceSearch.trim().toLowerCase();
            list = list.filter(i =>
                String(i.id).toLowerCase().includes(q) ||
                (i.customerName || '').toLowerCase().includes(q) ||
                (i.items || []).some(item => (item.name || '').toLowerCase().includes(q))
            );
        }
        return list.sort((a, b) => b.timestamp - a.timestamp);
    }, [state.invoices, selectedStaffId, profileInvoiceSearch, activeLocationId]);

    const staffReservationsList = useMemo(() => {
        if (!selectedStaffId) return [];
        return (state.reservations || [])
            .filter(r => r.staffId === selectedStaffId && (!r.locationId || String(r.locationId) === activeLocationId))
            .sort((a, b) => b.date.localeCompare(a.date));
    }, [state.reservations, selectedStaffId, activeLocationId]);

    const currentStaffFin = selectedStaffId ? staffFinancials.get(selectedStaffId) : null;
    const statementStaff = useMemo(() => {
        const id = statementStaffId || selectedStaffId;
        return (state.staff || []).find(s => s.id === id) || null;
    }, [state.staff, statementStaffId, selectedStaffId]);
    const statementStaffFin = statementStaff ? staffFinancials.get(statementStaff.id) : null;

    // الحصول على نص المسمى الوظيفي بالعربية
    const getRoleLabel = (roleId?: string) => {
        const found = PRESET_ROLES.find(r => r.id.toLowerCase() === (roleId || '').toLowerCase());
        return found ? (isAr ? found.labelAr : found.labelEn) : (roleId || (isAr ? 'موظف' : 'Staff'));
    };

    const getRoleColor = (roleId?: string) => {
        const found = PRESET_ROLES.find(r => r.id.toLowerCase() === (roleId || '').toLowerCase());
        return found ? found.color : 'bg-slate-700/60 text-slate-300 border-slate-600';
    };

    return (
        <div className="space-y-6 animate-fade-in pb-16 text-right" dir={isAr ? 'rtl' : 'ltr'}>
            {/* ─────────────────────────────────────────────────────────────────────────────
                1. عرض الملف الشخصي والمالي للموظف (PROFILE VIEW)
               ───────────────────────────────────────────────────────────────────────────── */}
            {view === 'profile' && selectedStaff ? (
                <div className="space-y-6">
                    {/* ترويسة الرجوع ومعلومات الموظف */}
                    <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3.5">
                                <button
                                    type="button"
                                    onClick={() => setView('list')}
                                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-all cursor-pointer"
                                    title={isAr ? 'العودة لقائمة الموظفين' : 'Back to staff list'}
                                >
                                    <ArrowLeft size={18} className={isAr ? 'rotate-180' : ''} />
                                </button>

                                <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                                    selectedStaff.role === 'Manager'
                                        ? 'bg-amber-400/20 border-amber-400/50 text-amber-600 dark:text-amber-400'
                                        : 'bg-primary-500/15 border-primary-500/30 text-primary-600 dark:text-primary-300'
                                }`}>
                                    <User size={24} />
                                </div>

                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{selectedStaff.name}</h2>
                                        <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${getRoleColor(selectedStaff.role)}`}>
                                            {getRoleLabel(selectedStaff.role)}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleToggleActive(selectedStaff)}
                                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${selectedStaff.active ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20' : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'}`}
                                            title={isAr ? 'انقر لتغيير الحالة' : 'Toggle active'}
                                        >
                                            {selectedStaff.active ? (isAr ? 'على رأس العمل (نشط)' : 'Active') : (isAr ? 'غير نشط / إجازة' : 'Inactive')}
                                        </button>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                                        {selectedStaff.phone && (
                                            <span className="flex items-center gap-2 font-mono">
                                                <span className="flex items-center gap-1">
                                                    <Phone size={12} className="text-slate-400" />
                                                    <span>{selectedStaff.phone}</span>
                                                </span>
                                                <a
                                                    href={`https://wa.me/20${selectedStaff.phone.replace(/\D/g, '').replace(/^0+/, '')}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 transition-all"
                                                    title={isAr ? 'مراسلة واتساب' : 'WhatsApp'}
                                                >
                                                    <WhatsAppIcon size={14} />
                                                    <span>واتساب</span>
                                                </a>
                                            </span>
                                        )}
                                        <span>•</span>
                                        <span>
                                            {selectedStaff.commissionType === 'daily'
                                                ? `${isAr ? 'نظام اليومية:' : 'Daily Wage:'} ${selectedStaff.commissionValue || selectedStaff.dailyRate || 0} ج.م / يوم`
                                                : (Number(selectedStaff.commissionValue) > 0 && selectedStaff.commissionType !== 'none')
                                                    ? (selectedStaff.commissionType === 'fixed'
                                                        ? `${isAr ? 'عمولة ثابتة:' : 'Commission:'} ${selectedStaff.commissionValue} ج.م / فاتورة`
                                                        : `${isAr ? 'عمولة نسبة:' : 'Commission:'} ${selectedStaff.commissionValue}% على الفاتورة`)
                                                    : (isAr ? 'بدون عمولة مبيعات' : 'No Commission')}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* أزرار الملف الإدارية (كشف حساب + تعديل) */}
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => handleOpenStatement(selectedStaff.id)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                                    title={isAr ? 'كشف حساب' : 'Statement'}
                                >
                                    <StatementIcon size={15} />
                                    <span>{isAr ? 'كشف حساب' : 'Statement'}</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleOpenEditModal(selectedStaff)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                                    title={isAr ? 'تعديل بيانات الموظف' : 'Edit staff'}
                                >
                                    <CustomEditIcon size={14} />
                                    <span>{isAr ? 'تعديل' : 'Edit'}</span>
                                </button>
                            </div>
                        </div>

                        {/* شريط الإجراءات المالية للموظف */}
                        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => handleOpenPaymentModal(selectedStaff.id, 'salary')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-primary-600 hover:bg-primary-700 text-white cursor-pointer transition-colors shadow-xs"
                            >
                                <Wallet size={15} />
                                <span>{isAr ? 'صرف راتب / دفعة' : 'Pay Salary'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleOpenAdvanceModal(selectedStaff.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                            >
                                <Banknote size={15} className="text-amber-500" />
                                <span>{isAr ? 'سلفة' : 'Advance'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleOpenDeductionModal(selectedStaff.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                            >
                                <AlertCircle size={15} className="text-rose-500" />
                                <span>{isAr ? 'خصم / جزاء' : 'Penalty'}</span>
                            </button>

                            {currentStaffFin && currentStaffFin.netDue > 0 && (
                                <button
                                    type="button"
                                    onClick={() => handleOpenPaymentModal(selectedStaff.id, 'salary', currentStaffFin.netDue)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-colors shadow-xs"
                                    title={isAr ? 'صرف وتصفية كامل المبلغ الصافي المستحق للموظف' : 'Settle remaining due balance'}
                                >
                                    <Check size={14} />
                                    <span>{isAr ? `تصفية المستحق (${formatNumber(currentStaffFin.netDue)} ج.م)` : `Settle (${currentStaffFin.netDue})`}</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* لوحة الملخص المالي الموحدة (5 بطاقات متناسقة) */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                        {/* صافي المستحق للصرف */}
                        <div className={`col-span-2 sm:col-span-1 rounded-2xl p-4 border flex flex-col justify-between gap-1.5 ${
                            currentStaffFin && currentStaffFin.netDue > 0
                                ? 'bg-primary-50/50 dark:bg-primary-950/25 border-primary-500/40'
                                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/70'
                        }`}>
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                                <span>{isAr ? 'صافي المستحق' : 'Net Due'}</span>
                                <Wallet size={15} className={currentStaffFin && currentStaffFin.netDue > 0 ? 'text-primary-500' : 'text-slate-400'} />
                            </div>
                            <div className={`font-mono tabular-nums text-2xl font-extrabold ${
                                currentStaffFin && currentStaffFin.netDue > 0
                                    ? 'text-primary-600 dark:text-primary-400'
                                    : 'text-slate-900 dark:text-white'
                            }`}>
                                {formatNumber(currentStaffFin?.netDue || 0)} <span className="text-xs font-normal text-slate-400">ج.م</span>
                            </div>
                            <div className="text-[11px] font-semibold text-slate-400">
                                {currentStaffFin && currentStaffFin.netDue > 0
                                    ? (isAr ? 'مستحق للصرف' : 'Payable')
                                    : (isAr ? 'الحساب مسوّى' : 'Settled')}
                            </div>
                        </div>

                        {/* المبيعات */}
                        <div className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 p-4 flex flex-col justify-between gap-1.5">
                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                <span>{isAr ? 'المبيعات' : 'Sales'}</span>
                                <DollarSign size={15} className="text-primary-500 shrink-0" />
                            </div>
                            <div className="font-mono tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                                {formatNumber(currentStaffFin?.invoicesTotal || 0)} <span className="text-[11px] font-normal text-slate-400">ج.م</span>
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                                {currentStaffFin?.invoicesCount || 0} {isAr ? 'فاتورة' : 'inv'}
                            </div>
                        </div>

                        {/* العمولات */}
                        <div className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 p-4 flex flex-col justify-between gap-1.5">
                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                <span>{isAr ? 'العمولات' : 'Commissions'}</span>
                                <Award size={15} className="text-emerald-500 shrink-0" />
                            </div>
                            <div className={`font-mono tabular-nums text-xl font-extrabold ${(currentStaffFin?.totalCommissions || 0) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                {formatNumber(currentStaffFin?.totalCommissions || 0)} <span className="text-[11px] font-normal text-slate-400">ج.م</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                                {isAr ? 'مكتسبة' : 'earned'}
                            </div>
                        </div>

                        {/* السلف */}
                        <div className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 p-4 flex flex-col justify-between gap-1.5">
                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                <span>{isAr ? 'السلف' : 'Advances'}</span>
                                <Banknote size={15} className="text-amber-500 shrink-0" />
                            </div>
                            <div className={`font-mono tabular-nums text-xl font-extrabold ${(currentStaffFin?.totalAdvances || 0) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                {formatNumber(currentStaffFin?.totalAdvances || 0)} <span className="text-[11px] font-normal text-slate-400">ج.م</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                                {isAr ? 'مسحوبة' : 'drawn'}
                            </div>
                        </div>

                        {/* الجزاءات */}
                        <div className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 p-4 flex flex-col justify-between gap-1.5">
                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                <span>{isAr ? 'الجزاءات' : 'Penalties'}</span>
                                <AlertTriangle size={15} className="text-rose-500 shrink-0" />
                            </div>
                            <div className={`font-mono tabular-nums text-xl font-extrabold ${(currentStaffFin?.totalDeductions || 0) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                {formatNumber(currentStaffFin?.totalDeductions || 0)} <span className="text-[11px] font-normal text-slate-400">ج.م</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                                {isAr ? 'خصومات' : 'deductions'}
                            </div>
                        </div>
                    </div>

                    {/* أزرار التبويبات الداخلية الهادئة */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-2xl w-full border border-slate-200/70 dark:border-slate-700/60">
                        <button
                            type="button"
                            onClick={() => setProfileTab('payroll')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-2 ${
                                profileTab === 'payroll'
                                    ? 'bg-primary-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                        >
                            <Wallet size={14} />
                            <span>{isAr ? 'سجل المدفوعات والسلف' : 'Payroll & Advances'}</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-normal ${
                                profileTab === 'payroll'
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}>
                                {staffPaymentsList.length}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setProfileTab('invoices')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-2 ${
                                profileTab === 'invoices'
                                    ? 'bg-primary-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                        >
                            <FileText size={14} />
                            <span>{isAr ? 'فواتير ومبيعات الموظف' : 'Invoices & Sales'}</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-normal ${
                                profileTab === 'invoices'
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}>
                                {staffInvoicesList.length}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setProfileTab('reservations')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-2 ${
                                profileTab === 'reservations'
                                    ? 'bg-primary-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                        >
                            <Calendar size={14} />
                            <span>{isAr ? 'الحجوزات والمهام' : 'Reservations'}</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-normal ${
                                profileTab === 'reservations'
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}>
                                {staffReservationsList.length}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setProfileTab('custody')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-2 ${
                                profileTab === 'custody'
                                    ? 'bg-primary-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                        >
                            <Package size={14} />
                            <span>{isAr ? 'العهدة والأدوات' : 'Custody & Tools'}</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-normal ${
                                profileTab === 'custody'
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}>
                                {staffTools.filter(t => t.staffId === selectedStaff.id).length}
                            </span>
                        </button>
                    </div>

                    {/* 1. تبويب المدفوعات والسلف */}
                    {profileTab === 'payroll' && (
                        <Card className="border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-800/80 p-5">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-700/60">
                                <div>
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                        {isAr ? 'سجل الحركات النقدية والرواتب والسلف' : 'Staff Cash Movements & Payroll'}
                                    </h3>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                    {[
                                        { id: 'all', label: isAr ? 'الكل' : 'All' },
                                        { id: 'salary', label: isAr ? 'الرواتب' : 'Salaries' },
                                        { id: 'advance', label: isAr ? 'السلف' : 'Advances' },
                                        { id: 'commission', label: isAr ? 'العمولات' : 'Commissions' },
                                        { id: 'deduction', label: isAr ? 'الجزاءات' : 'Penalties' },
                                    ].map(tab => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setPayrollTypeFilter(tab.id as any)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                                payrollTypeFilter === tab.id
                                                    ? 'bg-primary-600 text-white'
                                                    : 'bg-slate-100 dark:bg-slate-900/60 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold">
                                            <th className="py-3 px-3">{isAr ? 'التاريخ والوقت' : 'Date'}</th>
                                            <th className="py-3 px-3">{isAr ? 'نوع الحركة' : 'Type'}</th>
                                            <th className="py-3 px-3">{isAr ? 'المبلغ' : 'Amount'}</th>
                                            <th className="py-3 px-3">{isAr ? 'طريقة الدفع' : 'Method'}</th>
                                            <th className="py-3 px-3">{isAr ? 'البيان والملاحظات' : 'Notes'}</th>
                                            <th className="py-3 px-3">{isAr ? 'المسجل' : 'Recorded By'}</th>
                                            <th className="py-3 px-3 text-center">{isAr ? 'حذف' : 'Delete'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                                        {staffPaymentsList.map(pay => {
                                            const isAdv = pay.type === 'advance';
                                            const isComm = pay.type === 'commission';
                                            const isRev = pay.type === 'commission_reversal';
                                            const isSal = pay.type === 'salary';

                                            return (
                                                <tr key={pay.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                                    <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                                                        {formatDate(pay.timestamp)}
                                                    </td>
                                                    <td className="py-3 px-3 whitespace-nowrap">
                                                        <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                                            isAdv
                                                                ? 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                                                                : isComm
                                                                ? 'bg-primary-500/10 text-primary-400 border-primary-500/20'
                                                                : isRev
                                                                ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                                                : isSal
                                                                ? 'bg-primary-500/10 text-primary-400 border-primary-500/20'
                                                                : 'bg-slate-700/60 text-slate-300 border-slate-600'
                                                        }`}>
                                                            {isAdv ? (isAr ? 'سحب سلفة' : 'Advance') :
                                                             isComm ? (isAr ? 'صرف عمولة' : 'Commission') :
                                                             isRev ? (isAr ? 'استرداد عمولة مرتجع' : 'Commission Reversal') :
                                                             isSal ? (isAr ? 'راتب دوري' : 'Salary') :
                                                             (isAr ? 'مكافأة' : 'Bonus')}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-3 font-mono font-bold whitespace-nowrap">
                                                        <span className={isAdv ? 'text-rose-500' : isRev ? 'text-rose-500' : 'text-slate-800 dark:text-slate-100'}>
                                                            {isRev ? '-' : ''}{formatNumber(pay.amount)} ج.م
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                                                        {pay.method === 'cash' ? (isAr ? 'نقداً (من الخزينة)' : 'Cash') :
                                                         pay.method === 'transfer' ? (isAr ? 'تحويل بنكي / محفظة' : 'Bank Transfer') :
                                                         (isAr ? 'بطاقة بنكية' : 'Card')}
                                                    </td>
                                                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                                                        {pay.notes || '—'}
                                                    </td>
                                                    <td className="py-3 px-3 text-slate-400 text-[11px]">
                                                        {pay.createdBy || 'Admin'}
                                                    </td>
                                                    <td className="py-3 px-3 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setConfirmModalData({
                                                                    title: isAr ? 'تأكيد حذف القيد المالي' : 'Confirm Delete Payment',
                                                                    message: isAr ? 'هل أنت متأكد من حذف هذا القيد المالي نهائياً؟' : 'Delete this payment record?',
                                                                    onConfirm: () => {
                                                                        deleteStaffPayment(pay.id);
                                                                        addToast(isAr ? 'تم حذف القيد' : 'Payment record removed', 'info');
                                                                        setConfirmModalData(null);
                                                                    }
                                                                });
                                                            }}
                                                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                            title={isAr ? 'حذف القيد' : 'Delete'}
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {staffPaymentsList.length === 0 && (
                                            <tr>
                                                <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                                                    {isAr ? 'لا توجد أي مسحوبات أو سلف أو مدفوعات مسجلة لهذا الموظف حتى الآن.' : 'No payment records for this staff yet.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    )}

                    {/* 2. تبويب فواتير ومبيعات الموظف */}
                    {profileTab === 'invoices' && (
                        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                                        {isAr ? 'سجل الفواتير والمبيعات المنفذة' : 'Invoices Handled by Staff'}
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {isAr ? `إجمالي ${staffInvoicesList.length} فاتورة بقيمة ${formatNumber(currentStaffFin?.invoicesTotal || 0)} ج.م` : 'Invoices linked to this staff member'}
                                    </p>
                                </div>

                                <div className="relative min-w-[200px]">
                                    <Search size={14} className="absolute inset-y-0 start-3 my-auto text-slate-400 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={profileInvoiceSearch}
                                        onChange={(e) => setProfileInvoiceSearch(e.target.value)}
                                        placeholder={isAr ? 'بحث في الفواتير أو العملاء...' : 'Search invoices...'}
                                        className="w-full ps-8 pe-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500"
                                    />
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold">
                                            <th className="py-3 px-3">{isAr ? 'رقم الفاتورة' : 'Invoice #'}</th>
                                            <th className="py-3 px-3">{isAr ? 'التاريخ' : 'Date'}</th>
                                            <th className="py-3 px-3">{isAr ? 'اسم العميل' : 'Customer'}</th>
                                            <th className="py-3 px-3">{isAr ? 'الإجمالي' : 'Total'}</th>
                                            <th className="py-3 px-3">{isAr ? 'طريقة الدفع' : 'Payment'}</th>
                                            <th className="py-3 px-3">{isAr ? 'الأصناف والخدمات' : 'Items'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                                        {staffInvoicesList.map(inv => (
                                            <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                                <td className="py-3 px-3 font-mono font-bold text-emerald-500">
                                                    #{inv.id}
                                                </td>
                                                <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                                                    {inv.date}
                                                </td>
                                                <td className="py-3 px-3 text-slate-800 dark:text-slate-200 font-bold">
                                                    {inv.customerName || (isAr ? 'عميل نقدي' : 'Cash Client')}
                                                </td>
                                                <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white">
                                                    {formatNumber(inv.total)} ج.م
                                                </td>
                                                <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                                                    {inv.paymentMethod === 'cash' ? (isAr ? 'نقداً' : 'Cash') :
                                                     inv.paymentMethod === 'card' ? (isAr ? 'بطاقة/فيزا' : 'Card') :
                                                     inv.paymentMethod === 'credit' ? (isAr ? 'آجل' : 'Credit') : inv.paymentMethod}
                                                </td>
                                                <td className="py-3 px-3 text-slate-500 text-[11px] max-w-xs truncate">
                                                    {(inv.items || []).map(i => i.name).join(', ')}
                                                </td>
                                            </tr>
                                        ))}
                                        {staffInvoicesList.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                                                    {isAr ? 'لم يتم ربط أي فواتير بيع بهذا الموظف حتى الآن.' : 'No invoices associated with this staff yet.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    )}

                    {/* 3. تبويب الحجوزات والمهام */}
                    {profileTab === 'reservations' && (
                        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                                        {isAr ? 'سجل الحجوزات والمواعيد' : 'Staff Reservations'}
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {isAr ? 'المواعيد والحجوزات المجدولة مع العملاء' : 'Scheduled client bookings'}
                                    </p>
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold">
                                            <th className="py-3 px-3">{isAr ? 'التاريخ' : 'Date'}</th>
                                            <th className="py-3 px-3">{isAr ? 'الوقت' : 'Time'}</th>
                                            <th className="py-3 px-3">{isAr ? 'اسم العميل' : 'Customer'}</th>
                                            <th className="py-3 px-3">{isAr ? 'الخدمة' : 'Service'}</th>
                                            <th className="py-3 px-3">{isAr ? 'الحالة' : 'Status'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                                        {staffReservationsList.map(r => (
                                            <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                                <td className="py-3 px-3 font-mono">{r.date}</td>
                                                <td className="py-3 px-3 font-mono">{r.time}</td>
                                                <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200">{r.customerName}</td>
                                                <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{r.serviceName || '—'}</td>
                                                <td className="py-3 px-3">
                                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                                        r.status === 'confirmed' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                                                        r.status === 'completed' ? 'bg-primary-500/10 text-primary-400 border border-primary-500/20' :
                                                        'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                                    }`}>
                                                        {t(r.status)}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                        {staffReservationsList.length === 0 && (
                                            <tr>
                                                <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                                                    {isAr ? 'لا توجد حجوزات مسجلة لهذا الموظف.' : 'No reservations recorded.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    )}

                    {/* 4. تبويب العهدة والأدوات */}
                    {profileTab === 'custody' && (
                        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                <div>
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                        {isAr ? 'الأدوات والعهدة المسلمة' : 'Staff Custody & Equipment'}
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {isAr ? 'تتبع الأجهزة والأدوات المسلمة في حوزة الموظف' : 'Track equipment assigned to this staff member'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowToolsModal(true)}
                                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-all shadow-xs flex items-center gap-1.5"
                                >
                                    <Plus size={14} />
                                    <span>{isAr ? 'تسليم عهدة جديدة' : 'Assign Tool'}</span>
                                </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                {staffTools.filter(t => t.staffId === selectedStaff.id).map(tool => (
                                    <div key={tool.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-3">
                                        <div>
                                            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">{tool.name}</h4>
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                                                {tool.assignedDate} • {tool.condition}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteTool(tool.id)}
                                            className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                            title={isAr ? 'إرجاع أو حذف العهدة' : 'Return tool'}
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                ))}
                                {staffTools.filter(t => t.staffId === selectedStaff.id).length === 0 && (
                                    <div className="col-span-full py-10 text-center">
                                        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-2">
                                            <Package size={22} />
                                        </div>
                                        <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                            {isAr ? 'لا توجد أي عهدة أو أدوات مسجلة لهذا الموظف حالياً' : 'No custody items assigned yet.'}
                                        </p>
                                        <p className="text-[11px] text-slate-400 mt-0.5">
                                            {isAr ? 'يمكنك تسليم عهدة عبر زر "تسليم عهدة جديدة"' : 'Use "Assign Tool" above to record custody items'}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </Card>
                    )}
                </div>
            ) : (
                /* ─────────────────────────────────────────────────────────────────────────────
                    2. عرض القائمة الرئيسية لكروت الموظفين (LIST VIEW)
                   ───────────────────────────────────────────────────────────────────────────── */
                <div className="space-y-5">
                    {/* الترويسة الرئيسية + أزرار الإجراءات السريعة */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-primary-600/10 dark:bg-primary-500/15 border border-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                                <Users size={22} />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                                        {isAr ? 'إدارة الموظفين وفريق العمل' : 'Staff Management'}
                                    </h2>
                                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                        {teamSummary.active} / {teamSummary.total}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                                    {isAr ? 'حسابات الموظفين، العمولات، السلف، ومسيرات الرواتب' : 'Manage staff profiles, commissions, advances, and payroll'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    const list = state.staff || [];
                                    if (list.length === 0) {
                                        addToast(isAr ? 'لا يوجد موظفون لتصديرهم' : 'No staff to export', 'info');
                                        return;
                                    }
                                    const headers = isAr
                                        ? ['م', 'اسم الموظف', 'الوظيفة', 'رقم الهاتف', 'إجمالي المبيعات', 'العمولات (+)', 'السلف (-)', 'الجزاءات (-)', 'الصافي المستحق (ج.م)', 'الحالة']
                                        : ['#', 'Name', 'Role', 'Phone', 'Sales', 'Commissions', 'Advances', 'Penalties', 'Net Due', 'Status'];
                                    const rows = list.map((st, idx) => {
                                        const fin = staffFinancials.get(st.id);
                                        return [
                                            idx + 1,
                                            st.name,
                                            getRoleLabel(st.role),
                                            st.phone || '—',
                                            Number(fin?.invoicesTotal || 0),
                                            Number(fin?.totalCommissions || 0),
                                            Number(fin?.totalAdvances || 0),
                                            Number(fin?.totalDeductions || 0),
                                            Number(fin?.netDue || 0),
                                            st.active !== false ? (isAr ? 'نشط' : 'Active') : (isAr ? 'غير نشط' : 'Inactive'),
                                        ];
                                    });
                                    rows.push([
                                        '',
                                        isAr ? 'الإجمالي العام' : 'Total',
                                        '',
                                        '',
                                        '',
                                        Number(teamSummary.totalCommissions || 0),
                                        Number(teamSummary.totalAdvances || 0),
                                        '',
                                        Number(teamSummary.totalNetDue || 0),
                                        '',
                                    ]);
                                    exportToCSV(`كشف_رواتب_الموظفين_${new Date().toISOString().slice(0, 10)}`, headers, rows);
                                    addToast(isAr ? 'تم تصدير كشف الموظفين والرواتب بصيغة Excel بنجاح' : 'Payroll exported to Excel', 'success');
                                }}
                                disabled={(state.staff || []).length === 0}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Download size={15} />
                                <span>{isAr ? 'تصدير Excel' : 'Export Excel'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setShowPayrollReports(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                            >
                                <BarChart2 size={15} className="text-slate-500 dark:text-slate-400" />
                                <span>{isAr ? 'مسير الرواتب' : 'Payroll Sheet'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleOpenAdvanceModal()}
                                disabled={(state.staff || []).length === 0}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Banknote size={15} className="text-amber-500" />
                                <span>{isAr ? 'سلفة سريعة' : 'Quick Advance'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleOpenDeductionModal()}
                                disabled={(state.staff || []).length === 0}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <AlertCircle size={15} className="text-rose-500" />
                                <span>{isAr ? 'جزاء / خصم' : 'Penalty'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleOpenAddModal}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-primary-600 hover:bg-primary-700 text-white shadow-sm cursor-pointer transition-colors whitespace-nowrap"
                            >
                                <Plus size={16} />
                                <span>{isAr ? 'موظف جديد' : 'Add Staff'}</span>
                            </button>
                        </div>
                    </div>

                    {/* بطاقات الملخص الـ 4 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <button
                            type="button"
                            onClick={() => setStatusFilter('all')}
                            className={`p-4 rounded-2xl border text-right transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
                                statusFilter === 'all'
                                    ? 'border-primary-500/60 ring-1 ring-primary-500/20'
                                    : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                        >
                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                <span>{isAr ? 'إجمالي فريق العمل' : 'Total Staff'}</span>
                                <span className="w-8 h-8 rounded-lg bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                                    <Users size={16} />
                                </span>
                            </div>
                            <div className="mt-2 flex items-baseline gap-1.5 font-mono">
                                <span className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">{teamSummary.total}</span>
                                <span className="text-xs font-semibold text-slate-400">{isAr ? 'موظف' : 'staff'}</span>
                            </div>
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                                {teamSummary.active} {isAr ? 'نشط حالياً' : 'active'}
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
                            className={`p-4 rounded-2xl border text-right transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
                                statusFilter === 'active'
                                    ? 'border-primary-500/60 ring-1 ring-primary-500/20'
                                    : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                        >
                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                <span>{isAr ? 'الموظفون النشطون' : 'Active Staff'}</span>
                                <span className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                                    <CheckCircle2 size={16} />
                                </span>
                            </div>
                            <div className="mt-2 flex items-baseline gap-1.5 font-mono">
                                <span className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{teamSummary.active}</span>
                                <span className="text-xs font-semibold text-slate-400">{isAr ? 'نشط' : 'active'}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                {teamSummary.inactive} {isAr ? 'في إجازة' : 'on leave'}
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter(statusFilter === 'has_advances' ? 'all' : 'has_advances')}
                            className={`p-4 rounded-2xl border text-right transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
                                statusFilter === 'has_advances'
                                    ? 'border-primary-500/60 ring-1 ring-primary-500/20'
                                    : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                        >
                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                <span>{isAr ? 'إجمالي السلف المسحوبة' : 'Total Advances'}</span>
                                <span className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                                    <Banknote size={16} />
                                </span>
                            </div>
                            <div className="mt-2 flex items-baseline gap-1.5 font-mono">
                                <span className={`text-2xl font-extrabold tabular-nums ${teamSummary.totalAdvances > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                                    {formatNumber(teamSummary.totalAdvances)}
                                </span>
                                <span className="text-xs font-semibold text-slate-400">ج.م</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                {teamSummary.staffWithAdvances} {isAr ? 'موظف عليهم سلف' : 'staff with advances'}
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter(statusFilter === 'has_due' ? 'all' : 'has_due')}
                            className={`p-4 rounded-2xl border text-right transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
                                statusFilter === 'has_due'
                                    ? 'border-primary-500/60 ring-1 ring-primary-500/20'
                                    : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                        >
                            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                                <span>{isAr ? 'صافي مستحقات الصرف' : 'Net Due to Team'}</span>
                                <span className="w-8 h-8 rounded-lg bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                                    <Wallet size={16} />
                                </span>
                            </div>
                            <div className="mt-2 flex items-baseline gap-1.5 font-mono">
                                <span className={`text-2xl font-extrabold tabular-nums ${teamSummary.totalNetDue > 0 ? 'text-primary-600 dark:text-primary-400' : 'text-slate-900 dark:text-white'}`}>
                                    {formatNumber(teamSummary.totalNetDue)}
                                </span>
                                <span className="text-xs font-semibold text-slate-400">ج.م</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                {teamSummary.totalNetDue > 0
                                    ? `${teamSummary.staffWithDue} ${isAr ? 'ينتظرون الصرف' : 'awaiting payout'}`
                                    : (isAr ? 'كافة الحسابات مسوّاة' : 'All accounts settled')}
                            </p>
                        </button>
                    </div>

                    {/* شريط البحث وتصفية الموظفين المدمج */}
                    <div className="bg-white dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/70 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="relative flex-1 max-w-md">
                                <Search size={16} className="absolute inset-y-0 start-3.5 my-auto text-slate-400 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder={isAr ? 'بحث بالاسم، رقم الهاتف، أو الوظيفة...' : 'Search by name, phone or role...'}
                                    className="w-full ps-10 pe-8 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery('')}
                                        className="absolute inset-y-0 end-2.5 my-auto text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            <div className="flex items-center gap-2">
                                <select
                                    value={roleFilter}
                                    onChange={(e) => setRoleFilter(e.target.value)}
                                    className="px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 outline-none focus:border-primary-500 cursor-pointer"
                                >
                                    <option value="all">{isAr ? 'جميع الوظائف' : 'All Roles'}</option>
                                    {PRESET_ROLES.map(r => (
                                        <option key={r.id} value={r.id}>{isAr ? r.labelAr : r.labelEn}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                {[
                                    { id: 'all', label: isAr ? 'الكل' : 'All', count: teamSummary.total },
                                    { id: 'active', label: isAr ? 'النشطون' : 'Active', count: teamSummary.active },
                                    { id: 'inactive', label: isAr ? 'إجازة' : 'Inactive', count: teamSummary.inactive },
                                    { id: 'has_due', label: isAr ? 'مستحقات معلقة' : 'Has Due', count: teamSummary.staffWithDue },
                                    { id: 'has_advances', label: isAr ? 'عليهم سلف' : 'Has Advances', count: teamSummary.staffWithAdvances },
                                ].map(pill => {
                                    const active = statusFilter === pill.id;
                                    return (
                                        <button
                                            key={pill.id}
                                            type="button"
                                            onClick={() => setStatusFilter(pill.id as any)}
                                            className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                                active
                                                    ? 'bg-primary-600 text-white'
                                                    : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                                            }`}
                                        >
                                            <span>{pill.label}</span>
                                            <span className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] ${
                                                active
                                                    ? 'bg-white/20 text-white'
                                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                            }`}>
                                                {pill.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                {isAr ? `${filteredStaff.length} من ${teamSummary.total} موظف` : `${filteredStaff.length} of ${teamSummary.total}`}
                            </span>
                        </div>
                    </div>

                    {/* 1. نمط عرض البطاقات (CARDS VIEW) */}
                    {layoutMode === 'cards' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                            {filteredStaff.map(staff => {
                                const fin = staffFinancials.get(staff.id);
                                const commVal = Number(staff.commissionValue) || 0;
                                const hasPendingDue = Boolean(fin && fin.netDue > 0);

                                return (
                                    <div
                                        key={staff.id}
                                        className={`rounded-2xl p-4 sm:p-5 border transition-all duration-200 flex flex-col justify-between shadow-xs hover:shadow-md ${
                                            hasPendingDue
                                                ? 'bg-white dark:bg-slate-900 border-primary-500/40 hover:border-primary-500'
                                                : staff.active
                                                ? 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-primary-500/40'
                                                : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/50 opacity-80'
                                        }`}
                                    >
                                        <div>
                                            {/* رأس الكارت: الأفاتار، الاسم، المسمى، وأدوات الإدارة السريعة */}
                                            <div className="flex items-start justify-between gap-2.5">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                                                        staff.role === 'Manager'
                                                            ? 'bg-amber-400/20 border-amber-400/50 text-amber-600 dark:text-amber-400'
                                                            : 'bg-primary-500/12 border-primary-500/25 text-primary-600 dark:text-primary-400'
                                                    }`}>
                                                        <User size={22} />
                                                    </div>

                                                    <div className="min-w-0">
                                                        <h3
                                                            onClick={() => { setSelectedStaffId(staff.id); setView('profile'); }}
                                                            className="text-base font-black text-slate-900 dark:text-slate-100 hover:text-primary-600 dark:hover:text-primary-400 transition-colors cursor-pointer truncate"
                                                            title={staff.name}
                                                        >
                                                            {staff.name}
                                                        </h3>
                                                        <div className="flex items-center gap-1.5 mt-1">
                                                            <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black border tracking-wide ${getRoleColor(staff.role)}`}>
                                                                {getRoleLabel(staff.role)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* أدوات الإدارة والحالة بأعلى الكارت */}
                                                <div className="flex flex-col items-end gap-1.5 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleActive(staff)}
                                                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border cursor-pointer transition-all flex items-center gap-1 ${
                                                            staff.active
                                                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                                                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700 hover:bg-slate-300'
                                                        }`}
                                                        title={isAr ? 'انقر لتغيير الحالة (نشط / إجازة)' : 'Toggle active status'}
                                                    >
                                                        <span className={`w-1.5 h-1.5 rounded-full ${staff.active ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`}></span>
                                                        <span>{staff.active ? (isAr ? 'نشط' : 'Active') : (isAr ? 'إجازة' : 'Inactive')}</span>
                                                    </button>

                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenStatement(staff.id)}
                                                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                                            title={isAr ? 'طباعة كشف حساب' : 'Print Statement'}
                                                        >
                                                            <Printer size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenEditModal(staff)}
                                                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                                            title={isAr ? 'تعديل البيانات والعمولة' : 'Edit staff'}
                                                        >
                                                            <Edit size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteStaff(staff)}
                                                            className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/30 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                            title={isAr ? 'حذف الموظف' : 'Delete staff'}
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* بيانات الاتصال والواتساب والعمولة */}
                                            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                                {staff.phone ? (
                                                    <div className="flex items-center gap-2 font-mono font-bold">
                                                        <span className="flex items-center gap-1">
                                                            <Phone size={12} className="text-slate-400 shrink-0" />
                                                            <span>{staff.phone}</span>
                                                        </span>
                                                        <a
                                                            href={`https://wa.me/20${staff.phone.replace(/\D/g, '').replace(/^0+/, '')}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 transition-all"
                                                            title={isAr ? 'مراسلة واتساب' : 'WhatsApp'}
                                                        >
                                                            <WhatsAppIcon size={12} />
                                                            <span>واتساب</span>
                                                        </a>
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400 text-[10px]">-</span>
                                                )}

                                                <div className="flex items-center gap-1 font-bold">
                                                    <span className="text-slate-400 text-[10px]">{isAr ? 'العمولة:' : 'Comm:'}</span>
                                                    {staff.commissionType === 'daily' ? (
                                                        <span className="text-sky-500 font-mono">
                                                            {commVal} ج.م / يوم
                                                        </span>
                                                    ) : commVal > 0 && staff.commissionType !== 'none' ? (
                                                        <span className="text-emerald-500 font-mono">
                                                            {staff.commissionType === 'fixed'
                                                                ? `${commVal} ج.م`
                                                                : `${commVal}%`}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-400 font-normal italic text-[10px]">
                                                            {isAr ? 'بدون عمولة' : 'None'}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* صندوق الأرقام المالية للموظف (4 أعمدة متكاملة) */}
                                            <div className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800/80 grid grid-cols-4 gap-1.5 text-center">
                                                <div className="border-l border-slate-200/50 dark:border-slate-700/50 pl-1">
                                                    <p className="text-[10px] text-slate-400 font-bold truncate">{isAr ? 'العمولات' : 'Comm.'}</p>
                                                    <p className="text-xs font-black font-mono text-emerald-500 mt-0.5 truncate">
                                                        {formatNumber(fin?.totalCommissions || 0)}
                                                    </p>
                                                </div>

                                                <div className="border-l border-slate-200/50 dark:border-slate-700/50 pl-1">
                                                    <p className="text-[10px] text-slate-400 font-bold truncate">{isAr ? 'السلف' : 'Adv.'}</p>
                                                    <p className="text-xs font-black font-mono text-rose-500 mt-0.5 truncate">
                                                        {formatNumber(fin?.totalAdvances || 0)}
                                                    </p>
                                                </div>

                                                <div className="border-l border-slate-200/50 dark:border-slate-700/50 pl-1">
                                                    <p className="text-[10px] text-slate-400 font-bold truncate">{isAr ? 'الجزاءات' : 'Penalties'}</p>
                                                    <p className="text-xs font-black font-mono text-rose-500 mt-0.5 truncate">
                                                        {formatNumber(fin?.totalDeductions || 0)}
                                                    </p>
                                                </div>

                                                <div>
                                                    <p className="text-[10px] text-slate-400 font-bold truncate">{isAr ? 'المستحق' : 'Due'}</p>
                                                    <p className={`text-xs font-black font-mono mt-0.5 truncate ${(fin?.netDue || 0) > 0 ? 'text-primary-600 dark:text-primary-400' : 'text-slate-400'}`}>
                                                        {formatNumber(fin?.netDue || 0)}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* أزرار الإجراءات السفلية المنظمة بشكل احترافي */}
                                        <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                                            {/* زر تصفية المستحق الفوري إن وجد */}
                                            {hasPendingDue && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenPaymentModal(staff.id, 'salary', fin!.netDue)}
                                                    className="w-full py-2 px-3 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs cursor-pointer transition-all flex items-center justify-center gap-1.5 active:scale-95"
                                                    title={isAr ? 'صرف وتصفية كامل المبلغ الصافي المستحق' : 'Settle due balance'}
                                                >
                                                    <Check size={14} />
                                                    <span>{isAr ? `تصفية كامل المستحق (${formatNumber(fin!.netDue)} ج.م)` : `Settle Due (${formatNumber(fin!.netDue)})`}</span>
                                                </button>
                                            )}

                                            {/* الصف الأول: الحركات المالية الثلاث (صرف - سلفة - خصم) */}
                                            <div className="grid grid-cols-3 gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenPaymentModal(staff.id, 'salary')}
                                                    className="py-2 px-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs cursor-pointer transition-all flex items-center justify-center gap-1 whitespace-nowrap active:scale-95"
                                                    title={isAr ? 'صرف راتب أو دفعة مالية' : 'Pay Salary'}
                                                >
                                                    <Wallet size={13} className="shrink-0" />
                                                    <span>{isAr ? 'صرف' : 'Pay'}</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenAdvanceModal(staff.id)}
                                                    className="py-2 px-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white dark:text-rose-400 dark:hover:text-white border border-rose-500/30 cursor-pointer transition-all flex items-center justify-center gap-1 whitespace-nowrap active:scale-95"
                                                    title={isAr ? 'تسجيل سلفة نقدية' : 'Draw Advance'}
                                                >
                                                    <Banknote size={13} className="shrink-0" />
                                                    <span>{isAr ? 'سلفة' : 'Advance'}</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenDeductionModal(staff.id)}
                                                    className="py-2 px-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white dark:text-rose-400 dark:hover:text-white border border-rose-500/30 cursor-pointer transition-all flex items-center justify-center gap-1 whitespace-nowrap active:scale-95"
                                                    title={isAr ? 'تسجيل خصم أو جزاء إداري' : 'Record Deduction / Penalty'}
                                                >
                                                    <AlertCircle size={13} className="shrink-0" />
                                                    <span>{isAr ? 'خصم / جزاء' : 'Penalty'}</span>
                                                </button>
                                            </div>

                                            {/* الصف الثاني: فتح كشف الحساب والملف الشامل */}
                                            <button
                                                type="button"
                                                onClick={() => { setSelectedStaffId(staff.id); setView('profile'); }}
                                                className="w-full py-2.5 px-3 rounded-xl text-xs font-bold bg-slate-100 hover:bg-primary-600 text-slate-700 hover:text-white dark:bg-slate-800/80 dark:hover:bg-primary-600 dark:text-slate-200 dark:hover:text-white border border-slate-200 dark:border-slate-700/80 transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-98"
                                            >
                                                <User size={14} className="shrink-0" />
                                                <span>{isAr ? 'الملف والحسابات الشاملة' : 'Full Profile & Ledger'}</span>
                                                <span className="text-[11px] font-normal opacity-70">←</span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}

                            {filteredStaff.length === 0 && (
                                <div className="col-span-full">
                                    <EmptyState
                                        icon={Users}
                                        title={isAr ? 'لا يوجد موظفون يطابقون خيارات البحث' : 'No staff found'}
                                        description={isAr ? 'جرب تغيير كلمة البحث أو فلتر الحالة أو الوظيفة' : 'Try changing your search query or filters'}
                                        action={
                                            <button
                                                type="button"
                                                onClick={() => { setSearchQuery(''); setStatusFilter('all'); setRoleFilter('all'); }}
                                                className="px-4 py-2 rounded-xl text-xs font-bold bg-primary-600 text-white cursor-pointer"
                                            >
                                                {isAr ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}
                                            </button>
                                        }
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {/* 2. نمط عرض الجدول الموحد (TABLE VIEW) */}
                    {layoutMode === 'table' && (
                        <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl overflow-hidden shadow-xs">
                            <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-700/70 text-slate-500 dark:text-slate-400 font-bold bg-slate-50 dark:bg-slate-900/50 text-[11px]">
                                            <th className="py-3.5 px-3 text-center w-10">#</th>
                                            <th className="py-3.5 px-3">{isAr ? 'الموظف' : 'Staff'}</th>
                                            <th className="py-3.5 px-3">{isAr ? 'الوظيفة' : 'Role'}</th>
                                            <th className="py-3.5 px-3 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                                            <th className="py-3.5 px-3">{isAr ? 'نظام العمولة' : 'Commission'}</th>
                                            <th className="py-3.5 px-3 text-center">{isAr ? 'المبيعات' : 'Sales'}</th>
                                            <th className="py-3.5 px-3 text-center">{isAr ? 'العمولات' : 'Comm'}</th>
                                            <th className="py-3.5 px-3 text-center">{isAr ? 'السلف' : 'Advances'}</th>
                                            <th className="py-3.5 px-3 text-center">{isAr ? 'الجزاءات' : 'Penalties'}</th>
                                            <th className="py-3.5 px-3 text-center">{isAr ? 'صافي المستحق' : 'Net Due'}</th>
                                            <th className="py-3.5 px-3 text-center">{isAr ? 'إجراءات' : 'Actions'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 font-medium">
                                        {filteredStaff.map((staff, idx) => {
                                            const fin = staffFinancials.get(staff.id);
                                            const commVal = Number(staff.commissionValue) || 0;
                                            const totalComm = fin?.totalCommissions || 0;
                                            const totalAdv = fin?.totalAdvances || 0;
                                            const totalDed = fin?.totalDeductions || 0;
                                            const hasPendingDue = Boolean(fin && fin.netDue > 0);

                                            return (
                                                <tr
                                                    key={staff.id}
                                                    onClick={() => { setSelectedStaffId(staff.id); setView('profile'); }}
                                                    className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                                                >
                                                    <td className="py-3.5 px-3 text-center font-mono text-slate-400 text-[11px]">{idx + 1}</td>
                                                    <td className="py-3.5 px-3">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                                                                staff.role === 'Manager'
                                                                    ? 'bg-amber-400/20 border-amber-400/50 text-amber-600 dark:text-amber-400'
                                                                    : 'bg-primary-500/10 border-primary-500/20 text-primary-600 dark:text-primary-400'
                                                            }`}>
                                                                <User size={15} />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <div className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate">
                                                                    {staff.name}
                                                                </div>
                                                                {staff.phone && (
                                                                    <div
                                                                        className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400 mt-0.5"
                                                                        onClick={e => e.stopPropagation()}
                                                                    >
                                                                        <span>{staff.phone}</span>
                                                                        <a
                                                                            href={`https://wa.me/20${staff.phone.replace(/\D/g, '').replace(/^0+/, '')}`}
                                                                            target="_blank"
                                                                            rel="noreferrer"
                                                                            className="text-emerald-500 hover:text-emerald-400"
                                                                            title="واتساب"
                                                                        >
                                                                            <WhatsAppIcon size={12} />
                                                                        </a>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-3 max-w-[170px]">
                                                        <span
                                                            title={getRoleLabel(staff.role)}
                                                            className="inline-block max-w-full truncate px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/70"
                                                        >
                                                            {getRoleLabel(staff.role)}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-3 text-center" onClick={e => e.stopPropagation()}>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleToggleActive(staff)}
                                                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                                                                staff.active
                                                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/20'
                                                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
                                                            }`}
                                                        >
                                                            {staff.active ? (isAr ? 'نشط' : 'Active') : (isAr ? 'إجازة' : 'Inactive')}
                                                        </button>
                                                    </td>
                                                    <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300 font-mono text-[11px] whitespace-nowrap">
                                                        {staff.commissionType === 'salary_commission'
                                                            ? `${formatNumber(staff.baseSalary || 0)} ج.م + ${commVal}%`
                                                            : staff.commissionType === 'daily'
                                                            ? `${commVal} ج.م/يوم`
                                                            : commVal > 0 && staff.commissionType !== 'none'
                                                            ? (staff.commissionType === 'fixed' ? `${commVal} ج.م` : `${commVal}%`)
                                                            : (isAr ? 'بدون عمولة' : 'None')}
                                                    </td>
                                                    <td className="py-3.5 px-3 text-center font-mono tabular-nums">
                                                        <span className="font-bold text-slate-800 dark:text-slate-200">{formatNumber(fin?.invoicesTotal || 0)}</span>
                                                        <span className="text-[10px] text-slate-400 block">({fin?.invoicesCount || 0} فاتورة)</span>
                                                    </td>
                                                    <td className={`py-3.5 px-3 text-center font-mono tabular-nums font-bold ${totalComm > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                                        {formatNumber(totalComm)}
                                                    </td>
                                                    <td className={`py-3.5 px-3 text-center font-mono tabular-nums font-bold ${totalAdv > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                                        {formatNumber(totalAdv)}
                                                    </td>
                                                    <td className={`py-3.5 px-3 text-center font-mono tabular-nums font-bold ${totalDed > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                                        {formatNumber(totalDed)}
                                                    </td>
                                                    <td className="py-3.5 px-3 text-center font-mono tabular-nums font-bold whitespace-nowrap">
                                                        <span className={`px-2.5 py-1 rounded-lg text-xs ${
                                                            hasPendingDue
                                                                ? 'bg-primary-500/15 text-primary-600 dark:text-primary-400 border border-primary-500/25'
                                                                : 'text-slate-500 dark:text-slate-400'
                                                        }`}>
                                                            {formatNumber(fin?.netDue || 0)} ج.م
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-3" onClick={e => e.stopPropagation()}>
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => { setSelectedStaffId(staff.id); setView('profile'); }}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-500/10 hover:bg-primary-600 text-primary-600 dark:text-primary-400 hover:text-white border border-primary-500/20 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
                                                                title={isAr ? 'عرض الملف الشامل' : 'View Profile'}
                                                            >
                                                                <User size={13} />
                                                                <span>{isAr ? 'عرض الملف' : 'Profile'}</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteStaff(staff)}
                                                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                                title={isAr ? 'حذف الموظف' : 'Delete'}
                                                            >
                                                                <Trash2 size={15} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {filteredStaff.length === 0 && (
                                            <tr>
                                                <td colSpan={11} className="py-8 text-center text-slate-400 text-xs">
                                                    {isAr ? 'لا يوجد موظفون يطابقون خيارات البحث الحالية.' : 'No staff match the filter criteria.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ─────────────────────────────────────────────────────────────────────────────
                المودالات المشتركة - متاحة دائماً في كل الشاشات والتبويبات
               ───────────────────────────────────────────────────────────────────────────── */}

            {/* مودال إضافة وتعديل موظف */}
            {showStaffModal && (
                <ModalShell
                    title={isEditing ? (isAr ? 'تعديل بيانات الموظف والعمولة' : 'Edit Staff') : (isAr ? 'إضافة موظف جديد' : 'Add New Staff')}
                    onClose={() => setShowStaffModal(false)}
                    maxWidth="max-w-md"
                >
                    <div className="space-y-4 text-right" dir={isAr ? 'rtl' : 'ltr'}>
                        <div>
                            <Input
                                label={isAr ? 'اسم الموظف الكامل *' : 'Full Name *'}
                                value={staffForm.name}
                                onChange={(e: any) => setStaffForm({ ...staffForm, name: e.target.value })}
                                placeholder={isAr ? 'مثال: أحمد محمد' : 'e.g. John Doe'}
                                required
                            />
                        </div>

                        <div>
                            <Input
                                label={isAr ? 'رقم الهاتف / واتساب' : 'Phone Number'}
                                value={staffForm.phone}
                                onChange={(e: any) => setStaffForm({ ...staffForm, phone: e.target.value })}
                                placeholder="01000000000"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                {isAr ? 'المسمى الوظيفي والدور *' : 'Role & Position *'}
                            </label>
                            <select
                                value={staffForm.role}
                                onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold outline-none focus:border-primary-500"
                            >
                                {PRESET_ROLES.map(r => (
                                    <option key={r.id} value={r.id}>{isAr ? r.labelAr : r.labelEn}</option>
                                ))}
                            </select>
                        </div>

                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-900 dark:text-slate-100 mb-0.5">
                                    {isAr ? 'نظام احتساب عمولة الموظف' : 'Staff Commission System'}
                                </label>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {isAr ? 'تُحسب وتُضاف تلقائياً لرصيد الموظف عند اختياره في فواتير المبيعات.' : 'Auto-credited when staff is selected on sales invoice.'}
                                </p>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setStaffForm({ ...staffForm, commissionType: 'none', commissionValue: '', baseSalary: '' })}
                                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${staffForm.commissionType === 'none' ? 'bg-primary-600 text-white border-primary-600 shadow-xs' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'}`}
                                >
                                    {isAr ? 'بدون عمولة' : 'No Comm'}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setStaffForm({ ...staffForm, commissionType: 'daily' })}
                                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${staffForm.commissionType === 'daily' ? 'bg-primary-600 text-white border-primary-600 shadow-xs' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'}`}
                                >
                                    {isAr ? 'يومية محددة' : 'Daily Wage'}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setStaffForm({ ...staffForm, commissionType: 'percent' })}
                                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${staffForm.commissionType === 'percent' ? 'bg-primary-600 text-white border-primary-600 shadow-xs' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'}`}
                                >
                                    {isAr ? 'نسبة مئوية %' : 'Percent %'}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setStaffForm({ ...staffForm, commissionType: 'fixed' })}
                                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${staffForm.commissionType === 'fixed' ? 'bg-primary-600 text-white border-primary-600 shadow-xs' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'}`}
                                >
                                    {isAr ? 'مبلغ ثابت ج.م' : 'Fixed EGP'}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setStaffForm({ ...staffForm, commissionType: 'salary_commission' })}
                                    className={`col-span-2 py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${staffForm.commissionType === 'salary_commission' ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'}`}
                                >
                                    {isAr ? 'عمولة % + مرتب ثابت معاً' : 'Commission % + Fixed Salary'}
                                </button>
                            </div>

                            {staffForm.commissionType === 'salary_commission' && (
                                <div className="pt-1">
                                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                        {isAr ? 'المرتب الثابت (ج.م):' : 'Fixed Base Salary (EGP):'}
                                    </label>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            min="0"
                                            step="50"
                                            value={staffForm.baseSalary}
                                            onChange={(e) => setStaffForm({ ...staffForm, baseSalary: e.target.value })}
                                            placeholder="مثال: 3000"
                                            className="w-full px-3.5 py-2.5 pe-14 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-bold outline-none focus:border-emerald-500 font-mono"
                                        />
                                        <span className="absolute inset-y-0 end-0 pe-3 flex items-center text-xs font-bold text-slate-500 pointer-events-none">
                                            ج.م
                                        </span>
                                    </div>
                                </div>
                            )}

                            {staffForm.commissionType !== 'none' && (
                                <div className="pt-1">
                                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                        {staffForm.commissionType === 'daily'
                                            ? (isAr ? 'سعر اليومية المحدد (ج.م / يوم):' : 'Daily Wage Rate (EGP/day):')
                                            : staffForm.commissionType === 'fixed'
                                                ? (isAr ? 'قيمة العمولة الثابتة لكل فاتورة (ج.م):' : 'Fixed amount per invoice (EGP):')
                                                : (isAr ? 'نسبة العمولة من إجمالي الفاتورة (%):' : 'Commission percentage (%):')}
                                    </label>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            min="0"
                                            step={staffForm.commissionType === 'percent' || staffForm.commissionType === 'salary_commission' ? '0.5' : '1'}
                                            max={staffForm.commissionType === 'percent' || staffForm.commissionType === 'salary_commission' ? '100' : undefined}
                                            value={staffForm.commissionValue}
                                            onChange={(e) => setStaffForm({ ...staffForm, commissionValue: e.target.value })}
                                            placeholder={staffForm.commissionType === 'daily' ? 'مثال: 150' : staffForm.commissionType === 'fixed' ? 'مثال: 20' : 'مثال: 10'}
                                            className="w-full px-3.5 py-2.5 pe-16 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-bold outline-none focus:border-primary-500 font-mono"
                                        />
                                        <span className="absolute inset-y-0 end-0 pe-3 flex items-center text-xs font-bold text-slate-500 pointer-events-none">
                                            {staffForm.commissionType === 'daily' ? 'ج.م / يوم' : staffForm.commissionType === 'fixed' ? 'ج.م' : '%'}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-2.5 pt-1">
                            <input
                                type="checkbox"
                                id="staffActiveCheckbox"
                                checked={staffForm.active}
                                onChange={(e) => setStaffForm({ ...staffForm, active: e.target.checked })}
                                className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
                            />
                            <label htmlFor="staffActiveCheckbox" className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                                {isAr ? 'الموظف على رأس العمل حالياً (نشط)' : 'Staff member is currently active'}
                            </label>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700">
                            <Button variant="secondary" onClick={() => setShowStaffModal(false)}>
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </Button>
                            <Button variant="primary" onClick={handleSaveStaff}>
                                {isAr ? 'حفظ بيانات الموظف' : 'Save Staff'}
                            </Button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* مودال سحب سلفة */}
            {showAdvanceModal && (
                <ModalShell
                    title={isAr ? 'تسجيل سحب سلفة نقدية' : 'Draw Cash Advance'}
                    onClose={() => setShowAdvanceModal(false)}
                    maxWidth="max-w-sm"
                >
                    <div className="space-y-3.5 text-right" dir={isAr ? 'rtl' : 'ltr'}>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'الموظف المستفيد من السلفة *' : 'Staff Member *'}
                            </label>
                            <select
                                value={advanceStaffId}
                                onChange={(e) => setAdvanceStaffId(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold outline-none focus:border-primary-500"
                            >
                                {(state.staff || []).map(st => (
                                    <option key={st.id} value={st.id}>
                                        {st.name} — ({getRoleLabel(st.role)})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'مبلغ السلفة (ج.م) *' : 'Advance Amount (EGP) *'}
                            </label>
                            <input
                                type="number"
                                min="1"
                                step="any"
                                value={advanceAmount}
                                onChange={(e) => setAdvanceAmount(e.target.value)}
                                placeholder="0.00"
                                autoFocus
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-base font-bold font-mono outline-none focus:border-primary-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'طريقة صرف السلفة' : 'Payment Method'}
                            </label>
                            <select
                                value={advanceMethod}
                                onChange={(e: any) => setAdvanceMethod(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs outline-none"
                            >
                                <option value="cash">{isAr ? 'نقداً (من درج الكاشير)' : 'Cash (from drawer)'}</option>
                                <option value="transfer">{isAr ? 'تحويل بنكي / محفظة فودافون كاش' : 'Bank / Wallet'}</option>
                                <option value="card">{isAr ? 'بطاقة بنكية' : 'Card'}</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'سبب / بيان السلفة (اختياري)' : 'Notes (optional)'}
                            </label>
                            <textarea
                                value={advanceNotes}
                                onChange={(e) => setAdvanceNotes(e.target.value)}
                                rows={2}
                                placeholder={isAr ? 'مثال: سلفة شخصية على حساب الراتب' : 'e.g. personal advance'}
                                className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs outline-none focus:border-primary-500"
                            />
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                            <Button variant="secondary" onClick={() => setShowAdvanceModal(false)}>
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </Button>
                            <Button variant="danger" onClick={handleConfirmAdvance} className="flex items-center gap-1.5">
                                <Banknote size={15} />
                                <span>{isAr ? 'تأكيد وصرف السلفة' : 'Confirm Advance'}</span>
                            </Button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* مودال صرف راتب / دفعة / تصفية */}
            {showPaymentModal && (
                <ModalShell
                    title={isAr ? 'تسجيل وصرف دفعة / راتب للموظف' : 'Record Staff Payment'}
                    onClose={() => setShowPaymentModal(false)}
                    maxWidth="max-w-sm"
                >
                    <div className="space-y-3.5 text-right" dir={isAr ? 'rtl' : 'ltr'}>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'الموظف المستفيد *' : 'Staff Member *'}
                            </label>
                            <select
                                value={paymentStaffId}
                                onChange={(e) => setPaymentStaffId(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold outline-none focus:border-primary-500"
                            >
                                {(state.staff || []).map(st => {
                                    const fin = staffFinancials.get(st.id);
                                    return (
                                        <option key={st.id} value={st.id}>
                                            {st.name} — (مستحق له: {formatNumber(fin?.netDue || 0)} ج.م)
                                        </option>
                                    );
                                })}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'نوع الدفعة *' : 'Payment Type *'}
                            </label>
                            <select
                                value={paymentType}
                                onChange={(e: any) => setPaymentType(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold outline-none focus:border-primary-500"
                            >
                                <option value="salary">{isAr ? 'راتب دوري / مرتب شهر' : 'Salary'}</option>
                                <option value="commission">{isAr ? 'صرف عمولات مبيعات / تصفية مستحق' : 'Commission'}</option>
                                <option value="bonus">{isAr ? 'مكافأة تشجيعية / حافز' : 'Bonus'}</option>
                                <option value="advance">{isAr ? 'سلفة على الراتب' : 'Advance'}</option>
                                <option value="deduction">{isAr ? 'خصم / جزاء إداري' : 'Deduction / Penalty'}</option>
                            </select>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                    {isAr ? 'المبلغ المصروف (ج.م) *' : 'Amount (EGP) *'}
                                </label>
                                {paymentStaffId && staffFinancials.get(paymentStaffId)?.netDue ? (
                                    <button
                                        type="button"
                                        onClick={() => setPaymentAmount(String(staffFinancials.get(paymentStaffId)!.netDue))}
                                        className="text-[11px] text-emerald-500 font-bold hover:underline cursor-pointer"
                                    >
                                        {isAr ? `تعبئة كامل المستحق (${formatNumber(staffFinancials.get(paymentStaffId)!.netDue)} ج.م)` : 'Fill Net Due'}
                                    </button>
                                ) : null}
                            </div>
                            <input
                                type="number"
                                min="1"
                                step="any"
                                value={paymentAmount}
                                onChange={(e) => setPaymentAmount(e.target.value)}
                                placeholder="0.00"
                                autoFocus
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-base font-bold font-mono outline-none focus:border-primary-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'طريقة الدفع' : 'Payment Method'}
                            </label>
                            <select
                                value={paymentMethod}
                                onChange={(e: any) => setPaymentMethod(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs outline-none"
                            >
                                <option value="cash">{isAr ? 'نقداً (من الخزينة)' : 'Cash'}</option>
                                <option value="transfer">{isAr ? 'تحويل بنكي / محفظة' : 'Transfer'}</option>
                                <option value="card">{isAr ? 'بطاقة بنكية' : 'Card'}</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'البيان والملاحظات' : 'Notes'}
                            </label>
                            <textarea
                                value={paymentNotes}
                                onChange={(e) => setPaymentNotes(e.target.value)}
                                rows={2}
                                placeholder={isAr ? 'مثال: راتب شهر، أو تصفية عمولات' : 'Notes'}
                                className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs outline-none focus:border-primary-500"
                            />
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                            <Button variant="secondary" onClick={() => setShowPaymentModal(false)}>
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </Button>
                            <Button variant="primary" onClick={handleConfirmPayment}>
                                {isAr ? 'تسجيل وصرف الدفعة' : 'Confirm Payment'}
                            </Button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* مودال تسجيل جزاء / خصم على الموظف */}
            {showDeductionModal && (
                <ModalShell
                    title={isAr ? 'تسجيل جزاء / خصم إداري على موظف' : 'Record Staff Penalty / Deduction'}
                    onClose={() => setShowDeductionModal(false)}
                    maxWidth="max-w-sm"
                >
                    <div className="space-y-3.5 text-right" dir={isAr ? 'rtl' : 'ltr'}>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'الموظف *' : 'Staff Member *'}
                            </label>
                            <select
                                value={deductionStaffId}
                                onChange={(e) => setDeductionStaffId(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold outline-none focus:border-rose-500"
                            >
                                {(state.staff || []).map(st => (
                                    <option key={st.id} value={st.id}>
                                        {st.name} ({getRoleLabel(st.role)})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'مبلغ الجزاء / الخصم (ج.م) *' : 'Deduction Amount (EGP) *'}
                            </label>
                            <input
                                type="number"
                                min="1"
                                step="any"
                                value={deductionAmount}
                                onChange={(e) => setDeductionAmount(e.target.value)}
                                placeholder="0.00"
                                autoFocus
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-base font-bold font-mono outline-none focus:border-rose-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'تاريخ تسجيل الجزاء' : 'Date'}
                            </label>
                            <input
                                type="date"
                                value={deductionDate}
                                onChange={(e) => setDeductionDate(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-mono outline-none focus:border-rose-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'سبب / بيان الجزاء *' : 'Reason / Notes *'}
                            </label>
                            <textarea
                                rows={2}
                                value={deductionReason}
                                onChange={(e) => setDeductionReason(e.target.value)}
                                placeholder={isAr ? 'مثال: تأخير عن موعد العمل، إهمال في عهدة، مخالفة التعليمات...' : 'e.g. Late arrival, negligence...'}
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs outline-none focus:border-rose-500"
                            />
                        </div>

                        <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                            <Button
                                variant="danger"
                                onClick={handleConfirmDeduction}
                                className="flex-1 justify-center py-2.5 font-bold"
                            >
                                {isAr ? 'تأكيد تسجيل الجزاء' : 'Confirm Deduction'}
                            </Button>
                            <Button
                                variant="secondary"
                                onClick={() => setShowDeductionModal(false)}
                                className="flex-1 justify-center"
                            >
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </Button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* مودال كشف حساب الموظف للطباعة الحرارية (80mm) */}
            {showStatementModal && statementStaff && (
                <ModalShell
                    title={isAr ? `كشف حساب موظف (حراري 80mm): ${statementStaff.name}` : `Thermal Statement: ${statementStaff.name}`}
                    onClose={() => setShowStatementModal(false)}
                    maxWidth="max-w-md"
                >
                    <div className="space-y-4 text-slate-800 dark:text-slate-200 text-xs p-1">
                        {/* معاينة الإيصال الحراري 80mm بنفس نمط وألوان فاتورة المبيعات */}
                        <div className="bg-slate-100 dark:bg-slate-950/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex justify-center">
                            <div
                                className="w-full max-w-[302px] bg-white text-black px-3 py-3 shadow-md font-bold text-[11.5px]"
                                id="printable-staff-statement"
                                style={{ fontFamily: 'Tahoma, Arial, sans-serif', color: '#000000', backgroundColor: '#ffffff' }}
                            >
                                {/* ترويسة المحل */}
                                <div className="text-center mb-2">
                                    <h2 className="text-sm font-black text-black">
                                        {state.settings.shopName || 'Flare One'}
                                    </h2>
                                    {state.settings.address && (
                                        <p className="text-[10px] text-black mt-0.5">{state.settings.address}</p>
                                    )}
                                    {state.settings.phone && (
                                        <p className="text-[10px] font-mono text-black mt-0.5" dir="ltr">
                                            {state.settings.phone}
                                        </p>
                                    )}
                                </div>

                                {/* شريط عنوان كشف الحساب والتاريخ (بنفس نمط الفاتورة) */}
                                <table className="w-full border-collapse font-bold mb-1.5" style={{ border: '1px solid #000000', fontSize: '11px' }}>
                                    <tbody>
                                        <tr style={{ borderBottom: '1px solid #000000' }}>
                                            <td
                                                colSpan={2}
                                                className="text-center font-black py-1"
                                                style={{ backgroundColor: '#c4c8d0', color: '#000000' }}
                                            >
                                                {isAr ? 'كشف حساب ومستحقات موظف' : 'Staff Account Statement'}
                                            </td>
                                        </tr>
                                        <tr>
                                            <td
                                                className="text-center whitespace-nowrap py-1 px-1.5"
                                                style={{ width: '32%', backgroundColor: '#c4c8d0', borderInlineEnd: '1px solid #000000', color: '#000000' }}
                                            >
                                                {isAr ? 'التاريخ' : 'Date'}
                                            </td>
                                            <td className="text-center font-mono font-bold py-1 px-1.5" dir="ltr">
                                                {new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { year: 'numeric', month: 'numeric', day: 'numeric' })}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>

                                {/* جدول بيانات الموظف */}
                                <table className="w-full border-collapse font-bold mb-1.5" style={{ border: '1px solid #000000', fontSize: '11px' }}>
                                    <tbody>
                                        <tr style={{ borderBottom: '1px solid #000000' }}>
                                            <td
                                                className="text-center whitespace-nowrap py-1 px-1.5"
                                                style={{ width: '32%', backgroundColor: '#c4c8d0', borderInlineEnd: '1px solid #000000', color: '#000000' }}
                                            >
                                                {isAr ? 'الموظف' : 'Staff'}
                                            </td>
                                            <td className="text-center py-1 px-1.5 font-extrabold">{statementStaff.name}</td>
                                        </tr>
                                        <tr style={{ borderBottom: '1px solid #000000' }}>
                                            <td
                                                className="text-center whitespace-nowrap py-1 px-1.5"
                                                style={{ backgroundColor: '#c4c8d0', borderInlineEnd: '1px solid #000000', color: '#000000' }}
                                            >
                                                {isAr ? 'الوظيفة' : 'Role'}
                                            </td>
                                            <td className="text-center py-1 px-1.5">{getRoleLabel(statementStaff.role)}</td>
                                        </tr>
                                        {statementStaff.phone && (
                                            <tr style={{ borderBottom: '1px solid #000000' }}>
                                                <td
                                                    className="text-center whitespace-nowrap py-1 px-1.5"
                                                    style={{ backgroundColor: '#c4c8d0', borderInlineEnd: '1px solid #000000', color: '#000000' }}
                                                >
                                                    {isAr ? 'الهاتف' : 'Phone'}
                                                </td>
                                                <td className="text-center font-mono py-1 px-1.5" dir="ltr">{statementStaff.phone}</td>
                                            </tr>
                                        )}
                                        <tr>
                                            <td
                                                className="text-center whitespace-nowrap py-1 px-1.5"
                                                style={{ backgroundColor: '#c4c8d0', borderInlineEnd: '1px solid #000000', color: '#000000' }}
                                            >
                                                {isAr ? 'النظام' : 'System'}
                                            </td>
                                            <td className="text-center py-1 px-1.5">
                                                {statementStaff.commissionType === 'daily'
                                                    ? `${isAr ? 'يومية' : 'Daily'} (${statementStaff.commissionValue || statementStaff.dailyRate || 0} ج.م)`
                                                    : statementStaff.commissionValue
                                                        ? `${statementStaff.commissionValue} (${statementStaff.commissionType === 'fixed' ? 'ج.م' : '%'})`
                                                        : (isAr ? 'راتب ثابت' : 'Fixed')}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>

                                {/* جدول تفاصيل المستحقات */}
                                <table className="w-full border-collapse font-bold mb-1.5" style={{ border: '1px solid #000000', fontSize: '11px' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '1px solid #000000', backgroundColor: '#c4c8d0' }}>
                                            <th className="py-1 px-2 text-center font-black" style={{ borderInlineEnd: '1px solid #000000', color: '#000000' }}>
                                                {isAr ? 'البيان' : 'Item'}
                                            </th>
                                            <th className="py-1 px-2 text-center font-black" style={{ width: '36%', color: '#000000' }}>
                                                {isAr ? 'القيمة' : 'Amount'}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr style={{ borderBottom: '1px solid #000000' }}>
                                            <td className="py-1 px-2 text-right" style={{ borderInlineEnd: '1px solid #000000' }}>
                                                {isAr ? '(+) العمولات المكتسبة' : '(+) Commissions'}
                                            </td>
                                            <td className="py-1 px-2 text-center font-mono">
                                                +{formatNumber(statementStaffFin?.totalCommissions || 0)} ج.م
                                            </td>
                                        </tr>
                                        <tr style={{ borderBottom: '1px solid #000000' }}>
                                            <td className="py-1 px-2 text-right" style={{ borderInlineEnd: '1px solid #000000' }}>
                                                {isAr ? '(-) السلف والمسحوبات' : '(-) Advances'}
                                            </td>
                                            <td className="py-1 px-2 text-center font-mono">
                                                -{formatNumber(statementStaffFin?.totalAdvances || 0)} ج.م
                                            </td>
                                        </tr>
                                        <tr>
                                            <td className="py-1 px-2 text-right" style={{ borderInlineEnd: '1px solid #000000' }}>
                                                {isAr ? '(-) الجزاءات والخصومات' : '(-) Penalties'}
                                            </td>
                                            <td className="py-1 px-2 text-center font-mono">
                                                -{formatNumber(statementStaffFin?.totalDeductions || 0)} ج.م
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>

                                {/* جدول صافي المستحق للصرف (بنفس نمط إجمالي الفاتورة) */}
                                <table className="w-full border-collapse font-bold mb-2.5" style={{ border: '1px solid #000000' }}>
                                    <tbody>
                                        <tr>
                                            <td
                                                className="text-center whitespace-nowrap py-1.5 px-2 font-black"
                                                style={{ width: '50%', backgroundColor: '#c4c8d0', borderInlineEnd: '1px solid #000000', fontSize: '12px', color: '#000000' }}
                                            >
                                                {isAr ? 'صافي المستحق للصرف' : 'Net Due'}
                                            </td>
                                            <td className="text-center py-1.5 px-2 font-mono font-black" style={{ fontSize: '13px', color: '#000000' }}>
                                                {formatNumber(statementStaffFin?.netDue || 0)} ج.م
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>

                                {/* توقيعات */}
                                <div className="grid grid-cols-2 gap-3 pt-4 text-center text-[9.5px] font-bold text-black">
                                    <div className="border-t border-black pt-1">
                                        {isAr ? 'توقيع واستلام الموظف' : 'Staff Signature'}
                                    </div>
                                    <div className="border-t border-black pt-1">
                                        {isAr ? 'توقيع واعتماد الإدارة' : 'Manager Signature'}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                            <Button
                                variant="secondary"
                                onClick={() => handlePrintSalarySlip(statementStaff)}
                                className="flex items-center gap-1.5 text-xs font-bold"
                            >
                                <Printer size={15} className="text-emerald-500" />
                                <span>{isAr ? 'فاتورة الراتب (Payslip)' : 'Salary Slip'}</span>
                            </Button>

                            <div className="flex items-center gap-2">
                                <Button variant="secondary" onClick={() => setShowStatementModal(false)}>
                                    {isAr ? 'إغلاق' : 'Close'}
                                </Button>
                                <Button
                                    variant="primary"
                                    onClick={() => {
                                        if (statementStaff) {
                                            printStaffStatementThermal(
                                                {
                                                    name: statementStaff.name,
                                                    role: getRoleLabel(statementStaff.role),
                                                    phone: statementStaff.phone,
                                                },
                                                {
                                                    invoicesTotal: statementStaffFin?.invoicesTotal || 0,
                                                    totalCommissions: statementStaffFin?.totalCommissions || 0,
                                                    totalAdvances: statementStaffFin?.totalAdvances || 0,
                                                    totalDeductions: statementStaffFin?.totalDeductions || 0,
                                                    netDue: statementStaffFin?.netDue || 0,
                                                },
                                                {
                                                    shopName: state.settings.shopName,
                                                    phone: state.settings.phone,
                                                    address: state.settings.address,
                                                }
                                            );
                                        }
                                    }}
                                    className="flex items-center gap-1.5 !bg-primary-600 hover:!bg-primary-700 !text-white !border-primary-600"
                                >
                                    <Printer size={15} />
                                    <span>{isAr ? 'طباعة حراري (80mm)' : 'Print Thermal'}</span>
                                </Button>
                            </div>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* مودال تقرير مسير الرواتب والمستحقات المجمعة لفريق العمل بالكامل */}
            {showPayrollReports && (
                <ModalShell
                    title={isAr ? 'مسير الرواتب والمستحقات المجمعة لفريق العمل' : 'Consolidated Payroll Sheet'}
                    onClose={() => setShowPayrollReports(false)}
                    maxWidth="max-w-3xl"
                >
                    <div className="space-y-4 text-right" dir={isAr ? 'rtl' : 'ltr'}>
                        {/* بطاقة المسير المطبوعة */}
                        <div id="printable-payroll-sheet" className="printable-area p-4 bg-white text-black border border-slate-300 rounded-2xl space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                                <div>
                                    <h3 className="font-extrabold text-sm">{state.settings.shopName || 'Flare One'}</h3>
                                    <p className="text-xs text-slate-600 font-bold">{isAr ? 'كشف مسير رواتب وعمولات الموظفين' : 'Staff Payroll Sheet'}</p>
                                </div>
                                <span className="font-mono text-xs text-slate-500">{new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</span>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-300 text-slate-600 font-bold bg-slate-50">
                                            <th className="py-2 px-2">#</th>
                                            <th className="py-2 px-2">{isAr ? 'الموظف' : 'Staff'}</th>
                                            <th className="py-2 px-2">{isAr ? 'الوظيفة' : 'Role'}</th>
                                            <th className="py-2 px-2">{isAr ? 'المبيعات' : 'Sales'}</th>
                                            <th className="py-2 px-2 text-primary-700">{isAr ? 'العمولات (+)' : 'Comm'}</th>
                                            <th className="py-2 px-2 text-rose-700">{isAr ? 'السلف (-)' : 'Advances'}</th>
                                            <th className="py-2 px-2 text-emerald-700">{isAr ? 'الصافي المستحق' : 'Net Due'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200 font-medium">
                                        {(state.staff || []).map((st, idx) => {
                                            const fin = staffFinancials.get(st.id);
                                            return (
                                                <tr key={st.id} className="hover:bg-slate-50">
                                                    <td className="py-2 px-2 font-mono text-slate-500">{idx + 1}</td>
                                                    <td className="py-2 px-2 font-bold text-slate-900">{st.name}</td>
                                                    <td className="py-2 px-2 text-slate-600">{getRoleLabel(st.role)}</td>
                                                    <td className="py-2 px-2 font-mono">{formatNumber(fin?.invoicesTotal || 0)}</td>
                                                    <td className="py-2 px-2 font-mono text-primary-700 font-bold">{formatNumber(fin?.totalCommissions || 0)}</td>
                                                    <td className="py-2 px-2 font-mono text-rose-700 font-bold">{formatNumber(fin?.totalAdvances || 0)}</td>
                                                    <td className="py-2 px-2 font-mono text-emerald-700 font-bold">{formatNumber(fin?.netDue || 0)} ج.م</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    <tfoot>
                                        <tr className="border-t-2 border-slate-400 font-extrabold bg-slate-100 text-slate-900">
                                            <td colSpan={4} className="py-2 px-2 text-left pe-4">{isAr ? 'الإجمالي العام للمنشأة:' : 'Total:'}</td>
                                            <td className="py-2 px-2 font-mono text-primary-700">{formatNumber(teamSummary.totalCommissions)}</td>
                                            <td className="py-2 px-2 font-mono text-rose-700">{formatNumber(teamSummary.totalAdvances)}</td>
                                            <td className="py-2 px-2 font-mono text-emerald-700">{formatNumber(teamSummary.totalNetDue)} ج.م</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                            <Button variant="secondary" onClick={() => setShowPayrollReports(false)}>
                                {isAr ? 'إلغاء' : 'Close'}
                            </Button>
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    const headers = isAr
                                        ? ['م', 'الموظف', 'الوظيفة', 'المبيعات', 'العمولات (+)', 'السلف (-)', 'الصافي المستحق (ج.م)']
                                        : ['#', 'Staff', 'Role', 'Sales', 'Commissions', 'Advances', 'Net Due'];
                                    const rows = (state.staff || []).map((st, idx) => {
                                        const fin = staffFinancials.get(st.id);
                                        return [
                                            idx + 1,
                                            st.name,
                                            getRoleLabel(st.role),
                                            Number(fin?.invoicesTotal || 0),
                                            Number(fin?.totalCommissions || 0),
                                            Number(fin?.totalAdvances || 0),
                                            Number(fin?.netDue || 0),
                                        ];
                                    });
                                    rows.push([
                                        '',
                                        isAr ? 'الإجمالي العام للمنشأة' : 'Total',
                                        '',
                                        '',
                                        Number(teamSummary.totalCommissions || 0),
                                        Number(teamSummary.totalAdvances || 0),
                                        Number(teamSummary.totalNetDue || 0),
                                    ]);
                                    exportToCSV(`مسير_الرواتب_${new Date().toISOString().slice(0, 10)}`, headers, rows);
                                    addToast(isAr ? 'تم تصدير مسير الرواتب بصيغة Excel بنجاح' : 'Payroll sheet exported to Excel', 'success');
                                }}
                                className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700"
                            >
                                <Download size={15} />
                                <span>{isAr ? 'تصدير Excel' : 'Export Excel'}</span>
                            </Button>
                            <Button
                                variant="primary"
                                onClick={() => printReportElement('printable-payroll-sheet', isAr ? 'كشف مسير رواتب وعمولات الموظفين' : 'Staff Payroll Sheet', { pageSize: 'A4', rtl: isAr })}
                                className="flex items-center gap-1.5"
                            >
                                <Printer size={15} />
                                <span>{isAr ? 'طباعة كشف المسير' : 'Print Sheet'}</span>
                            </Button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* مودال إضافة عهدة وأدوات */}
            {showToolsModal && (
                <ModalShell
                    title={isAr ? 'تسليم عهدة وأدوات للموظف' : 'Assign Tool / Custody'}
                    onClose={() => setShowToolsModal(false)}
                    maxWidth="max-w-sm"
                >
                    <div className="space-y-3.5 text-right" dir={isAr ? 'rtl' : 'ltr'}>
                        <div>
                            <Input
                                label={isAr ? 'اسم الأداة / العهدة *' : 'Tool / Item Name *'}
                                value={toolForm.name}
                                onChange={(e: any) => setToolForm({ ...toolForm, name: e.target.value })}
                                placeholder={isAr ? 'مثال: جهاز باركود، ماكينة حلاقة، مفتاح فرع' : 'e.g. Barcode scanner'}
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {isAr ? 'حالة الأداة عند التسليم' : 'Condition'}
                            </label>
                            <select
                                value={toolForm.condition}
                                onChange={(e) => setToolForm({ ...toolForm, condition: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs outline-none"
                            >
                                <option value="New">{isAr ? 'جديدة بالكامل (New)' : 'New'}</option>
                                <option value="Used">{isAr ? 'مستعملة وبحالة جيدة (Used)' : 'Used'}</option>
                                <option value="Fair">{isAr ? 'متوسطة الحالة (Fair)' : 'Fair'}</option>
                            </select>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                            <Button variant="secondary" onClick={() => setShowToolsModal(false)}>
                                {isAr ? 'إلغاء' : 'Cancel'}
                            </Button>
                            <Button variant="primary" onClick={handleAddTool}>
                                {isAr ? 'تسجيل العهدة' : 'Assign'}
                            </Button>
                        </div>
                    </div>
                </ModalShell>
            )}
            {/* نافذة تأكيد الإجراءات الفاخرة */}
            <ConfirmModal
                isOpen={!!confirmModalData}
                title={confirmModalData?.title || ''}
                message={confirmModalData?.message || ''}
                confirmText={isAr ? 'تأكيد الحذف' : 'Delete'}
                cancelText={isAr ? 'إلغاء' : 'Cancel'}
                variant="danger"
                onConfirm={() => confirmModalData?.onConfirm()}
                onCancel={() => setConfirmModalData(null)}
            />

        </div>
    );
};
