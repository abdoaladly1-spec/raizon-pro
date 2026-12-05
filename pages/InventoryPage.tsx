const getItemBranchStock = (item: Item, locId?: string): number => {
    if (!item) return 0;
    if (locId && item.locationQuantities && typeof item.locationQuantities[locId] === 'number') {
        return item.locationQuantities[locId];
    }
    return item.quantity;
};
import { generateCode128Svg } from '../lib/barcode';
/* تم فصل هذا الملف من App.tsx (نظام ProCashier) */
import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { 
    Package, Plus, Trash2, Printer, FileText, 
    AlertCircle, Flask, Search, X, 
    Scissors, Tag, MapPin, Users, Activity, Check, Edit,
    Settings, History, BarChart2, TrendingUp, Layers, CheckCircle2, ChevronRight, Copy, Info, Clock, AlertTriangle
} from '../components/Icons';
import { Item } from '../types';
import { Card, Button, EmptyState } from '../components/ui';
import { LocationsPage } from './LocationsPage';
import { SuppliersPage } from './SuppliersPage';
import { InventoryHistoryPage } from './InventoryHistoryPage';
import { exportToCSV } from '../lib/exportUtils';

export const Inventory = () => {
    const { state, t, addItem, updateItem, deleteItem, addInventoryHistory, addToast, language, formatNumber } = useApp();
    const [subTab, setSubTab] = useState<'items' | 'locations' | 'suppliers' | 'history'>('items');
    const [categoryId, setCategoryId] = useState('');
    const [typeFilter, setTypeFilter] = useState<'all' | 'product' | 'service' | 'low_stock' | 'expiring_soon' | 'expired'>('all');
    const [searchQuery, setSearchQuery] = useState('');

    // View Mode (Default is 'table' as requested by user)
    const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

    // Comprehensive Item Settings Modal State (Window with all appropriate item settings)
    const [selectedItemSettings, setSelectedItemSettings] = useState<Item | null>(null);
    const [settingsTab, setSettingsTab] = useState<'general' | 'stock' | 'tools' | 'history'>('general');
    const [settingsForm, setSettingsForm] = useState<Item | null>(null);
    const [quickWasteQty, setQuickWasteQty] = useState(1);
    const [quickWasteReason, setQuickWasteReason] = useState('internal_use');
    const [quickWasteNotes, setQuickWasteNotes] = useState('');
    const [quickBarcodeCopies, setQuickBarcodeCopies] = useState(1);

    // Add / Edit Modal State
    const [isItemModalOpen, setIsItemModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<Item | null>(null);
    const [itemForm, setItemForm] = useState<Item>({
        id: '',
        nameAr: '',
        nameEn: '',
        categoryId: '',
        price: 0,
        cost: 0,
        barcode: '',
        trackStock: true,
        quantity: 0,
        alertThreshold: 5,
        variants: [],
        modifiers: [],
        type: 'product'
    });

    // Delete Confirmation Modal State
    const [itemToDelete, setItemToDelete] = useState<Item | null>(null);
    const [showAdvancedItemFields, setShowAdvancedItemFields] = useState(false);

    // Waste / Internal Use Modal State
    const [wasteModalOpen, setWasteModalOpen] = useState(false);
    const [wasteItemId, setWasteItemId] = useState('');
    const [wasteQty, setWasteQty] = useState(1);
    const [wasteReason, setWasteReason] = useState('internal_use');
    const [wasteNotes, setWasteNotes] = useState('');

    // Barcode Print Modal State
    const [barcodeModalItem, setBarcodeModalItem] = useState<Item | null>(null);
    const [barcodeLabelCount, setBarcodeLabelCount] = useState(1);

    // Summary calculations (معزولة بدقة على مستوى مخزون الفرع الحالي)
    const curBranchId = String(state.settings.currentLocationId || state.locations?.[0]?.id || '1');
    const stats = useMemo(() => {
        const products = state.items.filter(i => i.type === 'product');
        const services = state.items.filter(i => i.type === 'service');
        const lowStock = products.filter(p => p.trackStock && getItemBranchStock(p, curBranchId) <= p.alertThreshold);
        const totalUnits = products.reduce((acc, p) => acc + (p.trackStock ? Math.max(0, getItemBranchStock(p, curBranchId)) : 0), 0);
        const totalValue = products.reduce((acc, p) => acc + ((p.cost || p.price) * (p.trackStock ? Math.max(0, getItemBranchStock(p, curBranchId)) : 0)), 0);

        const todayMs = new Date().setHours(0, 0, 0, 0);
        const dayMs = 24 * 60 * 60 * 1000;
        const productsWithExpiry = products.filter(p => p.trackStock && p.expiryDate);
        const expired = productsWithExpiry.filter(p => new Date(p.expiryDate!).getTime() < todayMs);
        const expiringSoon60 = productsWithExpiry.filter(p => {
            const diff = new Date(p.expiryDate!).getTime() - todayMs;
            return diff >= 0 && diff <= 60 * dayMs;
        });

        return {
            total: state.items.length,
            productsCount: products.length,
            servicesCount: services.length,
            lowStockCount: lowStock.length,
            totalUnits,
            totalValue,
            expiredCount: expired.length,
            expiringSoonCount: expiringSoon60.length
        };
    }, [state.items, curBranchId]);

    // Filter items
    const filtered = useMemo(() => {
        return state.items.filter(i => {
            // Category filter
            if (categoryId && i.categoryId !== categoryId) return false;

            // Type / Low Stock / Expiry filter
            if (typeFilter === 'product' && i.type !== 'product') return false;
            if (typeFilter === 'service' && i.type !== 'service') return false;
            if (typeFilter === 'low_stock' && (!i.trackStock || i.quantity > i.alertThreshold)) return false;
            if (typeFilter === 'expiring_soon') {
                if (!i.trackStock || !i.expiryDate) return false;
                const diff = new Date(i.expiryDate).getTime() - new Date().setHours(0, 0, 0, 0);
                if (diff < 0 || diff > 60 * 24 * 60 * 60 * 1000) return false;
            }
            if (typeFilter === 'expired') {
                if (!i.trackStock || !i.expiryDate) return false;
                const diff = new Date(i.expiryDate).getTime() - new Date().setHours(0, 0, 0, 0);
                if (diff >= 0) return false;
            }

            // Search query
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const matchName = (i.nameAr && i.nameAr.toLowerCase().includes(q)) || 
                                  (i.nameEn && i.nameEn.toLowerCase().includes(q)) ||
                                  (i.barcode && i.barcode.toLowerCase().includes(q)) ||
                                  (i.sku && i.sku.toLowerCase().includes(q));
                if (!matchName) return false;
            }
            return true;
        });
    }, [state.items, categoryId, typeFilter, searchQuery]);

    const [currentPage, setCurrentPage] = useState(1);
    const PAGE_SIZE = 50;

    useEffect(() => {
        setCurrentPage(1);
    }, [categoryId, typeFilter, searchQuery]);

    const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
    const paginatedItems = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filtered.slice(start, start + PAGE_SIZE);
    }, [filtered, currentPage, PAGE_SIZE]);

    // Open Add Modal
    const handleOpenAddModal = (defaultType: 'product' | 'service' = 'product') => {
        setEditingItem(null);
        setItemForm({
            id: '',
            nameAr: '',
            nameEn: '',
            categoryId: categoryId || (state.categories[0]?.id || ''),
            price: 0,
            cost: 0,
            barcode: '',
            trackStock: defaultType === 'product',
            quantity: defaultType === 'product' ? 10 : 0,
            alertThreshold: defaultType === 'product' ? 5 : 0,
            variants: [],
            modifiers: [],
            type: defaultType
        });
        setIsItemModalOpen(true);
    };

    // Open Comprehensive Item Settings & Details Window
    const handleOpenItemSettings = (item: Item, initialTab: 'general' | 'stock' | 'tools' | 'history' = 'general') => {
        const curLocId = state.settings.currentLocationId || '1';
        setSelectedItemSettings(item);
        setSettingsTab(initialTab);
        setSettingsForm({
            ...item,
            cost: item.cost || 0,
            barcode: item.barcode || '',
            quantity: getItemBranchStock(item, curLocId),
            alertThreshold: item.alertThreshold || 5,
            locationQuantities: item.locationQuantities ? { ...item.locationQuantities } : {}
        });
        setQuickWasteQty(1);
        setQuickWasteReason('internal_use');
        setQuickWasteNotes('');
        setQuickBarcodeCopies(1);
    };

    // Save All Item Settings from Comprehensive Window
    const handleSaveItemSettings = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!settingsForm || !selectedItemSettings) return;

        if (!settingsForm.nameAr.trim()) {
            addToast(language === 'ar' ? 'يرجى إدخال اسم الصنف بالعربية' : 'Please enter item name', 'error');
            return;
        }
        if (settingsForm.price < 0) {
            addToast(language === 'ar' ? 'سعر البيع لا يمكن أن يكون سالباً' : 'Price cannot be negative', 'error');
            return;
        }

        const isProduct = settingsForm.type === 'product';
        const curLocId = state.settings.currentLocationId || '1';
        const updatedLocQuantities = { ...(settingsForm.locationQuantities || {}) };
        if (isProduct && settingsForm.trackStock) {
            updatedLocQuantities[curLocId] = Math.max(0, Number(settingsForm.quantity) || 0);
        }

        const finalItem: Item = {
            ...settingsForm,
            nameAr: settingsForm.nameAr.trim(),
            nameEn: (settingsForm.nameEn || settingsForm.nameAr).trim(),
            price: Math.max(0, Number(settingsForm.price) || 0),
            cost: Math.max(0, Number(settingsForm.cost) || 0),
            trackStock: isProduct ? Boolean(settingsForm.trackStock) : false,
            quantity: isProduct ? Math.max(0, Number(settingsForm.quantity) || 0) : 0,
            alertThreshold: isProduct ? Math.max(0, Number(settingsForm.alertThreshold) || 0) : 0,
            barcode: (settingsForm.barcode || '').trim(),
            locationQuantities: updatedLocQuantities,
            variants: settingsForm.variants || [],
            modifiers: settingsForm.modifiers || [],
        };

        updateItem(finalItem);

        const oldQty = getItemBranchStock(selectedItemSettings, curLocId);
        if (isProduct && oldQty !== finalItem.quantity) {
            const diff = finalItem.quantity - oldQty;
            addInventoryHistory({
                itemId: finalItem.id,
                type: 'adjustment',
                quantityChange: diff,
                reason: language === 'ar' ? 'تعديل كمية المخزون عبر نافذة الإعدادات' : 'Stock adjusted via item settings window',
                locationId: curLocId,
                unitPrice: finalItem.cost || finalItem.price,
                totalValue: (finalItem.cost || finalItem.price) * Math.abs(diff)
            });
        }

        addToast(language === 'ar' ? `تم حفظ كافة إعدادات "${finalItem.nameAr}" بنجاح` : `Saved settings for "${finalItem.nameAr}"`, 'success');
        setSelectedItemSettings(null);
        setSettingsForm(null);
    };

    // Quick Waste Record inside Item Settings Modal
    const handleModalQuickWaste = () => {
        if (!settingsForm) return;
        if (quickWasteQty <= 0) {
            addToast(language === 'ar' ? 'يرجى إدخال كمية صحيحة أكبر من صفر' : 'Invalid quantity', 'error');
            return;
        }
        const curQty = settingsForm.quantity;
        if (curQty < quickWasteQty) {
            addToast(language === 'ar' ? 'الكمية المطلوب خصمها أكبر من الرصيد المتوفر' : 'Quantity exceeds current stock', 'warning');
        }

        const reasonLabels: Record<string, string> = {
            internal_use: 'استهلاك صالون داخلي',
            damaged: 'منتج تالف / مكسور',
            expired: 'منتهي الصلاحية',
            sample: 'عينة تجريبية للعميل',
            other: 'أخرى'
        };
        const fullReason = `${reasonLabels[quickWasteReason] || quickWasteReason}${quickWasteNotes.trim() ? ` - ${quickWasteNotes.trim()}` : ''}`;
        const newQty = Math.max(0, curQty - quickWasteQty);
        const curLocId = state.settings.currentLocationId || '1';
        const updatedLocQuantities = { ...(settingsForm.locationQuantities || {}) };
        updatedLocQuantities[curLocId] = newQty;

        const updatedItem: Item = {
            ...settingsForm,
            quantity: newQty,
            locationQuantities: updatedLocQuantities
        };

        updateItem(updatedItem);
        setSettingsForm(updatedItem);

        addInventoryHistory({
            itemId: settingsForm.id,
            type: 'adjustment',
            quantityChange: -quickWasteQty,
            reason: fullReason,
            locationId: curLocId,
            unitPrice: settingsForm.cost || settingsForm.price || 0,
            totalValue: (settingsForm.cost || settingsForm.price || 0) * quickWasteQty
        });

        addToast(language === 'ar' ? `تم خصم ${quickWasteQty} وتوثيق الهالك بنجاح` : 'Waste recorded successfully', 'success');
        setQuickWasteNotes('');
        setQuickWasteQty(1);
    };

    // Open Edit Modal (opens comprehensive Item Settings Window)
    const handleOpenEditModal = (item: Item) => {
        handleOpenItemSettings(item, 'general');
    };

    // Save Item (Add or Update)
    const handleSaveItem = (e: React.FormEvent) => {
        e.preventDefault();
        if (!itemForm.nameAr.trim()) {
            addToast(language === 'ar' ? 'يرجى إدخال اسم الصنف بالعربية' : 'Please enter item name', 'error');
            return;
        }
        if (itemForm.price < 0) {
            addToast(language === 'ar' ? 'سعر البيع لا يمكن أن يكون سالباً' : 'Price cannot be negative', 'error');
            return;
        }

        const isProduct = itemForm.type === 'product';
        const finalItem: Item = {
            ...itemForm,
            nameAr: itemForm.nameAr.trim(),
            nameEn: (itemForm.nameEn || itemForm.nameAr).trim(),
            price: Math.max(0, Number(itemForm.price) || 0),
            cost: Math.max(0, Number(itemForm.cost) || 0),
            trackStock: isProduct ? Boolean(itemForm.trackStock) : false,
            quantity: isProduct ? Math.max(0, Number(itemForm.quantity) || 0) : 0,
            alertThreshold: isProduct ? Math.max(0, Number(itemForm.alertThreshold) || 0) : 0,
            barcode: (itemForm.barcode || '').trim(),
            variants: itemForm.variants || [],
            modifiers: itemForm.modifiers || [],
        };

        if (editingItem) {
            updateItem(finalItem);
            // Record audit if stock quantity changed on a product
            if (editingItem.type === 'product' && editingItem.quantity !== finalItem.quantity) {
                const diff = finalItem.quantity - editingItem.quantity;
                addInventoryHistory({
                    itemId: finalItem.id,
                    type: 'adjustment',
                    quantityChange: diff,
                    reason: language === 'ar' ? 'تعديل يدوي لكمية المخزون' : 'Manual stock adjustment',
                    locationId: state.settings.currentLocationId || 'default',
                    unitPrice: finalItem.cost || finalItem.price,
                    totalValue: (finalItem.cost || finalItem.price) * Math.abs(diff)
                });
            }
            addToast(language === 'ar' ? `تم تحديث الصنف "${finalItem.nameAr}" بنجاح` : `Updated "${finalItem.nameAr}" successfully`, 'success');
        } else {
            const newItemId = crypto.randomUUID();
            const createdItem: Item = { ...finalItem, id: newItemId };
            addItem(createdItem);
            if (createdItem.type === 'product' && createdItem.quantity > 0) {
                addInventoryHistory({
                    itemId: newItemId,
                    type: 'adjustment',
                    quantityChange: createdItem.quantity,
                    reason: language === 'ar' ? 'رصيد افتتاحي لصنف جديد' : 'Initial stock for new item',
                    locationId: state.settings.currentLocationId || 'default',
                    unitPrice: createdItem.cost || createdItem.price,
                    totalValue: (createdItem.cost || createdItem.price) * createdItem.quantity
                });
            }
            addToast(language === 'ar' ? `تمت إضافة "${finalItem.nameAr}" إلى المخزون` : `Added "${finalItem.nameAr}" to inventory`, 'success');
        }

        setIsItemModalOpen(false);
    };

    // Confirm Delete Item
    const confirmDeleteItem = () => {
        if (!itemToDelete) return;
        const name = itemToDelete.nameAr || itemToDelete.nameEn;
        deleteItem(itemToDelete.id);
        addToast(language === 'ar' ? `تم حذف "${name}" بنجاح من المخزون والفواتير` : `Deleted "${name}" from inventory`, 'success');
        setItemToDelete(null);
    };

    // Quick inline quantity update for products
    const handleQuickQuantityDelta = (item: Item, delta: number) => {
        if (item.type !== 'product' || !item.trackStock) return;
        const curBranchId = state.settings.currentLocationId || '1';
        const currentLocQty = getItemBranchStock(item, curBranchId);
        const newLocQty = Math.max(0, currentLocQty + delta);
        const newQty = Math.max(0, item.quantity + delta);
        updateItem({ 
            ...item, 
            quantity: newQty,
            locationQuantities: {
                ...(item.locationQuantities || {}),
                [curBranchId]: newLocQty
            }
        });
        addInventoryHistory({
            itemId: item.id,
            type: 'adjustment',
            quantityChange: delta,
            reason: language === 'ar' ? (delta > 0 ? 'زيادة سريعة (+1)' : 'نقصان سريع (-1)') : 'Quick stock tweak',
            locationId: curBranchId,
            unitPrice: item.cost || item.price,
            totalValue: (item.cost || item.price) * Math.abs(delta)
        });
    };

    // Generate random barcode
    const handleGenerateBarcode = () => {
        const randomCode = '20' + Math.floor(1000000000 + Math.random() * 9000000000);
        setItemForm(prev => ({ ...prev, barcode: randomCode }));
    };

    // Handle recording internal consumption or waste
    const handleRecordWaste = (e: React.FormEvent) => {
        e.preventDefault();
        const targetItem = state.items.find(i => i.id === wasteItemId);
        if (!targetItem) {
            addToast(t('item_not_found') || 'الصنف غير موجود', 'error');
            return;
        }
        if (wasteQty <= 0) {
            addToast('الكمية يجب أن تكون أكبر من صفر', 'error');
            return;
        }
        const currentBranchQty = getItemBranchStock(targetItem, curBranchId);
        if (targetItem.trackStock && currentBranchQty < wasteQty) {
            addToast(`الكمية المتاحة في مخزن هذا الفرع (${currentBranchQty}) غير كافية`, 'error');
            return;
        }

        const reasonLabels: Record<string, string> = {
            internal_use: 'استهلاك صالون داخلي',
            damaged: 'منتج تالف / مكسور',
            expired: 'منتهي الصلاحية',
            sample: 'عينة تجريبية للعميل',
            other: 'أخرى'
        };
        const fullReason = `${reasonLabels[wasteReason] || wasteReason}${wasteNotes.trim() ? ` - ${wasteNotes.trim()}` : ''}`;

        // Deduct from current branch stock cleanly
        const nextBranchQty = Math.max(0, currentBranchQty - wasteQty);
        const nextLocQuantities = {
            ...(targetItem.locationQuantities || {}),
            [curBranchId]: nextBranchQty
        };
        updateItem({
            ...targetItem,
            quantity: curBranchId === String(state.locations?.[0]?.id || '1') ? nextBranchQty : Math.max(0, targetItem.quantity - wasteQty),
            locationQuantities: nextLocQuantities
        });

        // Record in inventory audit history
        addInventoryHistory({
            itemId: targetItem.id,
            type: 'adjustment',
            quantityChange: -wasteQty,
            reason: fullReason,
            locationId: curBranchId,
            unitPrice: targetItem.cost || targetItem.price || 0,
            totalValue: (targetItem.cost || targetItem.price || 0) * wasteQty
        });

        addToast(language === 'ar' ? 'تم تسجيل الاستهلاك/الهالك وتحديث المخزون' : 'Waste recorded successfully', 'success');
        setWasteModalOpen(false);
        setWasteItemId('');
        setWasteQty(1);
        setWasteNotes('');
    };

    // Export Inventory to CSV (منظم بدون تكرار)
    const handleExportCSV = () => {
        const headers = ['م', 'الباركود', 'اسم الصنف', 'النوع', 'سعر البيع', 'التكلفة', 'الكمية الحالية', 'حد التنبيه', 'إجمالي القيمة'];
        const rows = filtered.map((item, idx) => {
            const bQty = getItemBranchStock(item, curBranchId);
            return [
                idx + 1,
                item.barcode || '-',
                item.nameAr || item.nameEn || '',
                item.type === 'service' ? 'خدمة' : 'منتج',
                item.price,
                item.cost || 0,
                item.trackStock ? bQty : '-',
                item.trackStock ? item.alertThreshold : '-',
                item.trackStock ? (bQty * item.price) : 0,
            ];
        });
        exportToCSV(`المخزون_${new Date().toISOString().split('T')[0]}`, headers, rows);
        addToast(language === 'ar' ? 'تم تصدير المخزون بنجاح' : 'Exported inventory successfully', 'success');
    };

    // Export Inventory to PDF (جدول منسق بنفس خط طباعة الفواتير)
    const handleExportPDF = () => {
        const printWindow = window.open('', '', 'width=960,height=700');
        if (!printWindow) {
            addToast(language === 'ar' ? 'يرجى السماح بالنوافذ المنبثقة للطباعة' : 'Please allow popups to print', 'error');
            return;
        }
        const activeBranchName = state.locations.find(l => String(l.id) === String(curBranchId))?.name || state.settings.storeName || 'Flare One';
        const esc = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        let totalValueSum = 0;
        const rowsHtml = filtered.map((item, idx) => {
            const bQty = getItemBranchStock(item, curBranchId);
            const rowVal = item.trackStock ? (bQty * Number(item.price || 0)) : 0;
            totalValueSum += rowVal;
            return `
                <tr>
                    <td class="num">${idx + 1}</td>
                    <td class="num">${esc(item.barcode || '—')}</td>
                    <td>${esc(item.nameAr || item.nameEn || '—')}</td>
                    <td>${item.type === 'service' ? 'خدمة' : 'منتج'}</td>
                    <td class="num">${Number(item.price || 0).toLocaleString('en-US')}</td>
                    <td class="num">${Number(item.cost || 0).toLocaleString('en-US')}</td>
                    <td class="num">${item.trackStock ? bQty : '—'}</td>
                    <td class="num">${item.trackStock ? item.alertThreshold : '—'}</td>
                    <td class="num bold">${rowVal.toLocaleString('en-US')}</td>
                </tr>
            `;
        }).join('');

        const html = `
            <!doctype html>
            <html dir="${language === 'ar' ? 'rtl' : 'ltr'}">
            <head>
                <meta charset="utf-8" />
                <title>${language === 'ar' ? 'تقرير المخزون' : 'Inventory Report'}</title>
                <style>
                    @page { size: A4; margin: 7mm; }
                    * { box-sizing: border-box; }
                    body { font-family: 'Tahoma', 'Cairo', Arial, sans-serif; font-weight: 700; padding: 8px; margin: 0; color: #000000; background: #ffffff; font-size: 13px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .header { border-bottom: 2.5px solid #000000; padding-bottom: 10px; margin-bottom: 12px; }
                    .header h2 { margin: 0; font-size: 20px; font-weight: 800; color: #000000; }
                    .meta { font-size: 12px; color: #1e293b; margin-top: 4px; font-weight: 700; }
                    table { width: 100%; border-collapse: collapse; border: 1.5px solid #000000; }
                    th, td { border: 1px solid #334155; padding: 8px 9px; text-align: ${language === 'ar' ? 'right' : 'left'}; color: #000000; font-weight: 700; }
                    th { background-color: #e2e8f0; font-size: 13px; font-weight: 800; border-bottom: 2px solid #000000; }
                    tbody tr:nth-child(even) { background-color: #f8fafc; }
                    tfoot td { background-color: #ecfdf5; font-size: 14px; font-weight: 800; border-top: 2px solid #000000; }
                    .num { font-family: 'Tahoma', Arial, sans-serif; white-space: nowrap; }
                    .bold { font-weight: 800; }
                </style>
            </head>
            <body>
                <div class="header">
                    <h2>${language === 'ar' ? 'تقرير جرد المخزون والأصناف' : 'Inventory Report'} — ${esc(activeBranchName)}</h2>
                    <div class="meta">${language === 'ar' ? 'تاريخ التصدير:' : 'Exported:'} ${new Date().toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US')} — ${new Date().toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} • ${language === 'ar' ? 'عدد الأصناف:' : 'Items:'} ${filtered.length}</div>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>م</th>
                            <th>الباركود</th>
                            <th>اسم الصنف</th>
                            <th>النوع</th>
                            <th>سعر البيع</th>
                            <th>التكلفة</th>
                            <th>الكمية</th>
                            <th>حد التنبيه</th>
                            <th>إجمالي القيمة</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml || '<tr><td colspan="9" style="text-align:center;padding:16px;">لا توجد أصناف</td></tr>'}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td colspan="8">${language === 'ar' ? 'إجمالي قيمة المخزون' : 'Total Inventory Value'}</td>
                            <td class="num">${totalValueSum.toLocaleString('en-US')} ${esc(t('currency'))}</td>
                        </tr>
                    </tfoot>
                </table>
            </body>
            </html>
        `;
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.onload = () => {
            try { printWindow.focus(); printWindow.print(); } catch { /* ignore */ }
            setTimeout(() => { try { printWindow.close(); } catch { /* ignore */ } }, 500);
        };
    };

    // Print Barcode Label Sheet
    const handlePrintBarcode = (item: Item) => {
        const printWindow = window.open('', '', 'width=450,height=500');
        if (!printWindow) return;

        const shopName = state.settings.shopName || 'ProCashier';
        const itemName = language === 'ar' ? item.nameAr : item.nameEn;
        const code = item.barcode || String(item.id || '').slice(0, 8);
        const price = `${item.price} ${language === 'ar' ? 'ج.م' : 'EGP'}`;

        let labelsHtml = '';
        for (let i = 0; i < barcodeLabelCount; i++) {
            labelsHtml += `
                <div class="label-card">
                    <div class="shop-name">${shopName}</div>
                    <div class="item-name">${itemName}</div>
                    <div class="barcode-bars">
                        ${generateCode128Svg(code, { height: 42, moduleWidth: 1.6, showText: true, fontSize: 9 })}
                    </div>
                    <div class="item-price">${price}</div>
                </div>
            `;
        }

        const html = `
            <!DOCTYPE html>
            <html dir="${language === 'ar' ? 'rtl' : 'ltr'}">
            <head>
                <meta charset="utf-8">
                <title>Barcode - ${itemName}</title>
                <style>
                    @page {
                        size: 50mm 25mm;
                        margin: 0;
                    }
                    body {
                        margin: 0;
                        padding: 0;
                        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                        background: #fff;
                    }
                    .label-card {
                        width: 48mm;
                        height: 24mm;
                        margin: 0 auto;
                        padding: 1.5mm;
                        box-sizing: border-box;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        align-items: center;
                        text-align: center;
                        page-break-after: always;
                    }
                    .shop-name {
                        font-size: 8px;
                        font-weight: 600;
                        color: #475569;
                        text-transform: uppercase;
                        white-space: nowrap;
                        overflow: hidden;
                    }
                    .item-name {
                        font-size: 10px;
                        font-weight: 700;
                        color: #0f172a;
                        line-height: 1.1;
                        max-height: 22px;
                        overflow: hidden;
                    }
                    .barcode-bars {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        margin: 1px 0;
                    }
                    .item-price {
                        font-size: 11px;
                        font-weight: 800;
                        color: #000;
                    }
                </style>
            </head>
            <body>
                ${labelsHtml}
            </body>
            </html>
        `;

        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.onload = () => {
            try { printWindow.focus(); printWindow.print(); } catch { /* ignore */ }
            setTimeout(() => { try { printWindow.close(); } catch { /* ignore */ } }, 500);
        };
        setBarcodeModalItem(null);
    };

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header & Clean Underline Sub-Tabs */}
            <div className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                            <Package className="text-primary-600 dark:text-primary-400" size={22} />
                            <span>{t('inventory')}</span>
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {language === 'ar' ? 'إدارة المنتجات والخدمات، الكميات، والأسعار' : 'Manage products, services, stock quantities and pricing'}
                        </p>
                    </div>

                    {subTab === 'items' && (
                        <div className="flex items-center gap-2 flex-wrap">
                            <Button 
                                variant="primary" 
                                onClick={() => handleOpenAddModal('product')}
                                className="flex items-center gap-1.5 text-xs py-2 px-3.5 shadow-xs whitespace-nowrap font-bold"
                            >
                                <Plus size={15} />
                                <span>{language === 'ar' ? 'إضافة منتج' : 'New Product'}</span>
                            </Button>
                            <Button 
                                variant="secondary" 
                                onClick={() => handleOpenAddModal('service')}
                                className="flex items-center gap-1.5 text-xs py-2 px-3.5 shadow-xs whitespace-nowrap font-bold border-primary-200 dark:border-primary-800 text-primary-700 dark:text-primary-300 hover:bg-primary-50 dark:hover:bg-primary-950/40"
                            >
                                <Scissors size={14} className="text-primary-500" />
                                <span>{language === 'ar' ? 'إضافة خدمة صالون' : 'New Service'}</span>
                            </Button>
                            <Button 
                                variant="secondary" 
                                onClick={() => setWasteModalOpen(true)}
                                className="flex items-center gap-1.5 text-xs py-2 px-3 whitespace-nowrap font-semibold"
                            >
                                <Flask size={14} className="text-rose-500" />
                                <span>{language === 'ar' ? 'تسجيل هالك' : 'Record Waste'}</span>
                            </Button>
                            <Button 
                                variant="secondary" 
                                onClick={handleExportCSV}
                                className="flex items-center gap-1.5 text-xs py-2 px-3 whitespace-nowrap font-semibold"
                            >
                                <FileText size={14} />
                                <span>{language === 'ar' ? 'تصدير Excel' : 'Export Excel'}</span>
                            </Button>
                            <Button 
                                variant="secondary" 
                                onClick={handleExportPDF}
                                className="flex items-center gap-1.5 text-xs py-2 px-3 whitespace-nowrap font-semibold"
                            >
                                <Printer size={14} />
                                <span>{language === 'ar' ? 'تصدير PDF' : 'Export PDF'}</span>
                            </Button>
                        </div>
                    )}
                </div>

                {/* Clean Underline Navigation Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
                    {[
                        { id: 'items', labelAr: 'المنتجات والخدمات', labelEn: 'Items & Stock', icon: Package },
                        { id: 'locations', labelAr: 'المواقع والمخازن', labelEn: 'Locations', icon: MapPin },
                        { id: 'suppliers', labelAr: 'الموردين', labelEn: 'Suppliers', icon: Users },
                        { id: 'history', labelAr: 'سجل الحركات', labelEn: 'Stock History', icon: Activity },
                    ].map(tab => {
                        const Icon = tab.icon;
                        const active = subTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setSubTab(tab.id as any)}
                                className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold transition-all whitespace-nowrap border-b-2 -mb-px cursor-pointer ${
                                    active 
                                        ? 'border-primary-500 text-primary-600 dark:text-primary-400' 
                                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                <Icon size={14} />
                                <span>{language === 'ar' ? tab.labelAr : tab.labelEn}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Sub-Tab Contents */}
            {subTab === 'locations' && <LocationsPage />}
            {subTab === 'suppliers' && <SuppliersPage />}
            {subTab === 'history' && <InventoryHistoryPage />}

            {subTab === 'items' && (
                <div className="space-y-4">
                    {/* Top Stats Summary Cards — تفاعلية بنقرة واحدة لتصفية المخزون */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <button
                            type="button"
                            onClick={() => setTypeFilter('all')}
                            className={`text-right rtl:text-right rounded-2xl bg-white dark:bg-slate-800/70 p-4 border transition-all cursor-pointer hover:shadow-xs active:scale-[0.99] ${
                                typeFilter === 'all'
                                    ? 'border-primary-500 ring-2 ring-primary-500/20 shadow-xs'
                                    : 'border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                        >
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium block mb-1">
                                {language === 'ar' ? 'إجمالي الأصناف' : 'Total Items'}
                            </span>
                            <h4 className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">{stats.total}</h4>
                            <p className="text-[11px] text-slate-400 mt-1">{stats.productsCount} منتج • {stats.servicesCount} خدمة</p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setTypeFilter('product')}
                            className={`text-right rtl:text-right rounded-2xl bg-white dark:bg-slate-800/70 p-4 border transition-all cursor-pointer hover:shadow-xs active:scale-[0.99] ${
                                typeFilter === 'product'
                                    ? 'border-primary-500 ring-2 ring-primary-500/20 shadow-xs'
                                    : 'border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                        >
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium block mb-1">
                                {language === 'ar' ? 'المنتجات بالمخزن' : 'Products Stock'}
                            </span>
                            <h4 className="text-2xl font-bold text-primary-600 dark:text-primary-400 font-mono tabular-nums whitespace-nowrap">
                                {stats.totalUnits} <span className="text-xs font-normal text-slate-400">{language === 'ar' ? 'قطعة' : 'pcs'}</span>
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-1">{stats.productsCount} منتج مسجل</p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setTypeFilter('service')}
                            className={`text-right rtl:text-right rounded-2xl bg-white dark:bg-slate-800/70 p-4 border transition-all cursor-pointer hover:shadow-xs active:scale-[0.99] ${
                                typeFilter === 'service'
                                    ? 'border-primary-500 ring-2 ring-primary-500/20 shadow-xs'
                                    : 'border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                        >
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium block mb-1">
                                {language === 'ar' ? 'الخدمات المتاحة' : 'Salon Services'}
                            </span>
                            <h4 className="text-2xl font-bold text-primary-600 dark:text-primary-400 font-mono tabular-nums">{stats.servicesCount}</h4>
                            <p className="text-[11px] text-slate-400 mt-1">{language === 'ar' ? 'خدمات بدون مخزون' : 'No stock tracking'}</p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setTypeFilter('low_stock')}
                            className={`text-right rtl:text-right rounded-2xl p-4 border transition-all cursor-pointer hover:shadow-xs active:scale-[0.99] ${
                                typeFilter === 'low_stock'
                                    ? 'border-rose-500 ring-2 ring-rose-500/20 shadow-xs'
                                    : stats.lowStockCount > 0 
                                    ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300/60 dark:border-rose-700/50 hover:border-rose-400' 
                                    : 'bg-white dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300'
                            }`}
                        >
                            <span className={`text-xs font-medium block mb-1 ${stats.lowStockCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                                {language === 'ar' ? 'نواقص المخزون' : 'Low Stock'}
                            </span>
                            <h4 className={`text-2xl font-bold font-mono tabular-nums ${stats.lowStockCount > 0 ? 'text-rose-500' : 'text-slate-900 dark:text-white'}`}>
                                {stats.lowStockCount}
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-1">{stats.lowStockCount > 0 ? 'تحتاج لتوريد عاجل' : 'المخزون متوفر بالكامل'}</p>
                        </button>
                    </div>

                    {/* Filter & Search Bar — شريط الفلاتر والبحث السريع */}
                    <div className="flex flex-col gap-2.5 bg-white dark:bg-slate-800/70 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div className="relative flex-1 min-w-[220px] max-w-md">
                                <Search className="absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                                <input
                                    type="text"
                                    placeholder={language === 'ar' ? 'بحث بالاسم، الباركود، الكود...' : 'Search by name or barcode...'}
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-9 pr-8 rtl:pr-9 rtl:pl-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery('')}
                                        className="absolute right-2.5 rtl:right-auto rtl:left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                {/* View Mode Switcher */}
                                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl shrink-0 border border-slate-200 dark:border-slate-700">
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('table')}
                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                                            viewMode === 'table'
                                                ? 'bg-white dark:bg-slate-800 text-primary-600 dark:text-primary-400 shadow-xs'
                                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                        }`}
                                    >
                                        <Layers size={13} />
                                        <span>{language === 'ar' ? 'جدول' : 'Table'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('cards')}
                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                                            viewMode === 'cards'
                                                ? 'bg-white dark:bg-slate-800 text-primary-600 dark:text-primary-400 shadow-xs'
                                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                        }`}
                                    >
                                        <Tag size={13} />
                                        <span>{language === 'ar' ? 'كروت' : 'Cards'}</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {[
                                    { id: 'all', label: language === 'ar' ? 'الكل' : 'All', count: stats.total },
                                    { id: 'product', label: language === 'ar' ? 'المنتجات' : 'Products', count: stats.productsCount },
                                    { id: 'service', label: language === 'ar' ? 'الخدمات' : 'Services', count: stats.servicesCount },
                                    { id: 'low_stock', label: language === 'ar' ? 'النواقص' : 'Low Stock', count: stats.lowStockCount, isAlert: stats.lowStockCount > 0 },
                                    ...(stats.expiringSoonCount > 0 ? [{ id: 'expiring_soon', label: language === 'ar' ? 'أوشك على الانتهاء' : 'Expiring', count: stats.expiringSoonCount, isWarn: true }] : []),
                                    ...(stats.expiredCount > 0 ? [{ id: 'expired', label: language === 'ar' ? 'منتهي الصلاحية' : 'Expired', count: stats.expiredCount, isDanger: true }] : []),
                                ].map(filter => {
                                    const isActive = typeFilter === filter.id;
                                    return (
                                        <button
                                            key={filter.id}
                                            type="button"
                                            onClick={() => setTypeFilter(filter.id as any)}
                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                                                isActive
                                                    ? 'bg-primary-600 text-white shadow-xs'
                                                    : filter.isAlert && filter.count > 0
                                                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                                            }`}
                                        >
                                            <span>{filter.label}</span>
                                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                                                isActive
                                                    ? 'bg-white/20 text-white'
                                                    : filter.isAlert && filter.count > 0
                                                    ? 'bg-rose-200 dark:bg-rose-900 text-rose-900 dark:text-rose-100'
                                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                            }`}>
                                                {filter.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            <span className="text-[11px] font-mono font-bold text-slate-400 whitespace-nowrap">
                                {language === 'ar' ? `عرض ${filtered.length} صنف` : `${filtered.length} items`}
                            </span>
                        </div>
                    </div>

                    {/* Empty State */}
                    {filtered.length === 0 ? (
                        <div className="col-span-full">
                            <EmptyState 
                                icon={Package}
                                title={t('no_items') || (language === 'ar' ? 'المخزون فارغ حالياً' : 'No items found')}
                                description={language === 'ar' ? 'لم تقم بإضافة أي أصناف أو منتجات بعد. أضف أول منتج للبدء بالبيع عبر الكاشير.' : 'You have not added any items yet. Add your first item to start selling.'}
                                action={
                                    <Button 
                                        variant="primary" 
                                        onClick={() => handleOpenAddModal('product')}
                                        className="text-xs py-2 px-5 shadow-sm font-bold"
                                    >
                                        <Plus size={15} /> {language === 'ar' ? 'إضافة أول صنف بالمخزون' : 'Add First Item'}
                                    </Button>
                                }
                            />
                        </div>
                    ) : viewMode === 'table' ? (
                        /* ================== TABLE VIEW (Default) ================== */
                        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                            <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs">
                                    <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold text-[11px]">
                                        <tr>
                                            <th className="py-3 px-3 w-12 text-center align-middle">#</th>
                                            <th className="py-3 px-4 min-w-[180px] align-middle">{language === 'ar' ? 'الصنف' : 'Item'}</th>
                                            <th className="py-3 px-3 text-center whitespace-nowrap align-middle">{language === 'ar' ? 'التصنيف' : 'Type'}</th>
                                            <th className="py-3 px-3 text-center whitespace-nowrap align-middle">{language === 'ar' ? 'سعر البيع' : 'Sale Price'}</th>
                                            <th className="py-3 px-3 text-center whitespace-nowrap align-middle">{language === 'ar' ? 'التكلفة والربح' : 'Cost & Profit'}</th>
                                            <th className="py-3 px-3 text-center whitespace-nowrap align-middle">{language === 'ar' ? 'المخزون' : 'Stock'}</th>
                                            <th className="py-3 px-3 text-center whitespace-nowrap align-middle">{language === 'ar' ? 'الصلاحية' : 'Expiry'}</th>
                                            <th className="py-3 px-4 text-center whitespace-nowrap align-middle">{language === 'ar' ? 'الإجراءات' : 'Actions'}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                                        {paginatedItems.map((item, index) => {
                                            const isProduct = item.type === 'product';
                                            const curBranchQty = getItemBranchStock(item, state.settings.currentLocationId || '1');
                                            const isOutOfStock = isProduct && curBranchQty <= 0;
                                            const isLowStock = isProduct && curBranchQty > 0 && curBranchQty <= (item.alertThreshold || 5);
                                            const profitPerUnit = item.cost ? (item.price - item.cost) : 0;
                                            const markupPct = item.cost && item.cost > 0 ? Math.round(((item.price - item.cost) / item.cost) * 100) : 0;

                                            return (
                                                <tr
                                                    key={item.id}
                                                    className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-all duration-150"
                                                >
                                                    {/* Row Index */}
                                                    <td className="py-3 px-3 text-center font-mono text-[11px] text-slate-400 group-hover:text-primary-600 font-bold align-middle">
                                                        {(currentPage - 1) * PAGE_SIZE + index + 1}
                                                    </td>

                                                    {/* Item Name & Barcode (Clicking opens item settings / quantity directly) */}
                                                    <td 
                                                        className="py-3 px-4 align-middle cursor-pointer"
                                                        onClick={() => handleOpenItemSettings(item, isProduct ? 'stock' : 'general')}
                                                        title={language === 'ar' ? (isProduct ? 'انقر لتعديل الكميات والمخزون بضغطة واحدة' : 'انقر لتعديل بيانات الصنف') : (isProduct ? 'Click to adjust stock & quantity' : 'Click to edit item')}
                                                    >
                                                        <div className="flex flex-col group/name">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm group-hover/name:text-primary-500 transition-colors">
                                                                    {language === 'ar' ? item.nameAr : (item.nameEn || item.nameAr)}
                                                                </span>
                                                                {item.returnable === false && (
                                                                    <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-bold">
                                                                        {language === 'ar' ? 'لا يرد' : 'No Return'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {item.nameEn && item.nameEn.trim() !== item.nameAr?.trim() && language === 'ar' && (
                                                                <span className="text-[11px] text-slate-400 font-normal mt-0.5">{item.nameEn}</span>
                                                            )}
                                                            {item.barcode && (
                                                                <div className="flex items-center gap-1 text-[10px] font-mono text-slate-400 mt-0.5">
                                                                    <Tag size={10} className="text-slate-400" />
                                                                    <span>{item.barcode}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>

                                                    {/* Category */}
                                                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                                                        <div className="flex items-center justify-center">
                                                            {isProduct ? (
                                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                                    <Package size={12} className="text-sky-500" />
                                                                    <span>{language === 'ar' ? 'منتج ملموس' : 'Product'}</span>
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                                    <Scissors size={12} className="text-primary-400" />
                                                                    <span>{language === 'ar' ? 'خدمة صالون' : 'Service'}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>

                                                    {/* Sale Price */}
                                                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                                                        <span className="font-mono font-bold text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums">
                                                            {formatNumber(item.price)} <span className="text-[10px] text-slate-400 font-sans font-normal">{t('egp')}</span>
                                                        </span>
                                                    </td>

                                                    {/* Cost & Margin */}
                                                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                                                        {isProduct && item.cost !== undefined && item.cost > 0 ? (
                                                            <div className="flex flex-col items-center">
                                                                <span className="font-mono text-xs text-slate-700 dark:text-slate-300 font-semibold tabular-nums">
                                                                    {formatNumber(item.cost)} {t('egp')}
                                                                </span>
                                                                {item.price > item.cost && (
                                                                    <span className="text-[10px] font-mono font-bold text-emerald-500 tabular-nums">
                                                                        +{formatNumber(profitPerUnit)} ({markupPct}%)
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400 text-xs font-mono">-</span>
                                                        )}
                                                    </td>

                                                    {/* Stock Quantity (Clean & clickable to adjust quantity) */}
                                                    <td 
                                                        className="py-3 px-3 text-center align-middle whitespace-nowrap"
                                                        onClick={(e) => {
                                                            if (isProduct) {
                                                                e.stopPropagation();
                                                                handleOpenItemSettings(item, 'stock');
                                                            }
                                                        }}
                                                    >
                                                        {isProduct ? (
                                                            <div 
                                                                className="inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer group/stock"
                                                                title={language === 'ar' ? 'انقر لتعديل الكمية والمخزون' : 'Click to adjust stock quantity'}
                                                            >
                                                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-mono font-bold border transition-transform group-hover/stock:scale-105 ${
                                                                    isOutOfStock
                                                                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25'
                                                                        : isLowStock
                                                                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25'
                                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700'
                                                                }`}>
                                                                    <span className={`w-1.5 h-1.5 rounded-full ${isOutOfStock ? 'bg-rose-500' : isLowStock ? 'bg-rose-500' : 'bg-emerald-500'}`}></span>
                                                                    <span>{curBranchQty} {language === 'ar' ? 'قطعة' : 'pcs'}</span>
                                                                </span>
                                                                <span className="text-[10px] text-slate-400 font-medium">
                                                                    {isOutOfStock ? (language === 'ar' ? 'نفذ من المخزن' : 'Out of stock') : isLowStock ? (language === 'ar' ? 'أوشك على النفاد' : 'Low stock') : (language === 'ar' ? 'متوفر بالمخزن' : 'In stock')}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs text-slate-400 font-medium">
                                                                {language === 'ar' ? 'متاح دائماً' : 'Always Available'}
                                                            </span>
                                                        )}
                                                    </td>

                                                    {/* Expiry */}
                                                    <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                                                        {isProduct && item.expiryDate ? (
                                                            <div className="flex flex-col items-center gap-0.5">
                                                                <span className="text-[11px] font-mono text-slate-700 dark:text-slate-300 font-semibold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 whitespace-nowrap">
                                                                    {item.expiryDate}
                                                                </span>
                                                                {item.batchNumber && (
                                                                    <span className="text-[9px] font-mono text-slate-400 whitespace-nowrap">
                                                                        #{item.batchNumber}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400 text-xs font-mono">-</span>
                                                        )}
                                                    </td>

                                                    {/* Actions */}
                                                    <td className="py-3 px-4 text-center align-middle whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenItemSettings(item, 'general')}
                                                                className="h-8 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                                                title={language === 'ar' ? 'تعديل وتفاصيل الصنف' : 'Edit Item'}
                                                            >
                                                                <Edit size={13} className="text-slate-500" />
                                                                <span>{language === 'ar' ? 'تعديل' : 'Edit'}</span>
                                                            </button>

                                                            {isProduct ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setBarcodeModalItem(item);
                                                                        setBarcodeLabelCount(1);
                                                                    }}
                                                                    className="h-8 w-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                                                                    title={language === 'ar' ? 'طباعة باركود' : 'Print Barcode'}
                                                                >
                                                                    <Printer size={13} />
                                                                </button>
                                                            ) : (
                                                                <div className="w-8 h-8" />
                                                            )}

                                                            <button
                                                                type="button"
                                                                onClick={() => setItemToDelete(item)}
                                                                className="h-8 w-8 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 border border-transparent hover:border-rose-200 dark:hover:border-rose-800/40 flex items-center justify-center transition-colors cursor-pointer"
                                                                title={language === 'ar' ? 'حذف الصنف' : 'Delete'}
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
                        </div>
                    ) : (
                        /* ================== CARDS VIEW ================== */
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {paginatedItems.map(item => {
                                const isProduct = item.type === 'product';
                                const curBranchQty = getItemBranchStock(item, state.settings.currentLocationId || '1');
                                const isLowStock = isProduct && item.trackStock && curBranchQty <= item.alertThreshold;
                                const categoryName = state.categories.find(c => c.id === item.categoryId)?.nameAr || state.categories.find(c => c.id === item.categoryId)?.nameEn;

                                return (
                                    <Card 
                                        key={item.id} 
                                        onClick={() => handleOpenItemSettings(item)}
                                        className={`relative flex flex-col justify-between transition-all hover:shadow-md cursor-pointer ${
                                            isLowStock ? 'border-rose-300 dark:border-rose-700/80 bg-rose-50/20 dark:bg-rose-950/10' : ''
                                        }`}
                                    >
                                        <div>
                                            {/* Card Top: Badges & Category */}
                                            <div className="flex justify-between items-start gap-2 mb-2.5">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    {/* Product or Service Badge Only */}
                                                    {isProduct ? (
                                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black bg-primary-500/15 text-primary-600 dark:text-primary-400 border border-primary-500/25">
                                                            <Package size={13} />
                                                            <span>{language === 'ar' ? 'منتج ملموس' : 'Product'}</span>
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black bg-primary-500/15 text-primary-600 dark:text-primary-400 border border-primary-500/25">
                                                            <Scissors size={13} />
                                                            <span>{language === 'ar' ? 'خدمة صالون' : 'Service'}</span>
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Barcode badge */}
                                                {item.barcode && (
                                                    <span className="text-[10px] font-mono text-slate-400 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                                                        <Tag size={9} /> {item.barcode}
                                                    </span>
                                                )}
                                            </div>

                                            {/* Item Name */}
                                            <h3 className="font-bold text-base text-slate-800 dark:text-slate-100 leading-snug">
                                                {language === 'ar' ? item.nameAr : (item.nameEn || item.nameAr)}
                                            </h3>
                                            {item.nameEn && item.nameEn.trim() !== item.nameAr?.trim() && language === 'ar' && (
                                                <p className="text-xs text-slate-400 font-medium">{item.nameEn}</p>
                                            )}

                                            {/* Details & Pricing */}
                                            <div className="space-y-1.5 text-xs my-3 border-t border-slate-100 dark:border-slate-700/60 pt-2.5">
                                                {/* Selling Price */}
                                                <div className="flex justify-between items-center">
                                                    <span className="text-slate-500 dark:text-slate-400">{t('price')}:</span>
                                                    <span className="font-extrabold text-sm text-primary-600 dark:text-primary-400 font-mono">
                                                        {formatNumber(item.price)} {t('egp')}
                                                    </span>
                                                </div>

                                                {/* If Product: Cost & Quantity */}
                                                {isProduct ? (
                                                    <>
                                                        {item.cost !== undefined && item.cost > 0 && (
                                                            <div className="flex justify-between items-center text-slate-400">
                                                                <span>{language === 'ar' ? 'سعر التكلفة:' : 'Cost:'}</span>
                                                                <div className="flex items-center gap-1.5 font-mono">
                                                                    <span>{formatNumber(item.cost)} {t('egp')}</span>
                                                                    {item.price > item.cost && (
                                                                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                                                            +{Math.round(((item.price - item.cost) / item.cost) * 100)}%
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                        <div className="flex justify-between items-center" onClick={(e) => e.stopPropagation()}>
                                                            <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'الكمية في المخزن:' : 'In Stock:'}</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`font-bold font-mono px-2.5 py-0.5 rounded-lg text-xs ${
                                                                    curBranchQty <= 0
                                                                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200 border border-rose-300'
                                                                        : isLowStock 
                                                                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200 border border-rose-300' 
                                                                        : 'bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                                                                }`}>
                                                                    {curBranchQty} {language === 'ar' ? 'قطعة' : 'pcs'}
                                                                </span>
                                                                {/* Quick +/- buttons */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleQuickQuantityDelta(item, -1)}
                                                                    disabled={curBranchQty <= 0}
                                                                    className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center disabled:opacity-40 transition-colors"
                                                                    title={language === 'ar' ? 'خصم 1' : '-1'}
                                                                >
                                                                    -
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleQuickQuantityDelta(item, 1)}
                                                                    className="w-6 h-6 rounded-md bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/50 text-primary-700 dark:text-primary-300 font-bold flex items-center justify-center transition-colors"
                                                                    title={language === 'ar' ? 'إضافة 1' : '+1'}
                                                                >
                                                                    +
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {/* مؤشر سلامة المخزون البصري */}
                                                        {item.trackStock && (
                                                            <div className="pt-1.5">
                                                                <div className="flex justify-between items-center text-[10px] mb-1 font-medium">
                                                                    <span className={curBranchQty <= 0 ? 'text-rose-600 dark:text-rose-400 font-bold' : isLowStock ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-500 dark:text-slate-400'}>
                                                                        {curBranchQty <= 0 
                                                                            ? (language === 'ar' ? 'نفد المخزون تماماً' : 'Out of stock')
                                                                            : isLowStock 
                                                                            ? (language === 'ar' ? 'مخزون حرج (يحتاج توريد)' : 'Low stock warning')
                                                                            : (language === 'ar' ? 'متوفر بالمستودع' : 'In stock (Safe)')}
                                                                    </span>
                                                                    <span className="text-slate-400 font-mono text-[9px]">
                                                                        {language === 'ar' ? `حد الطلب: ${item.alertThreshold || 5}` : `Reorder: ${item.alertThreshold || 5}`}
                                                                    </span>
                                                                </div>
                                                                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-700/60 overflow-hidden">
                                                                    <div 
                                                                        className={`h-full rounded-full transition-all duration-300 ${
                                                                            curBranchQty <= 0 
                                                                                ? 'bg-rose-500 w-full' 
                                                                                : isLowStock 
                                                                                ? 'bg-rose-500' 
                                                                                : 'bg-emerald-500'
                                                                        }`}
                                                                        style={{ 
                                                                            width: curBranchQty <= 0 ? '100%' : `${Math.min(100, Math.max(8, (curBranchQty / Math.max((item.alertThreshold || 5) * 3, 10)) * 100))}%` 
                                                                        }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        )}
                                                    </>
                                                ) : (
                                                    <div className="flex justify-between items-center text-slate-400 italic">
                                                        <span>{language === 'ar' ? 'نوع الصنف:' : 'Type:'}</span>
                                                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                                            {language === 'ar' ? 'خدمة صالون (بدون مخزون عددي)' : 'Salon Service'}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Low stock alert badge */}
                                            {isLowStock && (
                                                <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-400 text-xs font-bold mb-2 bg-rose-100/60 dark:bg-rose-900/40 px-2.5 py-1 rounded-lg border border-rose-300/60">
                                                    <AlertCircle size={14} />
                                                    <span>{t('low_stock')} ({language === 'ar' ? `المتبقي ${item.quantity} - حد التنبيه ${item.alertThreshold}` : `Remaining ${item.quantity}`})</span>
                                                </div>
                                            )}

                                            {/* Expiry Date & Batch Badges */}
                                            {isProduct && item.expiryDate && (() => {
                                                const todayMs = new Date().setHours(0,0,0,0);
                                                const expMs = new Date(item.expiryDate).getTime();
                                                const diffDays = Math.ceil((expMs - todayMs) / (1000 * 60 * 60 * 24));
                                                return (
                                                    <div className="flex flex-wrap items-center gap-1.5 mb-2.5 text-xs">
                                                        {diffDays < 0 ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                                                                <span>منتهي الصلاحية ({item.expiryDate})</span>
                                                            </span>
                                                        ) : diffDays <= 30 ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                                                                <Clock size={11} />
                                                                <span>ينتهي خلال {diffDays} يوم ({item.expiryDate})</span>
                                                            </span>
                                                        ) : diffDays <= 60 ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                                                                <span>ينتهي خلال {diffDays} يوم</span>
                                                            </span>
                                                        ) : (
                                                            <span className="text-[11px] text-slate-400 font-mono bg-slate-100 dark:bg-slate-700/60 px-2 py-0.5 rounded-md">
                                                                صلاحية: {item.expiryDate}
                                                            </span>
                                                        )}
                                                        {item.batchNumber && (
                                                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-600">
                                                                تشغيلة: {item.batchNumber}
                                                            </span>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                        </div>

                                        {/* Card Actions Footer: Settings, Barcode, Delete */}
                                        <div className="flex items-center gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-700/60 mt-2" onClick={(e) => e.stopPropagation()}>
                                            {/* Edit / Settings Button */}
                                            <button
                                                type="button"
                                                onClick={() => handleOpenItemSettings(item)}
                                                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800/60 hover:bg-primary-100 transition-all cursor-pointer active:scale-95"
                                            >
                                                <Edit size={14} />
                                                <span>{language === 'ar' ? 'تعديل وتفاصيل' : 'Edit'}</span>
                                            </button>

                                            {/* Barcode Print Button (for products) */}
                                            {isProduct && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setBarcodeModalItem(item);
                                                        setBarcodeLabelCount(1);
                                                    }}
                                                    className="flex items-center justify-center gap-1 py-2 px-3 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-all cursor-pointer"
                                                    title={language === 'ar' ? 'طباعة ملصق باركود' : 'Print Barcode'}
                                                >
                                                    <Printer size={14} />
                                                </button>
                                            )}

                                            {/* Delete Button */}
                                            <button
                                                type="button"
                                                onClick={() => setItemToDelete(item)}
                                                className="flex items-center justify-center p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-800 transition-all cursor-pointer"
                                                title={language === 'ar' ? 'حذف الصنف' : 'Delete'}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </Card>
                                );
                            })}
                        </div>
                    )}

                    {/* شريط ترقيم الصفحات وسرعة التصفح لكتالوج الأصناف الضخم */}
                    {filtered.length > PAGE_SIZE && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 mt-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs font-bold shadow-xs">
                            <div className="text-slate-500 dark:text-slate-400">
                                {language === 'ar' ? (
                                    <span>عرض <strong className="text-slate-900 dark:text-slate-100 font-mono">{(currentPage - 1) * PAGE_SIZE + 1}</strong> إلى <strong className="text-slate-900 dark:text-slate-100 font-mono">{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> من إجمالي <strong className="text-emerald-600 dark:text-emerald-400 font-mono">{filtered.length}</strong> صنف</span>
                                ) : (
                                    <span>Showing <strong>{(currentPage - 1) * PAGE_SIZE + 1}</strong> to <strong>{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> of <strong>{filtered.length}</strong> items</span>
                                )}
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                    disabled={currentPage === 1}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                    {language === 'ar' ? 'السابق' : 'Previous'}
                                </button>
                                <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono border border-emerald-500/20">
                                    {currentPage} / {totalPages}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                    disabled={currentPage >= totalPages}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                    {language === 'ar' ? 'التالي' : 'Next'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Comprehensive Item Settings & Details Window */}
            {selectedItemSettings && settingsForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 animate-fade-in">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden animate-scale-up max-h-[92vh] flex flex-col">
                        {/* Modal Header */}
                        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                                    settingsForm.type === 'service' 
                                        ? 'bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400' 
                                        : 'bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400'
                                }`}>
                                    {settingsForm.type === 'service' ? <Scissors size={20} /> : <Package size={20} />}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="font-extrabold text-base sm:text-lg text-slate-800 dark:text-slate-100">
                                            {language === 'ar' ? settingsForm.nameAr : (settingsForm.nameEn || settingsForm.nameAr)}
                                        </h3>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                            settingsForm.type === 'service'
                                                ? 'bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300'
                                                : 'bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300'
                                        }`}>
                                            {settingsForm.type === 'service' ? (language === 'ar' ? 'خدمة صالون' : 'Service') : (language === 'ar' ? 'منتج ملموس' : 'Product')}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                                        <span>{language === 'ar' ? 'نافذة الإعدادات الشاملة والكميات' : 'Item Settings & Control Hub'}</span>
                                        {settingsForm.barcode && (
                                            <span className="font-mono text-[11px] bg-slate-200 dark:bg-slate-800 px-1.5 py-0.2 rounded text-slate-600 dark:text-slate-300">
                                                #{settingsForm.barcode}
                                            </span>
                                        )}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedItemSettings(null);
                                    setSettingsForm(null);
                                }}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Navigation Tabs inside Settings Window */}
                        <div className="flex items-center gap-1 px-4 sm:px-6 pt-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 overflow-x-auto">
                            <button
                                type="button"
                                onClick={() => setSettingsTab('general')}
                                className={`flex items-center gap-1.5 py-2.5 px-3.5 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
                                    settingsTab === 'general'
                                        ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                                }`}
                            >
                                <Settings size={15} />
                                <span>{language === 'ar' ? 'البيانات والأسعار' : 'General & Pricing'}</span>
                            </button>

                            {settingsForm.type === 'product' && (
                                <button
                                    type="button"
                                    onClick={() => setSettingsTab('stock')}
                                    className={`flex items-center gap-1.5 py-2.5 px-3.5 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
                                        settingsTab === 'stock'
                                            ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                                            : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <Package size={15} />
                                    <span>{language === 'ar' ? 'المخزون والفروع' : 'Stock & Branches'}</span>
                                </button>
                            )}

                            {settingsForm.type === 'product' && (
                                <button
                                    type="button"
                                    onClick={() => setSettingsTab('tools')}
                                    className={`flex items-center gap-1.5 py-2.5 px-3.5 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
                                        settingsTab === 'tools'
                                            ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                                            : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <Printer size={15} />
                                    <span>{language === 'ar' ? 'طباعة وهالك' : 'Print & Waste'}</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => setSettingsTab('history')}
                                className={`flex items-center gap-1.5 py-2.5 px-3.5 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
                                    settingsTab === 'history'
                                        ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                                }`}
                            >
                                <History size={15} />
                                <span>{language === 'ar' ? 'سجل الحركات' : 'Audit History'}</span>
                            </button>
                        </div>

                        {/* Modal Body / Tab Content */}
                        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
                            {/* TAB 1: General & Pricing */}
                            {settingsTab === 'general' && (
                                <div className="space-y-4 animate-fade-in">
                                    {/* 1. بطاقة بيانات الصنف الأساسية */}
                                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-3.5 font-cairo">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                                                {language === 'ar' ? 'نوع الصنف' : 'Item Type'}
                                            </label>
                                            <div className="grid grid-cols-2 gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setSettingsForm(prev => prev ? ({ ...prev, type: 'product', trackStock: true }) : null)}
                                                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                                        settingsForm.type === 'product'
                                                            ? 'bg-primary-500/15 border-primary-500 text-primary-700 dark:text-primary-300'
                                                            : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                                                    }`}
                                                >
                                                    <Package size={15} />
                                                    <span>{language === 'ar' ? 'منتج ملموس (له كمية)' : 'Product (Has Stock)'}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setSettingsForm(prev => prev ? ({ ...prev, type: 'service', trackStock: false, quantity: 0 }) : null)}
                                                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                                        settingsForm.type === 'service'
                                                            ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                                            : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                                                    }`}
                                                >
                                                    <Scissors size={15} />
                                                    <span>{language === 'ar' ? 'خدمة صالون (بدون مخزون)' : 'Service (No Stock)'}</span>
                                                </button>
                                            </div>
                                        </div>

                                        {/* الاسم والباركود في صف واحد متوازن */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                                                    {language === 'ar' ? 'اسم الصنف' : 'Item Name'} <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    value={settingsForm.nameAr}
                                                    onChange={(e) => {
                                                        const v = e.target.value;
                                                        setSettingsForm(prev => prev ? ({ ...prev, nameAr: v, nameEn: v }) : null);
                                                    }}
                                                    className="w-full h-10 px-3.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/70 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
                                                />
                                            </div>

                                            <div>
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                                        {language === 'ar' ? 'الباركود (Barcode)' : 'Barcode'}
                                                    </label>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const randomCode = '20' + Math.floor(1000000000 + Math.random() * 9000000000);
                                                            setSettingsForm(prev => prev ? ({ ...prev, barcode: randomCode }) : null);
                                                        }}
                                                        className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-primary-500/10 hover:bg-primary-500/20 text-primary-600 dark:text-primary-400 transition-colors cursor-pointer"
                                                    >
                                                        {language === 'ar' ? 'توليد تلقائي' : 'Auto Generate'}
                                                    </button>
                                                </div>
                                                <div className="relative">
                                                    <input
                                                        type="text"
                                                        value={settingsForm.barcode || ''}
                                                        onChange={(e) => setSettingsForm(prev => prev ? ({ ...prev, barcode: e.target.value }) : null)}
                                                        placeholder={language === 'ar' ? 'امسح أو اكتب الباركود...' : 'Scan or type barcode...'}
                                                        className="w-full h-10 px-3.5 text-sm rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/70 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500 tabular-nums"
                                                    />
                                                    {settingsForm.barcode && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard.writeText(settingsForm.barcode || '');
                                                                addToast(language === 'ar' ? 'تم نسخ الباركود' : 'Copied barcode', 'info');
                                                            }}
                                                            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                                                            title="نسخ"
                                                        >
                                                            <Copy size={13} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. بطاقة التسعير والربحية المدمجة */}
                                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-3.5 font-cairo">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                                                    {language === 'ar' ? 'سعر البيع (ج.م)' : 'Sale Price (EGP)'} <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="number"
                                                    step="0.5"
                                                    min="0"
                                                    value={settingsForm.price || ''}
                                                    onChange={(e) => setSettingsForm(prev => prev ? ({ ...prev, price: parseFloat(e.target.value) || 0 }) : null)}
                                                    className="w-full h-10 px-3.5 text-base font-extrabold tabular-nums rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/70 text-primary-600 dark:text-primary-400 outline-none focus:ring-2 focus:ring-primary-500"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                                                    {language === 'ar' ? 'سعر التكلفة / الشراء (ج.م)' : 'Cost Price (EGP)'}
                                                </label>
                                                <input
                                                    type="number"
                                                    step="0.5"
                                                    min="0"
                                                    value={settingsForm.cost || ''}
                                                    onChange={(e) => setSettingsForm(prev => prev ? ({ ...prev, cost: parseFloat(e.target.value) || 0 }) : null)}
                                                    className="w-full h-10 px-3.5 text-sm font-bold tabular-nums rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/70 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
                                                />
                                            </div>
                                        </div>

                                        {/* ملخص الربحية المباشر (شريط واحد نظيف بدون صناديق متداخلة) */}
                                        {settingsForm.price > 0 && (() => {
                                            const costVal = Number(settingsForm.cost) || 0;
                                            const profitVal = settingsForm.price - costVal;
                                            const isLoss = profitVal < 0;
                                            const marginPct = Math.round((profitVal / settingsForm.price) * 100);
                                            return (
                                                <div className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                                                    isLoss
                                                        ? 'bg-rose-500/10 border-rose-500/30'
                                                        : 'bg-emerald-500/10 border-emerald-500/25'
                                                }`}>
                                                    <div className="flex items-center gap-4 text-xs flex-wrap">
                                                        <div>
                                                            <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'التكلفة:' : 'Cost:'} </span>
                                                            <b className="text-slate-800 dark:text-slate-200 tabular-nums">{formatNumber(costVal)} {t('egp')}</b>
                                                        </div>
                                                        <span className="text-slate-300 dark:text-slate-700">|</span>
                                                        <div>
                                                            <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'البيع:' : 'Sale:'} </span>
                                                            <b className="text-slate-900 dark:text-white tabular-nums">{formatNumber(settingsForm.price)} {t('egp')}</b>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className={`text-sm font-extrabold tabular-nums ${isLoss ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`} dir="ltr">
                                                            {profitVal >= 0 ? '+' : ''}{formatNumber(profitVal)} {t('egp')}
                                                        </span>
                                                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums ${
                                                            isLoss
                                                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                        }`}>
                                                            {language === 'ar' ? `هامش ${marginPct}%` : `${marginPct}% margin`}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })()}
                                    </div>

                                    {/* 3. إعدادات المرتجعات */}
                                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 font-cairo">
                                        <div>
                                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                                                {language === 'ar' ? 'السماح بإرجاع هذا الصنف في المرتجعات' : 'Allow Return for this Item'}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                {language === 'ar' ? 'عند التعطيل يمنع الكاشير من استرجاع هذا الصنف بالفاتورة' : 'Disables return of this item on POS invoices'}
                                            </div>
                                        </div>
                                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                                            <input
                                                type="checkbox"
                                                checked={settingsForm.returnable !== false}
                                                onChange={(e) => setSettingsForm(prev => prev ? ({ ...prev, returnable: e.target.checked }) : null)}
                                                className="sr-only peer"
                                            />
                                            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
                                        </label>
                                    </div>
                                </div>
                            )}

                            {/* TAB 2: Stock & Branches */}
                            {settingsTab === 'stock' && settingsForm.type === 'product' && (() => {
                                const curLocId = state.settings.currentLocationId || '1';
                                const curLocName = (state.locations || []).find(l => l.id === curLocId)?.name || (language === 'ar' ? 'الفرع الحالي' : 'Current Branch');
                                const curQty = Number(settingsForm.quantity) || 0;
                                const threshold = Number(settingsForm.alertThreshold) || 0;
                                const stockStatus = curQty <= 0 ? 'out' : curQty <= threshold ? 'low' : 'ok';
                                const totalAllBranches = (state.locations || []).reduce((sum, loc) => {
                                    const isCur = loc.id === curLocId;
                                    const q = settingsForm.locationQuantities && typeof settingsForm.locationQuantities[loc.id] === 'number'
                                        ? settingsForm.locationQuantities[loc.id]
                                        : (isCur ? curQty : 0);
                                    return sum + Math.max(0, Number(q) || 0);
                                }, 0);

                                const setCurrentBranchQty = (nextVal: number) => {
                                    const v = Math.max(0, Math.round(nextVal));
                                    setSettingsForm(prev => {
                                        if (!prev) return null;
                                        return {
                                            ...prev,
                                            quantity: v,
                                            locationQuantities: { ...(prev.locationQuantities || {}), [curLocId]: v }
                                        };
                                    });
                                };

                                const setBranchQty = (locId: string, isCur: boolean, nextVal: number) => {
                                    const v = Math.max(0, Math.round(nextVal));
                                    setSettingsForm(prev => {
                                        if (!prev) return null;
                                        return {
                                            ...prev,
                                            quantity: isCur ? v : prev.quantity,
                                            locationQuantities: { ...(prev.locationQuantities || {}), [locId]: v }
                                        };
                                    });
                                };

                                return (
                                <div className="space-y-4 animate-fade-in font-cairo">
                                    {/* 1. تفعيل تتبع المخزون + حالة الرصيد اللحظية */}
                                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                                    {language === 'ar' ? 'تتبع المخزون والكميات' : 'Track Inventory Stock'}
                                                </span>
                                                {settingsForm.trackStock && (
                                                    <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                                        stockStatus === 'out'
                                                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                                            : stockStatus === 'low'
                                                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                                            : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                    }`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${
                                                            stockStatus === 'out' ? 'bg-rose-500' : stockStatus === 'low' ? 'bg-amber-500' : 'bg-emerald-500'
                                                        }`} />
                                                        {stockStatus === 'out'
                                                            ? (language === 'ar' ? 'نفد المخزون' : 'Out of Stock')
                                                            : stockStatus === 'low'
                                                            ? (language === 'ar' ? 'مخزون منخفض' : 'Low Stock')
                                                            : (language === 'ar' ? 'متوفر' : 'In Stock')}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                {language === 'ar' ? 'خصم تلقائي عند البيع وتنبيه فوري عند وصول الرصيد للحد الأدنى' : 'Auto-deduct on sales and alert at threshold'}
                                            </div>
                                        </div>
                                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                                            <input
                                                type="checkbox"
                                                checked={settingsForm.trackStock}
                                                onChange={(e) => setSettingsForm(prev => prev ? ({ ...prev, trackStock: e.target.checked }) : null)}
                                                className="sr-only peer"
                                            />
                                            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
                                        </label>
                                    </div>

                                    {/* 2. رصيد الفرع الحالي وحد التنبيه */}
                                    <div className={`p-4 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-3.5 transition-opacity ${!settingsForm.trackStock ? 'opacity-50 pointer-events-none' : ''}`}>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                                                    {language === 'ar' ? `رصيد المخزن الحالي (${curLocName})` : `Current Stock (${curLocName})`} <span className="text-rose-500">*</span>
                                                </label>
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setCurrentBranchQty(curQty - 1)}
                                                        disabled={curQty <= 0}
                                                        className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-300 dark:border-slate-600 hover:border-rose-500 text-slate-700 dark:text-slate-200 font-extrabold text-base flex items-center justify-center disabled:opacity-35 cursor-pointer shrink-0"
                                                        aria-label="إنقاص"
                                                    >
                                                        −
                                                    </button>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={curQty}
                                                        onChange={(e) => setCurrentBranchQty(parseInt(e.target.value) || 0)}
                                                        className="w-full h-10 px-3 text-center text-base font-extrabold tabular-nums rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/70 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setCurrentBranchQty(curQty + 1)}
                                                        className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-300 dark:border-slate-600 hover:border-emerald-500 text-slate-700 dark:text-slate-200 font-extrabold text-base flex items-center justify-center cursor-pointer shrink-0"
                                                        aria-label="زيادة"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                                                    {language === 'ar' ? 'حد التنبيه عند النقص' : 'Low Stock Alert Threshold'}
                                                </label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={settingsForm.alertThreshold}
                                                    onChange={(e) => setSettingsForm(prev => prev ? ({ ...prev, alertThreshold: Math.max(0, parseInt(e.target.value) || 0) }) : null)}
                                                    className="w-full h-10 px-3.5 text-sm font-bold tabular-nums rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/70 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
                                                />
                                            </div>
                                        </div>

                                        {/* شريط التعديل السريع المنظّم */}
                                        <div className="flex items-center justify-between gap-2 flex-wrap pt-2.5 border-t border-slate-200/80 dark:border-slate-700/80">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold ml-1">
                                                    {language === 'ar' ? 'تعديل سريع:' : 'Quick:'}
                                                </span>
                                                {[-10, -5, -1].map(delta => (
                                                    <button
                                                        key={delta}
                                                        type="button"
                                                        onClick={() => setCurrentBranchQty(curQty + delta)}
                                                        className="px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 transition-colors cursor-pointer"
                                                        dir="ltr"
                                                    >
                                                        {delta}
                                                    </button>
                                                ))}
                                                <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" />
                                                {[1, 5, 10, 50].map(delta => (
                                                    <button
                                                        key={delta}
                                                        type="button"
                                                        onClick={() => setCurrentBranchQty(curQty + delta)}
                                                        className="px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 transition-colors cursor-pointer"
                                                        dir="ltr"
                                                    >
                                                        +{delta}
                                                    </button>
                                                ))}
                                            </div>
                                            {curQty > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setCurrentBranchQty(0)}
                                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                                >
                                                    {language === 'ar' ? 'تصفير' : 'Zero'}
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* 3. توزيع الرصيد على فروع المؤسسة */}
                                    {state.locations && state.locations.length > 0 && (
                                        <div className={`p-3.5 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700/80 transition-opacity ${!settingsForm.trackStock ? 'opacity-50 pointer-events-none' : ''}`}>
                                            <div className="flex items-center justify-between gap-2 mb-2.5">
                                                <h5 className="font-bold text-xs text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                                    <MapPin size={14} className="text-primary-600 dark:text-primary-400" />
                                                    <span>{language === 'ar' ? 'توزيع الرصيد على الفروع' : 'Stock Across Branches'}</span>
                                                </h5>
                                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 tabular-nums">
                                                    {language === 'ar' ? `الإجمالي: ${totalAllBranches} قطعة` : `Total: ${totalAllBranches} pcs`}
                                                </span>
                                            </div>
                                            <div className="space-y-2">
                                                {state.locations.map(loc => {
                                                    const isCur = loc.id === curLocId;
                                                    const locQty = settingsForm.locationQuantities && typeof settingsForm.locationQuantities[loc.id] === 'number'
                                                        ? settingsForm.locationQuantities[loc.id]
                                                        : (isCur ? curQty : 0);
                                                    return (
                                                        <div key={loc.id} className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border ${
                                                            isCur
                                                                ? 'bg-primary-50/60 dark:bg-primary-950/25 border-primary-300/80 dark:border-primary-700/70'
                                                                : 'bg-white dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/70'
                                                        }`}>
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <span className={`w-2 h-2 rounded-full shrink-0 ${locQty > 0 ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                                                <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{loc.name}</span>
                                                                {isCur && (
                                                                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-primary-500/15 text-primary-700 dark:text-primary-300 font-bold shrink-0">
                                                                        {language === 'ar' ? 'الفرع الحالي' : 'Current'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-1.5 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    disabled={locQty <= 0}
                                                                    onClick={() => setBranchQty(loc.id, isCur, locQty - 1)}
                                                                    className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 font-bold text-xs flex items-center justify-center cursor-pointer"
                                                                >
                                                                    −
                                                                </button>
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    value={locQty}
                                                                    onChange={(e) => setBranchQty(loc.id, isCur, parseInt(e.target.value) || 0)}
                                                                    className="w-16 h-7 px-2 text-center tabular-nums text-xs font-extrabold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setBranchQty(loc.id, isCur, locQty + 1)}
                                                                    className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-xs flex items-center justify-center cursor-pointer"
                                                                >
                                                                    +
                                                                </button>
                                                                <span className="text-[11px] text-slate-400 font-semibold w-8 text-center">{language === 'ar' ? 'قطعة' : 'pcs'}</span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* 4. بيانات الصلاحية والتشغيلة (اختياري) */}
                                    <div className="p-3.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80 space-y-2.5">
                                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                            {language === 'ar' ? 'بيانات الصلاحية والتشغيلة (اختياري)' : 'Expiry & Batch Info (Optional)'}
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                    {language === 'ar' ? 'تاريخ انتهاء الصلاحية' : 'Expiry Date'}
                                                </label>
                                                <input
                                                    type="date"
                                                    value={settingsForm.expiryDate || ''}
                                                    onChange={(e) => setSettingsForm(prev => prev ? ({ ...prev, expiryDate: e.target.value }) : null)}
                                                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/60 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                    {language === 'ar' ? 'رقم التشغيلة / الدفعة (Batch #)' : 'Batch Number'}
                                                </label>
                                                <input
                                                    type="text"
                                                    value={settingsForm.batchNumber || ''}
                                                    onChange={(e) => setSettingsForm(prev => prev ? ({ ...prev, batchNumber: e.target.value }) : null)}
                                                    placeholder="BATCH-001"
                                                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/60 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                );
                            })()}

                            {/* TAB 3: Quick Operations & Barcode Printing */}
                            {settingsTab === 'tools' && settingsForm.type === 'product' && (
                                <div className="space-y-4 animate-fade-in">
                                    {/* Barcode Print Tool */}
                                    <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <h5 className="font-bold text-xs text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                                <Printer size={15} className="text-primary-600" />
                                                <span>{language === 'ar' ? 'طباعة ملصقات الباركود لهذا الصنف' : 'Print Barcode Labels'}</span>
                                            </h5>
                                            <span className="font-mono text-xs text-slate-400">#{settingsForm.barcode || String(settingsForm.id || '').slice(0, 8)}</span>
                                        </div>
                                        <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col items-center">
                                            <div 
                                                className="overflow-hidden max-w-full"
                                                dangerouslySetInnerHTML={{ __html: generateCode128Svg(settingsForm.barcode || String(settingsForm.id || '').slice(0, 8), { height: 42, moduleWidth: 1.5, showText: true, fontSize: 10 }) }}
                                            />
                                            <div className="text-xs font-extrabold text-primary-600 dark:text-primary-400 mt-1">
                                                {formatNumber(settingsForm.price)} {t('egp')}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{language === 'ar' ? 'عدد النسخ:' : 'Copies:'}</span>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    max="200"
                                                    value={quickBarcodeCopies}
                                                    onChange={(e) => setQuickBarcodeCopies(Math.max(1, parseInt(e.target.value) || 1))}
                                                    className="w-16 px-2 py-1.5 text-center font-mono text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700"
                                                />
                                            </div>
                                            <Button
                                                type="button"
                                                variant="primary"
                                                onClick={() => {
                                                    setBarcodeLabelCount(quickBarcodeCopies);
                                                    handlePrintBarcode(settingsForm);
                                                }}
                                                className="flex-1 justify-center py-2 text-xs font-bold shadow-xs"
                                            >
                                                <Printer size={15} />
                                                <span>{language === 'ar' ? 'طباعة الملصقات الآن' : 'Print Labels Now'}</span>
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Quick Waste / Internal Use Tool */}
                                    <div className="p-4 bg-rose-50/50 dark:bg-rose-950/20 rounded-xl border border-rose-200 dark:border-rose-800/60 space-y-3">
                                        <h5 className="font-bold text-xs text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                                            <Flask size={15} className="text-rose-600" />
                                            <span>{language === 'ar' ? 'تسجيل هالك أو استهلاك صالون فوري' : 'Record Waste or Internal Consumption'}</span>
                                        </h5>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                                                    {language === 'ar' ? 'الكمية المستهلكة *' : 'Quantity *'}
                                                </label>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    max={settingsForm.quantity}
                                                    value={quickWasteQty}
                                                    onChange={(e) => setQuickWasteQty(Math.max(1, parseInt(e.target.value) || 1))}
                                                    className="w-full px-3 py-1.5 text-sm font-mono font-bold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                                                    {language === 'ar' ? 'السبب *' : 'Reason *'}
                                                </label>
                                                <select
                                                    value={quickWasteReason}
                                                    onChange={(e) => setQuickWasteReason(e.target.value)}
                                                    className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                                >
                                                    <option value="internal_use">{language === 'ar' ? 'استهلاك صالون داخلي' : 'Internal Salon Use'}</option>
                                                    <option value="damaged">{language === 'ar' ? 'منتج تالف / مكسور' : 'Damaged / Broken'}</option>
                                                    <option value="expired">{language === 'ar' ? 'منتهي الصلاحية' : 'Expired'}</option>
                                                    <option value="sample">{language === 'ar' ? 'عينة تجريبية' : 'Tester / Sample'}</option>
                                                    <option value="other">{language === 'ar' ? 'أخرى' : 'Other'}</option>
                                                </select>
                                            </div>
                                        </div>
                                        <div>
                                            <input
                                                type="text"
                                                placeholder={language === 'ar' ? 'ملاحظة إضافية (اختياري)...' : 'Notes...'}
                                                value={quickWasteNotes}
                                                onChange={(e) => setQuickWasteNotes(e.target.value)}
                                                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                            />
                                        </div>
                                        <Button
                                            type="button"
                                            variant="warning"
                                            onClick={handleModalQuickWaste}
                                            className="w-full justify-center py-2 text-xs font-bold"
                                        >
                                            <Flask size={14} />
                                            <span>{language === 'ar' ? 'خصم من المخزون وتوثيق الهالك' : 'Deduct & Record Waste'}</span>
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {/* TAB 4: Audit & Movement History */}
                            {settingsTab === 'history' && (
                                <div className="space-y-3 animate-fade-in">
                                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                                        <span className="font-bold">{language === 'ar' ? 'سجل حركات المخزون والمبيعات المسجلة لهذا الصنف:' : 'Recent Inventory Movements:'}</span>
                                        <span className="font-mono">
                                            {state.inventoryHistory.filter(h => h.itemId === settingsForm.id).length} {language === 'ar' ? 'حركة' : 'logs'}
                                        </span>
                                    </div>
                                    {(() => {
                                        const itemHistories = state.inventoryHistory
                                            .filter(h => h.itemId === settingsForm.id)
                                            .sort((a, b) => b.timestamp - a.timestamp)
                                            .slice(0, 20);

                                        if (itemHistories.length === 0) {
                                            return (
                                                <div className="text-center py-10 text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                                                    <Activity size={32} className="mx-auto mb-2 opacity-40" />
                                                    <p className="text-xs font-medium">{language === 'ar' ? 'لم تُسجل أي حركات جردية أو مبيعات لهذا الصنف حتى الآن' : 'No inventory movements recorded yet'}</p>
                                                </div>
                                            );
                                        }

                                        return (
                                            <div className="space-y-2 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                                                {itemHistories.map(h => {
                                                    const typeLabels: Record<string, { label: string; color: string }> = {
                                                        sale: { label: language === 'ar' ? 'مبيعات' : 'Sale', color: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
                                                        purchase: { label: language === 'ar' ? 'شراء وتوريد' : 'Purchase', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
                                                        adjustment: { label: language === 'ar' ? 'تسوية جردية' : 'Adjustment', color: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
                                                        refund: { label: language === 'ar' ? 'مرتجع' : 'Refund', color: 'bg-primary-50 text-primary-700 dark:bg-primary-950/60 dark:text-primary-300' },
                                                        transfer: { label: language === 'ar' ? 'تحويل فروع' : 'Transfer', color: 'bg-primary-50 text-primary-700 dark:bg-primary-950/60 dark:text-primary-300' },
                                                    };
                                                    const conf = typeLabels[h.type] || { label: h.type, color: 'bg-slate-100 text-slate-700' };
                                                    return (
                                                        <div key={h.id} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs">
                                                            <div className="flex items-center gap-2">
                                                                <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${conf.color}`}>
                                                                    {conf.label}
                                                                </span>
                                                                <div>
                                                                    <div className="font-semibold text-slate-800 dark:text-slate-100">{h.reason}</div>
                                                                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                                                        {new Date(h.timestamp).toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US')}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <div className="text-left font-mono">
                                                                <div className={`font-bold ${h.quantityChange > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                                                    {h.quantityChange > 0 ? `+${h.quantityChange}` : h.quantityChange} {language === 'ar' ? 'قطعة' : 'pcs'}
                                                                </div>
                                                                {h.totalValue ? (
                                                                    <div className="text-[10px] text-slate-400">
                                                                        {formatNumber(h.totalValue)} {t('egp')}
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        );
                                    })()}
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="flex items-center justify-between p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    const itm = state.items.find(i => i.id === settingsForm.id);
                                    if (itm) setItemToDelete(itm);
                                }}
                                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors"
                            >
                                <Trash2 size={15} />
                                <span>{language === 'ar' ? 'حذف الصنف' : 'Delete'}</span>
                            </button>

                            <div className="flex items-center gap-2.5">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => {
                                        setSelectedItemSettings(null);
                                        setSettingsForm(null);
                                    }}
                                    className="py-2 px-4 text-xs font-semibold"
                                >
                                    {t('cancel')}
                                </Button>
                                <Button
                                    type="button"
                                    variant="primary"
                                    onClick={() => handleSaveItemSettings()}
                                    className="flex items-center gap-1.5 py-2 px-5 text-xs font-bold shadow-sm"
                                >
                                    <Check size={16} />
                                    <span>{language === 'ar' ? 'حفظ كافة التعديلات' : 'Save Changes'}</span>
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Add / Edit Item Modal (مبسّط وسريع) */}
            {isItemModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-fade-in">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 w-full max-w-md overflow-hidden animate-scale-up max-h-[92vh] flex flex-col">
                        <div className="flex justify-between items-center px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
                            <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                                {itemForm.type === 'service' ? <Scissors size={18} className="text-primary-500" /> : <Package size={18} className="text-primary-500" />}
                                {editingItem
                                    ? (language === 'ar' ? `تعديل: ${editingItem.nameAr}` : `Edit: ${editingItem.nameAr}`)
                                    : (language === 'ar' ? 'إضافة صنف جديد' : 'Add New Item')}
                            </h3>
                            <button
                                type="button"
                                onClick={() => { setIsItemModalOpen(false); setShowAdvancedItemFields(false); }}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveItem} className="p-5 overflow-y-auto space-y-4">
                            {/* 1. نوع الصنف (منتج / خدمة) */}
                            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60">
                                <button
                                    type="button"
                                    onClick={() => setItemForm(prev => ({ ...prev, type: 'product', trackStock: true }))}
                                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                        itemForm.type === 'product'
                                            ? 'bg-primary-600 text-white shadow-xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <Package size={15} />
                                    <span>{language === 'ar' ? 'منتج (له مخزون)' : 'Product'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setItemForm(prev => ({ ...prev, type: 'service', trackStock: false, quantity: 0 }))}
                                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                        itemForm.type === 'service'
                                            ? 'bg-primary-600 text-white shadow-xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <Scissors size={15} />
                                    <span>{language === 'ar' ? 'خدمة صالون' : 'Service'}</span>
                                </button>
                            </div>

                            {/* 2. اسم الصنف */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                    {language === 'ar' ? 'اسم الصنف *' : 'Item Name *'}
                                </label>
                                <input
                                    type="text"
                                    required
                                    autoFocus
                                    placeholder={itemForm.type === 'service'
                                        ? (language === 'ar' ? 'مثال: قص شعر وتدريج' : 'e.g. Classic Haircut')
                                        : (language === 'ar' ? 'مثال: شامبو كرياتين 500 مل' : 'e.g. Keratin Shampoo')}
                                    value={itemForm.nameAr}
                                    onChange={(e) => setItemForm(prev => ({ ...prev, nameAr: e.target.value }))}
                                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                />
                            </div>

                            {/* 3. السعر التجاري (سعر الشراء) + سعر البيع */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                        {language === 'ar' ? 'السعر التجاري (سعر الشراء)' : 'Commercial Cost (Buy)'}
                                    </label>
                                    <input
                                        type="number"
                                        step="0.5"
                                        min="0"
                                        placeholder="0"
                                        value={itemForm.cost || ''}
                                        onChange={(e) => setItemForm(prev => ({ ...prev, cost: parseFloat(e.target.value) || 0 }))}
                                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500 font-mono font-bold"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                        {language === 'ar' ? 'سعر البيع (ج.م) *' : 'Sale Price (EGP) *'}
                                    </label>
                                    <input
                                        type="number"
                                        step="0.5"
                                        min="0"
                                        required
                                        placeholder="0"
                                        value={itemForm.price || ''}
                                        onChange={(e) => setItemForm(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500 font-mono font-bold"
                                    />
                                </div>
                            </div>

                            {/* الكمية أسفلهما للمنتج */}
                            {itemForm.type === 'product' && (
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                        {language === 'ar' ? 'الكمية *' : 'Quantity *'}
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        required={itemForm.trackStock}
                                        value={itemForm.quantity}
                                        onChange={(e) => setItemForm(prev => ({ ...prev, quantity: Math.max(0, parseInt(e.target.value) || 0) }))}
                                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500 font-mono font-bold"
                                    />
                                </div>
                            )}

                            {/* 4. خيارات إضافية مطوية افتراضياً لتبسيط الواجهة */}
                            <div className="pt-1">
                                <button
                                    type="button"
                                    onClick={() => setShowAdvancedItemFields(prev => !prev)}
                                    className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                >
                                    <span>
                                        {showAdvancedItemFields
                                            ? (language === 'ar' ? 'إخفاء التفاصيل الإضافية' : 'Hide Advanced Options')
                                            : (language === 'ar' ? '+ تفاصيل إضافية (التصنيف، الباركود، الصلاحية...)' : '+ Advanced (Category, Barcode, Expiry...)')}
                                    </span>
                                    <span className="text-[11px] text-slate-400">{showAdvancedItemFields ? '▲' : '▼'}</span>
                                </button>

                                {showAdvancedItemFields && (
                                    <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3 animate-fade-in">
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                                    {language === 'ar' ? 'التصنيف' : 'Category'}
                                                </label>
                                                <select
                                                    value={itemForm.categoryId}
                                                    onChange={(e) => setItemForm(prev => ({ ...prev, categoryId: e.target.value }))}
                                                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                                >
                                                    <option value="">{language === 'ar' ? 'بدون تصنيف' : 'No Category'}</option>
                                                    {state.categories.map(c => (
                                                        <option key={c.id} value={c.id}>
                                                            {language === 'ar' ? c.nameAr : c.nameEn}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                                    {language === 'ar' ? 'الاسم بالإنجليزية' : 'English Name'}
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="Optional..."
                                                    value={itemForm.nameEn}
                                                    onChange={(e) => setItemForm(prev => ({ ...prev, nameEn: e.target.value }))}
                                                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1 flex justify-between items-center">
                                                <span>{language === 'ar' ? 'الباركود' : 'Barcode'}</span>
                                                <button
                                                    type="button"
                                                    onClick={handleGenerateBarcode}
                                                    className="text-[11px] text-primary-500 hover:underline font-semibold cursor-pointer"
                                                >
                                                    {language === 'ar' ? 'توليد تلقائي' : 'Auto Generate'}
                                                </button>
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="20xxxxxxxxx"
                                                value={itemForm.barcode}
                                                onChange={(e) => setItemForm(prev => ({ ...prev, barcode: e.target.value }))}
                                                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500 font-mono"
                                            />
                                        </div>

                                        {itemForm.type === 'product' && (
                                            <>
                                                <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-700/70">
                                                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                                        {language === 'ar' ? 'تتبع نقص المخزون' : 'Track Stock'}
                                                    </span>
                                                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-primary-500">
                                                        <input
                                                            type="checkbox"
                                                            checked={itemForm.trackStock}
                                                            onChange={(e) => setItemForm(prev => ({ ...prev, trackStock: e.target.checked }))}
                                                            className="w-4 h-4 rounded accent-primary-600"
                                                        />
                                                        <span>{language === 'ar' ? 'مفعّل' : 'Enabled'}</span>
                                                    </label>
                                                </div>

                                                {itemForm.trackStock && (
                                                    <div className="grid grid-cols-3 gap-2">
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                                                {language === 'ar' ? 'حد التنبيه' : 'Alert At'}
                                                            </label>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={itemForm.alertThreshold}
                                                                onChange={(e) => setItemForm(prev => ({ ...prev, alertThreshold: Math.max(0, parseInt(e.target.value) || 0) }))}
                                                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                                                {language === 'ar' ? 'الصلاحية' : 'Expiry'}
                                                            </label>
                                                            <input
                                                                type="date"
                                                                value={itemForm.expiryDate || ''}
                                                                onChange={(e) => setItemForm(prev => ({ ...prev, expiryDate: e.target.value }))}
                                                                className="w-full px-2 py-1.5 text-[11px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                                                {language === 'ar' ? 'رقم الدفعة' : 'Batch #'}
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={itemForm.batchNumber || ''}
                                                                onChange={(e) => setItemForm(prev => ({ ...prev, batchNumber: e.target.value }))}
                                                                placeholder="BATCH-01"
                                                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                                                            />
                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* أزرار الحفظ والإلغاء */}
                            <div className="flex gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                                <Button type="submit" variant="primary" className="flex-1 justify-center py-2.5 text-sm font-bold shadow-xs !bg-primary-600 hover:!bg-primary-700 !text-white !border-primary-600">
                                    <Check size={16} />
                                    {language === 'ar' ? 'حفظ الصنف' : 'Save Item'}
                                </Button>
                                <Button type="button" variant="secondary" onClick={() => { setIsItemModalOpen(false); setShowAdvancedItemFields(false); }} className="py-2.5 text-sm">
                                    {t('cancel')}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete Item Confirmation Modal */}
            {itemToDelete && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-fade-in">
                    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-sm overflow-hidden animate-scale-up p-5 text-center space-y-4">
                        <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                            <Trash2 size={24} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                                {language === 'ar' ? 'تأكيد حذف الصنف' : 'Confirm Delete Item'}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                                {language === 'ar'
                                    ? `هل أنت متأكد من حذف "${itemToDelete.nameAr || itemToDelete.nameEn}"؟ سيتم حذفه من المخزون وقائمة الفاتورة فوراً.`
                                    : `Are you sure you want to delete "${itemToDelete.nameAr}"? It will be removed from inventory and invoices immediately.`}
                            </p>
                        </div>
                        <div className="flex gap-2.5 pt-2">
                            <Button 
                                type="button" 
                                variant="danger" 
                                onClick={confirmDeleteItem}
                                className="flex-1 justify-center py-2 text-sm font-bold"
                            >
                                {language === 'ar' ? 'نعم، حذف نهائي' : 'Yes, Delete'}
                            </Button>
                            <Button 
                                type="button" 
                                variant="secondary" 
                                onClick={() => setItemToDelete(null)}
                                className="py-2 text-sm"
                            >
                                {t('cancel')}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Waste / Internal Consumption Modal */}
            {wasteModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-fade-in">
                    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-md overflow-hidden animate-scale-up">
                        <div className="flex justify-between items-center p-4 border-b border-slate-200 dark:border-slate-700 bg-rose-50/50 dark:bg-rose-950/20">
                            <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                <Flask size={18} className="text-rose-600" />
                                {language === 'ar' ? 'تسجيل استهلاك صالون / هالك' : 'Record Internal Consumption / Waste'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setWasteModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleRecordWaste} className="p-4 space-y-3.5">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    {language === 'ar' ? 'اختر المنتج من المخزون' : 'Select Product'} *
                                </label>
                                <select
                                    required
                                    value={wasteItemId}
                                    onChange={(e) => setWasteItemId(e.target.value)}
                                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                >
                                    <option value="">{language === 'ar' ? '-- اختر منتجاً --' : '-- Select Item --'}</option>
                                    {state.items.filter(i => i.type === 'product').map(item => (
                                        <option key={item.id} value={item.id}>
                                            {language === 'ar' ? item.nameAr : item.nameEn} {item.trackStock ? `(المتاح: ${item.quantity})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                        {language === 'ar' ? 'الكمية المستهلكة' : 'Quantity'} *
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        required
                                        value={wasteQty}
                                        onChange={(e) => setWasteQty(parseInt(e.target.value) || 1)}
                                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500 font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                        {language === 'ar' ? 'السبب' : 'Reason'} *
                                    </label>
                                    <select
                                        value={wasteReason}
                                        onChange={(e) => setWasteReason(e.target.value)}
                                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                    >
                                        <option value="internal_use">{language === 'ar' ? 'استهلاك صالون داخلي' : 'Internal Salon Use'}</option>
                                        <option value="damaged">{language === 'ar' ? 'منتج تالف / مكسور' : 'Damaged / Broken'}</option>
                                        <option value="expired">{language === 'ar' ? 'منتهي الصلاحية' : 'Expired'}</option>
                                        <option value="sample">{language === 'ar' ? 'عينة تجريبية' : 'Tester / Sample'}</option>
                                        <option value="other">{language === 'ar' ? 'أخرى' : 'Other'}</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    {language === 'ar' ? 'ملاحظات وتفاصيل إضافية' : 'Additional Notes'}
                                </label>
                                <input
                                    type="text"
                                    placeholder={language === 'ar' ? 'مثال: شامبو غسيل كوافير أو كسر زجاجة...' : 'Notes...'}
                                    value={wasteNotes}
                                    onChange={(e) => setWasteNotes(e.target.value)}
                                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500"
                                />
                            </div>

                            <div className="flex gap-2 pt-2">
                                <Button type="submit" variant="warning" className="flex-1 justify-center py-2 text-sm font-semibold">
                                    {language === 'ar' ? 'خصم من المخزون وتوثيق' : 'Deduct & Log'}
                                </Button>
                                <Button type="button" variant="secondary" onClick={() => setWasteModalOpen(false)} className="py-2 text-sm">
                                    {t('cancel')}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Barcode Print Setup Modal */}
            {barcodeModalItem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-fade-in">
                    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-sm overflow-hidden animate-scale-up">
                        <div className="flex justify-between items-center p-4 border-b border-slate-200 dark:border-slate-700">
                            <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                <Printer size={18} className="text-primary-500" />
                                {language === 'ar' ? 'طباعة ملصق الباركود' : 'Print Barcode Label'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setBarcodeModalItem(null)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <div className="p-4 space-y-4">
                            <div className="p-3 bg-slate-50 dark:bg-slate-700/50 rounded-lg text-center space-y-1">
                                <div className="font-bold text-sm text-slate-800 dark:text-slate-100">
                                    {language === 'ar' ? barcodeModalItem.nameAr : barcodeModalItem.nameEn}
                                </div>
                                <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                                    {barcodeModalItem.barcode || String(barcodeModalItem.id || '').slice(0, 8)}
                                </div>
                                <div 
                                    className="p-2 bg-white rounded-lg border border-slate-200 shadow-sm flex items-center justify-center my-2 overflow-hidden"
                                    dangerouslySetInnerHTML={{ __html: generateCode128Svg(barcodeModalItem.barcode || String(barcodeModalItem.id || '').slice(0, 8), { height: 46, moduleWidth: 1.6, showText: true, fontSize: 10 }) }}
                                />
                                <div className="font-bold text-primary-600 dark:text-primary-400 text-sm">
                                    {barcodeModalItem.price} {t('egp')}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    {language === 'ar' ? 'عدد النسخ (الملصقات)' : 'Number of copies'}
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    value={barcodeLabelCount}
                                    onChange={(e) => setBarcodeLabelCount(Math.max(1, parseInt(e.target.value) || 1))}
                                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-primary-500 font-mono"
                                />
                            </div>

                            <div className="flex gap-2 pt-2">
                                <Button 
                                    onClick={() => handlePrintBarcode(barcodeModalItem)} 
                                    variant="primary" 
                                    className="flex-1 justify-center py-2 text-sm font-semibold"
                                >
                                    <Printer size={16} className="inline mr-1" />
                                    {language === 'ar' ? 'طباعة الملصقات' : 'Print Labels'}
                                </Button>
                                <Button 
                                    variant="secondary" 
                                    onClick={() => setBarcodeModalItem(null)} 
                                    className="py-2 text-sm"
                                >
                                    {t('cancel')}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
