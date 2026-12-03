"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  ReactNode,
  useCallback,
  useSyncExternalStore,
  useMemo,
} from "react";
import {
  MOCK_USERS,
  MOCK_CATEGORIES,
  MOCK_EVENTS,
  MOCK_EXPENSES,
  MOCK_AUDIT_LOGS,
  INITIAL_CAMPAIGNS,
  INITIAL_WORKSPACES,
  DEFAULT_CAMPAIGN_SECURITY_SETTINGS,
  createScaledCategories,
  MockUser,
  MockCategory,
  MockEvent,
  MockExpense,
  MockBudgetAlert,
  CampaignWorkspaceData,
} from "@/data/mock-data";
import {
  Role,
  ExpenseStatus,
  SecuritySettings,
  AuditLogEntry,
  LedgerIntegrityReport,
  PoliticianCampaign,
  NewCampaignInput,
} from "@/lib/types";
import {
  computeExpenseHash,
  computeExpenseHashV2,
  computeAuditEntryHash,
  computeMerkleRoot,
  generateTotpSecret,
  verifyTotpCode,
} from "@/lib/crypto";
import {
  canCreateExpense,
  canApproveExpense,
  canEditExpense,
  canManageEvents,
  canManageTeam,
  canManageSettings,
} from "@/lib/auth";

// ─── CURRENCY RATES (Relative to KES) ─────────────────────────────────

export const EXCHANGE_RATES: Record<string, number> = {
  KES: 1,
  USD: 130.5,
  EUR: 141.8,
  GBP: 168.2,
  UGX: 0.035,
  TZS: 0.051,
  NGN: 0.082,
  ZAR: 7.25,
};

export const CURRENCY_SYMBOLS: Record<string, string> = {
  KES: "KSh",
  USD: "$",
  EUR: "€",
  GBP: "£",
  UGX: "USh",
  TZS: "TSh",
  NGN: "₦",
  ZAR: "R",
};

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = DEFAULT_CAMPAIGN_SECURITY_SETTINGS;

const LOCK_STORAGE_KEY = "poliledger_v2_session_locked";
const ATTEMPTS_STORAGE_KEY = "poliledger_v2_failed_attempts";
const LOCKOUT_STORAGE_KEY = "poliledger_v2_lockout_until";
const MAX_FAILED_UNLOCK_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;

export interface CampaignMetrics {
  totalSpent: number;
  approvedSpent: number;
  totalBudget: number;
  pendingCount: number;
  approvedCount: number;
  eventCount: number;
  teamCount: number;
  budgetPercentage: number;
}

interface AppContextType {
  // Multi-Politician Campaigns
  campaigns: PoliticianCampaign[];
  activeCampaignId: string;
  activeCampaign: PoliticianCampaign;
  switchCampaign: (campaignId: string) => void;
  addCampaign: (input: NewCampaignInput) => PoliticianCampaign;
  updateCampaign: (campaignId: string, updates: Partial<PoliticianCampaign>) => void;
  deleteCampaign: (campaignId: string) => boolean;
  addTeamMember: (
    campaignId: string,
    member: { name: string; email: string; role: Role; title: string }
  ) => void;
  getCampaignWorkspace: (campaignId: string) => CampaignWorkspaceData;
  getCampaignMetrics: (campaignId: string) => CampaignMetrics;
  isAddCampaignOpen: boolean;
  setIsAddCampaignOpen: (open: boolean) => void;

  // Current user & role switching (scoped to active campaign)
  currentUser: MockUser;
  switchUser: (userId: string) => void;
  allUsers: MockUser[];

  // Navigation
  activeTab: string;
  setActiveTab: (tab: string) => void;

  // Currency
  selectedCurrency: string;
  setSelectedCurrency: (currency: string) => void;
  formatMoney: (amountInKes: number) => string;
  convertFromKes: (amountInKes: number) => number;

  // Expenses CRUD & Approvals (scoped to active campaign)
  expenses: MockExpense[];
  addExpense: (
    expense: Omit<
      MockExpense,
      | "id"
      | "createdAt"
      | "createdById"
      | "createdByName"
      | "createdByRole"
      | "categoryName"
      | "categoryIcon"
      | "categoryColor"
      | "eventName"
      | "integrityHash"
      | "integrityVersion"
    >
  ) => void;
  updateExpense: (id: string, updates: Partial<MockExpense>) => void;
  deleteExpense: (id: string) => void;
  approveExpense: (id: string) => boolean;
  rejectExpense: (id: string, reason: string) => void;

  // Events CRUD (scoped to active campaign)
  events: MockEvent[];
  addEvent: (event: Omit<MockEvent, "id">) => void;
  updateEvent: (id: string, updates: Partial<MockEvent>) => void;
  deleteEvent: (id: string) => void;

  // Categories & Budgets (scoped to active campaign)
  categories: MockCategory[];
  updateCategoryLimit: (categoryId: string, budgetLimit: number) => void;
  addCategory: (category: { name: string; icon: string; colorHex: string; budgetLimit: number }) => void;
  totalCampaignBudget: number;
  totalSpent: number;
  budgetAlerts: MockBudgetAlert[];

  // UI state & Modals
  isAddExpenseOpen: boolean;
  setIsAddExpenseOpen: (open: boolean) => void;
  preselectedEventId: string;
  openAddExpenseModal: (eventId?: string) => void;
  isAddEventOpen: boolean;
  setIsAddEventOpen: (open: boolean) => void;
  selectedReceiptExpense: MockExpense | null;
  setSelectedReceiptExpense: (expense: MockExpense | null) => void;
  selectedEventDetail: MockEvent | null;
  setSelectedEventDetail: (event: MockEvent | null) => void;

  // Filters & Search
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategoryFilter: string;
  setSelectedCategoryFilter: (cat: string) => void;
  selectedEventFilter: string;
  setSelectedEventFilter: (evt: string) => void;
  selectedStatusFilter: string;
  setSelectedStatusFilter: (status: string) => void;

  // Notification dismissed list
  dismissedAlerts: string[];
  dismissAlert: (id: string) => void;

  // Theme & Dark Mode
  isDarkMode: boolean;
  toggleDarkMode: () => void;

  // ─── SECURITY INTEGRATION ──────────────────────────────────────────
  securitySettings: SecuritySettings;
  updateSecuritySettings: (settings: Partial<SecuritySettings>) => void;
  updateCampaignAccessPin: (
    currentPin: string,
    newPin: string
  ) => { ok: boolean; error?: string };
  isSessionLocked: boolean;
  lockSession: () => void;
  unlockSession: (pinOrPassword: string) => boolean;
  failedUnlockAttempts: number;
  lockoutUntil: number | null;
  auditLogs: AuditLogEntry[];
  logAuditEvent: (
    action: string,
    entityId: string,
    entityName: string,
    details: string,
    status?: "VERIFIED" | "ALERT" | "REJECTED" | "LOGGED",
    overrideCampaignId?: string,
    overrideActor?: { id: string; name: string; role: Role | "SYSTEM" }
  ) => Promise<void>;
  verifyLedgerIntegrity: (silent?: boolean) => Promise<LedgerIntegrityReport>;
  resealLedgerIntegrity: () => Promise<LedgerIntegrityReport | null>;
  ledgerReport: LedgerIntegrityReport | null;
  securityViolation: string | null;
  clearSecurityViolation: () => void;
  isTwoFactorModalOpen: boolean;
  setIsTwoFactorModalOpen: (open: boolean) => void;
  ensureTotpSecret: () => string;
  complete2FAEnrollment: (totpCode: string) => Promise<{ ok: boolean; error?: string }>;
  pending2FAApprovalExpense: MockExpense | null;
  confirm2FAApproval: (totpCode: string) => Promise<{ ok: boolean; error?: string }>;
  cancel2FAApproval: () => void;
}

// ─── THEME & SECURITY EXTERNAL STORES ────────────────────────────────

const subscribeTheme = (callback: () => void) => {
  window.addEventListener("storage", callback);
  window.addEventListener("poliledger-theme-change", callback);
  const mediaQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
  mediaQuery?.addEventListener?.("change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("poliledger-theme-change", callback);
    mediaQuery?.removeEventListener?.("change", callback);
  };
};

const getThemeSnapshot = () => {
  const saved = localStorage.getItem("poliledger_theme");
  if (saved) return saved === "dark";
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
};

const getServerBoolFalse = () => false;
const getServerNumberZero = () => 0;

const subscribeSecurityStore = (callback: () => void) => {
  window.addEventListener("storage", callback);
  window.addEventListener("poliledger-security-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("poliledger-security-change", callback);
  };
};

const getLockSnapshot = () => localStorage.getItem(LOCK_STORAGE_KEY) === "true";
const getAttemptsSnapshot = () => Number(localStorage.getItem(ATTEMPTS_STORAGE_KEY) || "0") || 0;
const getLockoutUntilSnapshot = () => Number(localStorage.getItem(LOCKOUT_STORAGE_KEY) || "0") || 0;

function emitSecurityStoreChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("poliledger-security-change"));
  }
}

const EMPTY_WORKSPACE: CampaignWorkspaceData = {
  users: MOCK_USERS,
  categories: MOCK_CATEGORIES,
  events: [],
  expenses: [],
  auditLogs: [],
  securitySettings: DEFAULT_CAMPAIGN_SECURITY_SETTINGS,
};

function slugifyCampaignName(name: string, cycle: string): string {
  const base = `${name}-${cycle}`
    .toLowerCase()
    .replace(/^hon\.?\s*/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return base || `campaign-${Date.now()}`;
}

const subscribeNoop = () => () => {};
const getServerNull = () => null;

function createPersistedStore<T>(
  key: string,
  fallback: T,
  validate?: (val: unknown) => boolean,
  legacyResolver?: () => T | null
) {
  let cachedRaw: string | null = null;
  let cachedVal: T = fallback;
  const eventName = `poliledger-store-${key}`;

  const subscribe = (cb: () => void) => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) cb();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(eventName, cb);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(eventName, cb);
    };
  };

  const getSnapshot = (): T => {
    const raw = localStorage.getItem(key);
    if (raw === cachedRaw) return cachedVal;
    cachedRaw = raw;

    if (!raw) {
      if (legacyResolver) {
        const legacy = legacyResolver();
        if (legacy) {
          cachedVal = legacy;
          return cachedVal;
        }
      }
      cachedVal = fallback;
      return cachedVal;
    }

    try {
      const parsed = JSON.parse(raw);
      if (!validate || validate(parsed)) {
        cachedVal = parsed as T;
        return cachedVal;
      }
    } catch {}
    cachedVal = fallback;
    return cachedVal;
  };

  const set = (updater: T | ((prev: T) => T)) => {
    const current = typeof window !== "undefined" ? getSnapshot() : cachedVal;
    const next = typeof updater === "function" ? (updater as (p: T) => T)(current) : updater;
    const serialized = JSON.stringify(next);
    cachedRaw = serialized;
    cachedVal = next;
    if (typeof window !== "undefined") {
      localStorage.setItem(key, serialized);
      window.dispatchEvent(new Event(eventName));
    }
  };

  return { subscribe, getSnapshot, getServerSnapshot: () => fallback, set };
}

function resolveLegacyWorkspaces(): Record<string, CampaignWorkspaceData> | null {
  if (typeof window === "undefined") return null;
  const legacyExpenses = localStorage.getItem("poliledger_expenses");
  const legacyEvents = localStorage.getItem("poliledger_events");
  const legacySecurity = localStorage.getItem("poliledger_security_settings");
  const legacyAudit = localStorage.getItem("poliledger_audit_logs");

  if (!legacyExpenses && !legacyEvents && !legacySecurity && !legacyAudit) {
    return null;
  }

  try {
    return {
      ...INITIAL_WORKSPACES,
      "camp-jane-2026": {
        users: MOCK_USERS,
        categories: MOCK_CATEGORIES,
        events: legacyEvents ? JSON.parse(legacyEvents) : MOCK_EVENTS,
        expenses: legacyExpenses ? JSON.parse(legacyExpenses) : MOCK_EXPENSES,
        auditLogs: legacyAudit ? JSON.parse(legacyAudit) : MOCK_AUDIT_LOGS,
        securitySettings: legacySecurity
          ? JSON.parse(legacySecurity)
          : DEFAULT_CAMPAIGN_SECURITY_SETTINGS,
      },
    };
  } catch {
    return null;
  }
}

const campaignsStore = createPersistedStore<PoliticianCampaign[]>(
  "poliledger_v2_campaigns",
  INITIAL_CAMPAIGNS,
  (val) => Array.isArray(val) && val.length > 0
);

const workspacesStore = createPersistedStore<Record<string, CampaignWorkspaceData>>(
  "poliledger_v2_workspaces",
  INITIAL_WORKSPACES,
  (val) => Boolean(val && typeof val === "object"),
  resolveLegacyWorkspaces
);

const activeCampaignIdStore = createPersistedStore<string>(
  "poliledger_v2_active_campaign_id",
  INITIAL_CAMPAIGNS[0].id,
  (val) => typeof val === "string" && val.length > 0
);

async function computeExpenseIntegrity(expense: MockExpense, version: 1 | 2): Promise<string> {
  if (version === 2) {
    return computeExpenseHashV2({
      id: expense.id,
      amount: expense.amount,
      currency: expense.currency,
      expenseDate: expense.expenseDate,
      description: expense.description,
      vendorName: expense.vendorName,
      categoryId: expense.categoryId,
      eventId: expense.eventId,
      status: expense.status,
      createdById: expense.createdById,
      approvedBy: expense.approvedBy,
      receiptName: expense.receiptName,
      receiptHash: expense.receiptHash,
    });
  }
  return computeExpenseHash({
    id: expense.id,
    amount: expense.amount,
    currency: expense.currency,
    expenseDate: expense.expenseDate,
    vendorName: expense.vendorName,
    categoryId: expense.categoryId,
    status: expense.status,
    createdById: expense.createdById,
    approvedBy: expense.approvedBy,
  });
}

async function sealExpenseV2(expense: MockExpense): Promise<MockExpense> {
  const integrityHash = await computeExpenseIntegrity(expense, 2);
  return { ...expense, integrityHash, integrityVersion: 2 };
}

/** Computes real expense + audit chain integrity and Merkle root for a workspace. */
async function evaluateWorkspaceIntegrity(
  ws: CampaignWorkspaceData
): Promise<LedgerIntegrityReport> {
  const tampered: string[] = [];
  const expenseHashes: string[] = [];

  for (const expense of ws.expenses) {
    const version: 1 | 2 = expense.integrityVersion === 2 ? 2 : 1;
    const expectedHash = await computeExpenseIntegrity(expense, version);

    expenseHashes.push(expectedHash);

    if (ws.ledgerSealed) {
      if (!expense.integrityHash || expense.integrityHash !== expectedHash) {
        tampered.push(expense.id);
      }
    } else if (expense.integrityHash && expense.integrityHash !== expectedHash) {
      tampered.push(expense.id);
    }
  }

  // Verify chronological audit log hash chain (oldest -> newest)
  const chronologicalLogs = [...ws.auditLogs].reverse();
  const brokenAuditEntries: string[] = [];
  let validAuditCount = 0;
  let lastChainedHash: string | null = null;

  for (const entry of chronologicalLogs) {
    if (entry.previousHash !== undefined) {
      const expectedPrev = lastChainedHash || "GENESIS_POLILEDGER_ROOT";
      const recomputed = await computeAuditEntryHash({
        id: entry.id,
        timestamp: entry.timestamp,
        actorId: entry.actorId,
        action: entry.action,
        entityId: entry.entityId,
        details: entry.details,
        previousHash: entry.previousHash,
      });

      const prevLinkOk =
        lastChainedHash === null ? true : entry.previousHash === expectedPrev;
      if (recomputed === entry.hash && prevLinkOk) {
        validAuditCount++;
      } else {
        brokenAuditEntries.push(entry.id);
      }
      lastChainedHash = entry.hash;
    } else {
      // Genesis/seed record anchor validation
      if (/^[a-f0-9]{64}$/i.test(entry.hash)) {
        validAuditCount++;
      } else {
        brokenAuditEntries.push(entry.id);
      }
      lastChainedHash = entry.hash;
    }
  }

  const auditHashes = ws.auditLogs.map((l) => l.hash);
  const merkleRoot = await computeMerkleRoot([...expenseHashes, ...auditHashes]);
  const auditChainValid = brokenAuditEntries.length === 0;

  return {
    isValid: tampered.length === 0 && auditChainValid,
    totalRecordsChecked: ws.expenses.length,
    validRecordsCount: ws.expenses.length - tampered.length,
    tamperedRecords: tampered,
    auditEntriesChecked: ws.auditLogs.length,
    validAuditEntriesCount: validAuditCount,
    brokenAuditEntries,
    auditChainValid,
    lastScannedAt: new Date().toISOString(),
    merkleRoot,
  };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider = ({ children }: { children: ReactNode }) => {
  // Campaigns, Active Campaign & Workspaces backed by hydration-safe external stores
  const campaigns = useSyncExternalStore(
    campaignsStore.subscribe,
    campaignsStore.getSnapshot,
    campaignsStore.getServerSnapshot
  );
  const storedActiveCampaignId = useSyncExternalStore(
    activeCampaignIdStore.subscribe,
    activeCampaignIdStore.getSnapshot,
    activeCampaignIdStore.getServerSnapshot
  );
  const workspaces = useSyncExternalStore(
    workspacesStore.subscribe,
    workspacesStore.getSnapshot,
    workspacesStore.getServerSnapshot
  );

  const urlPublicSlug = useSyncExternalStore(
    subscribeNoop,
    () => new URLSearchParams(window.location.search).get("public") || null,
    getServerNull
  );

  const [manualCampaignOverride, setManualCampaignOverride] = useState(false);
  const [userSelectedTab, setUserSelectedTab] = useState<string | null>(null);

  const setCampaigns = useCallback(
    (updater: PoliticianCampaign[] | ((prev: PoliticianCampaign[]) => PoliticianCampaign[])) => {
      campaignsStore.set(updater);
    },
    []
  );
  const setActiveCampaignId = useCallback((id: string) => {
    setManualCampaignOverride(true);
    activeCampaignIdStore.set(id);
  }, []);
  const setWorkspaces = useCallback(
    (
      updater:
        | Record<string, CampaignWorkspaceData>
        | ((prev: Record<string, CampaignWorkspaceData>) => Record<string, CampaignWorkspaceData>)
    ) => {
      workspacesStore.set(updater);
    },
    []
  );

  // Active user ID per campaign
  const [activeUserByCampaign, setActiveUserByCampaign] = useState<Record<string, string>>({});

  // Resolve active campaign safely (honors ?public=<slug> deep link until switched)
  const activeCampaign = useMemo(() => {
    if (urlPublicSlug && !manualCampaignOverride) {
      const publicTarget = campaigns.find((c) => c.slug === urlPublicSlug);
      if (publicTarget) return publicTarget;
    }
    return campaigns.find((c) => c.id === storedActiveCampaignId) || campaigns[0];
  }, [campaigns, storedActiveCampaignId, urlPublicSlug, manualCampaignOverride]);

  const effectiveCampaignId = activeCampaign.id;

  // Resolve current workspace safely
  const activeWorkspace = useMemo(() => {
    return workspaces[effectiveCampaignId] || EMPTY_WORKSPACE;
  }, [workspaces, effectiveCampaignId]);

  const allUsers = activeWorkspace.users;
  const currentUser = useMemo(() => {
    const selectedUserId = activeUserByCampaign[effectiveCampaignId];
    return allUsers.find((u) => u.id === selectedUserId) || allUsers[0] || MOCK_USERS[0];
  }, [allUsers, activeUserByCampaign, effectiveCampaignId]);

  const expenses = activeWorkspace.expenses;
  const events = activeWorkspace.events;
  const categories = activeWorkspace.categories;
  const auditLogs = activeWorkspace.auditLogs;
  const securitySettings = activeWorkspace.securitySettings;

  // Navigation & Currency
  const activeTab = userSelectedTab ?? (urlPublicSlug ? "transparency" : "dashboard");
  const setActiveTab = useCallback((tab: string) => {
    setUserSelectedTab(tab);
  }, []);
  const [selectedCurrency, setSelectedCurrency] = useState<string>("KES");

  // Session Protection & Lock (persisted via localStorage + useSyncExternalStore)
  const isSessionLocked = useSyncExternalStore(
    subscribeSecurityStore,
    getLockSnapshot,
    getServerBoolFalse
  );
  const failedUnlockAttempts = useSyncExternalStore(
    subscribeSecurityStore,
    getAttemptsSnapshot,
    getServerNumberZero
  );
  const rawLockoutUntil = useSyncExternalStore(
    subscribeSecurityStore,
    getLockoutUntilSnapshot,
    getServerNumberZero
  );
  const lockoutUntil = rawLockoutUntil > 0 ? rawLockoutUntil : null;

  const [securityViolation, setSecurityViolation] = useState<string | null>(null);
  const [ledgerReport, setLedgerReport] = useState<LedgerIntegrityReport | null>(null);
  const [isTwoFactorModalOpen, setIsTwoFactorModalOpen] = useState(false);
  const [pending2FAId, setPending2FAId] = useState<string | null>(null);
  const [requireChallengeModalId, setRequireChallengeModalId] = useState<string | null>(null);

  // Modals & UI states
  const isDarkMode = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerBoolFalse
  );
  const [isAddExpenseOpen, setIsAddExpenseOpenState] = useState(false);
  const [preselectedEventId, setPreselectedEventId] = useState("");
  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [isAddCampaignOpen, setIsAddCampaignOpen] = useState(false);
  const [selectedReceiptExpense, setSelectedReceiptExpense] = useState<MockExpense | null>(null);
  const [selectedEventDetail, setSelectedEventDetail] = useState<MockEvent | null>(null);

  // Filtering & Dismissed alerts
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("ALL");
  const [selectedEventFilter, setSelectedEventFilter] = useState("ALL");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState("ALL");
  const [dismissedAlertsByCampaign, setDismissedAlertsByCampaign] = useState<
    Record<string, string[]>
  >({});

  const dismissedAlerts = useMemo(
    () => dismissedAlertsByCampaign[effectiveCampaignId] || [],
    [dismissedAlertsByCampaign, effectiveCampaignId]
  );

  const pending2FAApprovalExpense = useMemo(() => {
    if (!requireChallengeModalId) return null;
    return expenses.find((e) => e.id === requireChallengeModalId) || null;
  }, [requireChallengeModalId, expenses]);

  const workspacesRef = useRef(workspaces);
  const auditQueueRef = useRef<Record<string, Promise<void>>>({});
  const auditHeadHashRef = useRef<Record<string, string>>({});

  useEffect(() => {
    workspacesRef.current = workspaces;
  }, [workspaces]);

  // Upgrade unsealed or valid v1 workspaces cleanly to v2 SHA-256 record seals
  useEffect(() => {
    const needsSealing = Object.entries(workspaces).filter(([, ws]) => {
      if (!ws.ledgerSealed) return true;
      return ws.expenses.some((exp) => exp.integrityVersion !== 2 && Boolean(exp.integrityHash));
    });
    if (needsSealing.length === 0) return;

    let cancelled = false;
    (async () => {
      const updates: Record<string, CampaignWorkspaceData> = {};
      for (const [campId, ws] of needsSealing) {
        let changed = !ws.ledgerSealed;
        const upgradedExpenses = await Promise.all(
          ws.expenses.map(async (exp) => {
            if (!ws.ledgerSealed && !exp.integrityHash) {
              changed = true;
              return sealExpenseV2(exp);
            }
            if (exp.integrityVersion !== 2 && exp.integrityHash) {
              const validV1 = (await computeExpenseIntegrity(exp, 1)) === exp.integrityHash;
              // Only upgrade intact v1 records; leave tampered hashes flagged
              if (validV1) {
                changed = true;
                return sealExpenseV2(exp);
              }
            }
            return exp;
          })
        );
        if (changed) {
          updates[campId] = {
            ...ws,
            expenses: upgradedExpenses,
            ledgerSealed: true,
          };
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setWorkspaces((prev) => ({ ...prev, ...updates }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [workspaces, setWorkspaces]);

  // Synchronize .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDarkMode);
  }, [isDarkMode]);

  const toggleDarkMode = useCallback(() => {
    if (typeof window === "undefined") return;
    const next = !isDarkMode;
    localStorage.setItem("poliledger_theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
    window.dispatchEvent(new Event("poliledger-theme-change"));
  }, [isDarkMode]);

  // Inactivity auto-lock timer
  useEffect(() => {
    if (!securitySettings.sessionTimeoutMinutes || securitySettings.sessionTimeoutMinutes <= 0)
      return;

    let timeoutId: NodeJS.Timeout;

    const resetTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        localStorage.setItem(LOCK_STORAGE_KEY, "true");
        emitSecurityStoreChange();
      }, securitySettings.sessionTimeoutMinutes * 60 * 1000);
    };

    const handleUserActivity = () => {
      if (!isSessionLocked) {
        resetTimer();
      }
    };

    window.addEventListener("mousemove", handleUserActivity);
    window.addEventListener("keydown", handleUserActivity);
    window.addEventListener("click", handleUserActivity);

    resetTimer();

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("mousemove", handleUserActivity);
      window.removeEventListener("keydown", handleUserActivity);
      window.removeEventListener("click", handleUserActivity);
    };
  }, [securitySettings.sessionTimeoutMinutes, isSessionLocked]);

  // Helper to update a workspace partition cleanly
  const updateWorkspace = useCallback(
    (
      campaignId: string,
      updater: (ws: CampaignWorkspaceData) => CampaignWorkspaceData
    ) => {
      setWorkspaces((prev) => {
        const current = prev[campaignId] || EMPTY_WORKSPACE;
        return {
          ...prev,
          [campaignId]: updater(current),
        };
      });
    },
    [setWorkspaces]
  );

  // ─── AUDIT LOGGING HELPER (SERIALIZED PER CAMPAIGN) ────────────────
  const logAuditEvent = useCallback(
    (
      action: string,
      entityId: string,
      entityName: string,
      details: string,
      status: "VERIFIED" | "ALERT" | "REJECTED" | "LOGGED" = "LOGGED",
      overrideCampaignId?: string,
      overrideActor?: { id: string; name: string; role: Role | "SYSTEM" }
    ): Promise<void> => {
      const targetCampaignId = overrideCampaignId || effectiveCampaignId;
      const actor = overrideActor || {
        id: currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
      };
      const constituency = activeCampaign.constituency;

      const prevQueue = auditQueueRef.current[targetCampaignId] || Promise.resolve();
      const nextTask = prevQueue
        .catch(() => {})
        .then(async () => {
          const targetWs = workspacesRef.current[targetCampaignId] || activeWorkspace;
          const now = new Date().toISOString();
          const id = `aud-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          const previousHash =
            auditHeadHashRef.current[targetCampaignId] ||
            targetWs.auditLogs[0]?.hash ||
            "GENESIS_POLILEDGER_ROOT";

          const hash = await computeAuditEntryHash({
            id,
            timestamp: now,
            actorId: actor.id,
            action,
            entityId,
            details,
            previousHash,
          });

          auditHeadHashRef.current[targetCampaignId] = hash;

          const newEntry: AuditLogEntry = {
            id,
            timestamp: now,
            actorId: actor.id,
            actorName: actor.name,
            actorRole: actor.role,
            action,
            entityId,
            entityName,
            details,
            ipAddress: `197.232.88.42 (${constituency}, Verified)`,
            hash,
            previousHash,
            status,
          };

          updateWorkspace(targetCampaignId, (ws) => ({
            ...ws,
            auditLogs: [newEntry, ...ws.auditLogs],
          }));
        });

      auditQueueRef.current[targetCampaignId] = nextTask;
      return nextTask;
    },
    [effectiveCampaignId, activeWorkspace, currentUser, activeCampaign.constituency, updateWorkspace]
  );

  // ─── RBAC GUARD HELPER ─────────────────────────────────────────────
  const enforcePermission = useCallback(
    (allowed: boolean, actionLabel: string, requiredDesc: string): boolean => {
      if (allowed) return true;
      setSecurityViolation(
        `RBAC Policy Violation: Role "${currentUser.role}" (${currentUser.name}) is not authorized to ${actionLabel}. Permitted role(s): ${requiredDesc}.`
      );
      void logAuditEvent(
        "RBAC_UNAUTHORIZED_ACTION",
        currentUser.id,
        actionLabel,
        `Blocked unauthorized attempt by ${currentUser.name} (${currentUser.role}) to ${actionLabel}.`,
        "ALERT"
      );
      return false;
    },
    [currentUser, logAuditEvent]
  );

  const setIsAddExpenseOpen = useCallback(
    (open: boolean) => {
      if (open && !canCreateExpense(currentUser.role)) {
        enforcePermission(
          false,
          "log new expense claims",
          "Politician, Campaign Manager, Staff, or Admin"
        );
        return;
      }
      setIsAddExpenseOpenState(open);
      if (!open) setPreselectedEventId("");
    },
    [currentUser.role, enforcePermission]
  );

  const openAddExpenseModal = useCallback(
    (eventId?: string) => {
      if (!canCreateExpense(currentUser.role)) {
        enforcePermission(
          false,
          "log new expense claims",
          "Politician, Campaign Manager, Staff, or Admin"
        );
        return;
      }
      setPreselectedEventId(eventId || "");
      setIsAddExpenseOpenState(true);
    },
    [currentUser.role, enforcePermission]
  );

  // ─── MULTI-POLITICIAN CAMPAIGN ACTIONS ─────────────────────────────

  const switchCampaign = useCallback(
    (campaignId: string) => {
      const target = campaigns.find((c) => c.id === campaignId);
      if (!target) return;

      setActiveCampaignId(campaignId);
      setSelectedCurrency(target.defaultCurrency || "KES");
      setSelectedReceiptExpense(null);
      setSelectedEventDetail(null);
      setIsAddExpenseOpenState(false);
      setPreselectedEventId("");
      setPending2FAId(null);
      setRequireChallengeModalId(null);
      setLedgerReport(null);
      setSearchQuery("");
      setSelectedCategoryFilter("ALL");
      setSelectedEventFilter("ALL");
      setSelectedStatusFilter("ALL");

      const targetUsers = workspaces[campaignId]?.users || [];
      const primaryUser = targetUsers[0];
      if (primaryUser) {
        void logAuditEvent(
          "CAMPAIGN_WORKSPACE_OPENED",
          target.id,
          `${target.politicianName} (${target.office})`,
          `Switched active workspace to ${target.politicianName} campaign ledger.`,
          "LOGGED",
          campaignId,
          { id: primaryUser.id, name: primaryUser.name, role: primaryUser.role }
        );
      }
    },
    [campaigns, workspaces, logAuditEvent, setActiveCampaignId]
  );

  const addCampaign = useCallback(
    (input: NewCampaignInput): PoliticianCampaign => {
      const id = `camp-${Date.now()}`;
      const baseSlug = slugifyCampaignName(input.politicianName, input.electionCycle);
      const slugExists = campaigns.some((c) => c.slug === baseSlug);
      const slug = slugExists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

      const newCampaign: PoliticianCampaign = {
        id,
        slug,
        politicianName: input.politicianName.trim(),
        office: input.office.trim(),
        constituency: input.constituency.trim(),
        party: input.party.trim() || "Independent Candidate",
        electionCycle: input.electionCycle.trim() || "Elections 2026",
        accentColor: input.accentColor,
        defaultCurrency: input.defaultCurrency || "KES",
        publicTransparencyEnabled: input.publicTransparencyEnabled,
        accessPin: input.accessPin?.trim() || "2026",
        createdAt: new Date().toISOString(),
      };

      const initials = newCampaign.politicianName
        .replace(/^hon\.?\s*/i, "")
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

      const emailDomain = `${slug.replace(/[^a-z0-9]/g, "")}.ke`;
      const politicianUser: MockUser = {
        id: `${id}-usr-1`,
        name: newCampaign.politicianName,
        email: `candidate@${emailDomain}`,
        role: "POLITICIAN",
        avatar: "",
        title: `${newCampaign.office} Candidate & Campaign Owner`,
      };
      const managerUser: MockUser = {
        id: `${id}-usr-2`,
        name: input.managerName?.trim() || `${initials} Campaign Director`,
        email: input.managerEmail?.trim() || `director@${emailDomain}`,
        role: "CAMPAIGN_MANAGER",
        avatar: "",
        title: "Campaign Operations Manager",
      };
      const staffUser: MockUser = {
        id: `${id}-usr-3`,
        name: "Field Logistics Officer",
        email: `logistics@${emailDomain}`,
        role: "STAFF",
        avatar: "",
        title: `${newCampaign.constituency} Event Coordinator`,
      };
      const auditorUser: MockUser = {
        id: `${id}-usr-4`,
        name: input.auditorName?.trim() || "Independent Compliance CPA",
        email: input.auditorEmail?.trim() || `audit@${emailDomain}`,
        role: "AUDITOR",
        avatar: "",
        title: "Certified Public Accountant & Compliance Officer",
      };

      const budgetCapInKes = Math.round(
        input.totalBudgetCap * (EXCHANGE_RATES[newCampaign.defaultCurrency] || 1)
      );

      const genesisTimestamp = new Date().toISOString();
      const genesisId = `aud-${Date.now()}`;
      const genesisDetails = `Multi-politician campaign workspace provisioned for ${newCampaign.constituency} (${newCampaign.party}) with budget cap ${newCampaign.defaultCurrency} ${input.totalBudgetCap.toLocaleString()}.`;

      const initialWorkspace: CampaignWorkspaceData = {
        users: [politicianUser, managerUser, staffUser, auditorUser],
        categories: createScaledCategories(budgetCapInKes),
        events: [],
        expenses: [],
        ledgerSealed: true,
        auditLogs: [
          {
            id: genesisId,
            timestamp: genesisTimestamp,
            actorId: politicianUser.id,
            actorName: politicianUser.name,
            actorRole: "POLITICIAN",
            action: "CAMPAIGN_INITIALIZED",
            entityId: newCampaign.id,
            entityName: `${newCampaign.politicianName} — ${newCampaign.office}`,
            details: genesisDetails,
            ipAddress: `197.232.88.42 (${newCampaign.constituency})`,
            previousHash: "GENESIS_POLILEDGER_ROOT",
            hash: "0".repeat(64),
            status: "VERIFIED",
          },
        ],
        securitySettings: {
          ...DEFAULT_CAMPAIGN_SECURITY_SETTINGS,
          totpSecret: generateTotpSecret(),
        },
      };

      setCampaigns((prev) => [...prev, newCampaign]);
      setWorkspaces((prev) => ({
        ...prev,
        [id]: initialWorkspace,
      }));
      setActiveCampaignId(id);
      setSelectedCurrency(newCampaign.defaultCurrency);
      setLedgerReport(null);

      // Seal the genesis audit log with genuine SHA-256 asynchronously
      void computeAuditEntryHash({
        id: genesisId,
        timestamp: genesisTimestamp,
        actorId: politicianUser.id,
        action: "CAMPAIGN_INITIALIZED",
        entityId: newCampaign.id,
        details: genesisDetails,
        previousHash: "GENESIS_POLILEDGER_ROOT",
      }).then((realHash) => {
        setWorkspaces((prev) => {
          const ws = prev[id];
          if (!ws) return prev;
          return {
            ...prev,
            [id]: {
              ...ws,
              auditLogs: ws.auditLogs.map((l) =>
                l.id === genesisId ? { ...l, hash: realHash } : l
              ),
            },
          };
        });
      });

      return newCampaign;
    },
    [campaigns, setActiveCampaignId, setCampaigns, setWorkspaces]
  );

  const updateCampaign = useCallback(
    (campaignId: string, updates: Partial<PoliticianCampaign>) => {
      if (
        !enforcePermission(
          canManageTeam(currentUser.role),
          "modify campaign governance settings",
          "Politician or Admin"
        )
      ) {
        return;
      }

      setCampaigns((prev) =>
        prev.map((c) => (c.id === campaignId ? { ...c, ...updates } : c))
      );
      void logAuditEvent(
        "CAMPAIGN_PROFILE_UPDATED",
        campaignId,
        updates.politicianName || campaignId,
        `Campaign settings updated: ${Object.keys(updates).join(", ")}`,
        "LOGGED",
        campaignId
      );
    },
    [currentUser.role, enforcePermission, logAuditEvent, setCampaigns]
  );

  const deleteCampaign = useCallback(
    (campaignId: string): boolean => {
      if (
        !enforcePermission(
          canManageTeam(currentUser.role),
          "delete a politician campaign workspace",
          "Politician or Admin"
        )
      ) {
        return false;
      }
      if (campaigns.length <= 1) return false;
      const remaining = campaigns.filter((c) => c.id !== campaignId);
      setCampaigns(remaining);
      setWorkspaces((prev) => {
        const copy = { ...prev };
        delete copy[campaignId];
        return copy;
      });
      if (effectiveCampaignId === campaignId && remaining[0]) {
        setActiveCampaignId(remaining[0].id);
        setSelectedCurrency(remaining[0].defaultCurrency || "KES");
      }
      return true;
    },
    [campaigns, effectiveCampaignId, currentUser.role, enforcePermission, setActiveCampaignId, setCampaigns, setWorkspaces]
  );

  const addTeamMember = useCallback(
    (
      campaignId: string,
      member: { name: string; email: string; role: Role; title: string }
    ) => {
      if (
        !enforcePermission(
          canManageTeam(currentUser.role),
          "onboard new team members",
          "Politician or Admin"
        )
      ) {
        return;
      }

      const newUser: MockUser = {
        id: `${campaignId}-usr-${Date.now()}`,
        name: member.name.trim(),
        email: member.email.trim(),
        role: member.role,
        avatar: "",
        title: member.title.trim() || member.role,
      };

      updateWorkspace(campaignId, (ws) => ({
        ...ws,
        users: [...ws.users, newUser],
      }));

      void logAuditEvent(
        "TEAM_MEMBER_ADDED",
        newUser.id,
        newUser.name,
        `Onboarded ${newUser.name} as ${newUser.role} (${newUser.title}) into campaign workspace.`,
        "VERIFIED",
        campaignId
      );
    },
    [currentUser.role, enforcePermission, updateWorkspace, logAuditEvent]
  );

  const getCampaignWorkspace = useCallback(
    (campaignId: string): CampaignWorkspaceData => {
      return workspaces[campaignId] || EMPTY_WORKSPACE;
    },
    [workspaces]
  );

  const getCampaignMetrics = useCallback(
    (campaignId: string): CampaignMetrics => {
      const ws = workspaces[campaignId] || EMPTY_WORKSPACE;
      const totalSpentCalc = ws.expenses
        .filter((e) => e.status === "APPROVED" || e.status === "SUBMITTED")
        .reduce((sum, e) => sum + e.amount, 0);
      const approvedSpentCalc = ws.expenses
        .filter((e) => e.status === "APPROVED")
        .reduce((sum, e) => sum + e.amount, 0);
      const totalBudgetCalc = ws.categories.reduce((sum, c) => sum + c.budgetLimit, 0) || 1;
      const pendingCount = ws.expenses.filter((e) => e.status === "SUBMITTED").length;
      const approvedCount = ws.expenses.filter((e) => e.status === "APPROVED").length;

      return {
        totalSpent: totalSpentCalc,
        approvedSpent: approvedSpentCalc,
        totalBudget: totalBudgetCalc,
        pendingCount,
        approvedCount,
        eventCount: ws.events.length,
        teamCount: ws.users.length,
        budgetPercentage: Math.round((totalSpentCalc / totalBudgetCalc) * 100),
      };
    },
    [workspaces]
  );

  // Switch User / Role within Active Campaign
  const switchUser = (userId: string) => {
    const user = allUsers.find((u) => u.id === userId);
    if (user) {
      setActiveUserByCampaign((prev) => ({
        ...prev,
        [effectiveCampaignId]: user.id,
      }));
      void logAuditEvent(
        "USER_SWITCH_ROLE",
        user.id,
        user.name,
        `Active session context switched to role: ${user.role} (${user.title}) in ${activeCampaign.politicianName}'s campaign`,
        "LOGGED",
        effectiveCampaignId,
        { id: user.id, name: user.name, role: user.role }
      );
    }
  };

  // Convert and format currency
  const convertFromKes = useCallback(
    (amountInKes: number): number => {
      const rate = EXCHANGE_RATES[selectedCurrency] || 1;
      return amountInKes / rate;
    },
    [selectedCurrency]
  );

  const formatMoney = useCallback(
    (amountInKes: number): string => {
      const converted = convertFromKes(amountInKes);
      const symbol = CURRENCY_SYMBOLS[selectedCurrency] || selectedCurrency;
      return `${symbol} ${new Intl.NumberFormat("en-KE", {
        maximumFractionDigits:
          selectedCurrency === "KES" || selectedCurrency === "UGX" || selectedCurrency === "TZS"
            ? 0
            : 2,
        minimumFractionDigits: 0,
      }).format(converted)}`;
    },
    [convertFromKes, selectedCurrency]
  );

  // Total spent calculation (only approved + submitted)
  const totalSpent = expenses
    .filter((e) => e.status === "APPROVED" || e.status === "SUBMITTED")
    .reduce((sum, e) => sum + e.amount, 0);

  const totalCampaignBudget = categories.reduce((sum, c) => sum + c.budgetLimit, 0) || 1;

  // Dynamic Budget Alerts (75% warning, 90%+ critical)
  const budgetAlerts: MockBudgetAlert[] = [];

  categories.forEach((cat) => {
    const catSpent = expenses
      .filter((e) => e.categoryId === cat.id && (e.status === "APPROVED" || e.status === "SUBMITTED"))
      .reduce((sum, e) => sum + e.amount, 0);

    const pct = Math.round((catSpent / cat.budgetLimit) * 100);
    if (pct >= 90) {
      budgetAlerts.push({
        id: `alert-cat-${cat.id}`,
        type: "CATEGORY",
        targetId: cat.id,
        targetName: cat.name,
        spent: catSpent,
        limit: cat.budgetLimit,
        percentage: pct,
        threshold: 90,
        severity: "CRITICAL",
        message: `${cat.name} spending has reached ${pct}% of its budget limit (${formatMoney(catSpent)} / ${formatMoney(cat.budgetLimit)})!`,
      });
    } else if (pct >= 75) {
      budgetAlerts.push({
        id: `alert-cat-${cat.id}`,
        type: "CATEGORY",
        targetId: cat.id,
        targetName: cat.name,
        spent: catSpent,
        limit: cat.budgetLimit,
        percentage: pct,
        threshold: 75,
        severity: "WARNING",
        message: `${cat.name} spending is at ${pct}% of its budget allocation.`,
      });
    }
  });

  events.forEach((evt) => {
    const evtSpent = expenses
      .filter((e) => e.eventId === evt.id && (e.status === "APPROVED" || e.status === "SUBMITTED"))
      .reduce((sum, e) => sum + e.amount, 0);

    const pct = Math.round((evtSpent / evt.budget) * 100);
    if (pct >= 90) {
      budgetAlerts.push({
        id: `alert-evt-${evt.id}`,
        type: "EVENT",
        targetId: evt.id,
        targetName: evt.name,
        spent: evtSpent,
        limit: evt.budget,
        percentage: pct,
        threshold: 90,
        severity: "CRITICAL",
        message: `Event "${evt.name}" has consumed ${pct}% of its allocated budget!`,
      });
    } else if (pct >= 75) {
      budgetAlerts.push({
        id: `alert-evt-${evt.id}`,
        type: "EVENT",
        targetId: evt.id,
        targetName: evt.name,
        spent: evtSpent,
        limit: evt.budget,
        percentage: pct,
        threshold: 75,
        severity: "WARNING",
        message: `Event "${evt.name}" is approaching its budget limit (${pct}% used).`,
      });
    }
  });

  const dismissAlert = (id: string) => {
    setDismissedAlertsByCampaign((prev) => ({
      ...prev,
      [effectiveCampaignId]: [...(prev[effectiveCampaignId] || []), id],
    }));
  };

  // ─── SECURITY SETTINGS, PIN & SESSION LOCK MUTATIONS ───────────────

  const ensureTotpSecret = useCallback((): string => {
    if (securitySettings.totpSecret) return securitySettings.totpSecret;
    const generated = generateTotpSecret();
    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      securitySettings: { ...ws.securitySettings, totpSecret: generated },
    }));
    return generated;
  }, [securitySettings.totpSecret, effectiveCampaignId, updateWorkspace]);

  const updateSecuritySettings = (settings: Partial<SecuritySettings>) => {
    if (
      !enforcePermission(
        canManageSettings(currentUser.role),
        "modify campaign security policies",
        "Politician or Admin"
      )
    ) {
      return;
    }

    const updated = { ...securitySettings, ...settings };
    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      securitySettings: updated,
    }));
    void logAuditEvent(
      "SECURITY_SETTINGS_UPDATED",
      "sec-config",
      `${activeCampaign.politicianName} Security Policy`,
      `Security policy updated: 2FA=${updated.twoFactorEnabled}, SeparationOfDuties=${updated.separationOfDuties}, PII=${updated.piiMaskingEnabled}, SessionTimeout=${updated.sessionTimeoutMinutes}m`,
      "VERIFIED"
    );
  };

  const updateCampaignAccessPin = (
    currentPin: string,
    newPin: string
  ): { ok: boolean; error?: string } => {
    if (
      !enforcePermission(
        canManageSettings(currentUser.role),
        "rotate workspace access PIN",
        "Politician or Admin"
      )
    ) {
      return { ok: false, error: "Unauthorized role for PIN management." };
    }

    const expectedCurrent = activeCampaign.accessPin || "2026";
    if (currentPin.trim() !== expectedCurrent) {
      return { ok: false, error: "Current campaign access PIN does not match." };
    }
    const cleanNew = newPin.trim();
    if (cleanNew.length < 4) {
      return { ok: false, error: "New PIN must be at least 4 characters." };
    }

    setCampaigns((prev) =>
      prev.map((c) => (c.id === effectiveCampaignId ? { ...c, accessPin: cleanNew } : c))
    );
    void logAuditEvent(
      "ACCESS_PIN_ROTATED",
      effectiveCampaignId,
      `${activeCampaign.politicianName} Access Control`,
      `Workspace unlock PIN rotated by ${currentUser.name} (${currentUser.role}).`,
      "VERIFIED"
    );
    return { ok: true };
  };

  const lockSession = () => {
    localStorage.setItem(LOCK_STORAGE_KEY, "true");
    emitSecurityStoreChange();
    void logAuditEvent(
      "SESSION_LOCKED",
      currentUser.id,
      currentUser.name,
      `User manually locked ${activeCampaign.politicianName}'s campaign ledger session`,
      "LOGGED"
    );
  };

  const unlockSession = (pinOrPassword: string): boolean => {
    const now = Date.now();
    const activeLockoutUntil = Number(localStorage.getItem(LOCKOUT_STORAGE_KEY) || "0") || 0;
    if (activeLockoutUntil > now) {
      return false;
    }

    const expectedPin = activeCampaign.accessPin || "2026";
    const valid = pinOrPassword === expectedPin;

    if (valid) {
      localStorage.setItem(LOCK_STORAGE_KEY, "false");
      localStorage.setItem(ATTEMPTS_STORAGE_KEY, "0");
      localStorage.setItem(LOCKOUT_STORAGE_KEY, "0");
      emitSecurityStoreChange();

      void logAuditEvent(
        "SESSION_UNLOCKED",
        currentUser.id,
        currentUser.name,
        `Session authenticated and unlocked for ${activeCampaign.politicianName}`,
        "VERIFIED"
      );
      return true;
    }

    const nextAttempts = (Number(localStorage.getItem(ATTEMPTS_STORAGE_KEY) || "0") || 0) + 1;
    localStorage.setItem(ATTEMPTS_STORAGE_KEY, String(nextAttempts));

    if (nextAttempts >= MAX_FAILED_UNLOCK_ATTEMPTS) {
      const cooldownUntil = now + LOCKOUT_DURATION_MS;
      localStorage.setItem(LOCKOUT_STORAGE_KEY, String(cooldownUntil));
      void logAuditEvent(
        "BRUTE_FORCE_LOCKOUT",
        currentUser.id,
        currentUser.name,
        `Excessive failed PIN attempts (${nextAttempts}). Vault locked for 30 seconds.`,
        "ALERT"
      );
    }

    emitSecurityStoreChange();
    return false;
  };

  const clearSecurityViolation = () => {
    setSecurityViolation(null);
  };

  // ─── CRYPTOGRAPHIC LEDGER INTEGRITY SCANNER ────────────────────────

  const verifyLedgerIntegrity = useCallback(
    async (silent: boolean = false): Promise<LedgerIntegrityReport> => {
      const report = await evaluateWorkspaceIntegrity(activeWorkspace);
      setLedgerReport(report);

      if (!silent) {
        await logAuditEvent(
          report.isValid ? "INTEGRITY_SCAN_COMPLETED" : "INTEGRITY_TAMPER_DETECTED",
          "ledger-root",
          `${activeCampaign.politicianName} Cryptographic Audit`,
          report.isValid
            ? `Integrity scan verified ${report.validRecordsCount}/${report.totalRecordsChecked} expense seals and ${report.validAuditEntriesCount}/${report.auditEntriesChecked} audit blocks. Merkle Root: ${report.merkleRoot.substring(0, 16)}...`
            : `ALERT: Detected ${report.tamperedRecords.length} tampered expense record(s) [${report.tamperedRecords.join(", ")}] and ${report.brokenAuditEntries?.length || 0} broken audit chain block(s)!`,
          report.isValid ? "VERIFIED" : "ALERT"
        );
      }

      return report;
    },
    [activeWorkspace, activeCampaign.politicianName, logAuditEvent]
  );

  const resealLedgerIntegrity = useCallback(async (): Promise<LedgerIntegrityReport | null> => {
    if (
      !enforcePermission(
        canManageSettings(currentUser.role),
        "re-seal cryptographic ledger hashes",
        "Politician or Admin"
      )
    ) {
      return null;
    }

    const sealedExpenses = await Promise.all(
      activeWorkspace.expenses.map((exp) => sealExpenseV2(exp))
    );

    const updatedWs: CampaignWorkspaceData = {
      ...activeWorkspace,
      expenses: sealedExpenses,
      ledgerSealed: true,
    };

    setWorkspaces((prev) => ({
      ...prev,
      [effectiveCampaignId]: updatedWs,
    }));

    const report = await evaluateWorkspaceIntegrity(updatedWs);
    setLedgerReport(report);

    await logAuditEvent(
      "INTEGRITY_RESEALED_BY_ADMIN",
      "ledger-root",
      `${activeCampaign.politicianName} Ledger Re-Seal`,
      `Authorized re-seal completed by ${currentUser.name} (${currentUser.role}). Merkle Root: ${report.merkleRoot.substring(0, 16)}...`,
      "ALERT"
    );

    return report;
  }, [
    activeWorkspace,
    activeCampaign.politicianName,
    effectiveCampaignId,
    currentUser,
    enforcePermission,
    logAuditEvent,
    setWorkspaces,
  ]);

  // ─── EXPENSE MUTATIONS WITH RBAC, SHA-256 SEAL & 2FA GATING ────────

  const sealExpensePatch = useCallback(
    async (campaignId: string, expense: MockExpense) => {
      const sealed = await sealExpenseV2(expense);

      setWorkspaces((prev) => {
        const ws = prev[campaignId];
        if (!ws) return prev;
        return {
          ...prev,
          [campaignId]: {
            ...ws,
            ledgerSealed: true,
            expenses: ws.expenses.map((exp) =>
              exp.id === expense.id ? sealed : exp
            ),
          },
        };
      });
    },
    [setWorkspaces]
  );

  const finalizeApproveExpense = useCallback(
    async (target: MockExpense, mfaVerified: boolean) => {
      const approvedAt = new Date().toISOString();
      const sealedExpense = await sealExpenseV2({
        ...target,
        status: "APPROVED" as ExpenseStatus,
        approvedBy: currentUser.name,
        approvedAt,
        rejectionReason: undefined,
      });

      updateWorkspace(effectiveCampaignId, (ws) => ({
        ...ws,
        ledgerSealed: true,
        expenses: ws.expenses.map((exp) =>
          exp.id === target.id ? sealedExpense : exp
        ),
      }));

      await logAuditEvent(
        mfaVerified ? "MFA_HIGH_VALUE_APPROVED" : "EXPENSE_APPROVED",
        target.id,
        target.description,
        `Approved by ${currentUser.name} (${currentUser.role})${mfaVerified ? " with TOTP 2FA verification" : ""}. Amount: ${formatMoney(target.amount)}. Vendor: ${target.vendorName || "N/A"}`,
        "VERIFIED"
      );
    },
    [currentUser, effectiveCampaignId, updateWorkspace, logAuditEvent, formatMoney]
  );

  const addExpense: AppContextType["addExpense"] = async (data) => {
    if (
      !enforcePermission(
        canCreateExpense(currentUser.role),
        "create expense records",
        "Politician, Campaign Manager, Staff, or Admin"
      )
    ) {
      return;
    }

    const category = categories.find((c) => c.id === data.categoryId);
    const event = events.find((e) => e.id === data.eventId);

    const newExpense: MockExpense = await sealExpenseV2({
      ...data,
      id: `exp-${Date.now()}`,
      categoryName: category?.name || "Miscellaneous",
      categoryIcon: category?.icon || "📁",
      categoryColor: category?.colorHex || "#6B7280",
      eventName: event?.name,
      createdById: currentUser.id,
      createdByName: currentUser.name,
      createdByRole: currentUser.role,
      createdAt: new Date().toISOString(),
      status:
        currentUser.role === "POLITICIAN" && !securitySettings.separationOfDuties
          ? "APPROVED"
          : "SUBMITTED",
      approvedBy:
        currentUser.role === "POLITICIAN" && !securitySettings.separationOfDuties
          ? currentUser.name
          : undefined,
      approvedAt:
        currentUser.role === "POLITICIAN" && !securitySettings.separationOfDuties
          ? new Date().toISOString()
          : undefined,
    });

    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      ledgerSealed: true,
      expenses: [newExpense, ...ws.expenses],
    }));

    await logAuditEvent(
      "EXPENSE_CREATED",
      newExpense.id,
      `${newExpense.description} (${formatMoney(newExpense.amount)})`,
      `Created by ${currentUser.name} (${currentUser.role}). Vendor: ${newExpense.vendorName || "N/A"}. Status: ${newExpense.status}`,
      "LOGGED"
    );
  };

  const updateExpense = async (id: string, updates: Partial<MockExpense>) => {
    if (
      !enforcePermission(
        canEditExpense(currentUser.role),
        "modify expense records",
        "Politician, Campaign Manager, Staff, or Admin"
      )
    ) {
      return;
    }

    const existing = expenses.find((e) => e.id === id);
    if (!existing) return;
    const merged = { ...existing, ...updates };

    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      expenses: ws.expenses.map((exp) => (exp.id === id ? merged : exp)),
    }));
    await sealExpensePatch(effectiveCampaignId, merged);

    await logAuditEvent(
      "EXPENSE_UPDATED",
      id,
      updates.description || existing.description,
      `Expense updated by ${currentUser.name}. Attributes modified: ${Object.keys(updates).join(", ")}`,
      "LOGGED"
    );
  };

  const deleteExpense = async (id: string) => {
    const target = expenses.find((e) => e.id === id);
    if (!target) return;

    const canDeleteThis =
      currentUser.role === "ADMIN" ||
      (canEditExpense(currentUser.role) &&
        target.status === "DRAFT" &&
        target.createdById === currentUser.id);

    if (
      !enforcePermission(
        canDeleteThis,
        "delete an expense record",
        "Admin (any) or Creator (DRAFT only)"
      )
    ) {
      return;
    }

    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      expenses: ws.expenses.filter((exp) => exp.id !== id),
    }));

    await logAuditEvent(
      "EXPENSE_DELETED",
      id,
      target.description,
      `Expense permanently removed by ${currentUser.name} (${currentUser.role}). Amount: ${target.currency} ${target.amount}`,
      "ALERT"
    );
  };

  const approveExpense = (id: string): boolean => {
    const target = expenses.find((e) => e.id === id);
    if (!target) return false;

    if (
      !enforcePermission(
        canApproveExpense(currentUser.role),
        "approve expenses",
        "Auditor, Politician, or Admin"
      )
    ) {
      return false;
    }

    if (securitySettings.separationOfDuties && target.createdById === currentUser.id) {
      setSecurityViolation(
        `Security Policy Enforcement: Separation of Duties (Four-Eyes Principle) prevents self-approval. You created "${target.description}". An independent auditor or candidate must review and authorize this expense.`
      );
      void logAuditEvent(
        "SELF_APPROVAL_PREVENTED",
        target.id,
        target.description,
        `Self-approval blocked for ${currentUser.name} under strict Separation of Duties policy.`,
        "ALERT"
      );
      return false;
    }

    // Require 2FA verification for large expenditures before approving
    if (
      securitySettings.require2FAForLargeExpenses &&
      target.amount >= securitySettings.largeExpenseThreshold
    ) {
      if (!securitySettings.twoFactorEnabled) {
        ensureTotpSecret();
        setPending2FAId(target.id);
        setIsTwoFactorModalOpen(true);
        return false;
      }
      setRequireChallengeModalId(target.id);
      return false;
    }

    void finalizeApproveExpense(target, false);
    return true;
  };

  const complete2FAEnrollment = async (
    totpCode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const secret = ensureTotpSecret();
    const valid = await verifyTotpCode(secret, totpCode);
    if (!valid) {
      return {
        ok: false,
        error: "Invalid 6-digit TOTP token. Verify using your authenticator code.",
      };
    }

    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      securitySettings: {
        ...ws.securitySettings,
        twoFactorEnabled: true,
        totpSecret: secret,
      },
    }));

    await logAuditEvent(
      "MFA_TOTP_ENABLED",
      "sec-mfa",
      "Two-Factor Authentication",
      "TOTP Two-Factor Authenticator verified and bound to campaign security policy.",
      "VERIFIED"
    );

    // If enrollment was triggered mid-approval for a high-value claim, finalize it cleanly
    if (pending2FAId) {
      const pendingTarget = expenses.find((e) => e.id === pending2FAId);
      setPending2FAId(null);
      if (pendingTarget) {
        await finalizeApproveExpense(pendingTarget, true);
      }
    }

    return { ok: true };
  };

  const confirm2FAApproval = async (
    totpCode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!requireChallengeModalId) {
      return { ok: false, error: "No pending approval challenge." };
    }
    const target = expenses.find((e) => e.id === requireChallengeModalId);
    if (!target) {
      setRequireChallengeModalId(null);
      return { ok: false, error: "Expense record no longer exists." };
    }

    const secret = ensureTotpSecret();
    const valid = await verifyTotpCode(secret, totpCode);
    if (!valid) {
      void logAuditEvent(
        "MFA_CHALLENGE_FAILED",
        target.id,
        target.description,
        `Failed 2FA step-up token entered by ${currentUser.name} while attempting high-value approval.`,
        "ALERT"
      );
      return { ok: false, error: "Invalid 6-digit TOTP code. Approval blocked." };
    }

    setRequireChallengeModalId(null);
    await finalizeApproveExpense(target, true);
    return { ok: true };
  };

  const cancel2FAApproval = () => {
    if (pending2FAApprovalExpense) {
      void logAuditEvent(
        "MFA_CHALLENGE_CANCELLED",
        pending2FAApprovalExpense.id,
        pending2FAApprovalExpense.description,
        `High-value approval cancelled before 2FA sign-off by ${currentUser.name}.`,
        "LOGGED"
      );
    }
    setRequireChallengeModalId(null);
  };

  const rejectExpense = async (id: string, reason: string) => {
    const target = expenses.find((e) => e.id === id);
    if (!target) return;

    if (
      !enforcePermission(
        canApproveExpense(currentUser.role),
        "reject expenses",
        "Auditor, Politician, or Admin"
      )
    ) {
      return;
    }

    if (securitySettings.separationOfDuties && target.createdById === currentUser.id) {
      setSecurityViolation(
        `Security Policy Enforcement: Four-Eyes Separation of Duties requires an independent Auditor or Campaign Principal to review "${target.description}".`
      );
      return;
    }

    const updated = {
      ...target,
      status: "REJECTED" as ExpenseStatus,
      rejectionReason: reason,
    };

    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      expenses: ws.expenses.map((exp) => (exp.id === id ? updated : exp)),
    }));
    await sealExpensePatch(effectiveCampaignId, updated);

    await logAuditEvent(
      "EXPENSE_REJECTED",
      id,
      target.description,
      `Rejected by ${currentUser.name} (${currentUser.role}). Reason: ${reason}`,
      "REJECTED"
    );
  };

  // ─── EVENT MUTATIONS ───────────────────────────────────────────────

  const addEvent: AppContextType["addEvent"] = async (data) => {
    if (
      !enforcePermission(
        canManageEvents(currentUser.role),
        "schedule campaign events",
        "Politician, Campaign Manager, or Admin"
      )
    ) {
      return;
    }

    const newEvent: MockEvent = {
      ...data,
      id: `evt-${Date.now()}`,
    };
    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      events: [newEvent, ...ws.events],
    }));

    await logAuditEvent(
      "EVENT_CREATED",
      newEvent.id,
      newEvent.name,
      `New political event registered at ${newEvent.locationName || "TBD"} on ${newEvent.eventDate}. Budget: ${formatMoney(newEvent.budget)}`,
      "LOGGED"
    );
  };

  const updateEvent = async (id: string, updates: Partial<MockEvent>) => {
    if (
      !enforcePermission(
        canManageEvents(currentUser.role),
        "update campaign events",
        "Politician, Campaign Manager, or Admin"
      )
    ) {
      return;
    }

    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      events: ws.events.map((evt) => (evt.id === id ? { ...evt, ...updates } : evt)),
    }));
    await logAuditEvent(
      "EVENT_UPDATED",
      id,
      updates.name || id,
      `Political event updated by ${currentUser.name}. Changes: ${Object.keys(updates).join(", ")}`,
      "LOGGED"
    );
  };

  const deleteEvent = async (id: string) => {
    if (
      !enforcePermission(
        canManageEvents(currentUser.role),
        "delete campaign events",
        "Politician, Campaign Manager, or Admin"
      )
    ) {
      return;
    }

    const target = events.find((e) => e.id === id);
    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      events: ws.events.filter((evt) => evt.id !== id),
    }));
    await logAuditEvent(
      "EVENT_DELETED",
      id,
      target?.name || id,
      `Event cancelled/deleted by ${currentUser.name} (${currentUser.role})`,
      "ALERT"
    );
  };

  // ─── CATEGORY & BUDGET LIMIT MUTATIONS ────────────────────────────

  const updateCategoryLimit = async (categoryId: string, budgetLimit: number) => {
    if (
      !enforcePermission(
        canManageEvents(currentUser.role),
        "modify budget limits",
        "Politician, Campaign Manager, or Admin"
      )
    ) {
      return;
    }

    const target = categories.find((c) => c.id === categoryId);
    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      categories: ws.categories.map((cat) =>
        cat.id === categoryId ? { ...cat, budgetLimit } : cat
      ),
    }));
    await logAuditEvent(
      "BUDGET_LIMIT_UPDATED",
      categoryId,
      target?.name || categoryId,
      `Updated ceiling limit for ${target?.name || categoryId} to ${formatMoney(budgetLimit)}`,
      "VERIFIED"
    );
  };

  const addCategory = async (category: {
    name: string;
    icon: string;
    colorHex: string;
    budgetLimit: number;
  }) => {
    if (
      !enforcePermission(
        canManageEvents(currentUser.role),
        "create budget categories",
        "Politician, Campaign Manager, or Admin"
      )
    ) {
      return;
    }

    const newCat: MockCategory = {
      id: `cat-${Date.now()}`,
      name: category.name.trim(),
      icon: category.icon || "📁",
      colorHex: category.colorHex || "#3B82F6",
      budgetLimit: category.budgetLimit,
    };
    updateWorkspace(effectiveCampaignId, (ws) => ({
      ...ws,
      categories: [...ws.categories, newCat],
    }));
    await logAuditEvent(
      "BUDGET_CATEGORY_CREATED",
      newCat.id,
      newCat.name,
      `Created budget category ${newCat.name} with ceiling ${formatMoney(newCat.budgetLimit)}`,
      "LOGGED"
    );
  };

  return (
    <AppContext.Provider
      value={{
        campaigns,
        activeCampaignId: effectiveCampaignId,
        activeCampaign,
        switchCampaign,
        addCampaign,
        updateCampaign,
        deleteCampaign,
        addTeamMember,
        getCampaignWorkspace,
        getCampaignMetrics,
        isAddCampaignOpen,
        setIsAddCampaignOpen,

        currentUser,
        switchUser,
        allUsers,

        activeTab,
        setActiveTab,

        selectedCurrency,
        setSelectedCurrency,
        formatMoney,
        convertFromKes,

        expenses,
        addExpense,
        updateExpense,
        deleteExpense,
        approveExpense,
        rejectExpense,

        events,
        addEvent,
        updateEvent,
        deleteEvent,

        categories,
        updateCategoryLimit,
        addCategory,
        totalCampaignBudget,
        totalSpent,
        budgetAlerts,

        isAddExpenseOpen,
        setIsAddExpenseOpen,
        preselectedEventId,
        openAddExpenseModal,
        isAddEventOpen,
        setIsAddEventOpen,
        selectedReceiptExpense,
        setSelectedReceiptExpense,
        selectedEventDetail,
        setSelectedEventDetail,

        searchQuery,
        setSearchQuery,
        selectedCategoryFilter,
        setSelectedCategoryFilter,
        selectedEventFilter,
        setSelectedEventFilter,
        selectedStatusFilter,
        setSelectedStatusFilter,

        dismissedAlerts,
        dismissAlert,

        isDarkMode,
        toggleDarkMode,

        securitySettings,
        updateSecuritySettings,
        updateCampaignAccessPin,
        isSessionLocked,
        lockSession,
        unlockSession,
        failedUnlockAttempts,
        lockoutUntil,
        auditLogs,
        logAuditEvent,
        verifyLedgerIntegrity,
        resealLedgerIntegrity,
        ledgerReport,
        securityViolation,
        clearSecurityViolation,
        isTwoFactorModalOpen,
        setIsTwoFactorModalOpen,
        ensureTotpSecret,
        complete2FAEnrollment,
        pending2FAApprovalExpense,
        confirm2FAApproval,
        cancel2FAApproval,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return ctx;
};
