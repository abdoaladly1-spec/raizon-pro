import React, { useMemo, useState } from 'react';
import {
  Building2,
  MapPin,
  Clock,
  Check,
  ArrowLeft,
  Layers,
  Sun,
  Moon,
  LogOut,
  Receipt,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Branch, Invoice, ThemeMode, User } from '../types';
import { fmtMoney, invoiceAmount, parseInvoiceDate } from '../lib/formatters';

export const ALL_BRANCHES_ID = 'all';

export function invoiceMatchesBranch(
  inv: Invoice,
  branchId: string,
  branches: Branch[],
): boolean {
  if (!branchId || branchId === ALL_BRANCHES_ID) return true;
  const target = branches.find((b) => b.id === branchId);
  if (!target) return true;

  const targetId = String(target.id).trim().toLowerCase();
  const targetName = target.name.trim().toLowerCase();

  const invBranchId = String(inv.branch_id ?? inv.location_id ?? '').trim().toLowerCase();
  if (invBranchId && invBranchId === targetId) return true;

  const invBranchName = String(inv.branch_name || inv.device_name || '').trim().toLowerCase();
  if (invBranchName && (invBranchName === targetName || invBranchName.includes(targetName) || targetName.includes(invBranchName))) {
    return true;
  }

  // Legacy POS rows without a specific branch tag belong to the primary branch
  const isUntaggedOrMain =
    !invBranchId &&
    (!invBranchName ||
      invBranchName === 'main store' ||
      invBranchName === 'main branch' ||
      invBranchName === 'الفرع الرئيسي');
  if (isUntaggedOrMain && branches[0]?.id === target.id) {
    return true;
  }

  return false;
}

interface BranchSelectionScreenProps {
  user: User;
  salonName?: string;
  branches: Branch[];
  invoices: Invoice[];
  initialBranchId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onConfirmBranch: (branchId: string) => void;
  onLogout: () => void;
}

export const BranchSelectionScreen: React.FC<BranchSelectionScreenProps> = ({
  user,
  salonName,
  branches,
  invoices,
  initialBranchId,
  theme,
  onToggleTheme,
  onConfirmBranch,
  onLogout,
}) => {
  const validInitial =
    initialBranchId === ALL_BRANCHES_ID || branches.some((b) => b.id === initialBranchId)
      ? initialBranchId
      : ALL_BRANCHES_ID;

  const [selectedId, setSelectedId] = useState<string>(validInitial);

  const statsByBranch = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfTomorrow = new Date(startOfToday);
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

    const calc = (branchId: string) => {
      let todaySales = 0;
      let totalSales = 0;
      let invoiceCount = 0;
      let todayCount = 0;

      invoices.forEach((inv) => {
        if (!invoiceMatchesBranch(inv, branchId, branches)) return;
        const amt = invoiceAmount(inv);
        totalSales += amt;
        invoiceCount += 1;
        const d = parseInvoiceDate(inv);
        if (d && d >= startOfToday && d < startOfTomorrow) {
          todaySales += amt;
          todayCount += 1;
        }
      });

      return { todaySales, totalSales, invoiceCount, todayCount };
    };

    const map = new Map<string, ReturnType<typeof calc>>();
    map.set(ALL_BRANCHES_ID, calc(ALL_BRANCHES_ID));
    branches.forEach((b) => map.set(b.id, calc(b.id)));
    return map;
  }, [invoices, branches]);

  const allStats = statsByBranch.get(ALL_BRANCHES_ID) || {
    todaySales: 0,
    totalSales: 0,
    invoiceCount: 0,
    todayCount: 0,
  };

  const selectedLabel =
    selectedId === ALL_BRANCHES_ID
      ? 'كل الفروع'
      : branches.find((b) => b.id === selectedId)?.name || 'كل الفروع';

  return (
    <div className="min-h-screen bg-[#FAFAFB] dark:bg-[#050608] text-zinc-950 dark:text-[#F8F9FA] flex flex-col transition-colors">
      {/* Minimal Top Bar */}
      <header className="h-16 lg:h-[74px] border-b border-zinc-200/80 dark:border-white/[0.07] bg-white/85 dark:bg-[#090B0F]/85 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-zinc-950 dark:bg-[#131720] border border-zinc-800/80 dark:border-white/10 p-1.5 flex items-center justify-center shrink-0">
              <img src="/icon.png" alt="Flare One" className="w-full h-full object-contain scale-105" />
            </div>
            <span
              dir="ltr"
              className="font-numeric text-lg font-extrabold text-zinc-950 dark:text-white whitespace-nowrap shrink-0"
            >
              Flare One
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-w-[40px] min-h-[40px] rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#10131A] text-zinc-600 dark:text-zinc-300 hover:text-[#FF5A1F] flex items-center justify-center cursor-pointer transition-colors"
              aria-label="غيّر شكل الموقع"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#10131A] text-zinc-600 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Selection Workspace */}
      <main className="flex-1 flex flex-col justify-center max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-8"
        >
          {/* Intro Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-xl">
              <p className="text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                أهلاً بيك يا {(user.name || '').trim().split(/\s+/)[0] || user.name} · بوابة الإدارة
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white [text-wrap:balance]">
                اختار الفرع اللي عايز تتابع بياناته
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                حدد فرع واحد علشان تشوف مبيعاته وفواتيره ومخزنه لوحده، أو اختار كل الفروع لنظرة شاملة على الصالون.
              </p>
            </div>

            <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-2 shrink-0">
              <span>الفروع المتاحة</span>
              <span aria-hidden="true">·</span>
              <span className="font-numeric font-bold text-zinc-900 dark:text-white">
                {branches.length} فروع
              </span>
            </div>
          </div>

          {/* All Branches Executive Option */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.992 }}
            onClick={() => setSelectedId(ALL_BRANCHES_ID)}
            onDoubleClick={() => onConfirmBranch(ALL_BRANCHES_ID)}
            className={`w-full rounded-2xl p-5 sm:p-6 border text-right transition-all cursor-pointer ${
              selectedId === ALL_BRANCHES_ID
                ? 'bg-[#FF5A1F]/[0.05] dark:bg-[#FF5A1F]/[0.08] border-[#FF5A1F] ring-2 ring-[#FF5A1F]/20'
                : 'bg-white dark:bg-[#0B0D11] border-zinc-200 dark:border-white/[0.08] hover:border-zinc-300 dark:hover:border-white/20'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4 min-w-0">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    selectedId === ALL_BRANCHES_ID
                      ? 'bg-[#FF5A1F] text-white'
                      : 'bg-zinc-100 dark:bg-[#14171F] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  <Layers className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white">
                      كل الفروع (إدارة شاملة)
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                    عرض إجمالي المبيعات، الفواتير، وأشطر الحلاقين لكل فروع {salonName || 'الصالون'} في شاشة واحدة.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 border-zinc-100 dark:border-zinc-800/80 shrink-0">
                <div className="text-right sm:text-left">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">مبيعات النهاردة</p>
                  <p className="font-numeric text-lg font-extrabold text-zinc-900 dark:text-white mt-0.5">
                    {fmtMoney(allStats.todaySales)}{' '}
                    <span className="text-xs font-medium text-zinc-500">ج.م</span>
                  </p>
                </div>

                <div className="h-8 w-px bg-zinc-200 dark:bg-zinc-800 hidden sm:block" />

                <div className="text-right sm:text-left">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">إجمالي الفواتير</p>
                  <p className="font-numeric text-base font-bold text-zinc-700 dark:text-zinc-200 mt-0.5">
                    {fmtMoney(allStats.invoiceCount)} فاتورة
                  </p>
                </div>

                <div
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    selectedId === ALL_BRANCHES_ID
                      ? 'border-[#FF5A1F] bg-[#FF5A1F] text-white'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {selectedId === ALL_BRANCHES_ID && <Check className="w-3.5 h-3.5" />}
                </div>
              </div>
            </div>
          </motion.button>

          {/* Individual Branches Grid */}
          <div className="space-y-3">
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              أو اختار فرع معين
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {branches.map((branch) => {
                const active = selectedId === branch.id;
                const bStats = statsByBranch.get(branch.id) || {
                  todaySales: 0,
                  totalSales: 0,
                  invoiceCount: 0,
                  todayCount: 0,
                };

                return (
                  <motion.button
                    key={branch.id}
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => setSelectedId(branch.id)}
                    onDoubleClick={() => onConfirmBranch(branch.id)}
                    className={`rounded-2xl p-5 border text-right flex flex-col justify-between gap-5 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#FF5A1F]/[0.05] dark:bg-[#FF5A1F]/[0.08] border-[#FF5A1F] ring-2 ring-[#FF5A1F]/20'
                        : 'bg-white dark:bg-[#0B0D11] border-zinc-200 dark:border-white/[0.08] hover:border-zinc-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            active
                              ? 'bg-[#FF5A1F] text-white'
                              : 'bg-zinc-100 dark:bg-[#14171F] text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          <Building2 className="w-5 h-5" />
                        </div>

                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors mt-0.5 ${
                            active
                              ? 'border-[#FF5A1F] bg-[#FF5A1F] text-white'
                              : 'border-zinc-300 dark:border-zinc-700'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                          فرع {branch.name}
                        </h3>
                        <div className="mt-1.5 space-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                          <p className="flex items-center gap-1.5 truncate">
                            <MapPin className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                            <span className="truncate">{branch.address}</span>
                          </p>
                          <p className="flex items-center gap-1.5 truncate">
                            <Clock className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                            <span className="truncate">{branch.hours}</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3.5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="text-zinc-500 dark:text-zinc-400 block">مبيعات النهاردة</span>
                        <span className="font-numeric font-bold text-sm text-zinc-900 dark:text-white">
                          {fmtMoney(bStats.todaySales)} ج.م
                        </span>
                      </div>
                      <div className="text-left">
                        <span className="text-zinc-500 dark:text-zinc-400 flex items-center justify-end gap-1">
                          <Receipt className="w-3 h-3" />
                          <span>الفواتير</span>
                        </span>
                        <span className="font-numeric font-semibold text-zinc-700 dark:text-zinc-200">
                          {fmtMoney(bStats.invoiceCount)} فاتورة
                        </span>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Bottom Confirmation Action Bar */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-t border-zinc-200/80 dark:border-zinc-800/80">
            <div className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 pt-2 sm:pt-0">
              الفرع المختار دلوقتي:{' '}
              <strong className="text-zinc-900 dark:text-white font-bold">
                {selectedId === ALL_BRANCHES_ID ? selectedLabel : `فرع ${selectedLabel}`}
              </strong>
            </div>

            <button
              type="button"
              onClick={() => onConfirmBranch(selectedId)}
              className="min-h-[48px] px-7 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(255,90,31,0.25)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>دخول لوحة التحكم</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      </main>
    </div>
  );
};
