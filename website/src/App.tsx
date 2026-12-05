import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Receipt,
  Package,
  Bell,
  CalendarDays,
  Sun,
  Moon,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
  X,
  Building2,
  ChevronDown,
  SlidersHorizontal,
  UserRound,
  ChevronRight,
  Sparkles,
  Plus,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  DesktopNavTabs,
  MobileNavTabs,
  NavTabHeaderAccent,
  NavTabHeaderTitle,
  NavTabTransitionStage,
  type NavTabItem,
} from './components/NavTabs';
import type {
  AppNotification,
  Branch,
  ErrorPageMode,
  InventoryItem,
  Invoice,
  NavTab,
  PromoItem,
  Reservation,
  SalonBookingSettings,
  SalonProfile,
  StaffMember,
  ThemeMode,
  ToastMessage,
  User,
} from './types';
import {
  cacheSalonConfigLocally,
  decideReservationOnServer,
  DEFAULT_SERVICES,
  deletePromotionOnServer,
  fetchAdminOverviewFromServer,
  fetchAdminReservationsFromServer,
  fetchCustomerOverviewFromServer,
  fetchPublicPromotions,
  fetchPublicSalonDirectoryOnce,
  logoutFromServer,
  markCustomerNotificationsReadOnServer,
  mergeReservationLists,
  mergeSyncedCashierInventory,
  POS_SYNC_CHANNEL_NAME,
  readCachedSalonConfig,
  readLocalCashierState,
  saveBookingSettingsOnServer,
  savePromotionOnServer,
  syncReservationToCashierLocalOnly,
  syncStockItemToCashierAndCloud,
} from './lib/supabase';
import {
  clearAuthToken,
  clearLegacyClientAuthStorage,
  isAuthorizedStaffRole,
  isCustomerRole,
  setAuthToken,
} from './lib/security';
import {
  clearUserAuthCookie,
  loadUserAuthCookie,
  saveUserAuthCookie,
} from './lib/cookies';
import {
  formatAppointmentDate,
  formatAppointmentTime,
  invoiceAmount,
  isSameLocalDay,
  localDateKey,
  parseAppointmentEpoch,
  parseInvoiceDate,
  playChime,
} from './lib/formatters';
import { AuthScreen } from './components/AuthScreen';
import { CustomerHomePage } from './components/CustomerHomePage';
import { CustomerAuthModal } from './components/CustomerAuthModal';
import { DashboardView } from './components/DashboardView';
import { InvoicesView } from './components/InvoicesView';
import { StockView } from './components/StockView';
import { NotificationsView } from './components/NotificationsView';
import { BookingView } from './components/BookingView';
import { SystemManagementView } from './components/SystemManagementView';
import { ProfileModal } from './components/ProfileModal';
import { ErrorPageView } from './components/ErrorPages';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  ALL_BRANCHES_ID,
  BranchSelectionScreen,
  invoiceMatchesBranch,
} from './components/BranchSelectionScreen';
import { BranchSwitcherModal } from './components/BranchSwitcherModal';

const THEME_STORAGE_KEY = 'raizon_web_theme';
const NOTIF_STORAGE_KEY = 'raizon_notifications';
const MANAGED_BRANCH_STORAGE_KEY = 'raizon_managed_branch_id';

// Private unadvertised admin portal route (public /login returns 404)
const SECRET_PORTAL_PATH = '/f1-gate';
const SECRET_PORTAL_HASH = '#f1-gate';

function isSecretPortalLocation(path: string, hash: string): boolean {
  const cleanPath = path.toLowerCase().replace(/\/+$/, '') || '/';
  const cleanHash = hash.toLowerCase();
  return (
    cleanPath === SECRET_PORTAL_PATH ||
    cleanPath.endsWith(SECRET_PORTAL_PATH) ||
    cleanHash === SECRET_PORTAL_HASH
  );
}

function isValidAppPath(rawPath: string): boolean {
  const p = rawPath.toLowerCase().replace(/\/+$/, '') || '/';
  return (
    p === '/' ||
    p === '/index.html' ||
    p === '/web_app' ||
    p === '/web_app/index.html' ||
    p.endsWith('/web_app') ||
    p.endsWith('/index.html')
  );
}

function detectInitialLoginRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return isSecretPortalLocation(window.location.pathname, window.location.hash);
}

function detectInitialErrorMode(): ErrorPageMode {
  if (typeof window === 'undefined') return 'none';
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  if (hash === '#403' || hash === '#/403' || path === '/403' || path === '/403.html') return '403';
  if (hash === '#404' || hash === '#/404' || path === '/404' || path === '/404.html') return '404';
  if (!isValidAppPath(path) && !isSecretPortalLocation(path, hash)) {
    return '404';
  }
  return 'none';
}

function getStockQty(item: InventoryItem): number {
  return Number(item.quantity ?? item.stock ?? 0);
}

function getStockMin(item: InventoryItem): number {
  return Number(item.min_stock ?? item.alert_threshold ?? 3);
}

function isLowStock(item: InventoryItem): boolean {
  if (item.type === 'service' || item.track_stock === false) return false;
  return getStockQty(item) <= getStockMin(item);
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });

  const [sessionReady, setSessionReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [showLoginPage, setShowLoginPage] = useState<boolean>(() => detectInitialLoginRoute());
  const [errorPageMode, setErrorPageMode] = useState<ErrorPageMode>(() => detectInitialErrorMode());

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [tabDirection, setTabDirection] = useState<number>(1);
  const activeTabRef = useRef<NavTab>('dashboard');
  const [bookingSubTab, setBookingSubTab] = useState<'new' | 'inquire'>('inquire');
  const [profileOpen, setProfileOpen] = useState(false);

  // Managed Branch State — gate opens on every admin entry
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() => {
    try {
      return localStorage.getItem(MANAGED_BRANCH_STORAGE_KEY) || ALL_BRANCHES_ID;
    } catch {
      return ALL_BRANCHES_ID;
    }
  });
  const [branchGatePending, setBranchGatePending] = useState<boolean>(true);
  const [branchSwitcherOpen, setBranchSwitcherOpen] = useState<boolean>(false);

  // Domain Data State — instant local render + 12h cached DB directory for registered salon & branches
  const initialSalonCfg = useMemo(() => readCachedSalonConfig(), []);
  const [salonProfile, setSalonProfile] = useState<SalonProfile>(initialSalonCfg.salonProfile);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [debtTotal, setDebtTotal] = useState<number>(0);
  const [allItems, setAllItems] = useState<InventoryItem[]>([]);
  const [stockSyncSource, setStockSyncSource] = useState<'local_pos' | 'cloud' | 'invoices'>('cloud');
  const [branches, setBranches] = useState<Branch[]>(initialSalonCfg.branches);
  const [staff, setStaff] = useState<StaffMember[]>(initialSalonCfg.staff);
  const [bookingSettings, setBookingSettings] = useState<SalonBookingSettings>(
    initialSalonCfg.settings,
  );
  const [allReservations, setAllReservations] = useState<Reservation[]>([]);
  const [customerReservations, setCustomerReservations] = useState<Reservation[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [promotions, setPromotions] = useState<PromoItem[]>([]);
  const [customerAuthOpen, setCustomerAuthOpen] = useState(false);
  const [customerAuthMode, setCustomerAuthMode] = useState<'login' | 'register'>('login');
  const [postAuthBookingIntent, setPostAuthBookingIntent] = useState<{
    goToBooking?: boolean;
    branchId?: string;
  } | null>(null);
  const [preselectedBookingBranchId, setPreselectedBookingBranchId] = useState<string | undefined>(
    undefined,
  );
  const [bookingBranchSelectNonce, setBookingBranchSelectNonce] = useState(0);
  const [showGuestBooking, setShowGuestBooking] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('—');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return window.Notification.permission;
  });

  const syncInFlightRef = useRef(false);
  const knownPendingIdsRef = useRef<Set<string>>(new Set());
  const knownCustomerNotifIdsRef = useRef<Set<string>>(new Set());
  const customerNotifBootstrappedRef = useRef(false);

  const isManager = isAuthorizedStaffRole(user?.role);
  const isCustomer = isCustomerRole(user?.role);

  // Apply theme to <html> and <meta name="theme-color">
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#050608' : '#FAFAFB');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Toast helper
  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    [],
  );

  // Restore authenticated user session from cookie on mount
  useEffect(() => {
    try {
      const saved = loadUserAuthCookie();
      if (saved && saved.user && saved.token) {
        if (!saved.expiresAt || saved.expiresAt > Date.now()) {
          setAuthToken(saved.token, saved.expiresAt);
          setUser(saved.user);
          setShowLoginPage(false);
          setErrorPageMode('none');
          setBranchGatePending(false);
        } else {
          clearUserAuthCookie();
          clearAuthToken();
        }
      }
    } catch {
      // ignore restoration error
    } finally {
      setSessionReady(true);
    }
  }, []);

  // Load registered salon name, branch location & active offers/announcements on mount
  useEffect(() => {
    let mounted = true;
    const loadPublic = async (forceFresh = false) => {
      try {
        const [cfg, promoRes] = await Promise.all([
          fetchPublicSalonDirectoryOnce(forceFresh),
          fetchPublicPromotions(),
        ]);
        if (!mounted) return;
        setSalonProfile(cfg.salonProfile);
        setBranches(cfg.branches);
        setStaff(cfg.staff);
        setBookingSettings(cfg.settings);
        if (promoRes.ok && Array.isArray(promoRes.data?.promotions)) {
          setPromotions(promoRes.data.promotions);
        }
      } catch {
        // fallback stays on cached/local config
      }
    };
    void loadPublic(false);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadPublic(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Listen for browser navigation (hidden secret portal route, #403, #404)
  useEffect(() => {
    const syncRoute = () => {
      const hash = window.location.hash.toLowerCase();
      const path = window.location.pathname.toLowerCase();
      if (hash === '#403' || hash === '#/403' || path === '/403' || path === '/403.html') {
        setErrorPageMode('403');
      } else if (hash === '#404' || hash === '#/404' || path === '/404' || path === '/404.html') {
        setErrorPageMode('404');
      } else if (isSecretPortalLocation(path, hash)) {
        setErrorPageMode('none');
        setShowLoginPage(true);
      } else if (!isValidAppPath(path)) {
        setErrorPageMode('404');
        setShowLoginPage(false);
      } else {
        setErrorPageMode('none');
        setShowLoginPage(false);
      }
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const openSecretPortal = useCallback(() => {
    setErrorPageMode('none');
    setShowLoginPage(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Silent owner keyboard shortcut (Ctrl+Shift+L or Alt+Shift+F) when logged out
  useEffect(() => {
    if (user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isCtrlShiftL = (e.ctrlKey || e.metaKey) && e.shiftKey && key === 'l';
      const isAltShiftF = e.altKey && e.shiftKey && key === 'f';
      if (isCtrlShiftL || isAltShiftF) {
        e.preventDefault();
        openSecretPortal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, openSecretPortal]);

  const navigateToCustomerHome = useCallback(() => {
    setShowLoginPage(false);
    try {
      if (window.location.pathname !== '/' || window.location.hash) {
        window.history.replaceState(null, '', '/');
      }
    } catch {
      window.location.hash = '';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Resolve active branch object & labels
  const activeBranch = useMemo(
    () =>
      selectedBranchId === ALL_BRANCHES_ID
        ? null
        : branches.find((b) => b.id === selectedBranchId) || null,
    [selectedBranchId, branches],
  );

  const managedBranchLabel = activeBranch ? `فرع ${activeBranch.name}` : 'كل الفروع';

  // Scope invoices & stock items to the selected branch
  const branchInvoices = useMemo(() => {
    if (!isManager || selectedBranchId === ALL_BRANCHES_ID) return invoices;
    return invoices.filter((inv) => invoiceMatchesBranch(inv, selectedBranchId, branches));
  }, [invoices, isManager, selectedBranchId, branches]);

  const branchItems = useMemo(() => {
    if (!isManager || selectedBranchId === ALL_BRANCHES_ID || !activeBranch) return allItems;
    const targetId = String(activeBranch.id).trim().toLowerCase();
    const targetName = activeBranch.name.trim().toLowerCase();
    return allItems.filter((item) => {
      const itemBranchId = String(item.branch_id ?? '').trim().toLowerCase();
      const itemBranchName = String(item.branch_name ?? '').trim().toLowerCase();
      if (!itemBranchId && !itemBranchName) return true;
      return (
        (itemBranchId && itemBranchId === targetId) ||
        (itemBranchName && (itemBranchName === targetName || itemBranchName.includes(targetName)))
      );
    });
  }, [allItems, isManager, selectedBranchId, activeBranch]);

  // Compute low stock items for the active branch
  const lowStockItems = useMemo(() => branchItems.filter(isLowStock), [branchItems]);

  // Scope reservations to the active managed branch
  const branchReservations = useMemo(() => {
    if (!isManager || selectedBranchId === ALL_BRANCHES_ID || !activeBranch) return allReservations;
    const targetId = String(activeBranch.id).trim().toLowerCase();
    const targetName = activeBranch.name.trim().toLowerCase();
    return allReservations.filter((res) => {
      const resBranchId = String(res.branch_id ?? '').trim().toLowerCase();
      const resBranchName = String(res.branch_name ?? '').trim().toLowerCase();
      if (!resBranchId && !resBranchName) return true;
      return (
        (resBranchId && resBranchId === targetId) ||
        (resBranchName && (resBranchName === targetName || resBranchName.includes(targetName)))
      );
    });
  }, [allReservations, isManager, selectedBranchId, activeBranch]);

  const pendingReservations = useMemo(
    () => branchReservations.filter((r) => r.status === 'pending'),
    [branchReservations],
  );

  // Role-scoped unread notifications count
  const unreadNotifCount = useMemo(() => {
    if (!user) return 0;
    const custPhone = (user.phone || '').trim();
    return notifications.filter((n) => {
      if (n.read) return false;
      if (!isManager) {
        if (n.type !== 'booking' && n.type !== 'system') return false;
        if (n.phone && custPhone && n.phone !== custPhone) return false;
      }
      return true;
    }).length;
  }, [notifications, user, isManager]);

  // Persist notifications safely
  const saveNotifications = useCallback((list: AppNotification[]) => {
    const trimmed = list.slice(0, 60);
    setNotifications(trimmed);
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore quota errors
    }
  }, []);

  const addNotification = useCallback(
    (entry: Omit<AppNotification, 'id' | 'time' | 'read'>) => {
      const now = new Date();
      const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const newNotif: AppNotification = {
        ...entry,
        id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        time: `النهاردة · ${timeLabel}`,
        read: false,
      };
      setNotifications((prev) => {
        const next = [newNotif, ...prev].slice(0, 60);
        try {
          localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [],
  );

  // Instant zero-quota refresh from Local Cashier POS only (used by storage/BroadcastChannel events)
  const refreshLocalCashierOnly = useCallback(() => {
    const localPos = readLocalCashierState();
    const cachedCfg = readCachedSalonConfig();
    setSalonProfile(cachedCfg.salonProfile);
    if (cachedCfg.branches.length > 0) setBranches(cachedCfg.branches);
    if (cachedCfg.staff.length > 0) setStaff(cachedCfg.staff);
    setBookingSettings(cachedCfg.settings);

    if (localPos.hasLocalPos) {
      if (localPos.invoices.length > 0) {
        setInvoices((prev) => {
          const map = new Map<string, Invoice>();
          prev.forEach((inv) => {
            const key = String(inv.id || inv.invoice_number || '');
            if (key) map.set(key, inv);
          });
          localPos.invoices.forEach((inv) => {
            const key = String(inv.id || inv.invoice_number || '');
            if (key) map.set(key, inv);
          });
          return Array.from(map.values());
        });
      }
      if (localPos.items.length > 0) {
        setAllItems(localPos.items);
        setStockSyncSource('local_pos');
      }
      if (localPos.reservations.length > 0) {
        setAllReservations((prev) => mergeReservationLists(prev, localPos.reservations));
      }
    }
  }, []);

  // Full Manager/Developer Sync via protected /api/admin/overview + Local Cashier
  const refreshData = useCallback(
    async (silent = false) => {
      if (!user || !isAuthorizedStaffRole(user.role) || syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      if (!silent) setIsSyncing(true);

      try {
        const localPos = readLocalCashierState();
        const res = await fetchAdminOverviewFromServer();

        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            clearAuthToken();
            setUser(null);
            setShowLoginPage(true);
            setBranchGatePending(true);
            showToast(res.error || 'الجلسة انتهت، سجل دخول من جديد', 'warning');
          }
          return;
        }

        const payload = res.data;
        if (!payload) return;

        setSalonProfile(payload.salonProfile);
        setBranches(payload.branches);
        setStaff(payload.staff);
        setBookingSettings(payload.settings);
        cacheSalonConfigLocally({
          salonProfile: payload.salonProfile,
          branches: payload.branches,
          staff: payload.staff,
          settings: payload.settings,
        });

        // Merge local cashier invoices + server-proxied cloud invoices cleanly without duplicates
        const invoiceMap = new Map<string, Invoice>();
        if (Array.isArray(payload.invoices)) {
          payload.invoices.forEach((inv) => {
            const key = String(inv.id || inv.invoice_number || '');
            if (key) invoiceMap.set(key, inv);
          });
        }
        localPos.invoices.forEach((inv) => {
          const key = String(inv.id || inv.invoice_number || '');
          if (key && !invoiceMap.has(key)) {
            invoiceMap.set(key, inv);
          }
        });
        const resolvedInvoices = Array.from(invoiceMap.values());
        setInvoices(resolvedInvoices);

        // Merge debts from server response and local POS customers
        let sumDebt = Number(payload.debtTotal) || 0;
        if (sumDebt === 0 && localPos.customers.length > 0) {
          sumDebt = localPos.customers.reduce(
            (acc, row) => acc + Math.max(0, Number(row.balance || 0)),
            0,
          );
        }
        setDebtTotal(sumDebt);

        // Sync inventory & low stock from Local Cashier POS + Server Cloud Items + Live Invoices
        const syncedStock = mergeSyncedCashierInventory(
          resolvedInvoices,
          Array.isArray(payload.cloudItems) ? payload.cloudItems : [],
        );
        setAllItems(syncedStock.items);
        setStockSyncSource(syncedStock.source);

        // Sync database reservations & promotions into Admin state
        const remoteReservations = Array.isArray(payload.reservations) ? payload.reservations : [];
        const mergedReservations = mergeReservationLists(remoteReservations, localPos.reservations);
        setAllReservations(mergedReservations);
        if (Array.isArray(payload.promotions)) {
          setPromotions(payload.promotions);
        }
        knownPendingIdsRef.current = new Set(
          mergedReservations.filter((r) => r.status === 'pending').map((r) => r.id),
        );
        remoteReservations.slice(0, 50).forEach((r) => syncReservationToCashierLocalOnly(r, false));

        // Load local notifications
        const notifMap = new Map<string, AppNotification>();
        try {
          const savedNotifsRaw = localStorage.getItem(NOTIF_STORAGE_KEY);
          const savedNotifs: AppNotification[] = savedNotifsRaw ? JSON.parse(savedNotifsRaw) : [];
          if (Array.isArray(savedNotifs)) {
            savedNotifs.forEach((n) => {
              if (n && n.id) notifMap.set(n.id, n);
            });
          }
        } catch {
          // ignore
        }

        if (notifMap.size === 0) {
          notifMap.set('sys_welcome_mgr', {
            id: 'sys_welcome_mgr',
            title: 'الحماية والمزامنة شغالين',
            body: 'بيانات السيستم محمية ومقصورة على المدير والمطور فقط عبر السيرفر، ومزامنة الحجوزات شغالة لحظياً مع الكاشير وقاعدة البيانات.',
            type: 'system',
            time: 'دلوقتي',
            read: true,
            phone: user.phone || null,
          });
        }

        saveNotifications(Array.from(notifMap.values()));

        const now = new Date();
        setLastSyncTime(
          `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        );
      } finally {
        syncInFlightRef.current = false;
        if (!silent) setIsSyncing(false);
      }
    },
    [user, saveNotifications, showToast],
  );

  // Sync from Supabase ONCE on Manager/Developer login/load + live reservation polling for incoming bookings
  // Plus real-time listeners for Local Cashier POS (`storage` & `BroadcastChannel`)
  useEffect(() => {
    if (!user || !isAuthorizedStaffRole(user.role)) return;
    void refreshData(false);

    const pollIncomingReservations = async () => {
      const apiRes = await fetchAdminReservationsFromServer();
      if (!apiRes.ok || !Array.isArray(apiRes.data?.reservations)) return;
      const incoming = apiRes.data.reservations;
      const localPos = readLocalCashierState();
      const merged = mergeReservationLists(incoming, localPos.reservations);

      // Alert cashier/admin immediately when a brand-new pending booking arrives
      const newlyArrived = merged.filter(
        (r) => r.status === 'pending' && !knownPendingIdsRef.current.has(r.id),
      );
      merged.forEach((r) => {
        if (r.status === 'pending') knownPendingIdsRef.current.add(r.id);
      });

      if (newlyArrived.length > 0) {
        const latest = newlyArrived[0];
        playChime('alert');
        showToast(
          `وصل طلب حجز جديد من ${latest.customer_name} (${latest.branch_name || 'الصالون'})`,
          'info',
        );
        addNotification({
          title: 'طلب حجز جديد بانتظار قرار الكاشير',
          body: `${latest.customer_name} · ${formatAppointmentDate(latest.date)} الساعة ${formatAppointmentTime(latest.time)} (${latest.branch_name || 'الفرع الرئيسي'})`,
          type: 'booking',
          role: 'manager',
        });
      }

      incoming.slice(0, 50).forEach((r) => syncReservationToCashierLocalOnly(r, false));
      setAllReservations(merged);
    };

    const pollInterval = window.setInterval(() => {
      if (document.hidden) return;
      void pollIncomingReservations();
    }, 60_000);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'appState' || e.key === 'raizon_local_reservations') {
        refreshLocalCashierOnly();
      }
    };

    window.addEventListener('storage', onStorage);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(POS_SYNC_CHANNEL_NAME);
        channel.onmessage = () => {
          refreshLocalCashierOnly();
        };
      }
    } catch {
      // ignore BroadcastChannel issues
    }

    return () => {
      window.clearInterval(pollInterval);
      window.removeEventListener('storage', onStorage);
      if (channel) channel.close();
    };
  }, [user, refreshData, refreshLocalCashierOnly, showToast, addNotification]);

  // دالة تنقية ومنع أي تكرار للإشعارات عبر المتصفح
  const deduplicateNotificationsClient = useCallback((list: AppNotification[]): AppNotification[] => {
    const seenStatusBookings = new Set<string>();
    const seenReminders = new Set<string>();
    const seenSignatures = new Set<string>();
    const result: AppNotification[] = [];

    for (const n of list) {
      if (!n || !n.id) continue;
      const title = String(n.title || '');
      const body = String(n.body || '');
      const id = String(n.id);

      // 1. فلترة وتوحيد إشعارات القبول والتأكيد ودورة حياة الموعد لمنع أي تكرار
      const isBooking = n.type === 'booking' || title.includes('حجز') || title.includes('قبول') || title.includes('تأكيد') || title.includes('إلغاء') || id.startsWith('cn_status_') || id.startsWith('cn_dec_');
      if (isBooking) {
        let bookKey = '';
        const m = id.match(/^cn_(?:status|dec)_([^_]+)/);
        if (m) {
          bookKey = `res_${m[1]}`;
        } else {
          const timeMatch = body.match(/\d{1,2}:\d{2}/);
          const dateMatch = body.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})/);
          if (timeMatch && dateMatch) {
            const parts = dateMatch[1].replace(/\//g, '-').split('-');
            const normDate = parts[0].length === 4
              ? `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`
              : `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
            bookKey = `slot_${normDate}_${timeMatch[0]}`;
          }
        }
        if (bookKey) {
          if (seenStatusBookings.has(bookKey)) continue;
          seenStatusBookings.add(bookKey);
        }
      }

      // 2. فلترة التذكيرات (بداية اليوم، قبل ساعة، قبل نصف ساعة)
      const remMatch = id.match(/^cn_rem_(day|1h|30m)_([^_]+)/);
      if (remMatch) {
        const remKey = `${remMatch[1]}_${remMatch[2]}`;
        if (seenReminders.has(remKey)) continue;
        seenReminders.add(remKey);
      }

      // 3. مطابقة العنوان وبداية المحتوى
      const sig = `${title.trim()}_${body.replace(/[\s\r\n]+/g, ' ').trim().substring(0, 40)}`;
      if (seenSignatures.has(sig)) continue;
      seenSignatures.add(sig);

      // توحيد عنوان إشعار التأكيد بنمط موحد وواضح
      if (title.includes('قبول') || title.includes('تأكيد')) {
        result.push({
          ...n,
          title: 'تم قبول وتأكيد حجزك بنجاح'
        });
      } else {
        result.push(n);
      }
    }

    return result;
  }, []);

  // Customer Scoped Sync & Live Booking Decision Notification Polling
  const refreshCustomerData = useCallback(
    async (silent = false) => {
      if (!user || !isCustomerRole(user.role)) return;
      if (!silent) setIsSyncing(true);
      try {
        const res = await fetchCustomerOverviewFromServer();
        if (!res.ok) {
          if (res.status === 401) {
            clearAuthToken();
            setUser(null);
            showToast(res.error || 'الجلسة انتهت، سجل دخول تاني', 'warning');
          }
          return;
        }
        const data = res.data;
        if (!data) return;

        setSalonProfile(data.salonProfile);
        setBranches(data.branches);
        setStaff(data.staff);
        setBookingSettings(data.settings);
        setPromotions(Array.isArray(data.promotions) ? data.promotions : []);
        setInvoices(Array.isArray(data.invoices) ? data.invoices : []);
        setCustomerReservations(Array.isArray(data.reservations) ? data.reservations : []);

        const incomingNotifs = deduplicateNotificationsClient(
          Array.isArray(data.notifications) ? data.notifications : []
        );
        if (customerNotifBootstrappedRef.current) {
          const brandNew = incomingNotifs.filter(
            (n) => !n.read && !knownCustomerNotifIdsRef.current.has(n.id),
          );
          if (brandNew.length > 0) {
            const latest = brandNew[0];
            playChime('success');
            showToast(`${latest.title}`, 'info');
            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              window.Notification.permission === 'granted'
            ) {
              try {
                new window.Notification(latest.title, {
                  body: latest.body,
                  icon: '/icon-192.png',
                });
              } catch {
                // ignore browser notification error
              }
            }
          }
        } else {
          customerNotifBootstrappedRef.current = true;
        }
        incomingNotifs.forEach((n) => knownCustomerNotifIdsRef.current.add(n.id));
        setNotifications(incomingNotifs);

        const now = new Date();
        setLastSyncTime(
          `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        );
      } finally {
        if (!silent) setIsSyncing(false);
      }
    },
    [user, showToast, deduplicateNotificationsClient],
  );

  useEffect(() => {
    if (!user || !isCustomerRole(user.role)) return;
    void refreshCustomerData(false);
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      void refreshCustomerData(true);
    }, 45_000);
    const onVis = () => {
      if (!document.hidden) void refreshCustomerData(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [user, refreshCustomerData]);

  // 4-Stage Reservation Notifications (Status Decision + Day-of 12:00 AM + 1 Hour Before + 30 Mins Before)
  useEffect(() => {
    const evaluateReservationReminders = () => {
      let targetReservations = customerReservations;
      if (targetReservations.length === 0) {
        try {
          const raw = localStorage.getItem('raizon_local_reservations');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) targetReservations = parsed;
          }
        } catch {}
      }
      if (targetReservations.length === 0) return;

      const confirmed = targetReservations.filter((r) => r.status === 'confirmed');
      if (confirmed.length === 0) return;

      const now = Date.now();
      const newReminders: AppNotification[] = [];

      for (const r of confirmed) {
        if (!r || !r.id) continue;
        const appEpoch = parseAppointmentEpoch(r.date, r.time);
        if (!appEpoch) continue;

        const timeDisplay = formatAppointmentTime(r.time) || r.time;
        const branchName = r.branch_name || 'الفرع الرئيسي';
        const staffName = r.staff_name || (r as any).staffName || 'المصفف';
        const isToday = isSameLocalDay(appEpoch, now);
        const diffMin = (appEpoch - now) / 60000;

        // 1. Initial confirmed status notification
        const statusId = `cn_status_${r.id}_confirmed`;
        const alreadyHasStatus = notifications.some(
          (n) =>
            n.id.startsWith(`cn_status_${r.id}`) ||
            n.id.startsWith(`cn_dec_${r.id}`) ||
            (n.title.includes('تأكيد') && n.body.includes(r.time || ''))
        );
        if (!alreadyHasStatus && !knownCustomerNotifIdsRef.current.has(statusId)) {
          knownCustomerNotifIdsRef.current.add(statusId);
          newReminders.push({
            id: statusId,
            title: 'تم قبول وتأكيد حجزك',
            body: `تم تأكيد موعدك في فرع ${branchName} يوم ${formatAppointmentDate(r.date)} الساعة ${timeDisplay} مع المصفف ${staffName}.${r.decision_reason ? ` ملاحظة: ${r.decision_reason}` : ''}`,
            type: 'booking',
            time: r.decided_at || r.updated_at || new Date().toISOString(),
            read: false,
            phone: r.phone || null,
            role: 'customer',
          });
        }

        // 2. Day-of appointment at beginning of the day (12:00 AM)
        const dayKey = new Date(appEpoch).toISOString().split('T')[0];
        const dayRemId = `cn_rem_day_${r.id}_${dayKey}`;
        const alreadyHasDayRem = notifications.some((n) => n.id.startsWith(`cn_rem_day_${r.id}`));
        if (isToday && diffMin >= -120 && !alreadyHasDayRem && !knownCustomerNotifIdsRef.current.has(dayRemId)) {
          knownCustomerNotifIdsRef.current.add(dayRemId);
          newReminders.push({
            id: dayRemId,
            title: 'تذكير بموعدك اليوم',
            body: `نذكرك بموعدك اليوم الساعة ${timeDisplay} في فرع ${branchName} مع ${staffName}. بانتظار تشريفك لنا.`,
            type: 'booking',
            time: new Date(new Date(now).setHours(0, 0, 1, 0)).toISOString(),
            read: false,
            phone: r.phone || null,
            role: 'customer',
          });
        }

        // 3. 1 hour before appointment
        const hour1Id = `cn_rem_1h_${r.id}`;
        const alreadyHasHour1 = notifications.some((n) => n.id.startsWith(`cn_rem_1h_${r.id}`));
        if (diffMin <= 60 && diffMin >= -30 && !alreadyHasHour1 && !knownCustomerNotifIdsRef.current.has(hour1Id)) {
          knownCustomerNotifIdsRef.current.add(hour1Id);
          newReminders.push({
            id: hour1Id,
            title: 'تذكير: موعدك بعد ساعة واحدة',
            body: `تذكير بموعدك المحجوز الساعة ${timeDisplay} في فرع ${branchName} مع ${staffName}. نتطلع لاستقبالك.`,
            type: 'booking',
            time: new Date(now).toISOString(),
            read: false,
            phone: r.phone || null,
            role: 'customer',
          });
        }

        // 4. 30 minutes before appointment
        const min30Id = `cn_rem_30m_${r.id}`;
        const alreadyHasMin30 = notifications.some((n) => n.id.startsWith(`cn_rem_30m_${r.id}`));
        if (diffMin <= 30 && diffMin >= -30 && !alreadyHasMin30 && !knownCustomerNotifIdsRef.current.has(min30Id)) {
          knownCustomerNotifIdsRef.current.add(min30Id);
          newReminders.push({
            id: min30Id,
            title: 'تذكير: موعدك بعد 30 دقيقة',
            body: `تذكير بموعدك القريب الساعة ${timeDisplay} في فرع ${branchName}. مصففك بانتظار وصولك.`,
            type: 'booking',
            time: new Date(now).toISOString(),
            read: false,
            phone: r.phone || null,
            role: 'customer',
          });
        }
      }

      if (newReminders.length > 0) {
        setNotifications((prev) => {
          const next = deduplicateNotificationsClient([...newReminders, ...prev]).slice(0, 60);
          localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
          return next;
        });
        const latest = newReminders[0];
        playChime('success');
        showToast(latest.title, 'info');
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          try {
            new window.Notification(latest.title, {
              body: latest.body,
              icon: '/icon-192.png',
            });
          } catch {}
        }
      }
    };

    evaluateReservationReminders();
    const interval = window.setInterval(evaluateReservationReminders, 20_000);
    return () => window.clearInterval(interval);
  }, [customerReservations, showToast]);

  // Admin & Developer Auth handler (strictly server-verified, token saved in cookie and memory)
  const handleLoginSuccess = useCallback(
    async (loggedUser: User, token: string, expiresAt: number) => {
      if (!isAuthorizedStaffRole(loggedUser.role) || !token) {
        showToast('الدخول للوحة النظام متاح للمدير والمطور فقط', 'error');
        return;
      }
      saveUserAuthCookie(loggedUser, token, expiresAt);
      setAuthToken(token, expiresAt);
      setUser(loggedUser);
      setShowLoginPage(false);
      setErrorPageMode('none');
      setActiveTab('dashboard');
      setBranchGatePending(true);
      try {
        if (window.location.pathname !== '/' || window.location.hash) {
          window.history.replaceState(null, '', '/');
        }
      } catch {
        // ignore history error
      }
      const firstName = (loggedUser.name || '').trim().split(/\s+/)[0] || loggedUser.name;
      showToast(`أهلاً بيك يا ${firstName}`, 'success');
    },
    [showToast],
  );

  // Unified Login Modal Auth handler (Customers via 11-digit phone, Supabase Admins via username)
  const handleCustomerAuthSuccess = useCallback(
    (loggedUser: User, token: string, expiresAt: number) => {
      if (!token) {
        showToast('تعذر إتمام تسجيل الدخول', 'error');
        return;
      }
      if (isAuthorizedStaffRole(loggedUser.role)) {
        setCustomerAuthOpen(false);
        setPostAuthBookingIntent(null);
        void handleLoginSuccess(loggedUser, token, expiresAt);
        return;
      }
      if (!isCustomerRole(loggedUser.role)) {
        showToast('تعذر فتح الحساب', 'error');
        return;
      }
      customerNotifBootstrappedRef.current = false;
      knownCustomerNotifIdsRef.current.clear();
      saveUserAuthCookie(loggedUser, token, expiresAt);
      setAuthToken(token, expiresAt);
      setUser(loggedUser);
      setCustomerAuthOpen(false);
      setShowLoginPage(false);
      setErrorPageMode('none');
      setBranchGatePending(false);

      if (postAuthBookingIntent?.goToBooking) {
        if (postAuthBookingIntent.branchId) {
          setPreselectedBookingBranchId(postAuthBookingIntent.branchId);
          setBookingBranchSelectNonce((n) => n + 1);
        }
        setBookingSubTab('new');
        setActiveTab('booking');
      } else {
        setActiveTab('dashboard');
      }
      setPostAuthBookingIntent(null);
      const firstName = (loggedUser.name || '').trim().split(/\s+/)[0] || loggedUser.name;
      showToast(`أهلاً بيك يا ${firstName}`, 'success');
    },
    [showToast, postAuthBookingIntent, handleLoginSuccess],
  );

  const handleLogout = useCallback(() => {
    void logoutFromServer();
    clearAuthToken();
    clearUserAuthCookie();
    clearLegacyClientAuthStorage();
    setUser(null);
    setInvoices([]);
    setAllItems([]);
    setAllReservations([]);
    setCustomerReservations([]);
    setNotifications([]);
    knownPendingIdsRef.current.clear();
    knownCustomerNotifIdsRef.current.clear();
    customerNotifBootstrappedRef.current = false;
    setDebtTotal(0);
    setProfileOpen(false);
    setBranchSwitcherOpen(false);
    setBranchGatePending(true);
    setSelectedInvoice(null);
    setActiveTab('dashboard');
    setShowLoginPage(false);
    setErrorPageMode('none');
    try {
      window.history.replaceState(null, '', '/');
    } catch {
      // ignore
    }
    showToast('سجلنا خروجك بنجاح وأنهينا الجلسة', 'info');
  }, [showToast]);

  const handleSelectManagedBranch = useCallback(
    (branchId: string, fromModal = false) => {
      setSelectedBranchId(branchId);
      setSelectedInvoice(null);
      setBranchGatePending(false);
      try {
        localStorage.setItem(MANAGED_BRANCH_STORAGE_KEY, branchId);
      } catch {
        // ignore storage errors
      }
      const chosen =
        branchId === ALL_BRANCHES_ID
          ? 'كل الفروع'
          : `فرع ${branches.find((b) => b.id === branchId)?.name || 'المحدد'}`;
      playChime('tap');
      showToast(
        fromModal ? `تم حفظ الإعدادات · شغالين دلوقتي على ${chosen}` : `أهلاً بيك · تم فتح بيانات ${chosen}`,
        'success',
      );
    },
    [branches, showToast],
  );

  const tabOrderRef = useRef<NavTab[]>([
    'dashboard',
    'invoices',
    'stock',
    'booking',
    'system',
    'notifications',
  ]);

  const switchTabWithDirection = useCallback((nextTab: NavTab) => {
    const prevTab = activeTabRef.current;
    if (prevTab !== nextTab) {
      const order = tabOrderRef.current;
      const prevIdx = order.indexOf(prevTab);
      const nextIdx = order.indexOf(nextTab);
      setTabDirection(nextIdx >= prevIdx ? 1 : -1);
      activeTabRef.current = nextTab;
    }
    setActiveTab(nextTab);
  }, []);

  // Protected navigation handler (Strict RBAC check)
  const handleNavigate = useCallback(
    (tab: NavTab, subTab?: 'new' | 'inquire') => {
      if ((tab === 'stock' || tab === 'system') && !isManager) {
        playChime('alert');
        setErrorPageMode('403');
        return;
      }
      if (tab === 'reservations') {
        setBookingSubTab('inquire');
      } else if (tab === 'booking') {
        setBookingSubTab(subTab || 'new');
      }
      switchTabWithDirection(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isManager, switchTabWithDirection],
  );

  const handleSelectInvoiceFromDashboard = useCallback(
    (inv: Invoice) => {
      setSelectedInvoice(inv);
      switchTabWithDirection('invoices');
    },
    [switchTabWithDirection],
  );

  const handleCopyCode = useCallback(
    (code: string) => {
      try {
        void navigator.clipboard.writeText(code);
        playChime('tap');
        showToast(`نسخنا الكود ${code}`, 'success');
      } catch {
        showToast('معرفناش ننسخ الكود دلوقتي', 'warning');
      }
    },
    [showToast],
  );

  const handleSaveStockItem = useCallback(
    async (updated: InventoryItem) => {
      setAllItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));

      const result = await syncStockItemToCashierAndCloud(updated, allItems);
      if (result.unauthorized) {
        clearAuthToken();
        setUser(null);
        setShowLoginPage(true);
        showToast('الجلسة انتهت، سجل دخول تاني عشان تحفظ التعديل', 'warning');
        return;
      }

      const itemName = updated.name_ar || updated.name || 'صنف';
      addNotification({
        title: 'تحديث في المخزن',
        body: `عدّلنا "${itemName}" — الكمية الجديدة: ${updated.quantity ?? 0} (متزامن مع الكاشير)`,
        type: 'stock',
        role: 'manager',
      });
      playChime('success');
      showToast(`تم حفظ "${itemName}" ومزامنته مع الكاشير`, 'success');
    },
    [allItems, addNotification, showToast],
  );

  const handleBookingCreated = useCallback(
    (res: Reservation) => {
      setCustomerReservations((prev) => [res, ...prev.filter((r) => r.id !== res.id)]);
      setAllReservations((prev) => mergeReservationLists(prev, [res]));
      if (res.status === 'pending') {
        knownPendingIdsRef.current.add(res.id);
      }
      addNotification({
        title: 'تم تسجيل طلب حجز جديد',
        body: `${salonProfile.salonName} (${res.branch_name || salonProfile.branchName}) · ${formatAppointmentDate(res.date)} الساعة ${formatAppointmentTime(res.time)} مع ${res.staff_name || 'الحلاق'}`,
        type: 'booking',
        phone: res.phone,
      });
    },
    [addNotification, salonProfile.salonName, salonProfile.branchName],
  );

  const handleReservationUpdated = useCallback((updated: Reservation) => {
    setCustomerReservations((prev) =>
      prev.some((r) => r.id === updated.id)
        ? prev.map((r) => (r.id === updated.id ? updated : r))
        : prev,
    );
    setAllReservations((prev) => mergeReservationLists(prev, [updated]));
  }, []);

  const handleDecideReservation = useCallback(
    async (
      reservation: Reservation,
      decision: 'confirmed' | 'rejected',
      reason?: string,
    ): Promise<Reservation | null> => {
      const apiRes = await decideReservationOnServer(reservation, decision, reason);
      if (!apiRes.ok) {
        if (apiRes.status === 401 || apiRes.status === 403) {
          clearAuthToken();
          setUser(null);
          setShowLoginPage(true);
          showToast('الجلسة انتهت، سجل دخول تاني علشان تأكد القرار', 'warning');
          return null;
        }
        showToast(apiRes.error || 'تعذر حفظ قرار الحجز في قاعدة البيانات', 'error');
        return null;
      }

      const updated = apiRes.data?.reservation || {
        ...reservation,
        status: decision,
        decision_reason: reason?.trim() || null,
        decided_at: new Date().toISOString(),
        decided_by: user?.name || 'الإدارة',
      };

      setAllReservations((prev) => mergeReservationLists(prev, [updated]));
      setCustomerReservations((prev) =>
        prev.some((r) => r.id === updated.id)
          ? prev.map((r) => (r.id === updated.id ? updated : r))
          : prev,
      );

      playChime(decision === 'confirmed' ? 'success' : 'alert');
      addNotification({
        title: decision === 'confirmed' ? 'تم قبول وتأكيد حجز' : 'تم رفض طلب حجز',
        body: `${updated.customer_name} · ${formatAppointmentDate(updated.date)} الساعة ${formatAppointmentTime(updated.time)}${updated.decision_reason ? ` — ${updated.decision_reason}` : ''}`,
        type: 'booking',
        role: 'manager',
      });
      showToast(
        decision === 'confirmed'
          ? `تم قبول حجز ${updated.customer_name} وإرسال التأكيد للعميل`
          : `تم رفض حجز ${updated.customer_name} وإبلاغ العميل بالنتيجة`,
        decision === 'confirmed' ? 'success' : 'warning',
      );
      return updated;
    },
    [addNotification, showToast, user?.name],
  );

  // Admin & Developer System Management Handlers
  const handleSavePromotion = useCallback(
    async (payload: {
      id?: string;
      kind: 'offer' | 'announcement';
      title: string;
      body: string;
      badge?: string;
      imageUrl?: string;
      active: boolean;
      expiresAt?: string;
    }): Promise<boolean> => {
      const res = await savePromotionOnServer(payload);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          clearAuthToken();
          setUser(null);
          setShowLoginPage(true);
          showToast('الجلسة انتهت، سجل دخول تاني', 'warning');
          return false;
        }
        showToast(res.error || 'تعذر حفظ العرض أو الإعلان', 'error');
        return false;
      }
      if (Array.isArray(res.data?.promotions)) {
        setPromotions(res.data.promotions);
      }
      playChime('success');
      showToast('تم نشر وحفظ العرض/الإعلان بنجاح', 'success');
      return true;
    },
    [showToast],
  );

  const handleDeletePromotion = useCallback(
    async (promoId: string): Promise<boolean> => {
      const res = await deletePromotionOnServer(promoId);
      if (!res.ok) {
        showToast(res.error || 'تعذر حذف المنشور', 'error');
        return false;
      }
      if (Array.isArray(res.data?.promotions)) {
        setPromotions(res.data.promotions);
      }
      showToast('تم حذف المنشور بنجاح', 'info');
      return true;
    },
    [showToast],
  );

  const handleSaveBookingSettings = useCallback(
    async (nextSettings: SalonBookingSettings): Promise<boolean> => {
      const res = await saveBookingSettingsOnServer(nextSettings);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          clearAuthToken();
          setUser(null);
          setShowLoginPage(true);
          showToast('الجلسة انتهت، سجل دخول تاني', 'warning');
          return false;
        }
        showToast(res.error || 'تعذر حفظ إعدادات مواعيد العمل والإجازات', 'error');
        return false;
      }
      if (res.data?.settings) {
        setBookingSettings(res.data.settings);
      }
      playChime('success');
      showToast('تم حفظ مواعيد العمل والعطلات والإجازات ومزامنتها فوراً', 'success');
      return true;
    },
    [showToast],
  );

  const handleMarkAllRead = useCallback(() => {
    saveNotifications(notifications.map((n) => ({ ...n, read: true })));
    if (isCustomer) {
      void markCustomerNotificationsReadOnServer();
    }
    showToast('علمنا كل الإشعارات كمقروءة', 'success');
  }, [notifications, saveNotifications, isCustomer, showToast]);

  const handleRequestPush = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushPermission('unsupported');
      return;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setPushPermission(perm);
      if (perm === 'granted') {
        showToast('تمام! شغّلنا إشعارات المتصفح بنجاح', 'success');
      }
    } catch {
      showToast('معرفناش نشغّل إشعارات المتصفح دلوقتي', 'warning');
    }
  }, [showToast]);

  // Role-filtered navigation items (Clean 6 single-word POS tabs for Managers)
  const navItems = useMemo(() => {
    const base: NavTabItem[] = isManager
      ? [
          { id: 'dashboard', label: 'التقارير', icon: Home },
          {
            id: 'booking',
            label: 'الحجوزات',
            icon: CalendarDays,
            badge: pendingReservations.length > 0 ? pendingReservations.length : undefined,
          },
          { id: 'invoices', label: 'الفواتير', icon: Receipt },
          {
            id: 'stock',
            label: 'المخزن',
            icon: Package,
            badge: lowStockItems.length > 0 ? lowStockItems.length : undefined,
          },
          { id: 'system', label: 'الإدارة', icon: SlidersHorizontal },
        ]
      : [
          { id: 'dashboard', label: 'الرئيسية', icon: Home },
          { id: 'invoices', label: 'فواتيري', icon: Receipt },
          { id: 'booking', label: 'حجز جديد', icon: Plus, isCenterAction: true },
          { id: 'reservations', label: 'حجوزاتي', icon: CalendarDays },
          {
            id: 'notifications',
            label: 'الإشعارات',
            icon: Bell,
            badge: unreadNotifCount > 0 ? unreadNotifCount : undefined,
          },
        ];
    return base;
  }, [isManager, lowStockItems.length, unreadNotifCount, pendingReservations.length]);

  useEffect(() => {
    tabOrderRef.current = navItems.map((i) => i.id);
  }, [navItems]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const activeTitle = useMemo(() => {
    switch (activeTab) {
      case 'dashboard':
        return isManager ? 'التقارير وملخص الأداء' : 'الرئيسية';
      case 'invoices':
        return isManager ? 'سجل الفواتير' : 'فواتيري';
      case 'stock':
        return 'المخزن والنواقص';
      case 'system':
        return 'إدارة النظام';
      case 'notifications':
        return 'الإشعارات';
      case 'booking':
        return 'حجز ومتابعة المواعيد';
      default:
        return 'Flare One';
    }
  }, [activeTab, isManager]);

  const toastOverlay = (
    <AnimatePresence>
      {toasts.length > 0 && (
        <div
          className="fixed top-20 sm:top-24 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-md pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((t) => {
            const icon =
              t.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : t.tone === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              ) : t.tone === 'error' ? (
                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-[#FF5A1F] shrink-0" />
              );
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] shadow-lg text-sm font-medium text-zinc-900 dark:text-zinc-100"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 shrink-0">{icon}</span>
                  <span className="leading-relaxed break-words">{t.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                  className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 shrink-0 cursor-pointer"
                  aria-label="اقفل التنبيه"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            );
          })}
        </div>
      )}
    </AnimatePresence>
  );

  // Error Page View (403 / 404)
  if (errorPageMode !== 'none') {
    return (
      <>
        <OfflineIndicator />
        <ErrorPageView
          mode={errorPageMode}
          theme={theme}
          onToggleTheme={toggleTheme}
          onGoHome={() => {
            setErrorPageMode('none');
            if (window.location.hash.includes('403') || window.location.hash.includes('404')) {
              window.history.replaceState(null, '', '/');
            } else if (window.location.pathname !== '/') {
              window.history.replaceState(null, '', '/');
            }
            setActiveTab('dashboard');
          }}
          onSwitchAccount={user ? handleLogout : undefined}
        />
        {toastOverlay}
      </>
    );
  }

  // Initial session check loader
  if (!sessionReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFB] dark:bg-[#050608]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-zinc-950 dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-2 flex items-center justify-center">
            <img src="/icon.png" alt="Flare One" className="w-full h-full object-contain" />
          </div>
          <span className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            بنجهّز <span dir="ltr" className="font-numeric font-bold">Flare One</span>...
          </span>
        </div>
      </div>
    );
  }

  // Hidden Admin & Developer Login Page (accessible only via private route/shortcut/gesture)
  if (!user && showLoginPage) {
    return (
      <>
        <OfflineIndicator />
        <AuthScreen
          salonProfile={salonProfile}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLoginSuccess={handleLoginSuccess}
          onBackToHome={navigateToCustomerHome}
        />
        {toastOverlay}
      </>
    );
  }

  // Unauthenticated Guest Online Booking Wizard
  if (!user && showGuestBooking) {
    return (
      <div className="min-h-screen bg-white dark:bg-[#070A12] text-zinc-950 dark:text-white flex flex-col">
        <OfflineIndicator />
        <header className="sticky top-0 z-20 h-16 bg-white/90 dark:bg-[#090B0F]/90 backdrop-blur-xl border-b border-zinc-200/80 dark:border-white/[0.07] px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowGuestBooking(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#10131A] text-xs font-bold text-zinc-800 dark:text-zinc-200 hover:border-zinc-400 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
            <span>العودة للرئيسية</span>
          </button>
          <div className="flex items-center gap-2 font-display text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white">
            <img src="/icon.png" alt="Flare One" className="w-7 h-7 object-contain" />
            <span>حجز موعد أونلاين</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCustomerAuthMode('login');
              setCustomerAuthOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-bold cursor-pointer"
          >
            <UserRound className="w-3.5 h-3.5" />
            <span>تسجيل الدخول</span>
          </button>
        </header>
        <main className="max-w-5xl mx-auto px-4 py-8 flex-1 w-full">
          <BookingView
            user={null}
            onRequestAuth={(mode) => {
              setCustomerAuthMode(mode || 'login');
              setPostAuthBookingIntent({ goToBooking: true, branchId: preselectedBookingBranchId });
              setCustomerAuthOpen(true);
            }}
            salonName={salonProfile.salonName}
            branches={branches}
            staff={staff}
            preselectedBranchId={preselectedBookingBranchId}
            branchSelectNonce={bookingBranchSelectNonce}
            settings={bookingSettings}
            onNotify={(msg, type) => showToast(msg, type)}
            onBookingCreated={(newRes) => {
              setAllReservations((prev) => mergeReservationLists(prev, [newRes]));
              setCustomerReservations((prev) => [newRes, ...prev.filter((r) => r.id !== newRes.id)]);
            }}
          />
        </main>
        <CustomerAuthModal
          open={customerAuthOpen}
          salonName={salonProfile?.salonName || 'Flare One'}
          initialMode={customerAuthMode}
          onClose={() => {
            setCustomerAuthOpen(false);
            setPostAuthBookingIntent(null);
          }}
          onSuccess={handleCustomerAuthSuccess}
        />
        {toastOverlay}
      </div>
    );
  }

  // Default Public Main Page
  if (!user) {
    return (
      <>
        <OfflineIndicator />
        <CustomerHomePage
          salonProfile={salonProfile}
          branches={branches}
          staff={staff}
          promotions={promotions}
          settings={bookingSettings}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenCustomerAuth={(mode = 'login', intent) => {
            setCustomerAuthMode(mode);
            setPostAuthBookingIntent(intent || null);
            setCustomerAuthOpen(true);
          }}
          onOpenBookingWizard={(branchId) => {
            if (!user) {
              setCustomerAuthMode('login');
              setPostAuthBookingIntent({ goToBooking: true, branchId });
              setCustomerAuthOpen(true);
              showToast('الحجز متاح لأصحاب الحسابات المسجلة فقط، يرجى تسجيل الدخول أو إنشاء حساب', 'info');
              return;
            }
            if (branchId) {
              setPreselectedBookingBranchId(branchId);
              setBookingBranchSelectNonce((n) => n + 1);
            }
            setActiveTab('reservations');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSecretPortalTrigger={openSecretPortal}
        />
        <CustomerAuthModal
          open={customerAuthOpen}
          salonName={salonProfile?.salonName || 'Flare One'}
          initialMode={customerAuthMode}
          onClose={() => {
            setCustomerAuthOpen(false);
            setPostAuthBookingIntent(null);
          }}
          onSuccess={handleCustomerAuthSuccess}

        />
        {toastOverlay}
      </>
    );
  }

  // Admin Branch Selection Gate (shown on every admin entry)
  if (isManager && branchGatePending) {
    return (
      <>
        <OfflineIndicator />
        <BranchSelectionScreen
          user={user}
          salonName={salonProfile.salonName}
          branches={branches}
          invoices={invoices}
          initialBranchId={selectedBranchId}
          theme={theme}
          onToggleTheme={toggleTheme}
          onConfirmBranch={(branchId) => handleSelectManagedBranch(branchId, false)}
          onLogout={handleLogout}
        />
        {toastOverlay}
      </>
    );
  }

  // Authenticated App Shell
  const userInitial = (user.name || 'F').trim().charAt(0) || 'F';

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-[#FAFAFB] dark:bg-[#050608] text-zinc-950 dark:text-[#F8F9FA] transition-colors">
      <OfflineIndicator />

      {/* Desktop Right-Hand RTL Sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 right-0 z-30 w-64 flex-col justify-between bg-gradient-to-b from-white via-white to-zinc-50/75 dark:from-[#0A0C12] dark:via-[#090B0F] dark:to-[#07090D] border-l border-zinc-200/80 dark:border-white/[0.07] p-4">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2 pt-1.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-zinc-900 to-zinc-950 dark:from-[#171B26] dark:to-[#0E1118] border border-zinc-800/80 dark:border-white/10 p-1.5 flex items-center justify-center shrink-0 shadow-xs">
              <img src="/icon.png" alt="Flare One" className="w-full h-full object-contain scale-105" />
            </div>
            <div className="min-w-0">
              <div
                dir="ltr"
                className="font-numeric text-lg font-extrabold text-zinc-950 dark:text-white leading-tight truncate text-right"
              >
                Flare One
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                {salonProfile.salonName} · {isManager ? 'إدارة نقاط البيع' : 'بوابة العميل'}
              </div>
            </div>
          </div>

          {/* Nav Links */}
          <DesktopNavTabs
            items={navItems}
            activeTab={activeTab}
            onSelect={(tab) => handleNavigate(tab)}
          />
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-3 pt-4 border-t border-zinc-200/80 dark:border-white/[0.07]">
          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.04] transition-colors text-right cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-[#FF5A1F] text-white font-bold text-sm flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-zinc-950 dark:text-white truncate">
                {user.name}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {user.role === 'developer'
                  ? 'مطور النظام'
                  : isManager
                    ? 'مدير الصالون'
                    : 'عميل مسجّل'}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="lg:pr-64 min-h-screen flex flex-col">
        {/* Sticky Top Header (Larger & Airier on PC, Compact & Clean on Mobile) */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 lg:h-[74px] bg-white/88 dark:bg-[#090B0F]/88 backdrop-blur-xl border-b border-zinc-200/80 dark:border-white/[0.07]">
          <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <div className="lg:hidden w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-zinc-950 dark:bg-[#131720] border border-zinc-800/80 dark:border-white/10 p-1 flex items-center justify-center shrink-0">
                <img src="/icon.png" alt="Flare One" className="w-full h-full object-contain scale-105" />
              </div>
              <NavTabHeaderTitle activeTab={activeTab} title={activeTitle} />
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="hidden sm:block lg:hidden">
                <PWAInstallButton compact />
              </div>

              {isManager ? (
                <button
                  type="button"
                  onClick={() => setBranchSwitcherOpen(true)}
                  className="h-9 sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#10131A] hover:border-[#FF5A1F]/60 text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 sm:gap-2 text-[11.5px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  aria-label="تغيير الفرع المدار"
                  title="اضغط لتغيير الفرع المدار"
                >
                  <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#EA4E15] dark:text-[#FF5A1F] shrink-0" />
                  <span className="max-w-[76px] min-[390px]:max-w-[104px] sm:max-w-[170px] truncate">{managedBranchLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void refreshCustomerData(false)}
                  disabled={isSyncing}
                  className="w-9 h-9 sm:min-w-[40px] sm:min-h-[40px] rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#10131A] text-zinc-600 dark:text-zinc-300 hover:text-[#FF5A1F] flex items-center justify-center cursor-pointer"
                  aria-label="تحديث البيانات"
                  title="تحديث العروض والفواتير والإشعارات"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                </button>
              )}

              {isManager && (
                <button
                  type="button"
                  onClick={() => handleNavigate('notifications')}
                  className={`relative w-9 h-9 sm:min-w-[40px] sm:min-h-[40px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                    activeTab === 'notifications'
                      ? 'border-[#FF5A1F] bg-[#FF5A1F]/10 text-[#EA4E15] dark:text-[#FF5A1F]'
                      : 'border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#10131A] text-zinc-600 dark:text-zinc-300 hover:text-[#FF5A1F]'
                  }`}
                  aria-label="الإشعارات"
                  title="الإشعارات"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-numeric flex items-center justify-center ring-2 ring-white dark:ring-[#090B0F]">
                      {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                className="w-9 h-9 sm:min-w-[40px] sm:min-h-[40px] rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#10131A] text-zinc-600 dark:text-zinc-300 hover:text-[#FF5A1F] flex items-center justify-center cursor-pointer"
                aria-label="غيّر شكل الموقع"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#FF5A1F] text-white font-bold text-sm flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="حسابك"
              >
                {userInitial}
              </button>
            </div>
          </div>
          <NavTabHeaderAccent activeTab={activeTab} />
        </header>

        {/* Active View Content with Smooth Directional Motion & Calm Brand Wash */}
        <NavTabTransitionStage activeTab={activeTab} direction={tabDirection}>
              {activeTab === 'dashboard' && (
                <DashboardView
                  user={user}
                  invoices={branchInvoices}
                  debtTotal={debtTotal}
                  lowStockItems={lowStockItems}
                  customerReservations={customerReservations}
                  pendingReservations={isManager ? pendingReservations : []}
                  allReservations={isManager ? branchReservations : []}
                  promotions={promotions}
                  unreadNotifCount={unreadNotifCount}
                  managedBranchLabel={isManager ? managedBranchLabel : undefined}
                  lastSyncTime={lastSyncTime}
                  isSyncing={isSyncing}
                  onSync={() => void (isManager ? refreshData(false) : refreshCustomerData(false))}
                  onNavigate={handleNavigate}
                  onSelectInvoice={handleSelectInvoiceFromDashboard}
                  onCopyCode={handleCopyCode}
                  onDecideReservation={isManager ? handleDecideReservation : undefined}
                />
              )}

              {activeTab === 'invoices' && (
                <InvoicesView
                  invoices={isManager ? branchInvoices : invoices}
                  selectedInvoice={selectedInvoice}
                  managedBranchLabel={isManager ? managedBranchLabel : undefined}
                  salonName={salonProfile.salonName}
                  isCustomerView={!isManager}
                  onSelectInvoice={setSelectedInvoice}
                  onNotify={(msg, tone) => showToast(msg, tone || 'info')}
                />
              )}

              {activeTab === 'stock' && isManager && (
                <StockView
                  allItems={branchItems}
                  lowStockItems={lowStockItems}
                  managedBranchLabel={managedBranchLabel}
                  syncSource={stockSyncSource}
                  isSyncing={isSyncing}
                  onSync={() => void refreshData(false)}
                  onSaveItem={handleSaveStockItem}
                />
              )}

              {activeTab === 'system' && isManager && (
                <SystemManagementView
                  promotions={promotions}
                  settings={bookingSettings}
                  staff={staff}
                  lastSyncTime={lastSyncTime}
                  onSavePromotion={handleSavePromotion}
                  onDeletePromotion={handleDeletePromotion}
                  onSaveSettings={handleSaveBookingSettings}
                  onFullSync={() => refreshData(false)}
                  onNotify={showToast}
                />
              )}

              {activeTab === 'notifications' && (
                <NotificationsView
                  user={user}
                  notifications={notifications}
                  pushPermission={pushPermission}
                  onMarkAllRead={handleMarkAllRead}
                  onRequestPush={handleRequestPush}
                  onNavigate={handleNavigate}
                />
              )}

              {(activeTab === 'booking' || activeTab === 'reservations') && (
                <BookingView
                  user={user}
                  salonName={salonProfile.salonName}
                  preselectedBranchId={preselectedBookingBranchId}
                  branchSelectNonce={bookingBranchSelectNonce}
                  branches={branches}
                  staff={staff}
                  settings={bookingSettings}
                  serverReservations={isManager ? branchReservations : customerReservations}
                  initialSubTab={activeTab === 'reservations' ? 'inquire' : bookingSubTab}
                  onNotify={showToast}
                  onBookingCreated={handleBookingCreated}
                  onReservationUpdated={handleReservationUpdated}
                  onDecideReservation={isManager ? handleDecideReservation : undefined}
                />
              )}
        </NavTabTransitionStage>
      </div>

      {/* Mobile Floating Glass Bottom Tab Bar with Spring Animation */}
      <MobileNavTabs
        items={navItems}
        activeTab={activeTab}
        onSelect={(tab) => handleNavigate(tab)}
      />

      {/* Profile Modal */}
      <ProfileModal
        open={profileOpen}
        user={user}
        theme={theme}
        onClose={() => setProfileOpen(false)}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
        onCopyCode={handleCopyCode}
      />

      {/* Managed Branch Switcher Modal */}
      {isManager && (
        <BranchSwitcherModal
          open={branchSwitcherOpen}
          branches={branches}
          currentBranchId={selectedBranchId}
          onClose={() => setBranchSwitcherOpen(false)}
          onSaveBranch={(branchId) => handleSelectManagedBranch(branchId, true)}
        />
      )}

      {toastOverlay}
    </div>
    </MotionConfig>
  );
}
