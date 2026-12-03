"use client";

import React from "react";
import { useApp } from "@/context/AppContext";
import { getCampaignAccentClasses } from "@/lib/campaign-theme";
import {
  LayoutDashboard,
  Receipt,
  CalendarDays,
  Target,
  FileSpreadsheet,
  Globe2,
  History,
  ShieldCheck,
  Users,
} from "lucide-react";

export const Sidebar = () => {
  const {
    campaigns,
    activeCampaign,
    activeTab,
    setActiveTab,
    expenses,
    budgetAlerts,
    dismissedAlerts,
    totalSpent,
    formatMoney,
    ledgerReport,
  } = useApp();

  const pendingApprovalsCount = expenses.filter((e) => e.status === "SUBMITTED").length;
  const activeAlertsCount = budgetAlerts.filter((a) => !dismissedAlerts.includes(a.id)).length;
  const accent = getCampaignAccentClasses(activeCampaign.accentColor);

  const navItems = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      badge: null,
    },
    {
      id: "campaigns",
      label: "Politicians & Hub",
      icon: Users,
      badge: `${campaigns.length}`,
      badgeColor: "bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300",
    },
    {
      id: "expenses",
      label: "Expenses",
      icon: Receipt,
      badge: pendingApprovalsCount > 0 ? `${pendingApprovalsCount}` : null,
      badgeColor: "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300",
    },
    {
      id: "events",
      label: "Meetings & Rallies",
      icon: CalendarDays,
      badge: null,
    },
    {
      id: "budgets",
      label: "Budgets & Limits",
      icon: Target,
      badge: activeAlertsCount > 0 ? "Alert" : null,
      badgeColor: "bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300",
    },
    {
      id: "reports",
      label: "Reports & Exports",
      icon: FileSpreadsheet,
      badge: null,
    },
    {
      id: "transparency",
      label: "Public Portal",
      icon: Globe2,
      badge: activeCampaign.publicTransparencyEnabled ? "Public" : "Private",
      badgeColor: activeCampaign.publicTransparencyEnabled
        ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
        : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400",
    },
    {
      id: "audit",
      label: "Audit Trail",
      icon: History,
      badge: null,
    },
    {
      id: "security",
      label: "Security Center",
      icon: ShieldCheck,
      badge: ledgerReport?.isValid === false ? "ALERT" : "A+",
      badgeColor:
        ledgerReport?.isValid === false
          ? "bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300"
          : "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300",
    },
  ];

  return (
    <aside className="hidden lg:flex w-64 flex-col border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 min-h-[calc(100vh-4rem)] p-4 justify-between transition-colors">
      {/* Navigation List */}
      <div className="space-y-6">
        <div>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
            Navigation
          </p>
          <nav className="mt-2 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold transition-all ${
                    isActive
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-500/20"
                      : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 ${
                        isActive ? "text-white" : "text-gray-400 dark:text-gray-500"
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isActive
                          ? "bg-white/20 text-white"
                          : item.badgeColor ||
                            "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Active Politician Workspace Summary Card */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-gradient-to-br from-gray-50 to-blue-50/30 dark:from-gray-800/80 dark:to-blue-950/30 p-3.5 text-xs space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span
            className={`inline-block rounded border px-1.5 py-0.5 text-[9px] font-bold ${accent.badge}`}
          >
            {activeCampaign.office}
          </span>
          <span className="text-[10px] text-gray-400 dark:text-gray-500 truncate">
            {activeCampaign.constituency}
          </span>
        </div>

        <div>
          <p className="font-bold text-gray-900 dark:text-white truncate">
            {activeCampaign.politicianName}
          </p>
          <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
            {activeCampaign.party}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-blue-900 dark:text-blue-300 font-semibold">
          <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>IEBC Compliance Ready</span>
        </div>

        <div className="border-t border-gray-200/60 dark:border-gray-700/60 pt-2 flex items-center justify-between text-gray-600 dark:text-gray-400">
          <span>Workspace Spend</span>
          <span className="font-bold text-gray-900 dark:text-white">{formatMoney(totalSpent)}</span>
        </div>
      </div>
    </aside>
  );
};
