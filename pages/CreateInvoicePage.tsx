const getStockForBranch = (item: Item, locId?: string): number => {
    if (!item) return 0;
    if (locId && item.locationQuantities && typeof item.locationQuantities[locId] === 'number') {
        return item.locationQuantities[locId];
    }
    return item.quantity;
};
import { normalizeBarcode, useBarcodeScanner } from '../lib/barcode';
import { normalizePhone, isValidPhone } from '../lib/phoneUtils';
/* تم فصل هذا الملف من App.tsx (نظام ProCashier) */
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { ChevronDown, LayoutDashboard, FileText, Users, Calendar, Package, Settings, LogOut, Plus, Trash2, Printer, Globe, DollarSign, TrendingUp, AlertCircle, Clock, Sun, Moon, Flask, Sparkles, Search, HelpCircle, Keyboard, Award, PauseCircle, X, CreditCard, Scissors, Eye, EyeOff, Keypad, User, ArrowLeft, ArrowRight, ChevronRight, Wallet, Banknote, PieChart, Activity, Fingerprint, WifiOff, Wifi, Check, Info, ArrowUp, ArrowDown, Filter, Tag, MapPin, BarChart2, RefreshCw, Smartphone, Lock, Shield, Edit } from '../components/Icons';
import { Invoice, Item, Reservation, Expense, Note, User as UserType, ClosingReport, Category, Location, Supplier } from '../types';
import { Card, Button, Input, ModalShell, ToastContainer, SimpleBarChart, useSound, ConfirmModal } from '../components/ui';
import { FilterModal } from '../components/FilterModal';
import { AuditLogs } from './AuditLogsPage';
import { AdminUsers } from './AdminUsersPage';
import { testConnection, onSyncStatus, flushQueue, getSyncStatus, pushBackup, fetchBackup, type SyncStatus } from '../lib/serverSync';
import { localIsoToday, parseInvoiceDate, formatAppointmentTime, formatAppointmentDate } from '../lib/dates';
import { pushCustomerNotificationToSupabase, getCloudAccount, DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY } from '../lib/supabaseSync';
import { round2, validatePayment, paymentOf, type PaymentPart, getAutoShrinkNumberClass } from '../lib/payments';
import {
    calculateFeeByPer1000,
    DEFAULT_ENABLED_PAYMENT_METHODS,
    DEFAULT_FEE_PER_1000,
} from '../lib/paymentFees';
import { buildPrintIdentity } from '../lib/printDesign';
import { InvoiceReceipt } from '../components/InvoiceReceipt';
import { PrintActions, openInvoiceWhatsApp } from '../components/PrintActions';
import { isMainBranch, getActiveBranch } from '../lib/branchUtils';
import { AdminApprovalModal } from '../components/AdminApprovalModal';

const DRAFT_KEY = 'procashier_active_invoice_draft_v1';

const getInitialInvoiceDraft = () => {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse invoice draft', e);
  }
  return null;
};

export const CreateInvoice = ({ onClose }: any) => {
  const { state, addInvoice, updateInvoice, voidInvoice, holdInvoice, restoreInvoice, deleteHeldInvoice, t, addToast, addCustomer, updateCustomer, addCustomerPayment, addStaff, updateSettings, language, addItem, formatNumber, formatDate, formatTime, formatDateTime, triggerOpenCashDrawer, currentUser, updateReservation, addAuditLog } = useApp();
  const isMain = isMainBranch(state.settings.currentLocationId, state.locations);
  const activeBranch = getActiveBranch(state.settings.currentLocationId, state.locations);
  const { playBeep, playCashChime, playScan } = useSound();
  // إزالة التحديث الدوري غير المستخدم لتفادي إعادة تصيير شاشة الفاتورة كل ثانية
  
  // استرجاع المسودة المحفوظة تلقائياً إذا وجدت حتى لا تضيع عند مغادرة الصفحة
  const initialDraft = useMemo(() => {
    const draft = getInitialInvoiceDraft();
    if (!draft) return null;
    // إذا كان المخزون فارغاً (حالة المتجر النظيف أو بعد إعادة التعيين) يتم تفريغ ومسح المسودة فوراً
    if (!state.items || state.items.length === 0) {
      try { localStorage.removeItem(DRAFT_KEY); } catch {}
      return null;
    }
    // تصفية واستبعاد أي عناصر بالمسودة لم تعد موجودة في المخزون
    const validItems = (draft.selectedItems || []).filter((si: any) =>
      state.items.some(i => i.id === si.item?.id)
    );
    if (validItems.length === 0 && !draft.customerName && !draft.phone && !draft.notes) {
      try { localStorage.removeItem(DRAFT_KEY); } catch {}
      return null;
    }
    return { ...draft, selectedItems: validItems };
  }, [state.items]);
  
  const [phone, setPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerIdInput, setCustomerIdInput] = useState('');
  const [notes, setNotes] = useState(initialDraft?.notes || '');
  const [selectedStaffId, setSelectedStaffId] = useState(initialDraft?.selectedStaffId || '');
  const [customerSectionOpen, setCustomerSectionOpen] = useState(false);
  const [selectedQuickPayment, setSelectedQuickPayment] = useState<'cash' | 'instapay' | 'card' | 'wallet' | 'credit'>('cash');
  
  const todayIso = localIsoToday();
  const todayReadyReservations = useMemo(() => {
    return (state.reservations || []).filter(r => 
      r.date === todayIso && 
      r.status !== 'completed' && 
      r.status !== 'cancelled'
    );
  }, [state.reservations, todayIso]);

  const loadReservationToCart = (res: Reservation) => {
    const rawName = (res.customerName || (res as any).customer_name || '').trim();
    const pMatch = rawName ? rawName.match(/\(([^)]+)\)/) : null;
    const pStr = res.phone || (res as any).phone || (pMatch ? pMatch[1].trim() : '');
    const cleanName = rawName ? rawName.replace(/\s*\([^)]*\)/, '').trim() : '';

    if (res.id) setLinkedReservationId(String(res.id));
    if (cleanName) setCustomerName(cleanName);
    if (pStr) setPhone(pStr);
    const sTarget = res.staffId || res.staffName || (res as any).staff_name;
    if (sTarget) {
      const match = state.staff.find(s => String(s.id) === String(sTarget) || s.name === sTarget);
      if (match) setSelectedStaffId(String(match.id));
      else if (res.staffId) setSelectedStaffId(String(res.staffId));
    }
    if (res.notes) setNotes(res.notes);
    if (res.serviceName) {
      const sName = res.serviceName.trim().toLowerCase();
      const match = state.items.find(it => 
        it.nameAr.toLowerCase().includes(sName) || 
        (it.nameEn && it.nameEn.toLowerCase().includes(sName))
      );
      if (match) {
        setSelectedItems([{ item: match, qty: 1 }]);
      }
    }
    addToast(language === 'ar' ? `تم تحميل حجز "${cleanName || rawName}" في الفاتورة بنجاح` : `Reservation loaded: ${cleanName}`, 'success');
  };
  const [showQuickAddBarberModal, setShowQuickAddBarberModal] = useState(false);
  const [newBarberName, setNewBarberName] = useState('');
  const [newBarberPhone, setNewBarberPhone] = useState('');
  const [newBarberCommissionType, setNewBarberCommissionType] = useState<'none' | 'daily' | 'percent' | 'fixed'>('none');
  const [newBarberCommissionValue, setNewBarberCommissionValue] = useState<string>('0');

  const handleCreateBarber = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newBarberName.trim();
    if (!trimmed) {
      addToast(language === 'ar' ? 'يرجى كتابة اسم الحلاق' : 'Please enter barber name', 'error');
      return;
    }
    const newId = String(Date.now());
    const commVal = newBarberCommissionType === 'none' ? 0 : (parseFloat(newBarberCommissionValue) || 0);
    addStaff({
      id: newId,
      name: trimmed,
      phone: newBarberPhone.trim(),
      role: 'barber',
      active: true,
      locationIds: [state.settings?.currentLocationId || '1'],
      commissionType: newBarberCommissionType,
      commissionValue: commVal,
      dailyRate: newBarberCommissionType === 'daily' ? commVal : undefined,
    });
    setSelectedStaffId(newId);
    addToast(language === 'ar' ? `تم إضافة الحلاق "${trimmed}" وتحديده بنجاح` : `Barber "${trimmed}" added and selected`, 'success');
    setNewBarberName('');
    setNewBarberPhone('');
    setNewBarberCommissionType('none');
    setNewBarberCommissionValue('0');
    setShowQuickAddBarberModal(false);
  };

  const [showHeldInvoices, setShowHeldInvoices] = useState(false);
  const [showHoldPromptModal, setShowHoldPromptModal] = useState(false);
  const [holdNoteInput, setHoldNoteInput] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [heldInvoiceToDelete, setHeldInvoiceToDelete] = useState<number | null>(null);

  // ماسح الباركود العام: يعمل في أي مكان بالصفحة عند استخدام جهاز الباركود USB أو البلوتوث
  useBarcodeScanner((scannedCode) => {
    const code = normalizeBarcode(scannedCode);
    if (!code) return;

    const found = state.items.find(i => 
      (i.barcode && normalizeBarcode(i.barcode).toLowerCase() === code.toLowerCase()) ||
      (i.sku && normalizeBarcode(i.sku).toLowerCase() === code.toLowerCase()) ||
      (i.id && i.id.toLowerCase() === code.toLowerCase())
    );

    if (found) {
      playBeep();
      addToInvoice(found);
      const itemName = language === 'ar' ? found.nameAr : (found.nameEn || found.nameAr);
      addToast(`${itemName} (+1)`, 'success');
    } else {
      addToast(language === 'ar' ? `الباركود [${code}] غير مسجل في المخزون` : `Barcode [${code}] not found`, 'error');
    }
  });
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const customerDropdownRef = useRef<HTMLDivElement>(null);
  const [showBarberDropdown, setShowBarberDropdown] = useState(false);
  const [barberSearchQuery, setBarberSearchQuery] = useState('');
  const barberDropdownRef = useRef<HTMLDivElement>(null);

  // إغلاق القوائم المنسدلة التلقائية للعملاء والحلاقين عند النقر خارجها
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(e.target as Node)) {
        setShowCustomerDropdown(false);
      }
      if (barberDropdownRef.current && !barberDropdownRef.current.contains(e.target as Node)) {
        setShowBarberDropdown(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowBarberDropdown(false);
        setShowCustomerDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const activeBarbers = useMemo(() => state.staff.filter(s => s.active), [state.staff]);
  const selectedBarber = useMemo(() => activeBarbers.find(s => s.id === selectedStaffId), [activeBarbers, selectedStaffId]);
  const filteredBarbers = useMemo(() => {
    if (!barberSearchQuery.trim()) return activeBarbers;
    const q = barberSearchQuery.trim().toLowerCase();
    return activeBarbers.filter(s => 
      (s.name && s.name.toLowerCase().includes(q)) || 
      (s.phone && s.phone.includes(q)) ||
      (s.role && s.role.toLowerCase().includes(q))
    );
  }, [activeBarbers, barberSearchQuery]);

  const filteredCustomerSuggestions = useMemo(() => {
    const rawP = (phone || '').trim();
    const qPhone = rawP === '--' ? '' : rawP.replace(/[^0-9]/g, '');
    const qName = (customerName || '').trim().toLowerCase();
    const qId = (customerIdInput || '').trim();

    if (!qPhone && !qName && !qId) {
      return state.customers.slice(0, 15);
    }

    return state.customers.filter(c => {
      const cPhone = (c.phone || '').replace(/[^0-9]/g, '');
      const cName = (c.name || '').toLowerCase();
      const cId = c.id ? String(c.id) : '';

      const matchPhone = qPhone ? cPhone.includes(qPhone) : false;
      const matchName = qName ? cName.includes(qName) : false;
      const matchId = qId ? cId === qId : false;

      if (qPhone && qName) return matchPhone || matchName;
      if (qPhone) return matchPhone;
      if (qName) return matchName;
      return matchId;
    }).slice(0, 20);
  }, [phone, customerName, customerIdInput, state.customers]);

  const updateItemQuantity = (id: string, delta: number) => {
    setSelectedItems((prev: any[]) => {
      return prev.map(i => {
        if (i.item.id === id) {
          const newQty = i.qty + delta;
          if (delta > 0 && i.item.type === 'product' && i.item.trackStock) {
            const stockItem = state.items.find(si => si.id === id);
            const curBranchId = state.settings.currentLocationId || '1';
            const maxAvailable = stockItem ? getStockForBranch(stockItem, curBranchId) : getStockForBranch(i.item, curBranchId);
            if (newQty > maxAvailable) {
              addToast(language === 'ar' ? `الكمية بالمخزن (${maxAvailable}) فقط` : `Stock limit reached (${maxAvailable})`, 'error');
              return i;
            }
          }
          return newQty > 0 ? { ...i, qty: newQty } : null;
        }
        return i;
      }).filter(Boolean);
    });
  };

  const setItemDirectQuantity = (id: string, targetQty: number) => {
    setSelectedItems((prev: any[]) => {
      return prev.map(i => {
        if (i.item.id === id) {
          const clamped = Math.max(1, targetQty);
          if (i.item.type === 'product' && i.item.trackStock) {
            const stockItem = state.items.find(si => si.id === id);
            const curBranchId = state.settings.currentLocationId || '1';
            const maxAvailable = stockItem ? getStockForBranch(stockItem, curBranchId) : getStockForBranch(i.item, curBranchId);
            if (clamped > maxAvailable) {
              addToast(language === 'ar' ? `الكمية بالمخزن (${maxAvailable}) فقط` : `Stock limit reached (${maxAvailable})`, 'error');
              return { ...i, qty: maxAvailable };
            }
          }
          return { ...i, qty: clamped };
        }
        return i;
      });
    });
  };

  // Quick Add Customer State
  const [isQuickAddingCustomer, setIsQuickAddingCustomer] = useState(false);
  const [quickCustomerForm, setQuickCustomerForm] = useState({ name: '', phone: '' });

  const handleQuickAddCustomer = (e?: any) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const nameTrimmed = (quickCustomerForm.name || '').trim();
    const rawPhone = (quickCustomerForm.phone || '').trim();

    if (!nameTrimmed) {
      addToast(language === 'ar' ? 'يرجى إدخال اسم العميل' : 'Please enter customer name', 'error');
      return;
    }

    // شرط: يجب أن يكون اسم العميل ثلاثياً على الأقل (3 أسماء)
    const nameParts = nameTrimmed.split(/\s+/).filter(Boolean);
    if (nameParts.length < 3) {
      addToast(
        language === 'ar'
          ? 'شرط: يجب إدخال اسم العميل ثلاثياً على الأقل (مثال: محمد أحمد علي)'
          : 'Customer name must be at least 3 parts (tripartite name)',
        'error'
      );
      return;
    }
    if (nameParts.some(part => part.length < 2)) {
      addToast(
        language === 'ar'
          ? 'يرجى كتابة أسماء صحيحة (كل مقطع يتكون من حرفين على الأقل)'
          : 'Please enter valid names (each name at least 2 characters)',
        'error'
      );
      return;
    }

    if (!rawPhone) {
      addToast(language === 'ar' ? 'يرجى إدخال رقم الهاتف' : 'Please enter phone number', 'error');
      return;
    }

    // تنظيف وتوحيد رقم الهاتف (تحويل الأرقام العربية، إزالة المسافات، معالجة كود الدولة)
    let cleanPhone = normalizePhone(rawPhone);

    // التحقق من صحة الرقم (11 رقماً تبدأ بـ 01 أو رقم دولي معتمد)
    if (!isValidPhone(cleanPhone)) {
      addToast(
        language === 'ar'
          ? 'شرط: رقم الهاتف المحمول يجب أن يبدأ بـ 01 ويتكون من 11 رقماً (مثال: 01012345678)'
          : 'Phone number must start with 01 and be 11 digits',
        'error'
      );
      return;
    }

    try {
      const generatedId = addCustomer({
        name: nameTrimmed,
        phone: cleanPhone,
        creditLimit: 0,
        balance: 0,
        notes: ''
      });

      setPhone(cleanPhone);
      setCustomerName(nameTrimmed);
      if (generatedId) {
        setCustomerIdInput(String(generatedId));
      }

      setIsQuickAddingCustomer(false);
      setQuickCustomerForm({ name: '', phone: '' });
      addToast(language === 'ar' ? `تمت إضافة العميل «${nameTrimmed}» واختياره بنجاح` : 'Customer added successfully', 'success');
    } catch (err: any) {
      addToast(err?.message || 'تعذر إضافة العميل', 'error');
    }
  };

  // Quick Add Item / Service State
  const [isQuickAddingItem, setIsQuickAddingItem] = useState(false);
  const [quickItemForm, setQuickItemForm] = useState({
    nameAr: '',
    nameEn: '',
    price: '',
    costPrice: '',
    type: 'product' as 'product' | 'service',
    categoryId: '',
    quantity: '10',
    barcode: '',
    trackStock: true
  });

  const handleQuickAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const nameAr = quickItemForm.nameAr.trim();
    if (!nameAr || !quickItemForm.price) {
      addToast(language === 'ar' ? 'يرجى إدخال اسم وسعر العنصر' : 'Please enter item name and price', 'error');
      return;
    }

    const price = parseFloat(quickItemForm.price) || 0;
    const costPrice = parseFloat(quickItemForm.costPrice) || 0;
    const qty = quickItemForm.type === 'product' && quickItemForm.trackStock ? (parseInt(quickItemForm.quantity) || 0) : 0;
    const isService = quickItemForm.type === 'service';

    const newItem: Item = {
      id: crypto.randomUUID(),
      nameAr,
      nameEn: quickItemForm.nameEn.trim() || nameAr,
      categoryId: quickItemForm.categoryId || (state.categories[0]?.id || ''),
      price,
      costPrice,
      cost: costPrice,
      stock: qty,
      quantity: qty,
      trackStock: !isService && quickItemForm.trackStock,
      alertThreshold: 3,
      variants: [],
      modifiers: [],
      type: quickItemForm.type,
      barcode: quickItemForm.barcode.trim() || undefined,
      returnable: !isService
    };

    addItem(newItem);
    addToInvoice(newItem);
    addToast(language === 'ar' ? `تم إضافة "${nameAr}" وإدراجه في الفاتورة بنجاح` : `Item "${nameAr}" added to invoice`, 'success');
    setIsQuickAddingItem(false);
    setQuickItemForm({
      nameAr: '',
      nameEn: '',
      price: '',
      costPrice: '',
      type: 'product',
      categoryId: '',
      quantity: '10',
      barcode: '',
      trackStock: true
    });
  };

  // Auto-detect customer (فقط عند وجود رقم هاتف فعلي لتجنب مطابقة السجلات الفارغة)
  const existingCustomer = useMemo(() => {
    if (!phone || phone === '--' || phone.trim() === '') return undefined;
    return state.customers.find(c => c.phone && c.phone.trim() === phone.trim());
  }, [state.customers, phone]);

  // مزامنة كود العميل تلقائياً مع ترقيم العميل النقدي
  useEffect(() => {
    const match = (customerName || '').trim().match(/^عميل نقدي(?:\s+(\d+))?$/i) || (customerName || '').trim().match(/^cash customer(?:\s+(\d+))?$/i);
    if (match) {
      const num = match[1] || '1';
      if (customerIdInput !== num) {
        setCustomerIdInput(num);
      }
    }
  }, [customerName, customerIdInput]);

  // إدارة سداد وتعديل بيانات العميل من بطاقة العميل
  const [showCustomerPaymentModal, setShowCustomerPaymentModal] = useState(false);
  const [customerPaymentForm, setCustomerPaymentForm] = useState({
    amount: '',
    paymentMethod: 'cash' as 'cash' | 'card' | 'wallet' | 'instapay',
    notes: ''
  });

  const [showCustomerEditModal, setShowCustomerEditModal] = useState(false);
  const [customerEditForm, setCustomerEditForm] = useState({
    name: '',
    phone: '',
    creditLimit: 0,
    notes: '',
    isVip: false
  });

  const openEditCustomerModal = () => {
    if (!existingCustomer) return;
    setCustomerEditForm({
      name: existingCustomer.name || '',
      phone: existingCustomer.phone || '',
      creditLimit: existingCustomer.creditLimit || 0,
      notes: existingCustomer.notes || '',
      isVip: existingCustomer.tier === 'Gold' || existingCustomer.tier === 'VIP'
    });
    setShowCustomerEditModal(true);
  };

  const handleSettleCustomerDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingCustomer) return;
    const amountNum = parseFloat(customerPaymentForm.amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      addToast(language === 'ar' ? 'يرجى إدخال مبلغ سداد صحيح أكبر من الصفر' : 'Please enter a valid amount', 'error');
      return;
    }
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    addCustomerPayment({
      customerId: existingCustomer.id,
      customerName: existingCustomer.name,
      amount: amountNum,
      date: dateStr,
      timestamp: Date.now(),
      paymentMethod: customerPaymentForm.paymentMethod,
      notes: customerPaymentForm.notes.trim(),
      locationId: state.settings.currentLocationId
    });

    addToast(language === 'ar' ? `تم تسجيل سداد مبلغ ${amountNum.toLocaleString('en-US')} ج.م بنجاح` : `Recorded payment of ${amountNum} EGP successfully`, 'success');
    setShowCustomerPaymentModal(false);
  };

  const handleSaveCustomerEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingCustomer) return;
    const trimmedName = customerEditForm.name.trim();
    const trimmedPhone = customerEditForm.phone.trim();
    if (!trimmedName) {
      addToast(language === 'ar' ? 'يرجى إدخال اسم العميل' : 'Please enter customer name', 'error');
      return;
    }
    if (!trimmedPhone) {
      addToast(language === 'ar' ? 'يرجى إدخال رقم هاتف العميل' : 'Please enter customer phone', 'error');
      return;
    }

    updateCustomer({
      ...existingCustomer,
      name: trimmedName,
      phone: trimmedPhone,
      creditLimit: Math.max(0, parseFloat(String(customerEditForm.creditLimit)) || 0),
      notes: customerEditForm.notes.trim(),
      tier: customerEditForm.isVip ? 'Gold' : (existingCustomer.tier === 'Gold' ? 'Bronze' : existingCustomer.tier)
    });

    setCustomerName(trimmedName);
    setPhone(trimmedPhone);
    addToast(language === 'ar' ? 'تم حفظ وتحديث بيانات العميل بنجاح' : 'Customer updated successfully', 'success');
    setShowCustomerEditModal(false);
  };

  const [selectedItems, setSelectedItems] = useState((initialDraft?.selectedItems || []) as any);
  const [showPreview, setShowPreview] = useState(false);
  const [createdInvoice, setCreatedInvoice] = useState(null as any);
  const [linkedReservationId, setLinkedReservationId] = useState<string | null>(null);
  const [discountPercent, setDiscountPercent] = useState(
    initialDraft?.discountPercent !== undefined ? initialDraft.discountPercent : (state.settings.autoApplyDiscount ? state.settings.defaultDiscountPercent : 0)
  );
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>(
    initialDraft?.discountType || 'percentage'
  );
  const [discountFixedAmount, setDiscountFixedAmount] = useState<number>(
    initialDraft?.discountFixedAmount !== undefined ? initialDraft.discountFixedAmount : 0
  );
  const [discountReason, setDiscountReason] = useState<string>(
    initialDraft?.discountReason || 'خصم عام'
  );
  const [customDiscountReason, setCustomDiscountReason] = useState<string>(
    initialDraft?.customDiscountReason || ''
  );
  const [taxPercent, setTaxPercent] = useState(
    initialDraft?.taxPercent !== undefined ? initialDraft.taxPercent : (state.settings.autoApplyTax ? state.settings.defaultTaxPercent : 0)
  );
  const [taxType, setTaxType] = useState<'percentage' | 'fixed'>(
    initialDraft?.taxType || 'percentage'
  );
  const [taxFixedAmount, setTaxFixedAmount] = useState<number>(
    initialDraft?.taxFixedAmount !== undefined ? initialDraft.taxFixedAmount : 0
  );

  // تحميل بيانات الحجز القادم من شاشة الحجوزات فورياً في الفاتورة
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('pending_pos_reservation');
      if (raw) {
        sessionStorage.removeItem('pending_pos_reservation');
        const res = JSON.parse(raw);
        const cName = res.customerName || (res as any).customer_name || '';
        const pMatch = cName ? cName.match(/\(([^)]+)\)/) : null;
        const phone = res.phone || (res as any).phone || (pMatch ? pMatch[1].trim() : '');
        const cleanName = cName ? cName.replace(/\s*\([^)]*\)/, '').trim() : '';

        if (res.id) setLinkedReservationId(String(res.id));
        if (cleanName) setCustomerName(cleanName);
        if (phone) setPhone(phone);
        const sTarget = res.staffId || res.staffName || (res as any).staff_name;
        if (sTarget) {
          const match = state.staff.find(s => String(s.id) === String(sTarget) || s.name === sTarget);
          if (match) setSelectedStaffId(String(match.id));
          else if (res.staffId) setSelectedStaffId(String(res.staffId));
        }
        if (res.notes) setNotes(res.notes);
        if (res.serviceName) {
          const sName = res.serviceName.trim().toLowerCase();
          const match = state.items.find(it => 
            it.nameAr.toLowerCase().includes(sName) || 
            (it.nameEn && it.nameEn.toLowerCase().includes(sName))
          );
          if (match) {
            setSelectedItems([{ item: match, qty: 1 }]);
          }
        }
        addToast(language === 'ar' ? `تم تحميل بيانات الحجز (${res.customerName}) في الفاتورة بنجاح` : `Reservation loaded: ${res.customerName}`, 'success');
      }
    } catch(e) {}
  }, []);

  // حفظ مسودة الفاتورة تلقائياً عند أي تعديل لتبقى موجودة عند الخروج والرجوع
  useEffect(() => {
    if (selectedItems.length > 0 || customerName.trim() || phone.trim() || notes.trim()) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        phone,
        customerName,
        customerIdInput,
        notes,
        selectedStaffId,
        selectedItems,
        discountPercent,
        discountType,
        discountFixedAmount,
        discountReason,
        customDiscountReason,
        taxPercent,
        taxType,
        taxFixedAmount
      }));
    } else {
      localStorage.removeItem(DRAFT_KEY);
    }
  }, [phone, customerName, customerIdInput, notes, selectedStaffId, selectedItems, discountPercent, discountType, discountFixedAmount, discountReason, customDiscountReason, taxPercent, taxType, taxFixedAmount]);

  // التأكد من أن الحلاق المختار ما زال نشطاً دون إجبار النظام على اختيار أي حلاق تلقائياً
  useEffect(() => {
    const activeStaff = state.staff.filter(s => s.active);
    if (selectedStaffId && !activeStaff.some(s => s.id === selectedStaffId)) {
      setSelectedStaffId('');
    }
  }, [state.staff, selectedStaffId]);
  
  // Payment Modal State (دفع مختلط: كاش / بطاقة / محفظة / على الحساب)
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'normal' | 'credit'>('normal');
  const [partCash, setPartCash] = useState('');
  const [paymentMethodTab, setPaymentMethodTab] = useState<'cash' | 'card' | 'wallet' | 'credit' | 'split'>('cash');
  const [partCard, setPartCard] = useState('');
  const [partWallet, setPartWallet] = useState('');
  const [partInstapay, setPartInstapay] = useState('');
  const [partCredit, setPartCredit] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [addFeeChoice, setAddFeeChoice] = useState<'yes' | 'no' | null>(null);

  // حالة موافقة المدير على نسبة خصم تتجاوز صلاحية الكاشير
  const [showDiscountApprovalModal, setShowDiscountApprovalModal] = useState(false);
  const [isDiscountApprovedByAdmin, setIsDiscountApprovedByAdmin] = useState(false);

  const addToInvoice = (item: Item) => {
    const isProduct = item.type === 'product';
    const curBranchId = state.settings.currentLocationId || '1';
    const branchStock = getStockForBranch(item, curBranchId);
    if (isProduct && item.trackStock && branchStock <= 0) {
        addToast(language === 'ar' ? `المنتج [${item.nameAr}] نفد من مخزون هذا الفرع تماماً (الكمية 0)` : `[${item.nameEn || item.nameAr}] is out of stock in this branch`, 'error');
        return;
    }

    const existing = selectedItems.find(i => i.item.id === item.id);
    if (isProduct && item.trackStock && existing && (existing.qty + 1) > branchStock) {
        addToast(language === 'ar' ? `الكمية المتوفرة بمخزن هذا الفرع (${branchStock}) فقط` : `Only ${branchStock} available in this branch`, 'error');
        return;
    }

    playScan();
    setSelectedItems(prev => {
        const exists = prev.find(i => i.item.id === item.id);
        if(exists) {
            return prev.map(i => i.item.id === item.id ? {...i, qty: i.qty + 1} : i);
        }
        return [...prev, { item, qty: 1, modifiers: [] }];
    });
  };

  const removeFromInvoice = (id: string) => {
    setSelectedItems(prev => prev.filter(i => i.item.id !== id));
  };

  // محرك قراءة الباركود التلقائي والسريع بنقاط البيع (POS Rapid Barcode Scanner Engine)
  useEffect(() => {
    let buffer = '';
    let lastKeyTime = Date.now();

    const handleBarcodeScan = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      const now = Date.now();
      const elapsed = now - lastKeyTime;
      lastKeyTime = now;

      if (e.key === 'Enter') {
        if (buffer.length >= 3) {
          const barcode = buffer.trim();
          const matched = state.items.find(it => 
            (it.barcode && it.barcode.trim() === barcode) ||
            (it.sku && it.sku.trim() === barcode)
          );
          if (matched) {
            e.preventDefault();
            addToInvoice(matched);
            addToast(language === 'ar' ? `تم مسح الباركود بنجاح: ${matched.nameAr}` : `Barcode scanned: ${matched.nameEn || matched.nameAr}`, 'success');
            buffer = '';
            return;
          }
        }
        buffer = '';
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (elapsed > 120 && !isInput) {
          buffer = e.key;
        } else {
          buffer += e.key;
        }
      }
    };

    window.addEventListener('keydown', handleBarcodeScan);
    return () => window.removeEventListener('keydown', handleBarcodeScan);
  }, [state.items, addToInvoice, language, addToast]);

  const popularItemIds = useMemo(() => {
    const freq: Record<string, number> = {};
    (state.invoices || []).forEach(inv => {
      (inv.items || []).forEach((it: any) => {
        const id = it.itemId || it.id;
        if (id) freq[id] = (freq[id] || 0) + (it.quantity || 1);
      });
    });
    const sorted = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 8).map(e => e[0]);
    if (sorted.length === 0) {
      return new Set(state.items.filter(i => i.type === 'service').slice(0, 6).map(i => i.id));
    }
    return new Set(sorted);
  }, [state.invoices, state.items]);

  const displayedItems = useMemo(() => {
    const q = itemSearch.toLowerCase().trim();
    return state.items.filter(item => {
      const matchesSearch = !q || 
        (item.nameAr && item.nameAr.toLowerCase().includes(q)) || 
        (item.nameEn && item.nameEn.toLowerCase().includes(q)) ||
        (item.barcode && item.barcode.toLowerCase().includes(q)) ||
        (item.sku && item.sku.toLowerCase().includes(q));
      
      if (!matchesSearch) return false;

      if (selectedCategory === 'all') return true;
      if (selectedCategory === 'popular') return popularItemIds.has(item.id);
      if (selectedCategory === 'services') return item.type === 'service';
      if (selectedCategory === 'products') return item.type === 'product';
      return item.categoryId === selectedCategory;
    });
  }, [state.items, itemSearch, selectedCategory, popularItemIds]);

  const [visibleLimit, setVisibleLimit] = useState(60);
  useEffect(() => {
    setVisibleLimit(60);
  }, [itemSearch, selectedCategory]);

  const itemCounts = useMemo(() => {
    const total = state.items.length;
    const popular = popularItemIds.size;
    const services = state.items.filter(i => i.type === 'service').length;
    const products = state.items.filter(i => i.type === 'product').length;
    return { total, popular, services, products };
  }, [state.items, popularItemIds]);

  const subtotal = round2(selectedItems.reduce((acc, item) => acc + (item.item.price * item.qty), 0));
  
  // حساب مبلغ ونسبة الخصم حسب النوع المختار (نسبة مئوية أو مبلغ ثابت)
  const discountAmount = useMemo(() => {
    if (discountType === 'percentage') {
      return round2((Math.max(0, Math.min(100, discountPercent)) / 100) * subtotal);
    } else {
      return round2(Math.min(subtotal, Math.max(0, discountFixedAmount)));
    }
  }, [discountType, discountPercent, discountFixedAmount, subtotal]);

  const effectiveDiscountPercent = useMemo(() => {
    if (discountType === 'percentage') {
      return discountPercent;
    }
    return subtotal > 0 ? round2((discountAmount / subtotal) * 100) : 0;
  }, [discountType, discountPercent, discountAmount, subtotal]);

  const taxableBase = round2(Math.max(0, subtotal - discountAmount));
  const taxAmount = useMemo(() => {
    if (taxType === 'percentage') {
      return round2((Math.max(0, Math.min(100, taxPercent)) / 100) * taxableBase);
    }
    return round2(Math.max(0, taxFixedAmount));
  }, [taxType, taxPercent, taxFixedAmount, taxableBase]);

  const effectiveTaxPercent = useMemo(() => {
    if (taxType === 'percentage') return taxPercent;
    return taxableBase > 0 ? round2((taxAmount / taxableBase) * 100) : 0;
  }, [taxType, taxPercent, taxAmount, taxableBase]);

  const total = round2(Math.max(0, taxableBase + taxAmount));

  // --- حالة الدفع المختلط (محسوبة لحظياً من حقول التقسيم) ---
  const num = (v: string) => { const n = parseFloat(v); return isFinite(n) && n > 0 ? round2(n) : 0; };
  const partsRaw: PaymentPart[] = [
      { method: 'cash', amount: num(partCash) },
      { method: 'card', amount: num(partCard) },
      { method: 'wallet', amount: num(partWallet) },
      { method: 'credit', amount: num(partCredit) }
  ];
  const draftParts: PaymentPart[] = partsRaw.filter(p => p.amount > 0);
  const draftCashPart = round2(draftParts.filter(p => p.method === 'cash').reduce((a, p) => a + p.amount, 0));
  const draftReceived = draftCashPart > 0 ? num(cashReceived) : 0;
  
  // حساب الأرصدة الحية للنقدية والمحفظة وإنستا باي اليوم
  const todayDateStr = localIsoToday();
  const todayInvoices = useMemo(() => {
    return state.invoices.filter(i => i.date === todayDateStr && i.status !== 'void');
  }, [state.invoices, todayDateStr]);

  const { todayCashBalance, todayWalletBalance, todayInstapayBalance } = useMemo(() => {
    let cash = state.settings.cashDrawerOpening || 0;
    let wallet = 0;
    let instapay = 0;

    todayInvoices.forEach(inv => {
      if (inv.paymentParts && inv.paymentParts.length > 0) {
        inv.paymentParts.forEach(p => {
          if (p.method === 'cash') cash += p.amount;
          else if (p.method === 'wallet') wallet += p.amount;
          else if (p.method === 'instapay') instapay += p.amount;
        });
      } else {
        if (inv.paymentMethod === 'cash') cash += (inv.cashPaid !== undefined ? inv.cashPaid : inv.total);
        else if (inv.paymentMethod === 'wallet') wallet += inv.total;
        else if (inv.paymentMethod === 'instapay') instapay += inv.total;
      }
    });

    (state.customerPayments || []).filter(cp => cp.date === todayDateStr).forEach(cp => {
      if (cp.paymentMethod === 'cash') cash += cp.amount;
      else if (cp.paymentMethod === 'wallet') wallet += cp.amount;
      else if (cp.paymentMethod === 'instapay') instapay += cp.amount;
    });

    state.expenses.filter(e => e.date === todayDateStr && (e.method === 'cash' || !e.method)).forEach(e => {
      cash -= e.amount;
    });

    return {
      todayCashBalance: Math.max(0, cash),
      todayWalletBalance: wallet,
      todayInstapayBalance: instapay
    };
  }, [todayInvoices, state.customerPayments, state.expenses, state.settings.cashDrawerOpening, todayDateStr]);

  const enabledMethods = state.settings?.enabledPaymentMethods || DEFAULT_ENABLED_PAYMENT_METHODS;
  const paymentFeeMode = state.settings?.paymentFeeMode || 'none';

  const suggestedPaymentFee = useMemo(() => {
      if (paymentFeeMode !== 'tiered') return 0;
      if (paymentMethodTab !== 'cash' && paymentMethodTab !== 'card') return 0;
      return round2(
          calculateFeeByPer1000(
              total,
              state.settings?.depositFeePer1000 ?? DEFAULT_FEE_PER_1000
          )
      );
  }, [paymentFeeMode, paymentMethodTab, total, state.settings?.depositFeePer1000]);

  const requiresFeeDecision = paymentFeeMode === 'tiered' && (paymentMethodTab === 'cash' || paymentMethodTab === 'card') && total > 0 && suggestedPaymentFee > 0;
  const appliedPaymentFee = requiresFeeDecision && addFeeChoice === 'yes' ? suggestedPaymentFee : 0;
  const payableTotal = round2(total + appliedPaymentFee);

  const paymentCheck = validatePayment(payableTotal, draftParts, draftReceived);
  const paymentRemaining = paymentCheck.remaining;
  const paymentChange = paymentCheck.info.change;

  const openPaymentModal = () => {
      setPaymentMode('normal');
      const firstMethod: 'cash' | 'card' | 'wallet' | 'credit' =
          enabledMethods.cash ? 'cash' :
          enabledMethods.card ? 'card' :
          enabledMethods.wallet ? 'wallet' :
          'credit';
      setPaymentMethodTab(firstMethod);
      setAddFeeChoice(null);
      const full = String(round2(total));
      setPartCash(firstMethod === 'cash' ? full : '0');
      setPartCard(firstMethod === 'card' ? full : '0');
      setPartWallet(firstMethod === 'wallet' ? full : '0');
      setPartCredit(firstMethod === 'credit' ? full : '0');
      setCashReceived(full);
      setShowPaymentModal(true);
  };

  const setPart = (kind: 'cash' | 'card' | 'wallet' | 'credit', value: string) => {
      if (kind === 'cash') setPartCash(value);
      else if (kind === 'card') setPartCard(value);
      else if (kind === 'wallet') setPartWallet(value);
      else if (kind === 'credit') setPartCredit(value);
  };

  /** يوزّع أي مبلغ متبقي على طريقة واحدة (مثال: دفع جزء كاش والباقي على الحساب) */
  const fillRest = (kind: 'cash' | 'card' | 'wallet' | 'credit') => {
      const others = round2(draftParts.filter(p => p.method !== kind).reduce((a, p) => a + p.amount, 0));
      const rest = Math.max(0, round2(total - others));
      setPart(kind, String(rest));
      if (kind === 'cash') setCashReceived(String(rest));
  };

  /** سداد المبلغ بالكامل بطريقة واحدة بنقرة واحدة مع تعيين المبلغ المستلم كاملاً */
  const payAllWith = (kind: 'cash' | 'card' | 'wallet' | 'credit') => {
      setPaymentMethodTab(kind);
      setAddFeeChoice(null);
      const full = String(round2(total));
      setPartCash(kind === 'cash' ? full : '0');
      setPartCard(kind === 'card' ? full : '0');
      setPartWallet(kind === 'wallet' ? full : '0');
      setPartCredit(kind === 'credit' ? full : '0');
      setCashReceived(full);
  };

  // مزامنة المبلغ المستلم عند فتح نافذة الدفع أو تغيير خيار الرسوم
  useEffect(() => {
    if (showPaymentModal) {
      const full = String(round2(payableTotal));
      setCashReceived(full);
      if (paymentMethodTab === 'cash') setPartCash(full);
      else if (paymentMethodTab === 'card') setPartCard(full);
      else if (paymentMethodTab === 'wallet') setPartWallet(full);
      else if (paymentMethodTab === 'credit') setPartCredit(full);
    }
  }, [showPaymentModal, payableTotal]);

  // Loyalty Redemption Logic
  const redeemPoints = () => {
      if (!existingCustomer) return;
      const maxRedeemablePoints = existingCustomer.loyaltyPoints;
      
      // Rule: Minimum 50 points to redeem
      if (maxRedeemablePoints < 50) {
          addToast(t('loyalty_min_points_error'), 'error');
          return;
      }

      const maxRedeemableValue = maxRedeemablePoints / state.settings.loyaltyRedeemRate;
      
      // Prompt user for points to redeem
      const input = prompt(`${t('available_points')}: ${maxRedeemablePoints} (${maxRedeemableValue.toFixed(2)} ${t('egp')})\n${t('points_per_egp')}: ${state.settings.loyaltyRedeemRate}\n${t('min_points')}: 50\n${t('enter_points_redeem')}:`);
      
      if (input === null) return; // Cancelled
      
      const pointsToRedeem = parseFloat(input || '0');
      
      if (pointsToRedeem < 50) {
        if (pointsToRedeem > 0) addToast(t('cannot_redeem_less_50'), 'error');
        return;
      }

      if (pointsToRedeem > maxRedeemablePoints) {
          addToast(t('loyalty_insufficient_points'), 'error');
          return;
      }

      if (pointsToRedeem > 0) {
          const discountValue = pointsToRedeem / state.settings.loyaltyRedeemRate;
          
          // Apply as discount percentage to keep logic simple, or add a fixed discount field
          // Current architecture uses discountPercent. Let's convert value to percent of subtotal.
          if (subtotal > 0) {
              const additionalDiscountPercent = (discountValue / subtotal) * 100;
              // Cap at 100%
              const newTotalPercent = Math.min(100, discountPercent + additionalDiscountPercent);
              
              setDiscountPercent(newTotalPercent);
              
              // We need to actually deduct points ONLY when invoice is saved. 
              // But requirements say "deduct directly". 
              // However, if we deduct now and user cancels invoice, we have a problem.
              // Best practice: "Block" points now, deduct on save. 
              // For this implementation: We will just calculate it here visually, and pass `pointsRedeemed` to `addInvoice`
              // which will handle the actual deduction.
              
              // To support this, we need to store pointsRedeemed in state
              setPointsRedeemed(pointsToRedeem);
              addToast(`${t('points_redeemed_success')}: ${pointsToRedeem} (${discountValue.toFixed(2)} ${t('egp')})`, 'success');
          } else {
              addToast(t('add_items_first'), 'error');
          }
      }
  };
  
  // State to track redeemed points for the current session
  const [pointsRedeemed, setPointsRedeemed] = useState(0);

  const handleRestore = (invoice: Invoice) => {
      setPhone(invoice.customerName === 'Guest' ? '' : (state.customers.find(c => c.name === invoice.customerName)?.phone || '')); 
      setCustomerName(invoice.customerName);
      setSelectedItems(invoice.items.map(item => {
          // استرجاع العنصر من قائمة الأصناف أو بناء نسخة مؤقتة من بيانات الفاتورة
          const found = state.items.find(i => i.id === item.itemId);
          const restored: Item = found || {
             id: item.itemId, nameAr: item.name, nameEn: item.name, categoryId: '', price: item.price,
             trackStock: false, quantity: 0, alertThreshold: 0, variants: [], modifiers: [], type: 'service'
          };
          return { item: restored, qty: item.quantity, modifiers: item.modifiers || [] };
      }));
      setDiscountPercent(invoice.discountPercent);
      setTaxType(invoice.taxType || 'percentage');
      if (invoice.taxType === 'fixed') {
        const base = Math.max(0, invoice.subtotal - (invoice.discountAmount ?? 0));
        setTaxFixedAmount(invoice.taxAmount ?? round2((invoice.taxPercent / 100) * base));
      } else {
        setTaxPercent(invoice.taxPercent);
      }
      setNotes(invoice.notes || '');
      restoreInvoice(invoice.id); // Remove from held list
      setShowHeldInvoices(false);
      addToast(t('invoice_restored'), 'info');
  };

  
  const isCashCustomerName = (name: string) => /^عميل نقدي(?:\s+\d+)?$/i.test((name || '').trim()) || /^cash customer(?:\s+\d+)?$/i.test((name || '').trim());

  const getNextCashCustomerNum = () => {
    let maxNum = 0;
    const regexAr = /^عميل نقدي(?:\s+(\d+))?$/i;
    const regexEn = /^cash customer(?:\s+(\d+))?$/i;

    (state.invoices || []).forEach(inv => {
      const name = (inv.customerName || '').trim();
      const match = name.match(regexAr) || name.match(regexEn);
      if (match) {
        const num = match[1] ? parseInt(match[1], 10) : 1;
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });

    (state.customers || []).forEach(c => {
      const name = (c.name || '').trim();
      const match = name.match(regexAr) || name.match(regexEn);
      if (match) {
        const num = match[1] ? parseInt(match[1], 10) : 1;
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });

    return maxNum + 1;
  };

  const getNextCashCustomerName = () => {
    const nextNum = getNextCashCustomerNum();
    return language === 'ar' ? `عميل نقدي ${nextNum}` : `Cash Customer ${nextNum}`;
  };

  const applyCashCustomer = () => {
    const nextNum = getNextCashCustomerNum();
    const nextName = language === 'ar' ? `عميل نقدي ${nextNum}` : `Cash Customer ${nextNum}`;
    setCustomerName(nextName);
    setPhone('--');
    setCustomerIdInput(String(nextNum));
    setShowCustomerDropdown(false);
  };

  const handleHold = () => {
      // إذا كانت السلة فارغة، نقوم بفتح قائمة الفواتير المعلقة مباشرة
      if (selectedItems.length === 0) {
          if (state.heldInvoices.length > 0) {
              setShowHeldInvoices(true);
          } else {
              addToast(language === 'ar' ? 'السلة فارغة، ولا توجد أي فواتير معلقة حالياً' : 'Cart is empty and no held invoices', 'info');
          }
          return;
      }

      // إذا كانت السلة تحتوي على عناصر، نجهز الاسم الافتراضي ونفتح نافذة التعليق التفاعلية
      const defaultName = customerName?.trim() && !isCashCustomerName(customerName) && customerName.trim() !== t('guest')
          ? customerName.trim()
          : (language === 'ar' ? `طلب معلق #${(state.heldInvoices || []).length + 1}` : `Held Order #${(state.heldInvoices || []).length + 1}`);

      setHoldNoteInput(defaultName);
      setShowHoldPromptModal(true);
  };

  const confirmHoldInvoice = (customName?: string) => {
      const defaultName = language === 'ar' ? `طلب معلق #${(state.heldInvoices || []).length + 1}` : `Held Order #${(state.heldInvoices || []).length + 1}`;
      const finalHoldName = (customName || holdNoteInput || '').trim() || (customerName?.trim() && !isCashCustomerName(customerName) ? customerName.trim() : defaultName);

      const invoiceData: any = {
          customerId: existingCustomer ? existingCustomer.id : 0,
          customerName: finalHoldName,
          items: selectedItems.map((i: any) => ({
              itemId: i.item.id,
              name: language === 'ar' ? i.item.nameAr : i.item.nameEn,
              price: i.item.price,
              quantity: i.qty,
              modifiers: i.modifiers || []
          })),
          subtotal,
          discountPercent: effectiveDiscountPercent,
          discountType,
          discountAmount,
          discountReason: discountAmount > 0 ? (discountReason === 'أخرى' && customDiscountReason ? customDiscountReason : discountReason) : undefined,
          taxPercent: effectiveTaxPercent,
          taxType,
          taxAmount,
          paymentFee: appliedPaymentFee > 0 ? appliedPaymentFee : undefined,
          total: payableTotal,
          date: localIsoToday(),
          timestamp: Date.now(),
          status: 'held',
          notes: notes ? `${notes}` : '',
          paymentMethod: 'cash'
      };

      holdInvoice(invoiceData);
      setSelectedItems([]);
      setPhone('');
      setCustomerName('');
      setCustomerIdInput('');
      setNotes('');
      setShowHoldPromptModal(false);
      setHoldNoteInput('');
      localStorage.removeItem(DRAFT_KEY);
      addToast(language === 'ar' ? `تم تعليق الفاتورة «${finalHoldName}» بنجاح` : `Invoice "${finalHoldName}" held successfully`, 'success');
  };

  const handleSave = (overridePhone?: string, overrideName?: string) => {
      // 1. فحص وجود أصناف أو خدمات في السلة أولاً
      if (selectedItems.length === 0) {
          addToast(language === 'ar' ? 'يرجى إضافة أصناف أو خدمات إلى الفاتورة أولاً' : 'Please add items or services to the invoice first', 'error');
          return;
      }

      // 2. اختيار تلقائي للحلاق إذا وُجد حلاق نشط وحيد فقط
      let staffId = selectedStaffId;
      if (!staffId) {
          const activeStaff = state.staff.filter(s => s.active);
          if (activeStaff.length === 1) {
              staffId = activeStaff[0].id;
              setSelectedStaffId(staffId);
          } else {
              addToast(language === 'ar' ? 'يرجى اختيار الحلاق المسئول عن الفاتورة أولاً للمتابعة' : 'Please select the barber before proceeding', 'error');
              return;
          }
      }

      // 3. التحقق من تحديد بيانات العميل (إلزامي بدون تعيين عميل نقدي تلقائياً)
      let rawPhone = overridePhone !== undefined ? overridePhone : phone;
      const effName = (overrideName !== undefined ? overrideName : customerName).trim();

      if (!effName) {
          addToast(
              language === 'ar'
                  ? 'يرجى تحديد العميل أولاً (اختر عميلاً أو اضغط على زر عميل نقدي)'
                  : 'Please select a customer first',
              'error'
          );
          return;
      }

      let cleanPhone = normalizePhone(rawPhone);

      // إذا تم إدخال اسم العميل ولكن لم يتم إدخال الهاتف: نجعله '--' تلقائياً لعمليات البيع النقدي
      if (!cleanPhone && effName) {
          cleanPhone = '--';
          rawPhone = '--';
          setPhone('--');
      }

      const nameRegex = /^(\S+)\s+(\S+)\s+(\S+).*$/; // At least 3 parts
      const isCashWalkIn = cleanPhone === '--' || cleanPhone === '01000000000' || isCashCustomerName(effName);

      if (!isCashWalkIn && !isValidPhone(cleanPhone)) {
          addToast(t('invalid_phone_format'), 'error');
          return;
      }

      // توحيد وتحديث رقم الهاتف إن كان يحتوي على أرقام عربية أو مسافات
      if (cleanPhone !== phone && phone !== '--') {
          setPhone(cleanPhone);
      }

      // Only validate name if it's a new customer or name is manually entered (to enforce 3 parts)
      if (!isCashWalkIn && !existingCustomer && !nameRegex.test(effName)) {
          addToast(t('invalid_name_format'), 'error');
          return;
      }

      // التحقق من صلاحية الخصم: إذا كان المستخدم كاشير والخصم يتجاوز الحد المسموح
      const maxAllowedDiscount = state.settings?.maxCashierDiscountPercent ?? 10;
      const isCashier = currentUser?.role !== 'admin';
      if (isCashier && effectiveDiscountPercent > maxAllowedDiscount && !isDiscountApprovedByAdmin) {
          setShowDiscountApprovalModal(true);
          return;
      }

      openPaymentModal();
  };

  // قفل منع التسجيل المزدوج عند الضغط المتكرر السريع على زر حفظ/طباعة الفاتورة
  const isSubmittingInvoiceRef = useRef(false);

  const confirmSave = (autoPrint: boolean = false) => {
      if (isSubmittingInvoiceRef.current) return;
      if (!selectedStaffId) {
          addToast(language === 'ar' ? 'يرجى اختيار الحلاق المسئول عن الفاتورة أولاً للمتابعة' : 'Please select the barber before proceeding', 'error');
          return;
      }
      const creditPartAmount = num(partCredit);
      if (creditPartAmount > 0) {
          const trimmedName = customerName.trim();
          if (!trimmedName || isCashCustomerName(trimmedName)) {
              addToast(language === 'ar' ? 'لتسجيل مبلغ على الحساب، يرجى كتابة أو اختيار اسم العميل أولاً' : 'Please provide or select a customer name for on-account balance', 'error');
              return;
          }
      }

      // منع إتمام البيع إلا إذا كان مجموع الأجزاء = الإجمالي والمستلم يغطي الجزء الكاش
      if (!paymentCheck.ok) {
          addToast(t(paymentCheck.error || 'payment_sum_mismatch'), 'error');
          return;
      }

      isSubmittingInvoiceRef.current = true;
      window.setTimeout(() => { isSubmittingInvoiceRef.current = false; }, 800);

      setShowPaymentModal(false);
      const cleanPhone = normalizePhone(phone);
      const isCash = cleanPhone === '--' || cleanPhone === '01000000000' || isCashCustomerName(customerName);
      const existing = (cleanPhone !== '--' && cleanPhone) ? state.customers.find(c => normalizePhone(c.phone) === cleanPhone) : null;
      const customerId = existing ? existing.id : (isCash ? (parseInt(customerIdInput, 10) || undefined) : addCustomer({ 
        name: customerName, 
        phone: cleanPhone === '--' ? '' : cleanPhone 
      } as any));

      if (!existing && !isCash) {
        addToast(`${t('customer_added')}: ${customerName}`, 'success');
      }
      
      const selectedStaff = state.staff.find(s => s.id === selectedStaffId);
      const activeBranch = state.locations.find(l => l.id === state.settings.currentLocationId) || state.locations[0];

      const isAllCredit = paymentCheck.info.creditPaid >= total && total > 0;
      const hasCredit = paymentCheck.info.creditPaid > 0;

      const invoiceData = {
          customerId,
          customerName,
          phone: cleanPhone === '--' ? '' : cleanPhone,
          locationId: String(activeBranch?.id || state.settings.currentLocationId || '1'),
          branchName: activeBranch?.name || state.settings.shopName || '',
          items: selectedItems.map(i => ({ 
              itemId: i.item.id, 
              name: language === 'ar' ? i.item.nameAr : i.item.nameEn,
              price: i.item.price,
              cost: i.item.cost || 0,
              quantity: i.qty,
              modifiers: i.modifiers
          })),
          subtotal,
          discountPercent: effectiveDiscountPercent,
          discountAmount,
          discountType,
          discountReason: discountAmount > 0 ? (discountReason === 'أخرى' && customDiscountReason.trim() ? customDiscountReason.trim() : discountReason) : undefined,
          taxPercent: effectiveTaxPercent,
          taxType,
          taxAmount,
          paymentFee: appliedPaymentFee > 0 ? appliedPaymentFee : undefined,
          total: payableTotal,
          date: localIsoToday(),
          timestamp: Date.now(),
          status: isAllCredit ? 'pending' : (hasCredit ? 'partial' : 'paid'),
          paymentMethod: paymentCheck.info.method,
          paymentParts: paymentCheck.info.parts,
          cashPaid: paymentCheck.info.cashPaid,
          received: paymentCheck.info.received,
          change: paymentCheck.info.change,
          notes: hasCredit ? (notes ? `${notes} (متبقي ${paymentCheck.info.creditPaid} على الحساب)` : `متبقي ${paymentCheck.info.creditPaid} ج.م على الحساب`) : notes,
          staffId: selectedStaffId,
          staffName: selectedStaff?.name
      };
      
      addInvoice(invoiceData as any);
      localStorage.removeItem(DRAFT_KEY);
      const currentInvoiceId = state.invoices.reduce((max, inv) => Math.max(max, Number(inv.id) || 0), 0) + 1;
      setCreatedInvoice({ ...invoiceData, id: currentInvoiceId, printSnapshot: buildPrintIdentity(state.settings) });
      setShowPreview(true);
      setPointsRedeemed(0); // Reset after save

      // تصنيف الحجز كمكتمل تلقائياً عند إنشاء الفاتورة فعلياً
      let matchedRes = linkedReservationId
          ? state.reservations.find(r => String(r.id) === String(linkedReservationId))
          : null;

      if (!matchedRes && cleanPhone && cleanPhone !== '--' && cleanPhone !== '01000000000') {
          matchedRes = state.reservations.find(r => {
              const rPhone = normalizePhone(r.phone || r.customerName);
              return rPhone === cleanPhone && r.status !== 'completed' && r.status !== 'cancelled';
          });
      }

      if (matchedRes) {
          updateReservation({
              ...matchedRes,
              status: 'completed'
          });
          addAuditLog(
              'Reservations',
              `Reservation #${matchedRes.id} marked completed via Invoice #${currentInvoiceId} for ${customerName}`,
              `تم تصنيف الحجز #${matchedRes.id} كمكتمل تلقائياً بعد إصدار الفاتورة رقم #${currentInvoiceId} للعميل (${customerName})`
          );
          // خيار إرسال رسالة شكر عبر واتساب
          if (cleanPhone && cleanPhone !== '--' && cleanPhone !== '01000000000') {
              const waPhone = cleanPhone.startsWith('0') ? `2${cleanPhone}` : cleanPhone;
              const thanks = language === 'ar'
                  ? `شكراً لزيارتك ${customerName || ''} في Flare One 💈\nيسعدنا تقييمك لتجربتك، ونتشرف بزيارتك القادمة.`
                  : `Thank you for visiting Flare One, ${customerName || ''}! We'd love your feedback and look forward to seeing you again.`;
              addToast(
                  language === 'ar' ? 'اكتمل الحجز — إرسال رسالة شكر للعميل؟' : 'Reservation completed — send a thank-you?',
                  'success',
                  {
                      label: language === 'ar' ? 'واتساب' : 'WhatsApp',
                      onClick: () => window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(thanks)}`, '_blank')
                  }
              );
          }
      }

      // إرسال إشعار سحابي لحظي للعميل باكتمال طلبه وإمكانية عرض الفاتورة
      if (cleanPhone && cleanPhone !== '--' && cleanPhone !== '01000000000') {
          const cloudAcc = getCloudAccount();
          const effectiveUrl = state.settings.supabaseUrl || cloudAcc?.supabaseUrl || DEFAULT_SUPABASE_URL;
          const effectiveKey = state.settings.supabaseKey || cloudAcc?.supabaseKey || DEFAULT_SUPABASE_ANON_KEY;
          
          pushCustomerNotificationToSupabase({
              phone: cleanPhone,
              title: language === 'ar' ? 'اكتمل طلبك بنجاح!' : 'Your Service is Completed!',
              body: language === 'ar'
                  ? `أهلاً بك يا ${customerName || 'عميلنا العزيز'}، تم إتمام خدمتك وتأكيد فاتورتك رقم #${currentInvoiceId} بقيمة ${formatNumber(total)} ج.م بنجاح. يمكنك الآن الاطلاع على تفاصيل الفاتورة والإيصال مباشرة عبر حسابك في Flare One.`
                  : `Hello ${customerName}, your service is completed and invoice #${currentInvoiceId} (${formatNumber(total)} EGP) is issued! You can view your invoice anytime from your account.`,
              type: 'booking'
          }, effectiveUrl, effectiveKey).catch(() => {});
      }
      // فتح درج النقدية ونغمة نجاح الفاتورة تلقائياً عند الضغط على زر حفظ
      playCashChime();
      triggerOpenCashDrawer(false, language === 'ar' ? 'حفظ الفاتورة' : 'Save Invoice');
      if (autoPrint) {
          setTimeout(() => {
              window.print();
          }, 350);
      }
  };

  const handleUndoSale = () => {
      if (!createdInvoice) return;
      const ok = voidInvoice(createdInvoice.id);
      if (ok) {
          // Re-populate the cart so cashier can edit or fix the items
          setSelectedItems(createdInvoice.items.map((it: any) => ({
              item: state.items.find(si => si.id === it.itemId) || {
                  id: it.itemId,
                  nameAr: it.nameAr || it.name,
                  nameEn: it.nameEn || it.name,
                  price: it.price,
                  quantity: 999,
                  type: it.type || 'product',
                  trackStock: false
              },
              qty: it.quantity,
              price: it.price,
              discount: it.discount || 0
          })));
          setCustomerName(createdInvoice.customerName || '');
          setPhone((createdInvoice as any).phone || '');
          setNotes(createdInvoice.notes || '');
          setSelectedStaffId(createdInvoice.staffId || '');
          setDiscountPercent(createdInvoice.discountPercent || 0);
          setShowPreview(false);
          setCreatedInvoice(null);
          addToast(language === 'ar' ? 'تم التراجع عن الفاتورة بنجاح واستعادة الأصناف للسلة للتعديل!' : 'Sale undone successfully! Cart restored for editing.', 'info');
      }
  };


  const clearInvoice = () => {
    if (selectedItems.length === 0 && !customerName && !phone && !selectedStaffId) return;
    setShowClearConfirm(true);
  };

  const executeClearInvoice = () => {
    setSelectedItems([]);
    setCustomerName('');
    setPhone('');
    setCustomerIdInput('');
    setSelectedStaffId('');
    setNotes('');
    setDiscountPercent(0);
    setDiscountFixedAmount(0);
    setDiscountReason('خصم عام');
    setCustomDiscountReason('');
    setDiscountType('percentage');
    setTaxPercent(0);
    setTaxType('percentage');
    setTaxFixedAmount(0);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setShowClearConfirm(false);
    addToast(language === 'ar' ? 'تم حذف الفاتورة بالكامل والعميل والحلاق بنجاح' : 'Invoice, customer, and staff cleared completely', 'info');
  };

  // --- اختصارات نقاط البيع الكيبورد (POS Keyboard Shortcuts) ---
  const focusItemSearch = () => {
    const el = document.getElementById('pos-item-search-input') as HTMLInputElement | null;
    if (el) {
      el.focus();
      el.select();
    }
  };

  const focusCustomerInput = () => {
    const el = document.getElementById('pos-customer-phone-input') as HTMLInputElement | null;
    if (el) {
      el.focus();
      el.select();
    }
  };

  const kickCashDrawer = () => {
    triggerOpenCashDrawer(false, 'مفتاح الاختصار F1 / شاشة الكاشير');
  };

  const handleQuickCheckout = () => {
    if (showPaymentModal) {
      confirmSave();
      return;
    }
    if (selectedItems.length === 0) {
      addToast(language === 'ar' ? 'السلة فارغة، يرجى إضافة أصناف أولاً' : 'Cart is empty', 'warning');
      return;
    }
    // اختيار تلقائي للحلاق إذا كان متاحاً حلاق واحد نشط فقط ولم يتم اختياره
    let staffIdToUse = selectedStaffId;
    if (!staffIdToUse) {
      const activeStaff = state.staff.filter(s => s.active);
      if (activeStaff.length === 1) {
        staffIdToUse = activeStaff[0].id;
        setSelectedStaffId(staffIdToUse);
      } else {
        addToast(language === 'ar' ? 'يرجى اختيار الحلاق المسئول عن الفاتورة أولاً للمتابعة' : 'Please select the barber before proceeding', 'error');
        return;
      }
    }
    let curPhone = phone;
    let curName = customerName;
    if (!curName.trim() && !curPhone.trim()) {
      const nextNum = getNextCashCustomerNum();
      const nextName = language === 'ar' ? `عميل نقدي ${nextNum}` : `Cash Customer ${nextNum}`;
      curPhone = '--';
      curName = nextName;
      setCustomerName(nextName);
      setPhone('--');
      setCustomerIdInput(String(nextNum));
      setShowCustomerDropdown(false);
    }
    handleSave(curPhone, curName);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // الاختصارات الخاصة بنقاط البيع F1..F9
      if (e.key === 'F1') {
        e.preventDefault();
        kickCashDrawer();
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        focusItemSearch();
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        focusCustomerInput();
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        handleHold();
        return;
      }
      if (e.key === 'F7' || e.key === 'F9') {
        e.preventDefault();
        kickCashDrawer();
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        handleSave();
        return;
      }
      if (showPaymentModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowPaymentModal(false);
        }
        return;
      }
      if (showHeldInvoices) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowHeldInvoices(false);
        }
        return;
      }
      if (showHoldPromptModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowHoldPromptModal(false);
        }
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (isMain) {
          window.print();
        } else {
          addToast(language === 'ar' ? 'هذا ليس الفرع الرئيسي يرجي الحذر لعدم تداخل الفواتير (يلزم تأكيد المدير للطباعة)' : 'This is not the main branch. Manager confirmation required to print.', 'warning');
        }
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 's') { 
        e.preventDefault(); 
        handleSave(); 
        return;
      }
      if (e.key === 'Escape') { 
        e.preventDefault(); 
        if (onClose) onClose(); 
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'n') { 
        e.preventDefault(); 
        executeClearInvoice(); 
        return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPaymentModal, showHeldInvoices, showHoldPromptModal, selectedItems, selectedStaffId, customerName, phone, isDiscountApprovedByAdmin, effectiveDiscountPercent, state.staff, state.heldInvoices]);


    if (showPreview && createdInvoice) {
      return (
        <div className="animate-fade-in space-y-5 max-w-xl mx-auto py-3 pb-10">
             {/* بطاقة الإجراءات الموحدة بعد حفظ الفاتورة */}
             <div className="no-print p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-4">
                 <div className="flex items-center justify-between gap-3">
                     <div className="flex items-center gap-3 min-w-0">
                         <span className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 flex items-center justify-center shrink-0">
                             <Check size={22} className="stroke-[3]" />
                         </span>
                         <div className="min-w-0">
                             <span className="font-black text-base text-slate-900 dark:text-white block truncate">
                                 {language === 'ar' ? `تم حفظ الفاتورة #${createdInvoice.id} بنجاح` : `Invoice #${createdInvoice.id} Saved`}
                             </span>
                             <span className="text-xs text-slate-400 block truncate">
                                 {language === 'ar' ? 'تم الخصم من المخزن والمزامنة السحابية الفورية' : 'Stock updated & instantly synced with cloud'}
                             </span>
                         </div>
                     </div>
                     <button
                         type="button"
                         onClick={handleUndoSale}
                         className="h-8 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold text-xs border border-rose-500/25 flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                         title={language === 'ar' ? 'إلغاء الفاتورة واستعادة الأصناف للتعديل' : 'Undo sale and restore cart'}
                     >
                         <RefreshCw size={13} />
                         <span>{language === 'ar' ? 'تراجع وتعديل' : 'Undo'}</span>
                     </button>
                 </div>

                 {/* الإجراءات الرئيسية: طباعة حرارية 80mm + فاتورة جديدة */}
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                     <button
                         type="button"
                         onClick={() => {
                             window.print();
                         }}
                         className="h-12 flex items-center justify-center gap-2 px-4 rounded-2xl bg-primary-600 hover:bg-primary-500 text-white font-black text-sm shadow-md transition-all cursor-pointer active:scale-[0.98]"
                     >
                         <Printer size={18} />
                         <span>{language === 'ar' ? 'طباعة حرارية 80mm' : 'Thermal Print (80mm)'}</span>
                     </button>

                     <button
                         type="button"
                         onClick={() => {
                             setShowPreview(false);
                             setCreatedInvoice(null);
                             setSelectedItems([]);
                             setCustomerName('');
                             setPhone('');
                             setCustomerIdInput('');
                             setNotes('');
                             setSelectedStaffId('');
                         }}
                         className="h-12 flex items-center justify-center gap-2 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-md transition-all cursor-pointer active:scale-[0.98]"
                     >
                         <Plus size={18} className="stroke-[3]" />
                         <span>{language === 'ar' ? 'فاتورة جديدة' : 'New Invoice'}</span>
                     </button>
                 </div>

                 {/* شريط خيارات PDF والمشاركة والرجوع في صف واحد مرتب */}
                 <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                     <PrintActions invoice={createdInvoice} hidePrint />
                     {onClose && (
                         <Button onClick={onClose} variant="secondary" className="h-9 px-3.5 text-xs font-bold cursor-pointer">
                             {t('back')}
                         </Button>
                     )}
                 </div>
             </div>

             {/* معاينة الإيصال الحراري بإطار نظيف */}
             <div className="mx-auto w-fit rounded-2xl overflow-hidden shadow-2xl ring-1 ring-slate-200/80 dark:ring-slate-700/70 bg-white print:overflow-visible print:shadow-none print:ring-0 print:rounded-none print:w-full">
                 <InvoiceReceipt invoice={createdInvoice} />
             </div>
        </div>
      );
  }

    return (
    <div className="space-y-4 h-full relative">
        {/* شريط علوي: حجوزات اليوم الجاهزة — ضغطة واحدة تحمّل العميل والحلاق والخدمات فوراً */}
        {todayReadyReservations.length > 0 && (
            <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-primary-500/10 to-emerald-500/10 border border-emerald-500/30 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Calendar size={14} className="text-emerald-500" />
                            <span>{language === 'ar' ? 'حجوزات اليوم الجاهزة للفوترة' : "Today's Ready Appointments"}</span>
                            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-mono text-[10px] font-bold">
                                {todayReadyReservations.length}
                            </span>
                        </h4>
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
                        {language === 'ar' ? 'انقر على أي موعد لتحميل بياناته وسلته مباشرة للفاتورة' : 'Click to load appointment to invoice'}
                    </span>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
                    {todayReadyReservations.map(res => {
                        const rawName = (res.customerName || (res as any).customer_name || '').trim();
                        const pMatch = rawName ? rawName.match(/\(([^)]+)\)/) : null;
                        const cleanName = rawName ? rawName.replace(/\s*\([^)]*\)/, '').trim() : (language === 'ar' ? 'عميل حجز' : 'Client');
                        const sName = res.staffName || (res as any).staff_name || '';
                        return (
                            <button
                                key={res.id}
                                type="button"
                                onClick={() => loadReservationToCart(res)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-500 text-right transition-all group shrink-0 cursor-pointer shadow-2xs hover:shadow-xs active:scale-95"
                                title={language === 'ar' ? `تحميل موعد ${cleanName}` : `Load ${cleanName}`}
                            >
                                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black text-xs shrink-0 group-hover:scale-105 transition-transform">
                                    {cleanName.charAt(0)}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <p className="text-xs font-black text-slate-900 dark:text-white truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                                            {cleanName}
                                        </p>
                                        <span className="text-[10px] font-mono font-bold text-slate-400 tabular-nums" dir="ltr">
                                            {formatAppointmentTime(res.time)}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                        {res.serviceName || (language === 'ar' ? 'خدمة حلاقة' : 'Service')}
                                        {sName ? ` • ${sName}` : ''}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-full relative items-start">
            {/* الجانب الأيمن (الكتالوج - 7 أعمدة) */}
            <div className="lg:col-span-7 flex flex-col gap-4">
             {/* شريط أدوات الكاشير السريع التفاعلي والمختصر (الأزرار الأساسية فقط) */}
             <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/60 shadow-xs">
                 <div className="flex flex-wrap items-center gap-1.5">
                      {/* F1/F7: فتح الدرج */}
                      <button
                          type="button"
                          onClick={kickCashDrawer}
                          className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/70 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-600/80 text-xs font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                          title={language === 'ar' ? 'فتح درج النقدية يدوياً (F7 / F1)' : 'Open Cash Drawer (F7)'}
                      >
                          <Wallet size={14} className="text-primary-500" />
                          <span>{language === 'ar' ? 'فتح الدرج' : 'Open Drawer'}</span>
                          <kbd className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-900/60 text-[10px] font-mono text-slate-500 dark:text-slate-400">F7</kbd>
                      </button>

                      {/* F4: تعليق الفاتورة */}
                      <button
                          type="button"
                          onClick={handleHold}
                          className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-primary-500/10 hover:bg-primary-500/20 text-primary-600 dark:text-primary-400 border border-primary-500/25 text-xs font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                          title={language === 'ar' ? 'تعليق الفاتورة الحالية أو فتح المعلقة (F4)' : 'Hold Invoice (F4)'}
                      >
                          <PauseCircle size={14} />
                          <span>{state.heldInvoices.length > 0 ? `${state.heldInvoices.length} ${t('held')}` : (language === 'ar' ? 'تعليق' : 'Hold')}</span>
                          <kbd className="px-1.5 py-0.5 rounded bg-primary-500/15 text-[10px] font-mono">F4</kbd>
                      </button>

                      {/* عميل جديد */}
                      <button
                          type="button"
                          onClick={() => setIsQuickAddingCustomer(true)}
                          className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600/80 text-xs font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                      >
                          <Plus size={13} />
                          <span>{language === 'ar' ? 'عميل جديد' : 'New Client'}</span>
                      </button>
                 </div>

                 {/* مسح الكل */}
                 <button
                     type="button"
                     onClick={clearInvoice}
                     disabled={selectedItems.length === 0 && !customerName && !phone && !selectedStaffId}
                     className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-xs font-bold transition-all active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                     title={language === 'ar' ? 'حذف الفاتورة بالكامل (Ctrl+N)' : 'Clear entire invoice'}
                 >
                     <Trash2 size={13} />
                     <span>{language === 'ar' ? 'مسح الكل' : 'Clear'}</span>
                     <kbd className="px-1.5 py-0.5 rounded bg-rose-500/15 text-[10px] font-mono">Ctrl+N</kbd>
                 </button>
             </div>

             {!isMain && (
                 <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-300 flex flex-wrap items-center justify-between gap-3 text-xs font-bold animate-fade-in shadow-xs">
                     <div className="flex items-center gap-2.5">
                         <AlertCircle size={20} className="shrink-0 text-rose-600 dark:text-rose-400" />
                         <div>
                             <span className="font-extrabold text-sm">{language === 'ar' ? 'هذا ليس الفرع الرئيسي يرجي الحذر لعدم تداخل الفواتير' : 'This is not the main branch. Please be careful to avoid invoice conflicts.'}</span>
                             <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                                 {language === 'ar' ? `الفرع المفعّل حالياً: «${activeBranch?.name}»` : `Current active branch: "${activeBranch?.name}"`}
                             </span>
                         </div>
                     </div>
                     <span className="text-[10px] px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-900 dark:text-rose-200 border border-rose-500/30 font-semibold shrink-0">
                         {language === 'ar' ? 'الطباعة تتطلب تأكيد المدير' : 'Manager Auth Required for Print'}
                     </span>
                 </div>
             )}

             {/* 1. تحديد وبيانات العميل (أعلى بطاقة العناصر والخدمات) */}
             <div className="rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/90 p-3.5 space-y-2.5 shadow-xs relative" ref={customerDropdownRef}>
                 <div className="flex items-center justify-between">
                     <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                         <User size={14} className="text-primary-500" />
                         <span>{language === 'ar' ? 'تحديد العميل' : 'Customer Info'}</span>
                     </label>
                     <div className="flex items-center gap-2">
                         <button
                             type="button"
                             onClick={applyCashCustomer}
                             className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:bg-primary-500/20 flex items-center gap-1 cursor-pointer bg-primary-500/10 border border-primary-500/20 px-2.5 py-1 rounded-xl transition-colors"
                         >
                             <User size={12} />
                             <span>{language === 'ar' ? 'عميل نقدي سريع' : 'Quick Cash'}</span>
                         </button>
                     </div>
                 </div>

                 <div className="relative" ref={customerDropdownRef}>
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                         <div className="relative">
                             <input
                                 id="customerNameInput"
                                 type="text"
                                 autoComplete="off"
                                 placeholder={language === 'ar' ? 'اسم العميل (أو ابحث بالاسم)...' : 'Customer Name...'}
                                 value={customerName}
                                 onFocus={() => setShowCustomerDropdown(true)}
                                 onChange={(e) => {
                                     setCustomerName(e.target.value);
                                     setShowCustomerDropdown(true);
                                 }}
                                 className="w-full px-3 py-2 pe-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500 transition-colors"
                             />
                             {(customerName || phone) && (
                                 <button
                                     type="button"
                                     onClick={(e) => {
                                         e.stopPropagation();
                                         setCustomerName('');
                                         setPhone('');
                                         setCustomerIdInput('');
                                         setShowCustomerDropdown(false);
                                     }}
                                     className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500 p-1 rounded-full cursor-pointer transition-colors"
                                     title={language === 'ar' ? 'تفريغ العميل' : 'Clear'}
                                 >
                                     <X size={13} />
                                 </button>
                             )}
                         </div>

                         <div className="relative">
                             <input
                                 id="pos-customer-phone-input"
                                 type="text"
                                 autoComplete="off"
                                 placeholder={language === 'ar' ? 'رقم الهاتف (أو ابحث بالرقم)...' : 'Phone...'}
                                 value={phone === '--' ? '' : phone}
                                 onFocus={() => setShowCustomerDropdown(true)}
                                 onChange={(e) => {
                                     setPhone(normalizePhone(e.target.value));
                                     setShowCustomerDropdown(true);
                                 }}
                                 className="w-full px-3 py-2 pe-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500 transition-colors font-mono"
                             />
                             {phone && phone !== '--' && (
                                 <button
                                     type="button"
                                     onClick={(e) => {
                                         e.stopPropagation();
                                         setPhone('');
                                         setShowCustomerDropdown(true);
                                     }}
                                     className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500 p-1 rounded-full cursor-pointer transition-colors"
                                     title={language === 'ar' ? 'مسح الرقم' : 'Clear Phone'}
                                 >
                                     <X size={13} />
                                 </button>
                             )}
                         </div>
                     </div>

                     {/* قائمة اقتراحات العملاء تمتد بعرض الحقلين معاً */}
                     {showCustomerDropdown && filteredCustomerSuggestions.length > 0 && (
                         <div className="absolute z-30 left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                             {filteredCustomerSuggestions.map(cust => (
                                 <div
                                     key={cust.id}
                                     onClick={() => {
                                         setCustomerName(cust.name);
                                         setPhone(cust.phone || '');
                                         setCustomerIdInput(String(cust.id));
                                         setShowCustomerDropdown(false);
                                     }}
                                     className="p-2.5 hover:bg-primary-50 dark:hover:bg-primary-950/40 cursor-pointer flex items-center justify-between text-xs transition-colors"
                                 >
                                     <div className="flex items-center gap-2.5">
                                         <div className="w-7 h-7 rounded-lg bg-primary-500/10 text-primary-500 flex items-center justify-center font-bold text-xs shrink-0">
                                             {cust.name.slice(0, 1)}
                                         </div>
                                         <div>
                                             <span className="font-bold text-slate-800 dark:text-slate-100 block">{cust.name}</span>
                                             <span className="text-[11px] text-slate-400 font-mono flex items-center gap-1">
                                                 <Smartphone size={11} className="inline text-slate-400" />
                                                 {cust.phone || '--'}
                                             </span>
                                         </div>
                                     </div>
                                     <div className="flex items-center gap-1.5 shrink-0">
                                         {(cust.balance || 0) > 0 ? (
                                             <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-mono">
                                                 {language === 'ar' ? 'مديونية:' : 'Debt:'} {Number(cust.balance).toLocaleString('en-US')} {t('egp')}
                                             </span>
                                         ) : (cust.totalVisits || 0) > 2 ? (
                                             <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-mono">
                                                 {cust.totalVisits} {language === 'ar' ? 'زيارة' : 'visits'}
                                             </span>
                                         ) : null}
                                     </div>
                                 </div>
                             ))}
                         </div>
                     )}
                 </div>

                 {existingCustomer && (
                     <div className="pt-2.5 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-2.5 text-xs sm:text-sm flex-wrap">
                         <div className="flex items-center gap-2">
                             <Award size={16} className="text-primary-500 shrink-0" />
                             <span className="font-bold text-slate-800 dark:text-slate-200">
                                 {existingCustomer.name} — {language === 'ar' ? 'المديونية:' : 'Debt:'}
                             </span>
                             <span className={`font-mono font-black text-sm ${((existingCustomer.balance || 0) > 0) ? 'text-rose-500' : 'text-emerald-500'}`}>
                                 {Number(existingCustomer.balance || 0).toLocaleString('en-US')} {t('egp')}
                             </span>
                         </div>
                         <div className="flex items-center gap-2">
                             {(existingCustomer.balance || 0) > 0 && (
                                 <button
                                     type="button"
                                     onClick={() => {
                                         setCustomerPaymentForm({
                                             amount: String(existingCustomer.balance || ''),
                                             paymentMethod: 'cash',
                                             notes: ''
                                         });
                                         setShowCustomerPaymentModal(true);
                                     }}
                                     className="px-3 py-1.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
                                 >
                                     <CreditCard size={14} />
                                     <span>{language === 'ar' ? 'سداد' : 'Pay'}</span>
                                 </button>
                             )}
                             <button
                                 type="button"
                                 onClick={openEditCustomerModal}
                                 className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                             >
                                 <Edit size={14} />
                                 <span>{language === 'ar' ? 'تعديل' : 'Edit'}</span>
                             </button>
                         </div>
                     </div>
                 )}
             </div>

             {/* 2. بطاقة العناصر والخدمات */}
             <Card className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center gap-2 shrink-0">
                        <h3 className="text-lg font-bold flex items-center gap-2 whitespace-nowrap"><Package size={20} className="text-primary-500" /> {t('items')}</h3>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold border border-slate-200 dark:border-slate-700 font-mono whitespace-nowrap">
                            {displayedItems.length} {language === 'ar' ? 'عنصر' : 'items'}
                        </span>
                        <button
                            type="button"
                            onClick={() => setIsQuickAddingItem(true)}
                            className="ms-1 px-3 py-1.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                            title={language === 'ar' ? 'إضافة صنف أو خدمة جديدة' : 'Add New Item / Service'}
                        >
                            <Plus size={15} className="stroke-[3]" />
                            <span>{language === 'ar' ? 'أضف عنصر' : 'Add Item'}</span>
                        </button>
                    </div>
                    <div className="relative w-full sm:flex-1 sm:max-w-xs">
                        <Search className={`absolute ${language === 'ar' ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none`} size={15} />
                        <input
                            id="pos-item-search-input"
                            type="text"
                            placeholder={language === 'ar' ? 'بحث بالاسم أو الباركود...' : 'Search name or barcode...'}
                            value={itemSearch}
                            onChange={(e) => setItemSearch(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const raw = itemSearch.trim();
                                    if (!raw) return;
                                    const q = raw.toLowerCase();
                                    const normalizedQ = normalizeBarcode(raw).toLowerCase();
                                    const exactMatch = state.items.find(i => 
                                        (i.barcode && normalizeBarcode(i.barcode).toLowerCase() === normalizedQ) ||
                                        (i.sku && normalizeBarcode(i.sku).toLowerCase() === normalizedQ) ||
                                        (i.nameAr && i.nameAr.toLowerCase() === q) ||
                                        (i.nameEn && i.nameEn.toLowerCase() === q)
                                    ) || (displayedItems.length === 1 ? displayedItems[0] : null);

                                    if (exactMatch) {
                                        playBeep();
                                        addToInvoice(exactMatch);
                                        setItemSearch('');
                                        addToast(`${language === 'ar' ? exactMatch.nameAr : exactMatch.nameEn} +1`, 'success');
                                    }
                                }
                            }}
                            className={`w-full ${language === 'ar' ? 'pr-9 pl-8' : 'pl-9 pr-8'} py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 outline-none focus:border-primary-500 transition-all`}
                        />
                        {itemSearch && (
                            <button
                                type="button"
                                onClick={() => setItemSearch('')}
                                className={`absolute ${language === 'ar' ? 'left-2.5' : 'right-2.5'} top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700`}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Category Filter Pills — تصنيف العناصر خدمات ومنتجات متناغم مع الثيم */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
                    {/* الكل */}
                    <button
                        type="button"
                        onClick={() => setSelectedCategory('all')}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer border ${
                            selectedCategory === 'all'
                                ? 'bg-primary-600 text-white border-primary-500 shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700/80 border-slate-200 dark:border-slate-700/70'
                        }`}
                    >
                        <span>{t('all') || (language === 'ar' ? 'الكل' : 'All')}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                            selectedCategory === 'all'
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                        }`}>
                            {itemCounts.total}
                        </span>
                    </button>

                    {/* الخدمات */}
                    <button
                        type="button"
                        onClick={() => setSelectedCategory('services')}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer border ${
                            selectedCategory === 'services'
                                ? 'bg-primary-600 text-white border-primary-500 shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700/80 border-slate-200 dark:border-slate-700/70'
                        }`}
                    >
                        <Scissors size={13} className={selectedCategory === 'services' ? 'text-white' : 'text-slate-400 dark:text-slate-500'} />
                        <span>{t('services') || (language === 'ar' ? 'الخدمات' : 'Services')}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                            selectedCategory === 'services'
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                        }`}>
                            {itemCounts.services}
                        </span>
                    </button>

                    {/* المنتجات */}
                    <button
                        type="button"
                        onClick={() => setSelectedCategory('products')}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer border ${
                            selectedCategory === 'products'
                                ? 'bg-primary-600 text-white border-primary-500 shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700/80 border-slate-200 dark:border-slate-700/70'
                        }`}
                    >
                        <Package size={13} className={selectedCategory === 'products' ? 'text-white' : 'text-slate-400 dark:text-slate-500'} />
                        <span>{t('products') || (language === 'ar' ? 'المنتجات' : 'Products')}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                            selectedCategory === 'products'
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                        }`}>
                            {itemCounts.products}
                        </span>
                    </button>
                </div>

                {/* Items Grid with Modern Touch-friendly Cards - Exactly 3 items per row, larger size */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-3.5 max-h-[520px] overflow-y-auto p-1.5 custom-scrollbar">
                    {displayedItems.length === 0 ? (
                        <div className="col-span-full py-12 flex flex-col items-center justify-center text-center">
                            <div className="w-14 h-14 rounded-2xl bg-primary-500/10 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 flex items-center justify-center mb-3 border border-primary-500/20">
                                <Package size={28} />
                            </div>
                            <p className="text-base font-bold text-slate-700 dark:text-slate-200">{t('no_items')}</p>
                            <p className="text-xs text-slate-400 mt-1 mb-4">
                                {itemSearch 
                                    ? (language === 'ar' ? 'لا توجد نتائج مطابقة لبحثك' : 'No items match your search')
                                    : (language === 'ar' ? 'لا توجد عناصر مسجلة في هذا القسم' : 'No items found in this section')}
                            </p>
                            <button
                                type="button"
                                onClick={() => setIsQuickAddingItem(true)}
                                className="px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white font-bold text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer active:scale-95"
                            >
                                <Plus size={16} className="stroke-[3]" />
                                <span>{language === 'ar' ? 'أضف عنصر جديد الآن' : 'Add New Item Now'}</span>
                            </button>
                        </div>
                    ) : (
                        displayedItems.slice(0, visibleLimit).map((item) => {
                            const isService = item.type === 'service';
                            const branchStock = getStockForBranch(item, state.settings.currentLocationId || '1');
                            const isOutOfStock = !isService && item.trackStock && branchStock <= 0;
                            const isLowStock = !isService && item.trackStock && branchStock > 0 && branchStock <= (item.alertThreshold || 3);
                            const inCartQty = selectedItems.find(i => i.item.id === item.id)?.qty || 0;

                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    disabled={isOutOfStock}
                                    onClick={() => addToInvoice(item)}
                                    className={`group relative flex flex-col justify-between p-3.5 rounded-xl border text-right transition-all duration-150 select-none min-h-[132px] font-cairo ${
                                        isOutOfStock
                                            ? 'cursor-not-allowed bg-slate-50/80 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 border-t-2 border-t-rose-500/70 opacity-75'
                                            : inCartQty > 0
                                            ? 'cursor-pointer bg-primary-50/60 dark:bg-primary-950/30 border-primary-500 border-t-2 border-t-primary-500 ring-1 ring-primary-500/25 shadow-sm active:scale-[0.985]'
                                            : `cursor-pointer bg-white dark:bg-[#111925] border-slate-200/90 dark:border-slate-800 border-t-2 ${
                                                isService ? 'border-t-emerald-500/80' : 'border-t-primary-500/80'
                                            } hover:border-primary-500/70 dark:hover:border-primary-500/60 hover:shadow-md hover:-translate-y-0.5 active:scale-[0.985]`
                                    }`}
                                >
                                    {/* شارة الكمية المضافة للفاتورة الحالية */}
                                    {inCartQty > 0 && (
                                        <span className="absolute -top-2 -left-2 z-20 flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-full bg-primary-600 text-white font-extrabold text-[11px] shadow-md border-2 border-white dark:border-slate-900 animate-scale-in tabular-nums">
                                            {inCartQty}×
                                        </span>
                                    )}

                                    {/* الصف العلوي: النوع وحالة المخزون بشكل مختصر ونظيف */}
                                    <div className="w-full flex items-center justify-between gap-2 mb-2">
                                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                                            isOutOfStock
                                                ? 'text-slate-400 dark:text-slate-500'
                                                : isService
                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                : 'text-primary-600 dark:text-primary-400'
                                        }`}>
                                            {isService ? <Scissors size={12} className="shrink-0" /> : <Package size={12} className="shrink-0" />}
                                            <span>{isService ? t('service') : t('product')}</span>
                                        </span>

                                        {item.trackStock ? (
                                            <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                                isOutOfStock
                                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                                    : isLowStock
                                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                            }`}>
                                                <span className={`w-1.5 h-1.5 rounded-full ${
                                                    isOutOfStock ? 'bg-rose-500' : isLowStock ? 'bg-amber-500' : 'bg-emerald-500'
                                                }`} />
                                                {isOutOfStock ? (
                                                    <span>{language === 'ar' ? 'نفد' : 'Out'}</span>
                                                ) : (
                                                    <span className="tabular-nums">
                                                        {language === 'ar' ? `${branchStock} متاح` : `${branchStock} left`}
                                                    </span>
                                                )}
                                            </span>
                                        ) : (
                                            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-semibold whitespace-nowrap">
                                                {isService ? (language === 'ar' ? 'فوري' : 'Instant') : ''}
                                            </span>
                                        )}
                                    </div>

                                    {/* اسم العنصر */}
                                    <div className="w-full text-right mb-3 flex-1 flex items-center">
                                        <div className={`font-bold text-[14.5px] leading-snug line-clamp-2 transition-colors ${
                                            isOutOfStock
                                                ? 'text-slate-500 dark:text-slate-400'
                                                : 'text-slate-900 dark:text-slate-100 group-hover:text-primary-600 dark:group-hover:text-primary-400'
                                        }`}>
                                            {language === 'ar' ? item.nameAr : (item.nameEn || item.nameAr)}
                                        </div>
                                    </div>

                                    {/* الصف السفلي: السعر وإجراء الإضافة */}
                                    <div className="w-full pt-2 border-t border-slate-100 dark:border-slate-800/90 flex items-center justify-between gap-2">
                                        <div className="flex items-baseline gap-1">
                                            <span className={`text-[17px] font-extrabold tabular-nums leading-none ${
                                                isOutOfStock
                                                    ? 'text-slate-400 dark:text-slate-500'
                                                    : 'text-emerald-600 dark:text-emerald-400'
                                            }`} dir="ltr">
                                                {formatNumber(item.price)}
                                            </span>
                                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                                {t('egp')}
                                            </span>
                                        </div>

                                        {isOutOfStock ? (
                                            <span className="text-[10.5px] font-semibold text-rose-500/90 dark:text-rose-400/80">
                                                {language === 'ar' ? 'غير متوفر' : 'Unavailable'}
                                            </span>
                                        ) : (
                                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                                                inCartQty > 0
                                                    ? 'bg-primary-600 text-white'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-primary-600 group-hover:text-white'
                                            }`}>
                                                <Plus size={15} strokeWidth={2.5} />
                                            </div>
                                        )}
                                    </div>
                                </button>
                            );
                        })
                    )}
                    {displayedItems.length > visibleLimit && (
                        <div className="col-span-full py-2 text-center">
                            <button
                                type="button"
                                onClick={() => setVisibleLimit(v => v + 60)}
                                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all shadow-xs cursor-pointer"
                            >
                                {language === 'ar' ? `عرض المزيد من الأصناف (${visibleLimit} من ${displayedItems.length})` : `Show More (${visibleLimit} of ${displayedItems.length})`}
                            </button>
                        </div>
                    )}
                </div>
             </Card>

             {/* 3. أسفل بطاقة تحديد العناصر: تحديد الحلاق والخصم والضريبة */}
             <div className="rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/90 p-3.5 space-y-3 shadow-xs">
                 {/* تحديد الحلاق المنفذ */}
                 <div className="space-y-2">
                     <div className="flex items-center justify-between">
                         <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                             <Scissors size={14} className="text-primary-500" />
                             <span>{language === 'ar' ? 'الحلاق المنفذ' : 'Stylist'}</span>
                             <span className="text-rose-500 font-black">*</span>
                         </label>
                         <button
                             type="button"
                             onClick={() => setShowQuickAddBarberModal(true)}
                             className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                         >
                             <Plus size={12} />
                             <span>{language === 'ar' ? 'إضافة حلاق' : 'Add'}</span>
                         </button>
                     </div>
                     <div className="flex items-center gap-2 flex-wrap">
                         {state.staff.filter(s => s.active).map(barber => {
                             const isSel = selectedStaffId === barber.id;
                             return (
                                 <button
                                     key={barber.id}
                                     type="button"
                                     onClick={() => setSelectedStaffId(isSel ? '' : barber.id)}
                                     className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                                         isSel
                                             ? 'bg-primary-600 text-white border-primary-500 shadow-sm'
                                             : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600/80'
                                     }`}
                                 >
                                     <span className={`w-1.5 h-1.5 rounded-full ${isSel ? 'bg-white' : 'bg-slate-400 dark:bg-slate-500'}`}></span>
                                     <span>{barber.name}</span>
                                     {isSel && <Check size={12} className="stroke-[3]" />}
                                 </button>
                             );
                         })}
                     </div>
                 </div>

                 {/* تكست بوكس الخصم وتكست بوكس الضريبة */}
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-700/60">
                     {/* تكست بوكس الخصم */}
                     <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-2.5 space-y-2">
                         <div className="flex items-center justify-between text-xs font-bold">
                             <span className="text-slate-700 dark:text-slate-300">{language === 'ar' ? 'الخصم:' : 'Discount:'}</span>
                             <div className="inline-flex rounded-lg bg-slate-200 dark:bg-slate-700 p-0.5 text-[11px]">
                                 <button
                                     type="button"
                                     onClick={() => setDiscountType('percentage')}
                                     className={`px-2 py-0.5 rounded font-bold transition-all cursor-pointer ${discountType === 'percentage' ? 'bg-primary-600 text-white shadow-2xs' : 'text-slate-600 dark:text-slate-400'}`}
                                 >
                                     %
                                 </button>
                                 <button
                                     type="button"
                                     onClick={() => setDiscountType('fixed')}
                                     className={`px-2 py-0.5 rounded font-bold transition-all cursor-pointer ${discountType === 'fixed' ? 'bg-primary-600 text-white shadow-2xs' : 'text-slate-600 dark:text-slate-400'}`}
                                 >
                                     ج.م
                                 </button>
                             </div>
                         </div>

                         <div className="relative">
                             <input
                                 type="number"
                                 min="0"
                                 step={discountType === 'percentage' ? '1' : '0.5'}
                                 value={discountType === 'percentage' ? (discountPercent || '') : (discountFixedAmount || '')}
                                 onChange={(e) => {
                                     const val = parseFloat(e.target.value) || 0;
                                     if (discountType === 'percentage') {
                                         setDiscountPercent(Math.max(0, Math.min(100, val)));
                                     } else {
                                         setDiscountFixedAmount(Math.max(0, val));
                                     }
                                     setIsDiscountApprovedByAdmin(false);
                                 }}
                                 placeholder="0"
                                 className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-black font-mono text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500"
                             />
                             {discountAmount > 0 && (
                                 <span className="absolute left-3 top-2 text-[11px] text-rose-500 font-bold font-mono">
                                     -{formatNumber(discountAmount)} {t('egp')}
                                 </span>
                             )}
                         </div>
                     </div>

                     {/* تكست بوكس الضريبة */}
                     <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-2.5 space-y-2">
                         <div className="flex items-center justify-between text-xs font-bold">
                             <span className="text-slate-700 dark:text-slate-300">{language === 'ar' ? 'الضريبة:' : 'Tax:'}</span>
                             <div className="inline-flex rounded-lg bg-slate-200 dark:bg-slate-700 p-0.5 text-[11px]">
                                 <button
                                     type="button"
                                     onClick={() => setTaxType('percentage')}
                                     className={`px-2 py-0.5 rounded font-bold transition-all cursor-pointer ${taxType === 'percentage' ? 'bg-primary-600 text-white shadow-2xs' : 'text-slate-600 dark:text-slate-400'}`}
                                 >
                                     %
                                 </button>
                                 <button
                                     type="button"
                                     onClick={() => setTaxType('fixed')}
                                     className={`px-2 py-0.5 rounded font-bold transition-all cursor-pointer ${taxType === 'fixed' ? 'bg-primary-600 text-white shadow-2xs' : 'text-slate-600 dark:text-slate-400'}`}
                                 >
                                     ج.م
                                 </button>
                             </div>
                         </div>

                         <div className="relative">
                             <input
                                 type="number"
                                 min="0"
                                 max={taxType === 'percentage' ? 100 : undefined}
                                 step={taxType === 'percentage' ? '1' : '0.5'}
                                 value={taxType === 'percentage' ? (taxPercent || '') : (taxFixedAmount || '')}
                                 onChange={(e) => {
                                     const val = parseFloat(e.target.value) || 0;
                                     if (taxType === 'percentage') {
                                         setTaxPercent(Math.max(0, Math.min(100, val)));
                                     } else {
                                         setTaxFixedAmount(Math.max(0, val));
                                     }
                                 }}
                                 placeholder="0"
                                 className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-black font-mono text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500"
                             />
                             {taxAmount > 0 && (
                                 <span className="absolute left-3 top-2 text-[11px] text-emerald-500 font-bold font-mono">
                                     +{formatNumber(taxAmount)} {t('egp')}
                                 </span>
                             )}
                         </div>
                     </div>
                 </div>
             </div>
        </div>

        {/* الجانب الأيسر: تذكرة العميل المثبتة (5 أعمدة) */}
        <div className="lg:col-span-5 self-start sticky top-2 space-y-3">
            <Card className="flex flex-col border-2 border-primary-500/25 shadow-xl bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 transition-all space-y-3.5">
                {/* ترويسة التذكرة: رقم الفاتورة والوقت والإجراءات السريعة */}
                <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <h3 className="font-black text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-1.5 whitespace-nowrap">
                            <span>{language === 'ar' ? 'فاتورة رقم' : 'Invoice #'}</span>
                            <span className="text-primary-600 dark:text-primary-400 font-mono font-black">#{state.invoices.reduce((max, inv) => Math.max(max, Number(inv.id) || 0), 0) + 1}</span>
                        </h3>
                        {selectedItems.length > 0 && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary-500/10 text-primary-600 dark:text-primary-400 font-bold font-mono">
                                {selectedItems.reduce((acc: number, cur: any) => acc + (cur.qty || 1), 0)} {language === 'ar' ? 'صنف' : 'items'}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={handleHold}
                            className="p-1.5 rounded-xl bg-primary-500/10 text-primary-600 dark:text-primary-400 hover:bg-primary-500/20 transition-all relative cursor-pointer"
                            title={language === 'ar' ? 'تعليق الفاتورة (F4)' : 'Hold Invoice (F4)'}
                        >
                            <PauseCircle size={15} />
                            {state.heldInvoices.length > 0 && (
                                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary-600 text-white text-[9px] flex items-center justify-center font-bold">
                                    {state.heldInvoices.length}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={clearInvoice}
                            disabled={selectedItems.length === 0 && !customerName && !phone && !selectedStaffId}
                            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            title={language === 'ar' ? 'مسح الفاتورة بالكامل' : 'Clear Invoice'}
                        >
                            <Trash2 size={15} />
                        </button>
                    </div>
                </div>

                {/* شارة معلومات العميل والحلاق المحدد في التذكرة — بدون أي اقتطاع للاسم */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-2 shadow-2xs">
                    <div className="flex items-center gap-2">
                        <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            customerName.trim() ? 'bg-primary-500/15 text-primary-500' : 'bg-slate-200/70 dark:bg-slate-700/70 text-slate-400'
                        }`}>
                            <User size={13} />
                        </div>
                        <span className="text-slate-400 text-xs font-bold shrink-0">{language === 'ar' ? 'العميل:' : 'Client:'}</span>
                        <span className={`text-xs sm:text-sm leading-tight truncate ${
                            customerName.trim() ? 'font-black text-slate-900 dark:text-white' : 'font-medium text-slate-400 dark:text-slate-500'
                        }`}>
                            {customerName.trim() ? customerName : (language === 'ar' ? 'عميل نقدي (افتراضي)' : 'Walk-in (default)')}
                        </span>
                    </div>
                    <div className="pt-2 border-t border-slate-200/50 dark:border-slate-700/50 flex items-center gap-2">
                        <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            selectedBarber ? 'bg-primary-500/15 text-primary-500' : 'bg-slate-200/70 dark:bg-slate-700/70 text-slate-400'
                        }`}>
                            <Scissors size={13} />
                        </div>
                        <span className="text-slate-400 text-xs font-bold shrink-0">{language === 'ar' ? 'الحلاق:' : 'Stylist:'}</span>
                        <span className={`text-xs sm:text-sm leading-tight truncate ${
                            selectedBarber ? 'font-black text-primary-600 dark:text-primary-400' : 'font-medium text-slate-400 dark:text-slate-500'
                        }`}>
                            {selectedBarber?.name || (language === 'ar' ? 'لم يحدد بعد' : 'Not selected')}
                        </span>
                    </div>
                </div>

                {/* قائمة الأصناف المختارة في السلة */}
                <div className="overflow-y-auto space-y-2.5 custom-scrollbar pe-1 max-h-[460px] min-h-[260px]">
                    {selectedItems.length === 0 ? (
                        <div className="flex flex-col items-center justify-center text-center py-10 text-slate-400">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center text-slate-400 mb-2">
                                <Package size={24} className="opacity-60" />
                            </div>
                            <p className="font-bold text-sm text-slate-600 dark:text-slate-300">{language === 'ar' ? 'السلة فارغة' : 'Cart is empty'}</p>
                            <p className="text-xs text-slate-400 mt-0.5">
                                {language === 'ar' ? 'انقر على أي صنف من بطاقة العناصر لإضافته' : 'Click items to add to ticket'}
                            </p>
                        </div>
                    ) : (
                        selectedItems.map((item: any) => {
                            const isService = item.item.type === 'service';
                            const itemTotal = item.qty * item.item.price;
                            return (
                                <div 
                                    key={item.item.id} 
                                    className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 shadow-2xs ${
                                        isService
                                            ? 'bg-emerald-500/[0.04] dark:bg-emerald-950/20 border-emerald-500/25'
                                            : 'bg-primary-500/[0.04] dark:bg-primary-950/20 border-primary-500/25'
                                    }`}
                                >
                                    {/* اسم الصنف وسعر الوحدة */}
                                    <div className="min-w-0 flex-1">
                                        <h4 className="font-black text-slate-900 dark:text-slate-100 text-sm sm:text-base leading-snug truncate">
                                            {language === 'ar' ? item.item.nameAr : item.item.nameEn}
                                        </h4>
                                        <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono mt-0.5">
                                            <span>{formatNumber(item.item.price)} {t('egp')}</span>
                                            {item.qty > 1 && (
                                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                                    × {item.qty}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* التحكم بالكمية + الإجمالي الفرعي + زر الحذف */}
                                    <div className="flex items-center gap-2.5 shrink-0">
                                        {/* عداد الكمية +/- */}
                                        <div className="inline-flex items-center rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 p-0.5 font-mono shadow-2xs">
                                            <button
                                                type="button"
                                                onClick={() => updateItemQuantity(item.item.id, -1)}
                                                className="w-6 h-6 flex items-center justify-center font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg cursor-pointer transition-colors"
                                                title="-1"
                                            >-</button>
                                            <span className="px-2 font-black text-sm text-center min-w-[24px] text-slate-900 dark:text-slate-100">{item.qty}</span>
                                            <button
                                                type="button"
                                                onClick={() => updateItemQuantity(item.item.id, 1)}
                                                className="w-6 h-6 flex items-center justify-center font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg cursor-pointer transition-colors"
                                                title="+1"
                                            >+</button>
                                        </div>

                                        {/* إجمالي الصنف مع العملة */}
                                        <div className="text-left font-mono whitespace-nowrap min-w-[65px]" dir="ltr">
                                            <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm sm:text-base">
                                                {formatNumber(itemTotal)}
                                            </span>
                                            <span className="text-[11px] font-sans font-bold text-slate-400 ms-1">
                                                {t('egp')}
                                            </span>
                                        </div>

                                        {/* زر الحذف — أيقونة سلة واضحة ومميزة بدلاً من × المشوشة */}
                                        <button 
                                            type="button" 
                                            onClick={() => removeFromInvoice(item.item.id)} 
                                            className="w-7 h-7 rounded-xl flex items-center justify-center text-rose-500 hover:text-rose-600 hover:bg-rose-500/15 bg-rose-500/10 border border-rose-500/20 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0"
                                            title={t('delete') || (language === 'ar' ? 'حذف من الفاتورة' : 'Remove')}
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* حقل ملاحظات إضافية (بحجم خط واضح ومريح) */}
                <div className="relative">
                    <input
                        type="text"
                        placeholder={language === 'ar' ? 'ملاحظات الفاتورة (اختياري)...' : 'Invoice notes (optional)...'}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-primary-500 transition-colors shadow-2xs"
                    />
                </div>

                {/* ملخص الفاتورة المالي وزر حفظ الفاتورة (بأحجام خطوط واضحة) */}
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <div className="space-y-1.5 text-sm font-bold text-slate-500 dark:text-slate-400 px-1 font-mono">
                        <div className="flex items-center justify-between">
                            <span className="font-sans font-extrabold">{language === 'ar' ? 'المجموع قبل الخصم:' : 'Subtotal:'}</span>
                            <span className="font-black text-slate-800 dark:text-slate-200 text-sm">{formatNumber(subtotal)} {t('egp')}</span>
                        </div>
                        {discountAmount > 0 && (
                            <div className="flex items-center justify-between text-rose-500">
                                <span className="font-sans font-extrabold">{language === 'ar' ? 'قيمة الخصم:' : 'Discount:'}</span>
                                <span className="font-black text-sm">-{formatNumber(discountAmount)} {t('egp')}</span>
                            </div>
                        )}
                        {taxAmount > 0 && (
                            <div className="flex items-center justify-between text-emerald-500">
                                <span className="font-sans font-extrabold">{language === 'ar' ? 'ضريبة القيمة المضافة:' : 'Tax:'}</span>
                                <span className="font-black text-sm">+{formatNumber(taxAmount)} {t('egp')}</span>
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            if (selectedItems.length === 0) {
                                addToast(language === 'ar' ? 'السلة فارغة، يرجى إضافة أصناف أولاً' : 'Cart is empty', 'warning');
                                return;
                            }
                            if (!selectedStaffId) {
                                const active = state.staff.filter(s => s.active);
                                if (active.length === 1) {
                                    setSelectedStaffId(active[0].id);
                                } else {
                                    addToast(language === 'ar' ? 'يرجى اختيار الحلاق المنفذ أولاً للمتابعة' : 'Please select barber', 'error');
                                    return;
                                }
                            }
                            let curPhone = phone;
                            let curName = customerName;
                            if (!curName.trim() && !curPhone.trim()) {
                                const nextNum = getNextCashCustomerNum();
                                curName = language === 'ar' ? `عميل نقدي ${nextNum}` : `Cash Customer ${nextNum}`;
                                curPhone = '--';
                                setCustomerName(curName);
                                setPhone(curPhone);
                                setCustomerIdInput(String(nextNum));
                            }
                            handleSave(curPhone, curName);
                        }}
                        disabled={selectedItems.length === 0}
                        className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black shadow-xl shadow-emerald-600/25 flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed group"
                    >
                        <span className="text-sm font-black flex items-center gap-2">
                            <CreditCard size={18} className="stroke-[2.5] group-hover:scale-110 transition-transform" />
                            <span>{language === 'ar' ? 'حفظ الفاتورة واختيار وسيلة الدفع' : 'Save & Select Payment'}</span>
                        </span>
                        <span className="text-base font-black font-mono tracking-tight bg-[#1a273a] text-white border border-[#2a3b52] px-3.5 py-1 rounded-xl shadow-inner">
                            {total.toLocaleString('en-US')} {t('egp')}
                        </span>
                    </button>
                </div>
            </Card>
        </div>
    </div>

        {/* Payment Modal — سداد الفاتورة (نقدي / انستا / محفظة / على الحساب) */}
        {showPaymentModal && (
            <ModalShell
                title={language === 'ar' ? 'سداد وقيد الفاتورة' : t('payment_details')}
                onClose={() => setShowPaymentModal(false)}
                maxWidth="max-w-lg"
            >
                <div className="space-y-4">
                    {/* إجمالي الفاتورة المطلوب */}
                    <div className="bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 text-center">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">
                            {language === 'ar' ? 'المبلغ المطلوب سداده' : t('total')}
                        </span>
                        <div className="flex items-baseline justify-center gap-1.5 font-mono">
                            <span className={`${getAutoShrinkNumberClass(payableTotal, 'total')} font-black text-slate-900 dark:text-white tracking-tight shrink-0`}>
                                {payableTotal.toLocaleString('en-US')}
                            </span>
                            <span className="text-sm font-bold text-slate-500 dark:text-slate-400">{t('egp')}</span>
                        </div>
                        {appliedPaymentFee > 0 && (
                            <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
                                شامل +{appliedPaymentFee.toLocaleString('en-US')} ج.م رسوم
                            </span>
                        )}
                    </div>

                    {/* اختيار طريقة الدفع السريعة */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                {language === 'ar' ? 'طريقة الدفع:' : 'Payment Method:'}
                            </label>
                            <button
                                type="button"
                                onClick={() => {
                                    if (paymentMethodTab === 'split') {
                                        setPaymentMethodTab('cash');
                                        payAllWith('cash');
                                    } else {
                                        setPaymentMethodTab('split');
                                    }
                                }}
                                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all cursor-pointer border ${
                                    paymentMethodTab === 'split'
                                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/40 shadow-xs ring-1 ring-emerald-500/30'
                                        : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border-sky-500/30'
                                }`}
                            >
                                {paymentMethodTab === 'split' 
                                    ? (language === 'ar' ? 'سداد مختلط مفعّل' : 'Mixed Active')
                                    : (language === 'ar' ? 'سداد مختلط' : 'Mixed Payment')}
                            </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {enabledMethods.cash && (
                                <button
                                    type="button"
                                    onClick={() => payAllWith('cash')}
                                    className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                        paymentMethodTab === 'cash'
                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-500/20'
                                            : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                                    }`}
                                >
                                    <Banknote size={15} />
                                    <span>{language === 'ar' ? 'نقدي' : 'Cash'}</span>
                                </button>
                            )}

                            {enabledMethods.card && (
                                <button
                                    type="button"
                                    onClick={() => payAllWith('card')}
                                    className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                        paymentMethodTab === 'card'
                                            ? 'bg-primary-600 text-white border-primary-600 shadow-xs ring-2 ring-primary-500/20'
                                            : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                                    }`}
                                >
                                    <CreditCard size={15} />
                                    <span>{language === 'ar' ? 'انستا / تحويل بنكي' : 'Insta / Bank Transfer'}</span>
                                </button>
                            )}

                            {enabledMethods.wallet && (
                                <button
                                    type="button"
                                    onClick={() => payAllWith('wallet')}
                                    className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                        paymentMethodTab === 'wallet'
                                            ? 'bg-primary-600 text-white border-primary-600 shadow-xs ring-2 ring-primary-500/20'
                                            : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                                    }`}
                                >
                                    <Smartphone size={15} />
                                    <span>{language === 'ar' ? 'محفظة' : 'Wallet'}</span>
                                </button>
                            )}

                            {enabledMethods.credit && (
                                <button
                                    type="button"
                                    onClick={() => payAllWith('credit')}
                                    className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                        paymentMethodTab === 'credit'
                                            ? 'bg-rose-600 text-white border-rose-600 shadow-xs ring-2 ring-rose-500/20'
                                            : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                                    }`}
                                >
                                    <FileText size={15} />
                                    <span>{language === 'ar' ? 'على الحساب' : 'On Account'}</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* سؤال إضافة الرسوم الإلزامي عند الدفع كاش أو إنستاباي في حال تفعيل الرسوم */}
                    {requiresFeeDecision && (
                        <div className="p-4 rounded-2xl bg-primary-500/10 border-2 border-primary-500/30 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <div className="text-xs font-black text-slate-900 dark:text-white">
                                        {language === 'ar'
                                            ? `هل ستضيف رسوم (+${suggestedPaymentFee.toLocaleString('en-US')} ج.م)؟`
                                            : `Add payment fee (+${suggestedPaymentFee} EGP)?`}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        {language === 'ar'
                                            ? `الإجمالي الأساسي ${round2(total).toLocaleString('en-US')} ج.م — يجب تحديد خيار قبل إتمام الاستلام`
                                            : 'Select Yes or No before confirming receipt'}
                                    </div>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setAddFeeChoice('yes')}
                                    className={`py-2.5 px-3 rounded-xl text-xs font-black border-2 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                        addFeeChoice === 'yes'
                                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-500/60'
                                    }`}
                                >
                                    <Check size={15} />
                                    <span>نعم (+{suggestedPaymentFee.toLocaleString('en-US')} ج.م)</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAddFeeChoice('no')}
                                    className={`py-2.5 px-3 rounded-xl text-xs font-black border-2 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                        addFeeChoice === 'no'
                                            ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-rose-500/60'
                                    }`}
                                >
                                    <X size={15} />
                                    <span>لا (بدون رسوم)</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* المحتوى بحسب طريقة السداد المختارة */}

                    {/* 1. نقدي (كاش) */}
                    {paymentMethodTab === 'cash' && (
                        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                                    {language === 'ar' ? 'المبلغ المستلم من العميل:' : t('cash_received')}
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={cashReceived}
                                        onChange={(e) => setCashReceived(e.target.value)}
                                        className="flex-1 px-3 py-2.5 text-center font-black text-2xl rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:border-emerald-500"
                                        placeholder="0.00"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setCashReceived(String(round2(payableTotal)))}
                                        className="px-4 py-2.5 text-xs font-bold rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white whitespace-nowrap active:scale-95 transition-all cursor-pointer"
                                    >
                                        {language === 'ar' ? 'المبلغ بالضبط' : t('exact_amount')}
                                    </button>
                                </div>
                            </div>

                            {/* مؤشر الباقي للعميل */}
                            {paymentChange > 0 && (
                                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                        {language === 'ar' ? 'الباقي واجب إرجاعه للعميل:' : t('change_due')}
                                    </span>
                                    <div className={`font-mono font-black ${getAutoShrinkNumberClass(paymentChange, 'kpi-exec')} text-emerald-600 dark:text-emerald-400`}>
                                        {paymentChange.toLocaleString('en-US')} <span className="text-xs font-bold">{t('egp')}</span>
                                    </div>
                                </div>
                            )}

                            {num(cashReceived) < round2(payableTotal) && num(cashReceived) > 0 && (
                                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-600 dark:text-rose-400 text-center">
                                    {language === 'ar'
                                        ? `المبلغ المستلم أقل من المطلوب بمقدار ${round2(payableTotal - num(cashReceived)).toLocaleString('en-US')} ج.م`
                                        : `Short by ${round2(payableTotal - num(cashReceived))} EGP`}
                                </div>
                            )}
                        </div>
                    )}

                    {/* 2. انستا / تحويل بنكي */}
                    {paymentMethodTab === 'card' && (
                        <div className="bg-primary-50/70 dark:bg-primary-950/30 border border-primary-200 dark:border-primary-900/50 rounded-2xl p-4 text-center space-y-1">
                            <CreditCard size={26} className="mx-auto text-primary-500 mb-1" />
                            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                {language === 'ar' ? 'سداد إلكتروني عبر انستا / تحويل بنكي' : 'Insta / Bank Transfer'}
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {language === 'ar' 
                                    ? `المبلغ الكامل: ${payableTotal.toLocaleString('en-US')} ج.م — جاهز للتأكيد المباشر`
                                    : `Full invoice of ${payableTotal} EGP via Card`}
                            </p>
                        </div>
                    )}

                    {/* 3. محفظة إلكترونية */}
                    {paymentMethodTab === 'wallet' && (
                        <div className="bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 rounded-2xl p-4 text-center space-y-1">
                            <Smartphone size={26} className="mx-auto text-sky-500 mb-1" />
                            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                {language === 'ar' ? 'سداد عبر محفظة إلكترونية' : 'Digital Wallet'}
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {language === 'ar' 
                                    ? `المبلغ الكامل: ${round2(total).toLocaleString('en-US')} ج.م (فودافون كاش / اتصالات / وي / أورانج)`
                                    : `Full invoice of ${round2(total)} EGP via Wallet`}
                            </p>
                        </div>
                    )}

                    {/* 4. على الحساب (آجل) */}
                    {paymentMethodTab === 'credit' && (
                        <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-4 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-600 dark:text-slate-400">{language === 'ar' ? 'العميل:' : 'Customer:'}</span>
                                <span className="font-bold text-slate-900 dark:text-white">{customerName || (language === 'ar' ? 'يرجى تحديد العميل' : 'Unspecified')}</span>
                            </div>
                            <div className="flex items-center justify-between text-xs pt-1 border-t border-rose-200/60 dark:border-rose-900/40">
                                <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'المديونية السابقة:' : 'Prior Debt:'}</span>
                                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                                    {Number(existingCustomer?.balance || 0).toLocaleString('en-US')} {t('egp')}
                                </span>
                            </div>
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-600 dark:text-slate-400">{language === 'ar' ? 'المبلغ المضاف على الحساب:' : 'Added:'}</span>
                                <span className="font-bold font-mono text-rose-600 dark:text-rose-400">
                                    +{round2(total).toLocaleString('en-US')} {t('egp')}
                                </span>
                            </div>
                            <div className="flex items-center justify-between text-xs font-bold pt-1 border-t border-rose-200/60 dark:border-rose-900/40">
                                <span className="text-slate-800 dark:text-slate-200">{language === 'ar' ? 'إجمالي المديونية الجديدة:' : 'New Balance:'}</span>
                                <span className="font-black font-mono text-sm text-slate-900 dark:text-slate-100">
                                    {((existingCustomer?.balance || 0) + round2(total)).toLocaleString('en-US')} {t('egp')}
                                </span>
                            </div>
                            {(!customerName.trim() || customerName.trim() === 'عميل نقدي' || customerName.trim().startsWith('عميل نقدي')) && (
                                <p className="text-[11px] font-bold text-rose-500 pt-1">
                                    {language === 'ar' ? 'تنبيه: يرجى كتابة اسم العميل لتسجيل المديونية عليه.' : 'Please enter customer name.'}
                                </p>
                            )}
                        </div>
                    )}

                    {/* 5. تقسيم الدفع (يظهر فقط إذا تم تفعيل خيار التقسيم) */}
                    {paymentMethodTab === 'split' && (
                        <div className="space-y-3 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5">
                            <div className="flex items-center justify-between text-xs font-bold">
                                <span className="text-slate-600 dark:text-slate-300">{language === 'ar' ? 'تقسيم المبالغ بين الطرق:' : 'Split Amounts:'}</span>
                                <span className={`font-mono text-xs ${paymentRemaining !== 0 ? 'text-rose-500 font-bold' : 'text-emerald-500'}`}>
                                    {language === 'ar' ? 'المتبقي للتوزيع: ' : 'Remaining: '}
                                    {paymentRemaining.toLocaleString('en-US')} {t('egp')}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                {/* كاش */}
                                <div className="border border-slate-200 dark:border-slate-750 rounded-xl p-2 bg-white dark:bg-slate-900">
                                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                                        {language === 'ar' ? 'نقدي' : 'Cash'}
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={partCash}
                                        onChange={(e) => {
                                            setPartCash(e.target.value);
                                            if (!cashReceived || parseFloat(cashReceived) < parseFloat(e.target.value || '0')) {
                                                setCashReceived(e.target.value);
                                            }
                                        }}
                                        className="w-full px-2 py-1 text-center font-bold text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                                        placeholder="0"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fillRest('cash')}
                                        className="w-full mt-1 text-[10px] font-bold py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                                    >
                                        {language === 'ar' ? 'الباقي نقدي' : 'Rest'}
                                    </button>
                                </div>

                                {/* انستا */}
                                <div className="border border-slate-200 dark:border-slate-750 rounded-xl p-2 bg-white dark:bg-slate-900">
                                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                                        {language === 'ar' ? 'تحويل بنكي / إنستاباي' : 'Transfer (Insta)'}
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={partCard}
                                        onChange={(e) => setPartCard(e.target.value)}
                                        className="w-full px-2 py-1 text-center font-bold text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                                        placeholder="0"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fillRest('card')}
                                        className="w-full mt-1 text-[10px] font-bold py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                                    >
                                        {language === 'ar' ? 'الباقي تحويل بنكي' : 'Rest'}
                                    </button>
                                </div>

                                {/* محفظة */}
                                <div className="border border-slate-200 dark:border-slate-750 rounded-xl p-2 bg-white dark:bg-slate-900">
                                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                                        {language === 'ar' ? 'محفظة إلكترونية' : 'Wallet'}
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={partWallet}
                                        onChange={(e) => setPartWallet(e.target.value)}
                                        className="w-full px-2 py-1 text-center font-bold text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                                        placeholder="0"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fillRest('wallet')}
                                        className="w-full mt-1 text-[10px] font-bold py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                                    >
                                        {language === 'ar' ? 'الباقي محفظة' : 'Rest'}
                                    </button>
                                </div>

                                {/* على الحساب */}
                                <div className="border border-slate-200 dark:border-slate-750 rounded-xl p-2 bg-white dark:bg-slate-900">
                                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                                        {language === 'ar' ? 'آجل / مديونية' : 'Account'}
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={partCredit}
                                        onChange={(e) => setPartCredit(e.target.value)}
                                        className="w-full px-2 py-1 text-center font-bold text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                                        placeholder="0"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fillRest('credit')}
                                        className="w-full mt-1 text-[10px] font-bold py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                                    >
                                        {language === 'ar' ? 'الباقي آجل' : 'Rest'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {!paymentCheck.ok && (
                        <p className="text-xs font-bold text-rose-500 text-center">{t(paymentCheck.error!)}</p>
                    )}

                    {/* أزرار التأكيد والإلغاء مع خياري الطباعة المباشرة أو الحفظ فقط */}
                    <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                        <button 
                            type="button"
                            onClick={() => confirmSave(true)} 
                            disabled={(requiresFeeDecision && addFeeChoice === null) || !paymentCheck.ok || (num(partCredit) > 0 && (!customerName.trim() || customerName.trim() === 'عميل نقدي' || customerName.trim().startsWith('عميل نقدي')))} 
                            className="w-full sm:flex-1 py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 active:scale-95 transition-all cursor-pointer"
                        >
                            <Printer size={17} />
                            <span>{language === 'ar' ? 'تم الاستلام وطباعة الفاتورة' : 'Confirm & Print'}</span>
                        </button>
                        <button 
                            type="button"
                            onClick={() => confirmSave(false)} 
                            disabled={(requiresFeeDecision && addFeeChoice === null) || !paymentCheck.ok || (num(partCredit) > 0 && (!customerName.trim() || customerName.trim() === 'عميل نقدي' || customerName.trim().startsWith('عميل نقدي')))} 
                            className="w-full sm:flex-1 py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all cursor-pointer"
                        >
                            <Check size={17} />
                            <span>{language === 'ar' ? 'حفظ فقط بدون طباعة' : 'Save Only'}</span>
                        </button>
                        <button 
                            type="button"
                            onClick={() => setShowPaymentModal(false)} 
                            className="w-full sm:w-auto px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-sm cursor-pointer transition-all"
                        >
                            {t('cancel')}
                        </button>
                    </div>
                </div>
            </ModalShell>
        )}

        {/* Hold Invoice Prompt Modal — نافذة تعليق الفاتورة التفاعلية بدون alert/prompt المتصفح */}
        {showHoldPromptModal && (
            <ModalShell
                title={language === 'ar' ? 'تعليق الفاتورة الحالية' : 'Hold Current Invoice'}
                onClose={() => setShowHoldPromptModal(false)}
                maxWidth="max-w-md"
            >
                <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60">
                        <p className="text-xs text-rose-800 dark:text-rose-200 font-medium">
                            {language === 'ar' 
                                ? `سيتم حفظ أصناف السلة الحالية (${selectedItems.length} صنف بقيمة ${formatNumber(total)} ج.م) مؤقتاً لتتمكن من خدمة عميل آخر والرجوع لها في أي وقت.`
                                : `This cart (${selectedItems.length} items, ${formatNumber(total)} EGP) will be suspended so you can serve another customer.`}
                        </p>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            {language === 'ar' ? 'تسمية الطلب / رقم الطاولة / ملاحظة:' : 'Order name, table or note:'}
                        </label>
                        <input
                            type="text"
                            autoFocus
                            value={holdNoteInput}
                            onChange={(e) => setHoldNoteInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    confirmHoldInvoice();
                                }
                            }}
                            placeholder={language === 'ar' ? 'مثال: طاولة 4، سفري، أحمد...' : 'e.g. Table 4, Takeaway...'}
                            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500 font-semibold"
                        />
                    </div>

                    {/* Quick Suggestion Chips */}
                    <div className="flex flex-wrap gap-1.5">
                        {[
                            language === 'ar' ? 'طاولة 1' : 'Table 1',
                            language === 'ar' ? 'طاولة 2' : 'Table 2',
                            language === 'ar' ? 'طاولة 3' : 'Table 3',
                            language === 'ar' ? 'طلب سفري' : 'Takeaway',
                            language === 'ar' ? 'عميل صالون' : 'Salon',
                            language === 'ar' ? 'طلب خارجي' : 'External'
                        ].map(chip => (
                            <button
                                key={chip}
                                type="button"
                                onClick={() => setHoldNoteInput(chip)}
                                className="px-2.5 py-1 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                            >
                                {chip}
                            </button>
                        ))}
                    </div>

                    <div className="flex gap-2.5 pt-2">
                        <Button
                            type="button"
                            variant="primary"
                            onClick={() => confirmHoldInvoice()}
                            className="flex-1 justify-center py-2.5 text-sm font-bold shadow-sm cursor-pointer"
                        >
                            {language === 'ar' ? 'تأكيد تعليق الفاتورة' : 'Confirm Hold'}
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setShowHoldPromptModal(false)}
                            className="py-2.5 text-sm cursor-pointer"
                        >
                            {t('cancel')}
                        </Button>
                    </div>
                </div>
            </ModalShell>
        )}

        {/* Held Invoices Modal */}
        {showHeldInvoices && (
            <ModalShell
                title={language === 'ar' ? `الفواتير المعلقة (${state.heldInvoices.length})` : `Held Invoices (${state.heldInvoices.length})`}
                onClose={() => setShowHeldInvoices(false)}
                maxWidth="max-w-3xl"
            >
                <div className="space-y-4">
                    {selectedItems.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 flex items-center justify-between">
                            <span className="text-xs font-bold text-rose-800 dark:text-rose-200">
                                {language === 'ar' ? 'لديك أصناف حالية في السلة، هل ترغب في تعليقها لخدمة عميل آخر؟' : 'You have active cart items, hold them now?'}
                            </span>
                            <button
                                type="button"
                                onClick={() => { setShowHeldInvoices(false); handleHold(); }}
                                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs"
                            >
                                <PauseCircle size={14} className="inline mr-1" /> {language === 'ar' ? 'تعليق السلة الحالية' : 'Hold Current Cart'}
                            </button>
                        </div>
                    )}

                    {state.heldInvoices.length === 0 ? (
                        <div className="text-center py-10 text-slate-400 text-xs">
                            <PauseCircle size={36} className="mx-auto mb-2 opacity-40 text-blue-500" />
                            <p className="font-bold">{language === 'ar' ? 'لا توجد أي فواتير معلقة حالياً.' : 'No held invoices.'}</p>
                            <p className="mt-1 text-slate-500">{language === 'ar' ? 'يمكنك تعليق أي فاتورة في أي وقت بالضغط على زر تعليق السلة.' : 'You can hold any cart by clicking ️ below.'}</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto p-1">
                            {state.heldInvoices.map((inv, idx) => (
                                <div key={inv.id || idx} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 shadow-xs flex flex-col justify-between hover:border-primary-500/60 transition-all space-y-3">
                                    <div>
                                        <div className="flex items-start justify-between gap-2 mb-1.5">
                                            <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                                                <PauseCircle size={15} className="text-rose-500 shrink-0" />
                                                <span>{inv.customerName || (language === 'ar' ? 'طلب معلق' : 'Held Order')}</span>
                                            </h4>
                                            <span className="font-mono font-black text-sm text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                                {inv.total?.toLocaleString('en-US')} {t('egp')}
                                            </span>
                                        </div>

                                        <p className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5 mb-2">
                                            <Clock size={12} />
                                            <span>{formatDateTime(inv.timestamp)}</span>
                                            <span>•</span>
                                            <span>{inv.items?.length || 0} {t('items')}</span>
                                        </p>

                                        <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 max-h-20 overflow-y-auto space-y-0.5">
                                            {(inv.items || []).map((it: any, i: number) => (
                                                <div key={i} className="flex justify-between text-[11px]">
                                                    <span className="truncate">{it.name}</span>
                                                    <span className="font-mono font-bold text-slate-400">×{it.quantity}</span>
                                                </div>
                                            ))}
                                        </div>

                                        {inv.notes && (
                                            <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 italic truncate">
                                                {inv.notes}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex gap-2 pt-1 border-t border-slate-100 dark:border-slate-700/60">
                                        <button
                                            type="button"
                                            onClick={() => handleRestore(inv)}
                                            className="flex-1 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                                        >
                                            <ArrowRight size={14} />
                                            <span>{language === 'ar' ? 'استرجاع للبيع' : 'Resume Order'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setHeldInvoiceToDelete(inv.id)}
                                            className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs cursor-pointer transition-colors"
                                            title={t('delete')}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </ModalShell>
        )}

        {/* Quick Add Client Modal */}
        {isQuickAddingCustomer && (
          <ModalShell
            title={language === 'ar' ? 'إضافة عميل سريع' : 'Quick Add Client'}
            onClose={() => setIsQuickAddingCustomer(false)}
            maxWidth="max-w-sm"
          >
            {(() => {
              const nameParts = (quickCustomerForm.name || '').trim().split(/\s+/).filter(Boolean);
              const isNameValid = nameParts.length >= 3 && nameParts.every(p => p.length >= 2);
              const cleanPhone = normalizePhone(quickCustomerForm.phone || '');
              const isPhoneValid = isValidPhone(cleanPhone);
              return (
                <form onSubmit={handleQuickAddCustomer} className="space-y-3.5">
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        {language === 'ar' ? 'اسم العميل' : 'Client Name'} <span className="text-rose-500">*</span>
                      </label>
                      <span className={`text-[11px] font-bold flex items-center gap-1 transition-colors duration-200 ${
                        isNameValid ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
                      }`}>
                        {isNameValid ? (
                          <>
                            <Check size={14} className="stroke-[3] text-emerald-500 shrink-0" />
                            <span>{language === 'ar' ? 'اسم ثلاثي مكتمل' : 'Tripartite Name Valid'}</span>
                          </>
                        ) : (
                          <span>{language === 'ar' ? `شرط: اسم ثلاثي (${Math.min(nameParts.length, 3)}/3)` : 'Tripartite required (3 words)'}</span>
                        )}
                      </span>
                    </div>
                    <input
                      type="text"
                      required
                      placeholder={language === 'ar' ? 'اسم العميل ثلاثياً (مثال: محمد أحمد علي)' : 'Full tripartite name'}
                      value={quickCustomerForm.name}
                      onChange={(e) => setQuickCustomerForm(prev => ({ ...prev, name: e.target.value }))}
                      className={`w-full px-3 py-2 text-sm rounded-xl border outline-none transition-all ${
                        isNameValid
                          ? 'border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500'
                          : quickCustomerForm.name
                            ? 'border-rose-400 dark:border-rose-600 bg-rose-50/20 dark:bg-rose-950/20 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-rose-500'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-primary-500'
                      }`}
                      autoFocus
                    />
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        {language === 'ar' ? 'رقم الهاتف' : 'Phone'} <span className="text-rose-500">*</span>
                      </label>
                      <span className={`text-[11px] font-mono font-bold flex items-center gap-1 transition-colors duration-200 ${
                        isPhoneValid ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
                      }`}>
                        {isPhoneValid ? (
                          <>
                            <Check size={14} className="stroke-[3] text-emerald-500 shrink-0" />
                            <span>{language === 'ar' ? 'رقم صحيح (11 رقماً)' : 'Valid (11 digits)'}</span>
                          </>
                        ) : (
                          <span>
                            {language === 'ar' 
                              ? `شرط 11 رقماً ويبدأ بـ 01 (${cleanPhone.length}/11)` 
                              : `11 digits starting with 01 (${cleanPhone.length}/11)`}
                          </span>
                        )}
                      </span>
                    </div>
                    <input
                      type="tel"
                      required
                      maxLength={11}
                      placeholder="01xxxxxxxxx"
                      value={quickCustomerForm.phone}
                      onChange={(e) => {
                        const clean = normalizePhone(e.target.value);
                        setQuickCustomerForm(prev => ({ ...prev, phone: clean }));
                      }}
                      className={`w-full px-3 py-2 text-sm rounded-xl border outline-none font-mono text-center tracking-wider transition-all ${
                        isPhoneValid
                          ? 'border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500'
                          : quickCustomerForm.phone
                            ? 'border-rose-400 dark:border-rose-600 bg-rose-50/20 dark:bg-rose-950/20 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-rose-500'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-primary-500'
                      }`}
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button 
                      type="submit" 
                      variant="primary" 
                      disabled={!isNameValid || !isPhoneValid}
                      className="flex-1 justify-center py-2 text-xs font-bold"
                    >
                      {language === 'ar' ? 'حفظ وإدراج' : 'Save & Select'}
                    </Button>
                    <Button 
                      type="button" 
                      variant="secondary" 
                      onClick={() => setIsQuickAddingCustomer(false)}
                      className="flex-1 justify-center py-2 text-xs"
                    >
                      {language === 'ar' ? 'إلغاء' : 'Cancel'}
                    </Button>
                  </div>
                </form>
              );
            })()}
          </ModalShell>
        )}

      {/* Quick Add Item Modal — إضافة صنف أو خدمة سريعة وإدراجها فوراً في الفاتورة */}
      {isQuickAddingItem && (
            <ModalShell
                title={language === 'ar' ? 'إضافة عنصر جديد (خدمة أو منتج)' : 'Add New Item / Service'}
                onClose={() => setIsQuickAddingItem(false)}
                maxWidth="max-w-md"
            >
                <form onSubmit={handleQuickAddItem} className="space-y-4 text-right" dir={language === 'ar' ? 'rtl' : 'ltr'}>
                    <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                        <button
                            type="button"
                            onClick={() => setQuickItemForm(prev => ({ ...prev, type: 'product' }))}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${quickItemForm.type === 'product' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
                        >
                            <span className="flex items-center justify-center gap-1.5"><Package size={13} /> <span>{language === 'ar' ? 'منتج / بضاعة' : 'Product'}</span></span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setQuickItemForm(prev => ({ ...prev, type: 'service' }))}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${quickItemForm.type === 'service' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
                        >
                            <span className="flex items-center justify-center gap-1.5"><Scissors size={13} /> <span>{language === 'ar' ? 'خدمة (بدون مخزون)' : 'Service'}</span></span>
                        </button>
                    </div>

                    <Input 
                        label={language === 'ar' ? 'اسم العنصر (مطلوب)' : 'Item Name (Required)'} 
                        value={quickItemForm.nameAr} 
                        onChange={(e: any) => setQuickItemForm(prev => ({ ...prev, nameAr: e.target.value }))} 
                        required 
                        autoFocus 
                        placeholder={quickItemForm.type === 'service' ? (language === 'ar' ? 'مثال: حلاقة شعر + سشوار' : 'e.g. Haircut') : (language === 'ar' ? 'مثال: كريم شعر / شامبو' : 'e.g. Shampoo')}
                    />

                    <div className="grid grid-cols-2 gap-3">
                        <Input 
                            label={language === 'ar' ? 'سعر البيع (ج.م) *' : 'Selling Price (EGP) *'} 
                            type="number" 
                            min="0"
                            step="any"
                            value={quickItemForm.price} 
                            onChange={(e: any) => setQuickItemForm(prev => ({ ...prev, price: e.target.value }))} 
                            required 
                            placeholder="0.00"
                        />
                        <Input 
                            label={language === 'ar' ? 'سعر التكلفة (ج.م)' : 'Cost Price (EGP)'} 
                            type="number" 
                            min="0"
                            step="any"
                            value={quickItemForm.costPrice} 
                            onChange={(e: any) => setQuickItemForm(prev => ({ ...prev, costPrice: e.target.value }))} 
                            placeholder="0.00"
                        />
                    </div>

                    {quickItemForm.type === 'product' && (
                        <div className="grid grid-cols-2 gap-3">
                            <Input 
                                label={language === 'ar' ? 'الكمية الابتدائية بالمخزون' : 'Initial Stock Quantity'} 
                                type="number" 
                                min="0"
                                value={quickItemForm.quantity} 
                                onChange={(e: any) => setQuickItemForm(prev => ({ ...prev, quantity: e.target.value }))} 
                                placeholder="10"
                            />
                            <Input 
                                label={language === 'ar' ? 'الباركود (اختياري)' : 'Barcode (Optional)'} 
                                value={quickItemForm.barcode} 
                                onChange={(e: any) => setQuickItemForm(prev => ({ ...prev, barcode: e.target.value }))} 
                                placeholder="Barcode / SKU"
                            />
                        </div>
                    )}

                    {state.categories.length > 0 && (
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {language === 'ar' ? 'القسم / التصنيف' : 'Category'}
                            </label>
                            <select
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold outline-none focus:ring-2 focus:ring-primary-500"
                                value={quickItemForm.categoryId}
                                onChange={(e) => setQuickItemForm(prev => ({ ...prev, categoryId: e.target.value }))}
                            >
                                <option value="">{language === 'ar' ? 'بدون قسم محدد' : 'Uncategorized'}</option>
                                {state.categories.map(cat => (
                                    <option key={cat.id} value={cat.id}>
                                        {language === 'ar' ? cat.nameAr : (cat.nameEn || cat.nameAr)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="flex gap-3 pt-2">
                        <Button type="submit" variant="success" className="flex-1 justify-center py-2.5 font-bold">
                            <Plus size={15} />
                            <span>{language === 'ar' ? 'حفظ وإدراج في الفاتورة' : 'Save & Add to Cart'}</span>
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => setIsQuickAddingItem(false)} className="flex-1 justify-center py-2.5 font-bold">
                            {t('cancel')}
                        </Button>
                    </div>
                </form>
            </ModalShell>
        )}

        {/* Quick Add Barber Modal — إضافة حلاق سريعاً واختياره مباشرة في الفاتورة */}
        {showQuickAddBarberModal && (
            <ModalShell
                title={language === 'ar' ? 'إضافة حلاق جديد' : 'Add New Barber'}
                onClose={() => setShowQuickAddBarberModal(false)}
                maxWidth="max-w-md"
            >
                <form onSubmit={handleCreateBarber} className="space-y-4 text-right" dir={language === 'ar' ? 'rtl' : 'ltr'}>
                    <Input 
                        label={language === 'ar' ? 'اسم الحلاق (مطلوب)' : 'Barber Name (Required)'} 
                        value={newBarberName} 
                        onChange={(e: any) => setNewBarberName(e.target.value)} 
                        required 
                        autoFocus 
                        placeholder={language === 'ar' ? 'مثال: محمد علي' : 'e.g. Mohamed Ali'}
                    />
                    <Input 
                        label={language === 'ar' ? 'رقم الهاتف (اختياري)' : 'Phone Number (Optional)'} 
                        type="tel"
                        value={newBarberPhone} 
                        onChange={(e: any) => setNewBarberPhone(e.target.value)} 
                        placeholder="01xxxxxxxxx"
                    />
                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            {language === 'ar' ? 'نظام الحساب والعمولة' : 'Compensation & Commission'}
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setNewBarberCommissionType('none');
                                    setNewBarberCommissionValue('0');
                                }}
                                className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    newBarberCommissionType === 'none'
                                        ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                {language === 'ar' ? 'بدون عمولة' : 'No Comm'}
                            </button>

                            <button
                                type="button"
                                onClick={() => setNewBarberCommissionType('daily')}
                                className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    newBarberCommissionType === 'daily'
                                        ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                {language === 'ar' ? 'يومية محددة' : 'Daily Wage'}
                            </button>

                            <button
                                type="button"
                                onClick={() => setNewBarberCommissionType('percent')}
                                className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    newBarberCommissionType === 'percent'
                                        ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                {language === 'ar' ? 'نسبة مئوية %' : 'Percent %'}
                            </button>

                            <button
                                type="button"
                                onClick={() => setNewBarberCommissionType('fixed')}
                                className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    newBarberCommissionType === 'fixed'
                                        ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                {language === 'ar' ? 'مبلغ ثابت ج.م' : 'Fixed EGP'}
                            </button>
                        </div>
                    </div>

                    {newBarberCommissionType !== 'none' && (
                        <div className="pt-1">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                {newBarberCommissionType === 'daily'
                                    ? (language === 'ar' ? 'سعر اليومية المحدد (ج.م / يوم) *' : 'Daily Wage Rate (EGP/day) *')
                                    : newBarberCommissionType === 'percent'
                                        ? (language === 'ar' ? 'نسبة العمولة من الفاتورة (%) *' : 'Commission Percentage (%) *')
                                        : (language === 'ar' ? 'قيمة العمولة الثابتة لكل فاتورة (ج.م) *' : 'Fixed Commission per invoice (EGP) *')}
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    min="0"
                                    step={newBarberCommissionType === 'percent' ? '0.5' : '1'}
                                    max={newBarberCommissionType === 'percent' ? '100' : undefined}
                                    value={newBarberCommissionValue}
                                    onChange={(e) => setNewBarberCommissionValue(e.target.value)}
                                    placeholder={newBarberCommissionType === 'daily' ? 'مثال: 150' : newBarberCommissionType === 'percent' ? 'مثال: 10' : 'مثال: 20'}
                                    className="w-full px-3.5 py-2.5 pe-16 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-bold outline-none focus:border-blue-500 font-mono"
                                    required
                                />
                                <span className="absolute inset-y-0 end-0 pe-3 flex items-center text-xs font-bold text-slate-500 pointer-events-none">
                                    {newBarberCommissionType === 'daily' ? 'ج.م / يوم' : newBarberCommissionType === 'percent' ? '%' : 'ج.م'}
                                </span>
                            </div>
                        </div>
                    )}
                    <div className="flex gap-3 pt-2">
                        <Button type="submit" variant="success" className="flex-1 justify-center py-2.5 font-bold">
                            <Plus size={15} />
                            <span>{language === 'ar' ? 'حفظ واختيار الحلاق' : 'Save & Select Barber'}</span>
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => setShowQuickAddBarberModal(false)} className="flex-1 justify-center py-2.5 font-bold">
                            {t('cancel')}
                        </Button>
                    </div>
                </form>
            </ModalShell>
        )}

        <ConfirmModal
            isOpen={showClearConfirm}
            title={language === 'ar' ? 'حذف الفاتورة بالكامل' : 'Clear Entire Invoice'}
            message={language === 'ar' ? 'هل أنت متأكد من حذف الفاتورة بالكامل بما في ذلك الأصناف والعميل والحلاق المحدد؟' : 'Are you sure you want to clear the entire invoice including items, customer, and selected staff?'}
            confirmText={language === 'ar' ? 'نعم، احذف الكل' : 'Clear All'}
            cancelText={t('cancel')}
            variant="danger"
            onConfirm={executeClearInvoice}
            onCancel={() => setShowClearConfirm(false)}
        />

        <ConfirmModal
            isOpen={!!heldInvoiceToDelete}
            title={language === 'ar' ? 'حذف الفاتورة المعلقة' : 'Delete Held Invoice'}
            message={language === 'ar' ? 'هل أنت متأكد من حذف هذه الفاتورة المعلقة نهائياً؟' : 'Are you sure you want to delete this held invoice permanently?'}
            confirmText={language === 'ar' ? 'نعم، احذف الفاتورة' : 'Delete'}
            cancelText={t('cancel')}
            variant="danger"
            onConfirm={() => {
                if (heldInvoiceToDelete) {
                    deleteHeldInvoice(heldInvoiceToDelete);
                    setHeldInvoiceToDelete(null);
                }
            }}
            onCancel={() => setHeldInvoiceToDelete(null)}
        />

        <AdminApprovalModal
            isOpen={showDiscountApprovalModal}
            onClose={() => setShowDiscountApprovalModal(false)}
            actionTitle={language === 'ar' ? 'موافقة المدير على الخصم' : 'Manager Discount Approval'}
            actionDescription={language === 'ar' 
                ? `نسبة الخصم (${effectiveDiscountPercent}%) تتجاوز الحد الأقصى المسموح به للكاشير (${state.settings?.maxCashierDiscountPercent ?? 10}%). يرجى إدخال PIN المدير لاعتماد الخصم.` 
                : `Requested discount (${effectiveDiscountPercent}%) exceeds cashier limit (${state.settings?.maxCashierDiscountPercent ?? 10}%). Manager PIN required.`}
            targetDetails={language === 'ar' 
                ? `إجمالي الفاتورة: ${formatNumber(subtotal)} ج.م | قيمة الخصم: ${formatNumber(discountAmount)} ج.م` 
                : `Subtotal: ${formatNumber(subtotal)} EGP | Discount: ${formatNumber(discountAmount)} EGP`}
            onApproved={(adminUser) => {
                setIsDiscountApprovedByAdmin(true);
                setShowDiscountApprovalModal(false);
                addToast(language === 'ar' ? `تم اعتماد الخصم بواسطة المدير (${adminUser.name})` : `Discount approved by manager (${adminUser.name})`, 'success');
                openPaymentModal();
            }}
        />

        {/* نافذة سداد المديونية للعميل */}
        {showCustomerPaymentModal && existingCustomer && (
            <ModalShell
                title={language === 'ar' ? `سداد مديونية العميل: ${existingCustomer.name}` : `Settle Debt: ${existingCustomer.name}`}
                onClose={() => setShowCustomerPaymentModal(false)}
                maxWidth="max-w-md"
            >
                <form onSubmit={handleSettleCustomerDebt} className="space-y-4">
                    <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 flex items-center justify-between">
                        <div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 block">{language === 'ar' ? 'إجمالي المديونية المستحقة:' : 'Current Outstanding Debt:'}</span>
                            <span className="text-xs text-slate-600 dark:text-slate-300 font-semibold">{existingCustomer.name} ({existingCustomer.phone})</span>
                        </div>
                        <span className="font-mono text-xl font-black text-rose-600 dark:text-rose-400">
                            {Number(existingCustomer.balance || 0).toLocaleString('en-US')} {t('egp')}
                        </span>
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                                {language === 'ar' ? 'المبلغ المراد سداده (ج.م) *' : 'Payment Amount (EGP) *'}
                            </label>
                            <button
                                type="button"
                                onClick={() => setCustomerPaymentForm(prev => ({ ...prev, amount: String(existingCustomer.balance || 0) }))}
                                className="text-[11px] text-blue-600 dark:text-blue-400 font-bold hover:underline cursor-pointer"
                            >
                                {language === 'ar' ? 'سداد كامل المبلغ' : 'Pay Full'}
                            </button>
                        </div>
                        <input
                            type="number"
                            step="0.01"
                            min="0.1"
                            required
                            autoFocus
                            value={customerPaymentForm.amount}
                            onChange={(e) => setCustomerPaymentForm(prev => ({ ...prev, amount: e.target.value }))}
                            placeholder="0.00"
                            className="w-full px-3.5 py-2.5 text-base font-black text-center rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 font-mono shadow-xs"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            {language === 'ar' ? 'طريقة السداد' : 'Payment Method'}
                        </label>
                        <select
                            value={customerPaymentForm.paymentMethod}
                            onChange={(e: any) => setCustomerPaymentForm(prev => ({ ...prev, paymentMethod: e.target.value }))}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold outline-none focus:border-blue-500"
                        >
                            <option value="cash">{language === 'ar' ? 'النقدية' : 'Cash'}</option>
                            <option value="instapay">{language === 'ar' ? 'تحويل بنكي / إنستاباي' : 'Bank Transfer / InstaPay'}</option>
                            <option value="wallet">{language === 'ar' ? 'المحافظ الإلكترونية' : 'E-Wallet'}</option>
                            <option value="card">{language === 'ar' ? 'بطاقة مصرفية' : 'Card'}</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            {language === 'ar' ? 'ملاحظات (اختياري)' : 'Notes (Optional)'}
                        </label>
                        <input
                            type="text"
                            value={customerPaymentForm.notes}
                            onChange={(e) => setCustomerPaymentForm(prev => ({ ...prev, notes: e.target.value }))}
                            placeholder={language === 'ar' ? 'مثال: سداد دفعة نقدية مع الفاتورة...' : 'Optional notes...'}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs outline-none focus:border-blue-500"
                        />
                    </div>

                    <div className="flex gap-2 pt-2">
                        <Button type="button" variant="secondary" onClick={() => setShowCustomerPaymentModal(false)} className="flex-1">
                            {t('cancel')}
                        </Button>
                        <button
                            type="submit"
                            className="flex-1 py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                        >
                            <Check size={15} />
                            <span>{language === 'ar' ? 'تأكيد السداد' : 'Confirm Payment'}</span>
                        </button>
                    </div>
                </form>
            </ModalShell>
        )}

        {/* نافذة تعديل بيانات العميل */}
        {showCustomerEditModal && existingCustomer && (
            <ModalShell
                title={language === 'ar' ? `تعديل بيانات العميل: ${existingCustomer.name}` : `Edit Customer: ${existingCustomer.name}`}
                onClose={() => setShowCustomerEditModal(false)}
                maxWidth="max-w-md"
            >
                <form onSubmit={handleSaveCustomerEdit} className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            {language === 'ar' ? 'اسم العميل *' : 'Customer Name *'}
                        </label>
                        <input
                            type="text"
                            required
                            autoFocus
                            value={customerEditForm.name}
                            onChange={(e) => setCustomerEditForm(prev => ({ ...prev, name: e.target.value }))}
                            className="w-full px-3.5 py-2.5 text-sm font-bold rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500"
                            placeholder={language === 'ar' ? 'أدخل اسم العميل الجديد...' : 'Enter customer name...'}
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            {language === 'ar' ? 'رقم الهاتف *' : 'Phone Number *'}
                        </label>
                        <input
                            type="tel"
                            required
                            dir="ltr"
                            value={customerEditForm.phone}
                            onChange={(e) => setCustomerEditForm(prev => ({ ...prev, phone: e.target.value }))}
                            className="w-full px-3.5 py-2.5 text-sm font-bold rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500 font-mono text-end"
                            placeholder="01xxxxxxxxx"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            {language === 'ar' ? 'الحد الائتماني للشراء الآجل (ج.م)' : 'Credit Limit (EGP)'}
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="50"
                            value={customerEditForm.creditLimit}
                            onChange={(e) => setCustomerEditForm(prev => ({ ...prev, creditLimit: parseFloat(e.target.value) || 0 }))}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-mono outline-none focus:border-primary-500"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            {language === 'ar' ? 'ملاحظات العميل' : 'Customer Notes'}
                        </label>
                        <textarea
                            rows={2}
                            value={customerEditForm.notes}
                            onChange={(e) => setCustomerEditForm(prev => ({ ...prev, notes: e.target.value }))}
                            placeholder={language === 'ar' ? 'أي ملاحظات خاصة بذوق العميل أو تفضيلاته...' : 'Special notes or preferences...'}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs outline-none focus:border-primary-500 resize-none"
                        />
                    </div>

                    <div className="flex gap-2 pt-2">
                        <Button type="button" variant="secondary" onClick={() => setShowCustomerEditModal(false)} className="flex-1">
                            {t('cancel')}
                        </Button>
                        <Button type="submit" variant="primary" className="flex-1 flex items-center justify-center gap-1.5">
                            <Check size={15} />
                            <span>{language === 'ar' ? 'حفظ التعديلات' : 'Save Changes'}</span>
                        </Button>
                    </div>
                </form>
            </ModalShell>
        )}
    </div>
  );
};

