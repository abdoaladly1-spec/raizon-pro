import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { printReportElement } from '../lib/printBridge';
import { exportToCSV } from '../lib/exportUtils';
import { 
  Plus, Search, Settings, Trash2, Package, Truck, Phone, MessageSquare, 
  Info, ArrowLeft, ArrowRight, Check, X, Printer, Clock, DollarSign, 
  CreditCard, AlertCircle, CheckCircle2, Layers, Calendar, ChevronRight, Download, User
} from '../components/Icons';
import { Card, Button, Input, ModalShell, EmptyState, ConfirmModal } from '../components/ui';
import type { Supplier, Item, Location } from '../types';

export interface SupplierItemReceipt {
  itemId: string;
  itemName: string;
  barcode?: string;
  quantity: number;
  costPrice: number;    // السعر التجاري (سعر الشراء)
  sellingPrice: number; // سعر البيع للجمهور
  totalCost: number;    // الكمية × السعر التجاري
}

export interface SupplierTransaction {
  id: string;
  supplierId: string;
  type: 'receive_goods' | 'payment_to_supplier' | 'advance_to_supplier';
  date: string;
  timestamp: number;
  invoiceNumber?: string;
  items: SupplierItemReceipt[];
  totalAmount: number;
  paymentStatus: 'credit' | 'cash' | 'advance_deduction';
  locationId?: string;
  locationName?: string;
  notes?: string;
}

const STORAGE_KEY = 'flare_supplier_transactions_v2';

export const SuppliersPage = () => {
  const { 
    state, t, language, addSupplier, updateSupplier, deleteSupplier, 
    updateItem, addInventoryHistory, addDrawerMovement, addToast, formatNumber, currentUser 
  } = useApp();

  // Navigation & Selected Supplier state
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);

  // Supplier Add / Edit modal
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [isEditingSupplier, setIsEditingSupplier] = useState(false);
  const [supplierForm, setSupplierForm] = useState<Supplier>({
    id: '',
    name: '',
    contact: '',
    email: '',
    phone: '',
    address: '',
    category: '',
    paymentTerms: 'دفع فوري',
    isActive: true,
  });
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);

  // Search & filter
  const [search, setSearch] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'receive_goods' | 'payment_to_supplier' | 'advance_to_supplier'>('all');

  // Supplier Transactions Local Store
  const [transactions, setTransactions] = useState<SupplierTransaction[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error reading supplier transactions from storage', e);
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    } catch (e) {
      console.error('Error saving supplier transactions', e);
    }
  }, [transactions]);

  // Info Modal state for the 3 Metric cards
  const [infoModalKey, setInfoModalKey] = useState<'goods' | 'debt_to' | 'debt_from' | null>(null);

  // Receive Goods Modal State
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receiveForm, setReceiveForm] = useState({
    selectedItemId: '',
    quantity: 1,
    costPrice: 0,
    sellingPrice: 0,
    paymentStatus: 'credit' as 'credit' | 'cash' | 'advance_deduction',
    locationId: '',
    invoiceNumber: '',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  // Supplier Payment / Advance Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    type: 'payment_to_supplier' as 'payment_to_supplier' | 'advance_to_supplier',
    amount: 0,
    method: 'نقدي (الدرج)',
    reference: '',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  // Transaction Receipt Print Preview Modal
  const [printingTx, setPrintingTx] = useState<SupplierTransaction | null>(null);

  // Available Products Only (منتجات فقط وليس خدمات)
  const availableProducts = useMemo(() => {
    return state.items.filter(i => i.type === 'product');
  }, [state.items]);

  // Selected item inside Receive Goods modal
  const selectedProductItem = useMemo(() => {
    return availableProducts.find(i => i.id === receiveForm.selectedItemId) || null;
  }, [availableProducts, receiveForm.selectedItemId]);

  // When a product is picked in the Receive Goods modal, auto-fill cost and selling price
  const handleProductSelect = (itemId: string) => {
    const item = availableProducts.find(i => i.id === itemId);
    if (item) {
      const currentCost = Number(item.cost ?? item.costPrice ?? 0);
      const currentPrice = Number(item.price ?? 0);
      setReceiveForm(prev => ({
        ...prev,
        selectedItemId: itemId,
        costPrice: currentCost,
        sellingPrice: currentPrice,
      }));
    } else {
      setReceiveForm(prev => ({
        ...prev,
        selectedItemId: '',
        costPrice: 0,
        sellingPrice: 0,
      }));
    }
  };

  // Filtered Suppliers for the Directory View
  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.suppliers.filter(
      s => !q || s.name.toLowerCase().includes(q) || (s.category || '').toLowerCase().includes(q) || (s.phone || '').includes(q)
    );
  }, [state.suppliers, search]);

  // Transactions specific to the currently selected supplier
  const supplierTxList = useMemo(() => {
    if (!selectedSupplier) return [];
    return transactions
      .filter(tx => tx.supplierId === selectedSupplier.id)
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [transactions, selectedSupplier]);

  // Filtered transactions in the ledger table
  const filteredTxList = useMemo(() => {
    if (txFilter === 'all') return supplierTxList;
    return supplierTxList.filter(tx => tx.type === txFilter);
  }, [supplierTxList, txFilter]);

  // Financial Calculations for the selected supplier:
  // 1. إجمالي البضاعة المستلمة
  // 2. إجمالي المديونيات للمورد (له فلوس - استلام بالآجل)
  // 3. إجمالي المديونيات على المورد (عليه فلوس/بضاعة - دفعات مقدمة)
  const supplierFinancialStats = useMemo(() => {
    if (!selectedSupplier) {
      return { totalGoodsReceived: 0, totalGoodsQty: 0, debtToSupplier: 0, debtFromSupplier: 0 };
    }

    let totalGoodsReceived = 0;
    let totalGoodsQty = 0;
    let totalCreditReceived = 0;
    let totalPaidToSupplier = 0;
    let totalAdvanceGiven = 0;
    let totalAdvanceDeducted = 0;

    for (const tx of supplierTxList) {
      if (tx.type === 'receive_goods') {
        totalGoodsReceived += tx.totalAmount;
        totalGoodsQty += tx.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);

        if (tx.paymentStatus === 'credit') {
          totalCreditReceived += tx.totalAmount;
        } else if (tx.paymentStatus === 'advance_deduction') {
          totalAdvanceDeducted += tx.totalAmount;
        }
      } else if (tx.type === 'payment_to_supplier') {
        totalPaidToSupplier += tx.totalAmount;
      } else if (tx.type === 'advance_to_supplier') {
        totalAdvanceGiven += tx.totalAmount;
      }
    }

    // المديونيات للمورد (له فلوس): إجمالي الآجل ناقص ما تم سداده للمورد
    const rawDebtTo = totalCreditReceived - totalPaidToSupplier;
    const debtToSupplier = Math.max(0, rawDebtTo);

    // المديونيات على المورد (عليه فلوس / دفعات مقدمة): إجمالي الدفعات المقدمة ناقص ما تم توريده وخصمه منها
    const rawDebtFrom = totalAdvanceGiven - totalAdvanceDeducted;
    const debtFromSupplier = Math.max(0, rawDebtFrom);

    return {
      totalGoodsReceived,
      totalGoodsQty,
      debtToSupplier,
      debtFromSupplier,
      totalPaidToSupplier,
      totalAdvanceGiven,
    };
  }, [supplierTxList, selectedSupplier]);

  // Global directory stats across all suppliers
  const globalDirectoryStats = useMemo(() => {
    const total = state.suppliers.length;
    const active = state.suppliers.filter(s => s.isActive !== false).length;
    
    let totalGoodsAll = 0;
    let totalDebtToAll = 0;
    let totalDebtFromAll = 0;

    for (const s of state.suppliers) {
      const sTxs = transactions.filter(t => t.supplierId === s.id);
      let sCredit = 0;
      let sPaid = 0;
      let sAdvGiven = 0;
      let sAdvDed = 0;

      for (const tx of sTxs) {
        if (tx.type === 'receive_goods') {
          totalGoodsAll += tx.totalAmount;
          if (tx.paymentStatus === 'credit') sCredit += tx.totalAmount;
          if (tx.paymentStatus === 'advance_deduction') sAdvDed += tx.totalAmount;
        } else if (tx.type === 'payment_to_supplier') {
          sPaid += tx.totalAmount;
        } else if (tx.type === 'advance_to_supplier') {
          sAdvGiven += tx.totalAmount;
        }
      }

      totalDebtToAll += Math.max(0, sCredit - sPaid);
      totalDebtFromAll += Math.max(0, sAdvGiven - sAdvDed);
    }

    return { total, active, totalGoodsAll, totalDebtToAll, totalDebtFromAll };
  }, [state.suppliers, transactions]);

  // Submit Supplier Add / Edit
  const handleSupplierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierForm.name.trim()) return;

    if (isEditingSupplier) {
      updateSupplier(supplierForm);
      if (selectedSupplier && selectedSupplier.id === supplierForm.id) {
        setSelectedSupplier(supplierForm);
      }
      addToast(language === 'ar' ? 'تم تحديث بيانات المورد بنجاح' : 'Supplier updated successfully', 'success');
    } else {
      const newSupplier: Supplier = {
        ...supplierForm,
        id: crypto.randomUUID(),
        uid: crypto.randomUUID(),
        timestamp: Date.now(),
      };
      addSupplier(newSupplier);
      addToast(language === 'ar' ? 'تمت إضافة المورد الجديد بنجاح' : 'New supplier added successfully', 'success');
    }
    setShowSupplierModal(false);
  };

  // Submit Receive Goods (استلام بضاعة - منتجات فقط وتحديث الأسعار والمخزن)
  const handleReceiveGoodsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;
    if (!selectedProductItem) {
      addToast(language === 'ar' ? 'يرجى اختيار منتج من القائمة' : 'Please select a product', 'warning');
      return;
    }

    const qty = Number(receiveForm.quantity);
    const cost = Number(receiveForm.costPrice);
    const price = Number(receiveForm.sellingPrice);

    if (qty <= 0) {
      addToast(language === 'ar' ? 'الكمية المستلمة يجب أن تكون أكبر من صفر' : 'Quantity must be greater than zero', 'warning');
      return;
    }
    if (cost < 0) {
      addToast(language === 'ar' ? 'السعر التجاري غير صالح' : 'Invalid cost price', 'warning');
      return;
    }

    const locId = receiveForm.locationId || state.settings.currentLocationId || state.locations[0]?.id || '1';
    const locName = state.locations.find(l => l.id === locId)?.name || 'الفرع الرئيسي';
    const totalLineCost = qty * cost;

    // 1. تحديث كمية المنتج في المخزن وسعر الشراء وسعر البيع
    const updatedLocationQuantities = {
      ...(selectedProductItem.locationQuantities || {}),
      [locId]: ((selectedProductItem.locationQuantities && selectedProductItem.locationQuantities[locId]) || 0) + qty,
    };

    const newGlobalQty = (Number(selectedProductItem.quantity) || 0) + qty;
    const newStock = (Number(selectedProductItem.stock) || Number(selectedProductItem.quantity) || 0) + qty;

    const updatedItem: Item = {
      ...selectedProductItem,
      quantity: newGlobalQty,
      stock: newStock,
      cost: cost,
      costPrice: cost,
      price: price > 0 ? price : selectedProductItem.price,
      locationQuantities: updatedLocationQuantities,
    };

    updateItem(updatedItem);

    // 2. تسجيل حركة في سجل حركات المخزون
    addInventoryHistory({
      itemId: selectedProductItem.id,
      type: 'purchase',
      quantityChange: qty,
      reason: `استلام بضاعة من المورد: ${selectedSupplier.name}${receiveForm.invoiceNumber ? ` (إذن #${receiveForm.invoiceNumber})` : ''}`,
      locationId: locId,
      unitPrice: cost,
      totalValue: totalLineCost,
      notes: `السعر التجاري: ${cost} ج.م | سعر البيع: ${price} ج.م | طريقة السداد: ${
        receiveForm.paymentStatus === 'credit' ? 'آجل على الحساب' : receiveForm.paymentStatus === 'cash' ? 'نقدي مسدد' : 'خصم من دفعة مقدمة'
      }`,
    });

    // 3. إضافة الحركة في كشف حساب المورد
    const newTx: SupplierTransaction = {
      id: `TX-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`,
      supplierId: selectedSupplier.id,
      type: 'receive_goods',
      date: receiveForm.date || new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      invoiceNumber: receiveForm.invoiceNumber || `REC-${Date.now().toString().slice(-4)}`,
      items: [
        {
          itemId: selectedProductItem.id,
          itemName: selectedProductItem.nameAr || selectedProductItem.nameEn || 'منتج',
          barcode: selectedProductItem.barcode,
          quantity: qty,
          costPrice: cost,
          sellingPrice: price,
          totalCost: totalLineCost,
        },
      ],
      totalAmount: totalLineCost,
      paymentStatus: receiveForm.paymentStatus,
      locationId: locId,
      locationName: locName,
      notes: receiveForm.notes.trim(),
    };

    setTransactions(prev => [newTx, ...prev]);

    // إذا كان استلام البضاعة مدفوعاً نقداً، نخصمه تلقائياً من درج الفرع حتى تتطابق حسابات الدرج 100%
    if (receiveForm.paymentStatus === 'cash' && totalLineCost > 0) {
      addDrawerMovement({
        type: 'withdrawal',
        channel: 'drawer',
        amount: totalLineCost,
        reason: `شراء بضاعة نقداً من المورد: ${selectedSupplier.name} (${selectedProductItem.nameAr || selectedProductItem.nameEn})`,
        date: newTx.date,
        user: currentUser?.name || 'Admin',
        locationId: String(locId || state.settings.currentLocationId || '1'),
      });
    }

    addToast(
      language === 'ar'
        ? `تم استلام ${qty} قطعة من «${selectedProductItem.nameAr || selectedProductItem.nameEn}» وتحديث المخزون والأسعار بنجاح.`
        : `Received ${qty} units of ${selectedProductItem.nameEn || selectedProductItem.nameAr} and updated inventory.`,
      'success'
    );

    setShowReceiveModal(false);
    setReceiveForm({
      selectedItemId: '',
      quantity: 1,
      costPrice: 0,
      sellingPrice: 0,
      paymentStatus: 'credit',
      locationId: state.settings.currentLocationId || state.locations[0]?.id || '',
      invoiceNumber: '',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    });
  };

  // Submit Supplier Payment / Advance
  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;
    const amount = Number(paymentForm.amount);
    if (amount <= 0) {
      addToast(language === 'ar' ? 'يرجى إدخال مبلغ صحيح' : 'Please enter a valid amount', 'warning');
      return;
    }

    const newTx: SupplierTransaction = {
      id: `PAY-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`,
      supplierId: selectedSupplier.id,
      type: paymentForm.type,
      date: paymentForm.date || new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      invoiceNumber: paymentForm.reference || `PAY-${Date.now().toString().slice(-4)}`,
      items: [],
      totalAmount: amount,
      paymentStatus: 'cash',
      notes: `${paymentForm.method} - ${paymentForm.notes.trim()}`,
    };

    setTransactions(prev => [newTx, ...prev]);

    // خصم سداد المورد أو الدفعة المقدمة تلقائياً من القناة المختارة (الدرج / المحفظة / إنستاباي)
    const activeLocId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const resolvedChannel: 'drawer' | 'wallet' | 'instapay' | null =
      paymentForm.method.includes('نقدي') || paymentForm.method.includes('الدرج')
        ? 'drawer'
        : paymentForm.method.includes('محفظة')
        ? 'wallet'
        : paymentForm.method.includes('إنستاباي') || paymentForm.method.includes('تحويل بنكي')
        ? 'instapay'
        : null;

    if (resolvedChannel) {
      const actionLabel = paymentForm.type === 'payment_to_supplier' ? 'سداد للمورد' : 'دفعة مقدمة للمورد';
      addDrawerMovement({
        type: 'withdrawal',
        channel: resolvedChannel,
        amount,
        reason: `${actionLabel}: ${selectedSupplier.name}${paymentForm.notes.trim() ? ` — ${paymentForm.notes.trim()}` : ''}`,
        date: newTx.date,
        user: currentUser?.name || 'Admin',
        locationId: activeLocId,
      });
    }

    addToast(
      paymentForm.type === 'payment_to_supplier'
        ? (language === 'ar' ? `تم تسجيل سداد ${formatNumber(amount)} ج.م للمورد بنجاح.` : `Recorded payment of ${amount} to supplier.`)
        : (language === 'ar' ? `تم تسجيل صرف دفعة مقدمة ${formatNumber(amount)} ج.م للمورد بنجاح.` : `Recorded advance payment of ${amount} to supplier.`),
      'success'
    );

    setShowPaymentModal(false);
    setPaymentForm({
      type: 'payment_to_supplier',
      amount: 0,
      method: 'نقدي (الدرج)',
      reference: '',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    });
  };

  // Delete a transaction from supplier ledger
  const handleDeleteTx = (txId: string) => {
    setTransactions(prev => prev.filter(t => t.id !== txId));
    addToast(language === 'ar' ? 'تم حذف الحركة من كشف الحساب' : 'Transaction removed', 'info');
  };

  // Quick WhatsApp message trigger
  const handleWhatsApp = (s: Supplier) => {
    if (!s.phone) return;
    const clean = s.phone.replace(/[^\d]/g, '');
    const p = clean.startsWith('0') ? `2${clean}` : clean;
    const msg = encodeURIComponent(`مرحباً شركة ${s.name}، بخصوص حسابات وتوريدات ${state.settings?.shopName || 'الصالون'}:`);
    window.open(`https://wa.me/${p}?text=${msg}`, '_blank');
  };

  // -------------------------------------------------------------
  // VIEW 1: SUPPLIER DETAILS / LEDGER VIEW (عند اختيار مورد محدد)
  // -------------------------------------------------------------
  if (selectedSupplier) {
    const isSupplierActive = selectedSupplier.isActive !== false;

    return (
      <div className="space-y-6 animate-fade-in pb-10">
        {/* شريط الترويسة وأزرار التحكم الخاصة بالمورد */}
        <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-4 sm:p-5 shadow-sm backdrop-blur-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            
            {/* جهة اليمين: زر العودة، اسم المورد، الفئة، والحالة */}
            <div className="flex items-start sm:items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedSupplier(null)}
                className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition-all cursor-pointer shadow-xs active:scale-95"
                title={language === 'ar' ? 'العودة لقائمة الموردين' : 'Back to Suppliers'}
              >
                {language === 'ar' ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
              </button>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                    {selectedSupplier.name}
                  </h1>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    isSupplierActive 
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40' 
                      : 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/40'
                  }`}>
                    {isSupplierActive ? 'مورد نشط' : 'غير نشط'}
                  </span>
                  {selectedSupplier.category && (
                    <span className="px-2 py-0.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {selectedSupplier.category}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                  {selectedSupplier.contact && <span>المسؤول: <strong className="text-slate-700 dark:text-slate-200">{selectedSupplier.contact}</strong></span>}
                  {selectedSupplier.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone size={12} />
                      <strong dir="ltr" className="font-mono text-slate-700 dark:text-slate-200">{selectedSupplier.phone}</strong>
                    </span>
                  )}
                  {selectedSupplier.paymentTerms && <span>شروط السداد: <strong className="text-slate-700 dark:text-slate-200">{selectedSupplier.paymentTerms}</strong></span>}
                </div>
              </div>
            </div>

            {/* جهة اليسار: أزرار استلام بضاعة وسداد وتعديل وواتساب */}
            <div className="flex items-center gap-2 flex-wrap">
              {selectedSupplier.phone && (
                <button
                  type="button"
                  onClick={() => handleWhatsApp(selectedSupplier)}
                  className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 dark:text-emerald-300 font-bold text-xs border border-emerald-300/40 transition-all cursor-pointer inline-flex items-center gap-1.5"
                  title="مراسلة واتساب"
                >
                  <MessageSquare size={14} />
                  <span>واتساب</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPaymentForm({
                    type: 'payment_to_supplier',
                    amount: supplierFinancialStats.debtToSupplier > 0 ? supplierFinancialStats.debtToSupplier : 0,
                    method: 'نقدي (الدرج)',
                    reference: '',
                    date: new Date().toISOString().split('T')[0],
                    notes: '',
                  });
                  setShowPaymentModal(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
              >
                <DollarSign size={15} />
                <span>تسجيل دفعة / سداد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReceiveForm({
                    selectedItemId: availableProducts[0]?.id || '',
                    quantity: 1,
                    costPrice: Number(availableProducts[0]?.cost ?? availableProducts[0]?.costPrice ?? 0),
                    sellingPrice: Number(availableProducts[0]?.price ?? 0),
                    paymentStatus: 'credit',
                    locationId: state.settings.currentLocationId || state.locations[0]?.id || '',
                    invoiceNumber: '',
                    date: new Date().toISOString().split('T')[0],
                    notes: '',
                  });
                  setShowReceiveModal(true);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-tr from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-extrabold text-xs shadow-lg shadow-emerald-500/25 transition-all cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
              >
                <Truck size={16} />
                <span>+ استلام بضاعة</span>
              </button>
            </div>
          </div>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* البطاقات الثلاث مع دوائر الشرح التوضيحية عند الضغط عليها           */}
        {/* ------------------------------------------------------------------ */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          {/* 1. إجمالي البضاعة المستلمة */}
          <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-800/90 p-5 border border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md transition-all">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Package size={17} />
                </span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  إجمالي البضاعة المستلمة
                </span>
              </div>

              {/* دائرة الشرح عند الضغط عليها */}
              <button
                type="button"
                onClick={() => setInfoModalKey('goods')}
                className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700/80 hover:bg-emerald-500 hover:text-white dark:hover:bg-emerald-500 text-slate-500 dark:text-slate-400 flex items-center justify-center text-[11px] font-bold transition-all cursor-pointer shadow-xs active:scale-90"
                title="اضغط لمعرفة تفاصيل وشرح هذا البند"
              >
                ⓘ
              </button>
            </div>

            <div className="mt-2">
              <h3 className="text-2xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
                {formatNumber(supplierFinancialStats.totalGoodsReceived)}{' '}
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">ج.م</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium flex items-center gap-1">
                <span>العدد الإجمالي:</span>
                <strong className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                  {supplierFinancialStats.totalGoodsQty} قطعة
                </strong>
              </p>
            </div>
          </div>

          {/* 2. إجمالي المديونيات للموردين (ليهم فلوس - أخذ بضاعة بالآجل) */}
          <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-800/90 p-5 border border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md transition-all">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <AlertCircle size={17} />
                </span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  إجمالي المديونيات للمورد (له فلوس)
                </span>
              </div>

              {/* دائرة الشرح عند الضغط عليها */}
              <button
                type="button"
                onClick={() => setInfoModalKey('debt_to')}
                className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700/80 hover:bg-rose-500 hover:text-white dark:hover:bg-rose-500 text-slate-500 dark:text-slate-400 flex items-center justify-center text-[11px] font-bold transition-all cursor-pointer shadow-xs active:scale-90"
                title="اضغط لمعرفة تفاصيل وشرح هذا البند"
              >
                ⓘ
              </button>
            </div>

            <div className="mt-2">
              <h3 className={`text-2xl font-black font-mono tracking-tight ${
                supplierFinancialStats.debtToSupplier > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
              }`}>
                {formatNumber(supplierFinancialStats.debtToSupplier)}{' '}
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">ج.م</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                {supplierFinancialStats.debtToSupplier > 0 ? (
                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
                    مستحق للمورد نظير بضاعة بالآجل
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    لا توجد مديونيات متأخرة للمورد
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* 3. إجمالي المديونيات على الموردين (عليهم فلوس - دفعات مقدمة) */}
          <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-800/90 p-5 border border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md transition-all">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <CreditCard size={17} />
                </span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  إجمالي المديونيات على المورد (عليه بضاعة)
                </span>
              </div>

              {/* دائرة الشرح عند الضغط عليها */}
              <button
                type="button"
                onClick={() => setInfoModalKey('debt_from')}
                className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700/80 hover:bg-sky-500 hover:text-white dark:hover:bg-sky-500 text-slate-500 dark:text-slate-400 flex items-center justify-center text-[11px] font-bold transition-all cursor-pointer shadow-xs active:scale-90"
                title="اضغط لمعرفة تفاصيل وشرح هذا البند"
              >
                ⓘ
              </button>
            </div>

            <div className="mt-2">
              <h3 className={`text-2xl font-black font-mono tracking-tight ${
                supplierFinancialStats.debtFromSupplier > 0 ? 'text-sky-600 dark:text-sky-400' : 'text-slate-900 dark:text-white'
              }`}>
                {formatNumber(supplierFinancialStats.debtFromSupplier)}{' '}
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">ج.م</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                {supplierFinancialStats.debtFromSupplier > 0 ? (
                  <span className="text-sky-600 dark:text-sky-400 font-semibold">
                    دفعات مقدمة لم يورد بضاعة مقابلها بعد
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    لا توجد دفعات مقدمة معلقة
                  </span>
                )}
              </p>
            </div>
          </div>

        </div>

        {/* ------------------------------------------------------------- */}
        {/* جدول حركات وتوريدات البضاعة وكشف الحساب                       */}
        {/* ------------------------------------------------------------- */}
        <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm overflow-hidden">
          
          {/* شريط الفلاتر والبحث أعلى الجدول */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40">
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                <span>سجل توريدات البضاعة والحركات المالية</span>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                  {filteredTxList.length}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                كافة أذون استلام البضاعة، الأصناف المستلمة بالسعر التجاري وسعر البيع، وسندات السداد
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'receive_goods', label: 'استلام بضاعة' },
                { id: 'payment_to_supplier', label: 'سداد دفعات' },
                { id: 'advance_to_supplier', label: 'دفعات مقدمة' },
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTxFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    txFilter === f.id
                      ? 'bg-primary-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* الجدول */}
          {filteredTxList.length === 0 ? (
            <div className="p-10">
              <EmptyState
                icon={Truck}
                title="لا توجد حركات مسجلة لهذا المورد حتى الآن"
                description="اضغط على زر «+ استلام بضاعة» للبدء بتوريد منتجات وإضافتها فوراً للمخزن وتحديث أسعار الشراء والبيع وحساب المديونية."
                actionLabel="+ استلام بضاعة الآن"
                onAction={() => {
                  setReceiveForm({
                    selectedItemId: availableProducts[0]?.id || '',
                    quantity: 1,
                    costPrice: Number(availableProducts[0]?.cost ?? availableProducts[0]?.costPrice ?? 0),
                    sellingPrice: Number(availableProducts[0]?.price ?? 0),
                    paymentStatus: 'credit',
                    locationId: state.settings.currentLocationId || state.locations[0]?.id || '',
                    invoiceNumber: '',
                    date: new Date().toISOString().split('T')[0],
                    notes: '',
                  });
                  setShowReceiveModal(true);
                }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 font-bold">
                    <th className="py-3 px-4">رقم الإذن / الحركة</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">نوع الحركة</th>
                    <th className="py-3 px-4">البيان والأصناف المستلمة</th>
                    <th className="py-3 px-4">طريقة السداد / الحساب</th>
                    <th className="py-3 px-4">المبلغ الإجمالي</th>
                    <th className="py-3 px-4 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 font-medium">
                  {filteredTxList.map((tx) => {
                    const isReceive = tx.type === 'receive_goods';
                    const isPayment = tx.type === 'payment_to_supplier';
                    const isAdvance = tx.type === 'advance_to_supplier';

                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors">
                        {/* رقم الإذن */}
                        <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-100">
                          #{tx.invoiceNumber || tx.id}
                        </td>

                        {/* التاريخ */}
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-mono">
                          {tx.date}
                        </td>

                        {/* نوع الحركة */}
                        <td className="py-3 px-4">
                          {isReceive && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40">
                              <Package size={12} />
                              <span>استلام بضاعة</span>
                            </span>
                          )}
                          {isPayment && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/40">
                              <DollarSign size={12} />
                              <span>سداد مديونية للمورد</span>
                            </span>
                          )}
                          {isAdvance && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800/40">
                              <CreditCard size={12} />
                              <span>دفعة مقدمة (عربون)</span>
                            </span>
                          )}
                        </td>

                        {/* البيان والأصناف */}
                        <td className="py-3 px-4">
                          {isReceive ? (
                            <div className="space-y-1">
                              {tx.items.map((it, idx) => (
                                <div key={idx} className="flex flex-wrap items-center gap-2 text-slate-800 dark:text-slate-200">
                                  <span className="font-bold">{it.itemName}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 font-mono font-bold text-slate-700 dark:text-slate-300">
                                    × {it.quantity}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    (تجاري: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{it.costPrice} ج.م</strong> | بيع: <strong className="font-mono text-blue-600 dark:text-blue-400">{it.sellingPrice} ج.م</strong>)
                                  </span>
                                </div>
                              ))}
                              {tx.notes && <p className="text-[11px] text-slate-400 italic">{tx.notes}</p>}
                            </div>
                          ) : (
                            <div>
                              <p className="font-semibold text-slate-700 dark:text-slate-200">
                                {isPayment ? 'سداد نقدي من الخزينة لحساب المورد' : 'صرف دفعة مقدمة تحت الحساب للمورد'}
                              </p>
                              {tx.notes && <p className="text-[11px] text-slate-400 mt-0.5">{tx.notes}</p>}
                            </div>
                          )}
                        </td>

                        {/* طريقة السداد */}
                        <td className="py-3 px-4">
                          {tx.paymentStatus === 'credit' && (
                            <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40">
                              آجل (على الحساب)
                            </span>
                          )}
                          {tx.paymentStatus === 'cash' && (
                            <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40">
                              مدفوع نقداً
                            </span>
                          )}
                          {tx.paymentStatus === 'advance_deduction' && (
                            <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-800/40">
                              خصم من دفعة مقدمة
                            </span>
                          )}
                        </td>

                        {/* المبلغ الإجمالي */}
                        <td className="py-3 px-4 font-mono font-black text-sm text-slate-900 dark:text-white whitespace-nowrap">
                          {formatNumber(tx.totalAmount)} <span className="text-[11px] font-normal text-slate-500">ج.م</span>
                        </td>

                        {/* إجراءات */}
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {isReceive && (
                              <button
                                type="button"
                                onClick={() => setPrintingTx(tx)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                title="طباعة إذن استلام بضاعة"
                              >
                                <Printer size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('هل أنت متأكد من حذف هذه الحركة من كشف حساب المورد؟')) {
                                  handleDeleteTx(tx.id);
                                }
                              }}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                              title="حذف الحركة"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* نافذة استلام بضاعة (منتجات فقط + كمية + سعر تجاري + سعر بيع)  */}
        {/* ------------------------------------------------------------- */}
        {showReceiveModal && (
          <ModalShell
            title={`+ استلام بضاعة من المورد: ${selectedSupplier.name}`}
            onClose={() => setShowReceiveModal(false)}
            maxWidth="max-w-xl"
          >
            <form onSubmit={handleReceiveGoodsSubmit} className="space-y-4">
              
              {/* شريط توجيهي واضح */}
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-medium">
                <strong>ملاحظة هامة:</strong> الاختيار محصور في <u>المنتجات فقط وليس الخدمات</u>. سيتم تلقائياً زيادة كمية المنتج في المخزن، وتحديث السعر التجاري (التكلفة) وسعر البيع في الكاشير فور تأكيد الاستلام.
              </div>

              {/* اختيار المنتج */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  المنتج المراد استلامه (منتجات فقط) <span className="text-rose-500">*</span>
                </label>
                <select
                  className="w-full py-2.5 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                  value={receiveForm.selectedItemId}
                  onChange={(e) => handleProductSelect(e.target.value)}
                  required
                >
                  <option value="">-- اضغط لاختيار منتج من المخزن --</option>
                  {availableProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nameAr || p.nameEn} (المخزون الحالي: {p.quantity} قطعة {p.barcode ? `| باركود: ${p.barcode}` : ''})
                    </option>
                  ))}
                </select>
              </div>

              {selectedProductItem && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">الرصيد المتوفر حالياً: </span>
                    <strong className="text-slate-900 dark:text-white font-mono font-bold">
                      {selectedProductItem.quantity} قطعة
                    </strong>
                  </div>
                  {selectedProductItem.barcode && (
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">الباركود: </span>
                      <strong className="font-mono text-slate-700 dark:text-slate-300">{selectedProductItem.barcode}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* الكمية والأسعار */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* 1. الكمية المستلمة */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    عدد القطع المستلمة (الكمية) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold"
                    value={receiveForm.quantity}
                    onChange={(e) => setReceiveForm({ ...receiveForm, quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                    required
                  />
                </div>

                {/* 2. السعر التجاري (سعر الشراء والتكلفة) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    السعر التجاري للقطعة (التكلفة) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      className="w-full py-2 px-3 pr-8 text-xs rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/30 dark:bg-emerald-950/20 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold"
                      value={receiveForm.costPrice}
                      onChange={(e) => setReceiveForm({ ...receiveForm, costPrice: parseFloat(e.target.value) || 0 })}
                      required
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">ج.م</span>
                  </div>
                </div>

                {/* 3. سعر البيع للجمهور */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    سعر البيع للجمهور <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      className="w-full py-2 px-3 pr-8 text-xs rounded-xl border border-blue-300 dark:border-blue-700/60 bg-blue-50/30 dark:bg-blue-950/20 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500 font-mono font-bold"
                      value={receiveForm.sellingPrice}
                      onChange={(e) => setReceiveForm({ ...receiveForm, sellingPrice: parseFloat(e.target.value) || 0 })}
                      required
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">ج.م</span>
                  </div>
                </div>
              </div>

              {/* شريط الحساب المالي الإجمالي التلقائي */}
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">إجمالي قيمة الشحنة (التجاري): </span>
                  <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-sm font-black">
                    {formatNumber(Number(receiveForm.quantity) * Number(receiveForm.costPrice))} ج.م
                  </strong>
                </div>
                {Number(receiveForm.sellingPrice) > Number(receiveForm.costPrice) && (
                  <div className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                    ربح متوقع للقطعة: +{formatNumber(Number(receiveForm.sellingPrice) - Number(receiveForm.costPrice))} ج.م
                  </div>
                )}
              </div>

              {/* طريقة السداد والمديونية */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    طريقة السداد وحالة الحساب <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                    value={receiveForm.paymentStatus}
                    onChange={(e) => setReceiveForm({ ...receiveForm, paymentStatus: e.target.value as any })}
                  >
                    <option value="credit">آجل / على الحساب (تضاف إلى مديونيات المورد - له فلوس)</option>
                    <option value="cash">نقدي كاش (مسدد بالكامل فوراً)</option>
                    <option value="advance_deduction" disabled={supplierFinancialStats.debtFromSupplier <= 0}>
                      خصم من دفعة مقدمة سابقة ({formatNumber(supplierFinancialStats.debtFromSupplier)} ج.م متوفرة)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    المخزن / الفرع المستلم
                  </label>
                  <select
                    className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                    value={receiveForm.locationId}
                    onChange={(e) => setReceiveForm({ ...receiveForm, locationId: e.target.value })}
                  >
                    {state.locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>{loc.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* رقم الفاتورة والتاريخ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    رقم فاتورة المورد / إذن الاستلام
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: INV-9842"
                    className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                    value={receiveForm.invoiceNumber}
                    onChange={(e) => setReceiveForm({ ...receiveForm, invoiceNumber: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    تاريخ الاستلام
                  </label>
                  <input
                    type="date"
                    className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                    value={receiveForm.date}
                    onChange={(e) => setReceiveForm({ ...receiveForm, date: e.target.value })}
                  />
                </div>
              </div>

              {/* ملاحظات إضافية */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  ملاحظات أو بيان إضافي
                </label>
                <input
                  type="text"
                  placeholder="ملاحظات حول حالة البضاعة أو رقم الشحنة..."
                  className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500"
                  value={receiveForm.notes}
                  onChange={(e) => setReceiveForm({ ...receiveForm, notes: e.target.value })}
                />
              </div>

              {/* أزرار الحفظ والإلغاء */}
              <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer inline-flex items-center justify-center gap-2 active:scale-98"
                >
                  <Check size={16} />
                  <span>تأكيد استلام البضاعة وتحديث المخزن والأسعار</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowReceiveModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </ModalShell>
        )}

        {/* ------------------------------------------------------------- */}
        {/* نافذة تسجيل دفعة / سداد مديونية للمورد                         */}
        {/* ------------------------------------------------------------- */}
        {showPaymentModal && (
          <ModalShell
            title={`تسجيل حركة مالية للمورد: ${selectedSupplier.name}`}
            onClose={() => setShowPaymentModal(false)}
            maxWidth="max-w-md"
          >
            <form onSubmit={handlePaymentSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  نوع الحركة المالية <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentForm({ ...paymentForm, type: 'payment_to_supplier' })}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border text-center transition-all cursor-pointer ${
                      paymentForm.type === 'payment_to_supplier'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    سداد مديونية للمورد (له فلوس)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentForm({ ...paymentForm, type: 'advance_to_supplier' })}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border text-center transition-all cursor-pointer ${
                      paymentForm.type === 'advance_to_supplier'
                        ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    دفعة مقدمة (عليه فلوس/بضاعة)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  المبلغ (جنيه مصري) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    className="w-full py-2 px-3 pr-8 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500 font-mono font-bold"
                    value={paymentForm.amount || ''}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: parseFloat(e.target.value) || 0 })}
                    placeholder="0"
                    required
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">ج.م</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">طريقة الصرف</label>
                  <select
                    className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 font-bold"
                    value={paymentForm.method}
                    onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })}
                  >
                    <option value="نقدي (الدرج)">نقدي (يُخصم من الدرج)</option>
                    <option value="محفظة إلكترونية">محفظة إلكترونية (يُخصم من المحفظة)</option>
                    <option value="تحويل بنكي / إنستاباي">إنستاباي / تحويل بنكي (يُخصم من إنستاباي)</option>
                    <option value="شيك بنكي / خارجي">شيك بنكي / خارجي (بدون خصم من القنوات)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">التاريخ</label>
                  <input
                    type="date"
                    className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                    value={paymentForm.date}
                    onChange={(e) => setPaymentForm({ ...paymentForm, date: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">رقم الإيصال / السند</label>
                <input
                  type="text"
                  placeholder="رقم سند الصرف أو التحويل..."
                  className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                  value={paymentForm.reference}
                  onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">ملاحظات وبيان</label>
                <input
                  type="text"
                  placeholder="ملاحظات حول الدفعة..."
                  className="w-full py-2 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <Button variant="success" className="flex-1 justify-center py-2 font-bold">
                  تأكيد وحفظ الدفعة
                </Button>
                <Button variant="secondary" className="px-4 py-2" onClick={() => setShowPaymentModal(false)}>
                  إلغاء
                </Button>
              </div>
            </form>
          </ModalShell>
        )}

        {/* ------------------------------------------------------------- */}
        {/* نافذة الشرح التوضيحي للبطاقات (Info Circles Modal)              */}
        {/* ------------------------------------------------------------- */}
        {infoModalKey && (
          <ModalShell
            title={
              infoModalKey === 'goods'
                ? 'شرح: إجمالي البضاعة المستلمة'
                : infoModalKey === 'debt_to'
                ? 'شرح: إجمالي المديونيات للمورد (له فلوس)'
                : 'شرح: إجمالي المديونيات على المورد (عليه فلوس/بضاعة)'
            }
            onClose={() => setInfoModalKey(null)}
            maxWidth="max-w-md"
          >
            <div className="space-y-4 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              {infoModalKey === 'goods' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 text-emerald-900 dark:text-emerald-200 font-medium">
                    تمثل هذه القيمة <strong>إجمالي التكلفة المالية بسعر الشراء التجاري</strong> لكافة المنتجات والشحنات التي تم استلامها وتوريدها بالفعل داخل الصالون والمخازن من هذا المورد منذ بداية التعامل معه.
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <p className="font-bold text-slate-900 dark:text-white">مثال عملي:</p>
                    <p>إذا قمت باستلام 10 عبوات سيروم بسعر تجاري 100 ج.م، و5 كريمات حلاقة بسعر تجاري 50 ج.م، تكون البضاعة المستلمة = <strong>1,250 ج.م</strong> ويتم تسجيل 15 قطعة مضافة للمخزون.</p>
                  </div>
                </div>
              )}

              {infoModalKey === 'debt_to' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-rose-900 dark:text-rose-200 font-medium">
                    تمثل المبالغ والديون المستحقة <strong>لصالح المورد (المورد له فلوس في ذمة الصالون)</strong>، والتي نشأت نتيجة أخذ بضاعة وتوريدات بالآجل (على الحساب) ولم يتم سداد قيمتها كاش بالكامل حتى الآن.
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <p className="font-bold text-slate-900 dark:text-white">مثال عملي:</p>
                    <p>استلمت شحنة بضاعة بالآجل بقيمة 5,000 ج.م، وقمت بسداد 2,000 ج.م نقداً من الخزينة، فيتبقى رصيد دائن للمورد = <strong>3,000 ج.م</strong> (له فلوس مستحقة).</p>
                  </div>
                </div>
              )}

              {infoModalKey === 'debt_from' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/40 text-sky-900 dark:text-sky-200 font-medium">
                    تمثل الأموال والسيولة التي تم صرفها <strong>للمورد مقدماً كـ (عربون أو دفعة تحت الحساب)</strong> ولم يقم المورد بتسليم منتجات أو بضاعة مقابلة لها حتى الآن (المورد مدين للصالون ببضاعة أو بإرجاع المبلغ).
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <p className="font-bold text-slate-900 dark:text-white">مثال عملي:</p>
                    <p>قمت بدفع عربون 4,000 ج.م للمورد مقدماً لتجهيز طلبية شمع وماكينات، ولما يوصل بالبضاعة وتستلمها يتم خصم قيمتها من الدفعة المقدمة تلقائياً.</p>
                  </div>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setInfoModalKey(null)}
                  className="w-full py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs cursor-pointer shadow-xs"
                >
                  فهمت ذلك، إغلاق
                </button>
              </div>
            </div>
          </ModalShell>
        )}

        {/* ------------------------------------------------------------- */}
        {/* نافذة معاينة وطباعة إذن استلام بضاعة حراري / A4                 */}
        {/* ------------------------------------------------------------- */}
        {printingTx && (
          <ModalShell
            title={`إذن استلام بضاعة #${printingTx.invoiceNumber || printingTx.id}`}
            onClose={() => setPrintingTx(null)}
            maxWidth="max-w-md"
          >
            <div className="space-y-4 text-xs">
              <div id="supplier-receipt-print" className="printable-area p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white space-y-3 font-mono">
                <div className="text-center pb-2 border-b border-dashed border-slate-300 dark:border-slate-700">
                  <h3 className="font-extrabold text-sm">{state.settings?.shopName || 'فلير وان - صالون الحلاقة'}</h3>
                  <p className="text-[11px] text-slate-500">إذن استلام بضاعة ومشتريات مخزن</p>
                  <p className="text-[11px] font-bold mt-1">المورد: {selectedSupplier.name}</p>
                  <p className="text-[10px] text-slate-400">{printingTx.date} • إذن #{printingTx.invoiceNumber || printingTx.id}</p>
                </div>

                <div className="space-y-2 py-1">
                  {printingTx.items.map((it, i) => (
                    <div key={i} className="flex justify-between items-center text-xs border-b border-dotted border-slate-200 dark:border-slate-800 pb-1">
                      <div>
                        <p className="font-bold">{it.itemName}</p>
                        <p className="text-[10px] text-slate-400">×{it.quantity} (تجاري: {it.costPrice} ج.م | بيع: {it.sellingPrice} ج.م)</p>
                      </div>
                      <span className="font-bold">{formatNumber(it.totalCost)} ج.م</span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-dashed border-slate-300 dark:border-slate-700 flex justify-between items-center font-bold text-sm">
                  <span>الإجمالي التجاري:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">{formatNumber(printingTx.totalAmount)} ج.م</span>
                </div>

                <div className="text-[10px] text-slate-500 pt-1 flex justify-between">
                  <span>طريقة السداد:</span>
                  <span>{printingTx.paymentStatus === 'credit' ? 'آجل على الحساب' : printingTx.paymentStatus === 'cash' ? 'نقدي مسدد' : 'خصم من دفعة مقدمة'}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => printReportElement('supplier-receipt-print', `إذن استلام بضاعة #${printingTx.invoiceNumber || printingTx.id}`, { pageSize: '80mm', rtl: true })}
                  className="flex-1 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                >
                  <Printer size={15} />
                  <span>طباعة الإذن</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingTx(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </ModalShell>
        )}

      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: SUPPLIERS DIRECTORY VIEW (دليل وقائمة الموردين)
  // -------------------------------------------------------------
  return (
    <div className="space-y-6 animate-fade-in pb-10">
      {/* الترويسة وأزرار التحكم */}
      <div className="flex justify-between items-center flex-wrap gap-4 bg-white dark:bg-slate-800/80 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm backdrop-blur-sm">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Truck size={20} />
            </span>
            <span>{t('suppliers')}</span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600">
              {filteredSuppliers.length} مورد
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
            اضغط على اسم أي مورد لعرض كشف حسابه الكامل، استلام بضائع المخزن، ومتابعة المديونيات
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search size={16} className="absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="pl-4 pr-4 rtl:pr-9 rtl:pl-4 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 w-56 outline-none focus:ring-2 focus:ring-primary-500 shadow-inner"
              placeholder="ابحث باسم المورد، الهاتف أو النشاط..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              if (filteredSuppliers.length === 0) {
                addToast('لا يوجد موردون لتصديرهم', 'info');
                return;
              }
              const headers = ['م', 'اسم المورد', 'جهة الاتصال', 'رقم الهاتف', 'التصنيف / النشاط', 'شروط الدفع', 'إجمالي التوريدات (ج.م)', 'مستحق للمورد (له)', 'دفعات مقدمة على المورد (عليه)', 'الحالة'];
              const rows = filteredSuppliers.map((s, idx) => {
                const sTxs = transactions.filter(tx => tx.supplierId === s.id);
                let sGoods = 0, sCredit = 0, sPaid = 0, sAdvGiven = 0, sAdvDed = 0;
                for (const tx of sTxs) {
                  if (tx.type === 'receive_goods') {
                    sGoods += tx.totalAmount;
                    if (tx.paymentStatus === 'credit') sCredit += tx.totalAmount;
                    if (tx.paymentStatus === 'advance_deduction') sAdvDed += tx.totalAmount;
                  } else if (tx.type === 'payment_to_supplier') {
                    sPaid += tx.totalAmount;
                  } else if (tx.type === 'advance_to_supplier') {
                    sAdvGiven += tx.totalAmount;
                  }
                }
                return [
                  idx + 1,
                  s.name,
                  s.contact || '—',
                  s.phone || '—',
                  s.category || '—',
                  s.paymentTerms || '—',
                  sGoods,
                  Math.max(0, sCredit - sPaid),
                  Math.max(0, sAdvGiven - sAdvDed),
                  s.isActive !== false ? 'نشط' : 'موقوف',
                ];
              });
              exportToCSV(`دليل_الموردين_${new Date().toISOString().slice(0, 10)}`, headers, rows);
              addToast('تم تصدير قائمة الموردين بصيغة Excel بنجاح', 'success');
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Download size={15} />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsEditingSupplier(false);
              setSupplierForm({ id: '', name: '', contact: '', email: '', phone: '', address: '', category: '', paymentTerms: 'دفع فوري', isActive: true });
              setShowSupplierModal(true);
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={16} />
            <span>{t('add_supplier')}</span>
          </button>
        </div>
      </div>

      {/* بطاقات المؤشرات العامة لجميع الموردين */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-800/90 p-4 border border-slate-200 dark:border-slate-700/80 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">
            <span>إجمالي الموردين والشركات</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold border border-blue-200 dark:border-blue-800/40">المسجلين</span>
          </div>
          <h4 className="text-2xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
            {globalDirectoryStats.total} <span className="text-xs font-bold text-slate-400">مورد ({globalDirectoryStats.active} نشط)</span>
          </h4>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-800/90 p-4 border border-slate-200 dark:border-slate-700/80 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">
            <span>إجمالي البضاعة المستلمة كلياً</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-200 dark:border-emerald-800/40">المخزن</span>
          </div>
          <h4 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
            {formatNumber(globalDirectoryStats.totalGoodsAll)} <span className="text-xs font-bold text-slate-400">ج.م</span>
          </h4>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-800/90 p-4 border border-slate-200 dark:border-slate-700/80 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">
            <span>إجمالي مستحقات الموردين (لهم)</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-bold border border-rose-200 dark:border-rose-800/40">آجل</span>
          </div>
          <h4 className="text-2xl font-bold text-rose-600 dark:text-rose-400 font-mono tracking-tight">
            {formatNumber(globalDirectoryStats.totalDebtToAll)} <span className="text-xs font-bold text-slate-400">ج.م</span>
          </h4>
        </div>
      </div>

      {/* قائمة الموردين في بطاقات تفاعلية أنيقة */}
      {filteredSuppliers.length === 0 ? (
        <div className="bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/80 p-8 shadow-xs">
          <EmptyState
            icon={Truck}
            title={search ? 'لا يوجد موردين يطابقون البحث' : 'لا يوجد موردين مسجلين حتى الآن'}
            description={search ? 'جرب البحث بكلمة أخرى أو مسح حقل البحث' : 'سجل شركات التوريد وبيانات التواصل لمتابعة المشتريات واستلام البضاعة بسهولة.'}
            actionLabel={search ? undefined : '+ إضافة أول مورد'}
            onAction={search ? undefined : () => {
              setIsEditingSupplier(false);
              setSupplierForm({ id: '', name: '', contact: '', email: '', phone: '', address: '', category: '', paymentTerms: 'دفع فوري', isActive: true });
              setShowSupplierModal(true);
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSuppliers.map(s => {
            const sTxs = transactions.filter(t => t.supplierId === s.id);
            const totalGoods = sTxs.filter(t => t.type === 'receive_goods').reduce((sum, t) => sum + t.totalAmount, 0);
            const creditTotal = sTxs.filter(t => t.type === 'receive_goods' && t.paymentStatus === 'credit').reduce((sum, t) => sum + t.totalAmount, 0);
            const paidTotal = sTxs.filter(t => t.type === 'payment_to_supplier').reduce((sum, t) => sum + t.totalAmount, 0);
            const debtTo = Math.max(0, creditTotal - paidTotal);

            return (
              <div 
                key={s.id} 
                className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-800/90 p-5 border border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all space-y-3.5 group"
              >
                {/* رأس البطاقة مع زر فتح كشف الحساب */}
                <div className="flex justify-between items-start">
                  <div 
                    onClick={() => setSelectedSupplier(s)}
                    className="flex items-center gap-3 cursor-pointer select-none"
                    title="اضغط لفتح كشف حساب المورد واستلام البضاعة"
                  >
                    <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <User size={20} />
                    </div>
                    <div>
                      <h3 className="font-black text-slate-900 dark:text-white text-sm group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors flex items-center gap-1.5">
                        <span>{s.name}</span>
                        <ChevronRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                      </h3>
                      {s.category ? (
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          {s.category}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${s.isActive === false ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/40' : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40'}`}>
                    {s.isActive === false ? 'غير نشط' : 'نشط'}
                  </span>
                </div>

                {/* مؤشرات سريعة للبضاعة والمديونية */}
                <div 
                  onClick={() => setSelectedSupplier(s)}
                  className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60 text-xs cursor-pointer"
                >
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">بضاعة مستلمة:</span>
                    <strong className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                      {formatNumber(totalGoods)} ج.م
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">مديونية (له فلوس):</span>
                    <strong className={`font-mono font-bold ${debtTo > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'}`}>
                      {formatNumber(debtTo)} ج.م
                    </strong>
                  </div>
                </div>

                {/* تفاصيل الهاتف والعنوان */}
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-0.5">
                  {s.contact && <p className="text-slate-500 dark:text-slate-400">المسؤول: {s.contact}</p>}
                  {s.phone && (
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-200" dir="ltr">{s.phone}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleWhatsApp(s)}
                          className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 dark:text-emerald-300 font-bold text-[10px] border border-emerald-300/40 transition-all cursor-pointer"
                        >
                          واتساب
                        </button>
                        <a
                          href={`tel:${s.phone}`}
                          className="px-2 py-0.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold text-[10px] border border-blue-300/40 transition-all"
                        >
                          اتصال
                        </a>
                      </div>
                    </div>
                  )}
                  {s.address && <p className="truncate text-slate-400 text-[11px]">{s.address}</p>}
                </div>

                {/* أزرار الإجراءات على البطاقة */}
                <div className="flex gap-2 pt-1 border-t border-slate-100 dark:border-slate-700/60">
                  <button
                    type="button"
                    onClick={() => setSelectedSupplier(s)}
                    className="flex-2 py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                  >
                    <Truck size={13} />
                    <span>كشف الحساب واستلام بضاعة</span>
                  </button>
                  <Button variant="secondary" className="flex-1 justify-center text-xs py-1.5" onClick={() => { setSupplierForm(s); setIsEditingSupplier(true); setShowSupplierModal(true); }}>
                    <Settings size={13} /> {t('edit')}
                  </Button>
                  <Button variant="danger" className="px-2.5 justify-center text-xs py-1.5" onClick={() => setSupplierToDelete(s)}>
                    <Trash2 size={13} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* نافذة إضافة أو تعديل مورد — تصميم مدمج ومنظّم */}
      {showSupplierModal && (
        <ModalShell
          title={isEditingSupplier ? t('edit_supplier') : t('add_supplier')}
          onClose={() => setShowSupplierModal(false)}
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleSupplierSubmit} className="space-y-4">
            {/* القسم 1: البيانات الأساسية */}
            <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/70 space-y-3">
              <div className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>{language === 'ar' ? 'البيانات الأساسية للمورد' : 'Basic Supplier Info'}</span>
              </div>
              <Input
                label={`${t('supplier_name')} *`}
                placeholder={language === 'ar' ? 'مثال: شركة النور لمستحضرات العناية' : 'e.g. Al-Noor Supplies'}
                value={supplierForm.name}
                onChange={(e: any) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label={t('contact')}
                  placeholder={language === 'ar' ? 'اسم المسؤول أو المندوب' : 'Contact person'}
                  value={supplierForm.contact}
                  onChange={(e: any) => setSupplierForm({ ...supplierForm, contact: e.target.value })}
                />
                <Input
                  label={t('phone')}
                  placeholder="01xxxxxxxxx"
                  dir="ltr"
                  value={supplierForm.phone || ''}
                  onChange={(e: any) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                />
              </div>
            </div>

            {/* القسم 2: التصنيف ومعلومات التواصل */}
            <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/70 space-y-3">
              <div className="text-[11px] font-extrabold text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                <span>{language === 'ar' ? 'التصنيف ومعلومات التواصل' : 'Category & Contact Details'}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label={t('category')}
                  placeholder={language === 'ar' ? 'مثال: مستحضرات، أدوات حلاقة، زيوت' : 'e.g. Cosmetics, Tools'}
                  value={supplierForm.category || ''}
                  onChange={(e: any) => setSupplierForm({ ...supplierForm, category: e.target.value })}
                />
                <Input
                  label={t('email')}
                  placeholder="supplier@company.com"
                  dir="ltr"
                  value={supplierForm.email || ''}
                  onChange={(e: any) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                />
              </div>
              <Input
                label={t('address')}
                placeholder={language === 'ar' ? 'العنوان بالتفصيل أو المنطقة' : 'Full address or area'}
                value={supplierForm.address || ''}
                onChange={(e: any) => setSupplierForm({ ...supplierForm, address: e.target.value })}
              />
            </div>

            {/* القسم 3: شروط الدفع وحالة التفعيل */}
            <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">{t('payment_terms')}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {['دفع فوري', 'آجل 7 أيام', 'آجل 15 يوم', 'آجل 30 يوم'].map((term) => {
                    const active = (supplierForm.paymentTerms || '').trim() === term;
                    return (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setSupplierForm({ ...supplierForm, paymentTerms: term })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-emerald-500'
                        }`}
                      >
                        {term}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Input
                placeholder={language === 'ar' ? 'أو اكتب شرط دفع مخصص...' : 'Or enter custom payment terms...'}
                value={supplierForm.paymentTerms || ''}
                onChange={(e: any) => setSupplierForm({ ...supplierForm, paymentTerms: e.target.value })}
              />

              {/* مفتاح حالة التفعيل */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700/70">
                <div>
                  <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    {language === 'ar' ? 'حالة المورد' : 'Supplier Status'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {supplierForm.isActive !== false
                      ? (language === 'ar' ? 'مورد نشط ومتاح في أوامر الشراء' : 'Active and available for purchase orders')
                      : (language === 'ar' ? 'مورد متوقف مؤقتاً' : 'Temporarily inactive')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSupplierForm({ ...supplierForm, isActive: supplierForm.isActive === false })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                    supplierForm.isActive !== false ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                  aria-label={t('active')}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      supplierForm.isActive !== false ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <Button type="submit" variant="success" className="flex-1 justify-center py-2.5 font-extrabold">
                {isEditingSupplier ? (language === 'ar' ? 'حفظ التعديلات' : 'Save Changes') : (language === 'ar' ? 'حفظ وإضافة المورد' : 'Save Supplier')}
              </Button>
              <Button type="button" variant="secondary" className="flex-1 justify-center py-2.5 font-bold" onClick={() => setShowSupplierModal(false)}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* نافذة تأكيد حذف مورد */}
      <ConfirmModal
        isOpen={!!supplierToDelete}
        title={language === 'ar' ? 'تأكيد حذف المورد' : 'Confirm Delete Supplier'}
        message={supplierToDelete ? (language === 'ar' ? `هل أنت متأكد من حذف المورد «${supplierToDelete.name}»؟` : `Are you sure you want to delete supplier "${supplierToDelete.name}"?`) : ''}
        confirmText={language === 'ar' ? 'نعم، احذف المورد' : 'Delete Supplier'}
        cancelText={t('cancel')}
        variant="danger"
        onConfirm={() => {
          if (supplierToDelete) {
            deleteSupplier(supplierToDelete.id);
            setSupplierToDelete(null);
            addToast(language === 'ar' ? 'تم حذف المورد بنجاح' : 'Supplier deleted', 'info');
          }
        }}
        onCancel={() => setSupplierToDelete(null)}
      />
    </div>
  );
};
