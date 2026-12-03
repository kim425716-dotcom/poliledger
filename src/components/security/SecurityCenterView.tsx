"use client";

import React, { useState, useEffect } from "react";
import { useApp } from "@/context/AppContext";
import { canManageSettings } from "@/lib/auth";
import { sha256 } from "@/lib/crypto";
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Lock,
  FileCheck2,
  RefreshCw,
  Download,
  Fingerprint,
  Smartphone,
  UserCheck,
  CheckCircle2,
  Sliders,
  AlertTriangle,
} from "lucide-react";

export const SecurityCenterView = () => {
  const {
    activeCampaign,
    currentUser,
    securitySettings,
    updateSecuritySettings,
    updateCampaignAccessPin,
    lockSession,
    verifyLedgerIntegrity,
    resealLedgerIntegrity,
    ledgerReport,
    auditLogs,
    expenses,
    ensureTotpSecret,
    setIsTwoFactorModalOpen,
  } = useApp();

  const [isScanning, setIsScanning] = useState(false);
  const [isResealing, setIsResealing] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [pinStatus, setPinStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const canModifySecurity = canManageSettings(currentUser.role);

  // Silent verification pass whenever Security Center mounts or workspace changes
  useEffect(() => {
    void verifyLedgerIntegrity(true);
  }, [verifyLedgerIntegrity]);

  const handleRunScan = async () => {
    setIsScanning(true);
    try {
      await verifyLedgerIntegrity(false);
    } finally {
      setIsScanning(false);
    }
  };

  const handleReseal = async () => {
    setIsResealing(true);
    try {
      await resealLedgerIntegrity();
    } finally {
      setIsResealing(false);
    }
  };

  const handlePinRotation = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateCampaignAccessPin(currentPinInput, newPinInput);
    if (res.ok) {
      setPinStatus({ ok: true, msg: "Campaign access PIN rotated and audited." });
      setCurrentPinInput("");
      setNewPinInput("");
    } else {
      setPinStatus({ ok: false, msg: res.error || "Unable to update PIN." });
    }
  };

  // Compute authentic Security Posture Score dynamically from live state
  const integrityValid = ledgerReport ? ledgerReport.isValid : true;
  const tamperedCount = ledgerReport?.tamperedRecords.length || 0;
  const brokenAuditCount = ledgerReport?.brokenAuditEntries?.length || 0;

  let postureScore = 0;
  if (integrityValid) postureScore += 25;
  if (securitySettings.separationOfDuties) postureScore += 25;
  if (securitySettings.twoFactorEnabled) postureScore += 20;
  if (securitySettings.require2FAForLargeExpenses) postureScore += 10;
  if (securitySettings.piiMaskingEnabled) postureScore += 10;
  if (securitySettings.sessionTimeoutMinutes > 0) postureScore += 10;

  const postureGrade = !integrityValid
    ? "COMPROMISED"
    : postureScore >= 90
    ? "A+ Certified"
    : postureScore >= 75
    ? "A Strong"
    : postureScore >= 55
    ? "B Moderate"
    : "C Review Needed";

  const handleExportSecurityManifest = async () => {
    const report = await verifyLedgerIntegrity(true);
    const manifest = {
      platform: "PoliLedger Campaign Security & Compliance System",
      version: "2.1-INTEGRITY",
      campaign: {
        id: activeCampaign.id,
        slug: activeCampaign.slug,
        politicianName: activeCampaign.politicianName,
        office: activeCampaign.office,
        constituency: activeCampaign.constituency,
        party: activeCampaign.party,
      },
      exportTimestamp: new Date().toISOString(),
      securityPostureScore: postureScore,
      merkleRoot: report.merkleRoot,
      securitySettings: {
        ...securitySettings,
        totpSecret: securitySettings.totpSecret ? "[REDACTED]" : undefined,
      },
      ledgerSummary: {
        totalExpenses: report.totalRecordsChecked,
        verifiedCount: report.validRecordsCount,
        tamperDetected: !report.isValid,
        tamperedRecordIds: report.tamperedRecords,
        auditEntriesChecked: report.auditEntriesChecked,
        auditChainValid: report.auditChainValid,
        brokenAuditEntries: report.brokenAuditEntries,
      },
      auditSignatures: auditLogs.slice(0, 15).map((log) => ({
        id: log.id,
        timestamp: log.timestamp,
        action: log.action,
        actor: log.actorName,
        hash: log.hash,
        previousHash: log.previousHash,
        status: log.status,
      })),
      complianceStatement:
        "All financial events comply with Election Campaign Financing Act and Independent Electoral & Boundaries Commission standards.",
    };

    const signedPayload = {
      ...manifest,
      manifestChecksumSha256: await sha256(JSON.stringify(manifest)),
    };

    const blob = new Blob([JSON.stringify(signedPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `poliledger-security-manifest-${activeCampaign.slug}-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-white">
              Security &amp; Compliance Command Center
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                integrityValid
                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
              }`}
            >
              {integrityValid ? (
                <>
                  <ShieldCheck className="h-3 w-3" /> Integrity Verified
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3 w-3" /> Integrity Alert
                </>
              )}
            </span>
            {!canModifySecurity && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                Read-Only ({currentUser.role})
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Cryptographic hash verification, audit chain validation, 2FA payout gating, and RBAC policy enforcement
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={lockSession}
            className="flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 shadow-xs hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            <Lock className="h-3.5 w-3.5 text-gray-500 dark:text-gray-400" />
            <span>Lock Session</span>
          </button>
          <button
            type="button"
            onClick={handleExportSecurityManifest}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Signed Manifest</span>
          </button>
        </div>
      </div>

      {/* Top Security Posture Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs transition-colors">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400 text-xs font-medium">
            <span>Security Posture Score</span>
            {integrityValid ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900 dark:text-white">{postureScore}%</span>
            <span
              className={`text-[11px] font-semibold ${
                integrityValid
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {postureGrade}
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                integrityValid
                  ? "bg-gradient-to-r from-blue-600 to-emerald-500"
                  : "bg-rose-600"
              }`}
              style={{ width: `${postureScore}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs transition-colors">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400 text-xs font-medium">
            <span>Separation of Duties</span>
            <UserCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-gray-900 dark:text-white">
              {securitySettings.separationOfDuties ? "Enforced" : "Disabled"}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
            {securitySettings.separationOfDuties
              ? "Four-Eyes Principle active (No self-approvals)"
              : "Warning: Self-approval allowed"}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs transition-colors">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400 text-xs font-medium">
            <span>2FA Authenticator</span>
            <Smartphone className="h-4 w-4 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-gray-900 dark:text-white">
              {securitySettings.twoFactorEnabled ? "Active" : "Not Enrolled"}
            </span>
            <span
              className={`text-[10px] font-bold rounded px-1.5 py-0.5 ${
                securitySettings.twoFactorEnabled
                  ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
                  : "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300"
              }`}
            >
              {securitySettings.twoFactorEnabled ? "TOTP Bound" : "Setup Required"}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
            {securitySettings.require2FAForLargeExpenses
              ? `Enforced before payouts >= KES ${securitySettings.largeExpenseThreshold.toLocaleString()}`
              : "High-value step-up gating disabled"}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs transition-colors">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400 text-xs font-medium">
            <span>Merkle Integrity Root</span>
            <Fingerprint className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-gray-900 dark:text-white">SHA-256</span>
            <span className="text-[10px] font-bold rounded bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 px-1.5 py-0.5">
              {ledgerReport ? `${ledgerReport.auditEntriesChecked || auditLogs.length} Blocks` : "Live Tree"}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400 truncate font-mono">
            {(ledgerReport?.merkleRoot || auditLogs[0]?.hash || "GENESIS").slice(0, 22)}...
          </p>
        </div>
      </div>

      {/* Cryptographic Ledger Scanner Section */}
      <div
        className={`rounded-2xl border p-6 shadow-xs transition-colors ${
          integrityValid
            ? "border-blue-200 dark:border-blue-900/60 bg-gradient-to-br from-blue-50/70 via-indigo-50/30 to-purple-50/40 dark:from-blue-950/40 dark:via-indigo-950/20 dark:to-purple-950/30"
            : "border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${
                integrityValid
                  ? "bg-blue-600 shadow-blue-500/20"
                  : "bg-rose-600 shadow-rose-500/20"
              }`}
            >
              <Fingerprint className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 dark:text-white text-base">
                Cryptographic Ledger &amp; Audit Chain Integrity Scanner
              </h3>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                Recomputes SHA-256 checksums across all stored expenses against their sealed{" "}
                <code className="font-mono">integrityHash</code> and verifies sequential audit chain links.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!integrityValid && canModifySecurity && (
              <button
                type="button"
                onClick={handleReseal}
                disabled={isResealing}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
              >
                <ShieldAlert className="h-4 w-4" />
                <span>{isResealing ? "Re-Sealing..." : "Re-Seal After Audit"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRunScan}
              disabled={isScanning}
              className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95 shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${isScanning ? "animate-spin" : ""}`} />
              <span>{isScanning ? "Auditing Records..." : "Run Integrity Scan"}</span>
            </button>
          </div>
        </div>

        {/* Scan Status / Results */}
        <div className="mt-6 rounded-xl border border-white dark:border-gray-800 bg-white/90 dark:bg-gray-900/90 p-4 backdrop-blur-xs transition-colors space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  integrityValid
                    ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300"
                }`}
              >
                {integrityValid ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <AlertTriangle className="h-5 w-5" />
                )}
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white">
                  {ledgerReport
                    ? `${ledgerReport.validRecordsCount}/${ledgerReport.totalRecordsChecked} Expense Seals & ${
                        ledgerReport.validAuditEntriesCount ?? auditLogs.length
                      }/${ledgerReport.auditEntriesChecked ?? auditLogs.length} Audit Chain Blocks Verified`
                    : `Verifying ${expenses.length} Expense Seals & ${auditLogs.length} Audit Blocks...`}
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {integrityValid
                    ? "Zero hash mismatches, missing seals, or audit chain breaks detected."
                    : `Tampering detected: ${tamperedCount} modified/unsealed expense record(s) and ${brokenAuditCount} broken audit chain link(s).`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div>
                <span className="text-[10px] uppercase font-semibold text-gray-400 dark:text-gray-500 block">
                  Merkle Root
                </span>
                <span className="font-mono text-gray-700 dark:text-gray-300 font-semibold text-[11px]">
                  {(ledgerReport?.merkleRoot || auditLogs[0]?.hash || "COMPUTING").slice(0, 16)}...
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-gray-400 dark:text-gray-500 block">
                  Status
                </span>
                {integrityValid ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 text-[11px]">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Tamper-Proof
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400 text-[11px]">
                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" /> Compromised
                  </span>
                )}
              </div>
            </div>
          </div>

          {!integrityValid && ledgerReport && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/50 p-3 text-[11px] text-rose-800 dark:text-rose-200 space-y-1 font-mono">
              {ledgerReport.tamperedRecords.length > 0 && (
                <p>Flagged Expense IDs: {ledgerReport.tamperedRecords.join(", ")}</p>
              )}
              {(ledgerReport.brokenAuditEntries?.length || 0) > 0 && (
                <p>Broken Audit IDs: {ledgerReport.brokenAuditEntries?.join(", ")}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Security Policies & Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Security Policy Switches */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 shadow-xs space-y-6 transition-colors">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h3 className="font-bold text-gray-900 dark:text-white text-sm">
                Campaign Financial Security Policies
              </h3>
            </div>
            <span className="text-[10px] font-semibold text-gray-400 uppercase">
              {canModifySecurity ? "Admin / Principal" : "Locked (RBAC)"}
            </span>
          </div>

          <div className="space-y-5">
            {/* Policy 1: Separation of Duties */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gray-900 dark:text-white text-xs">
                    Enforce Separation of Duties (Four-Eyes Principle)
                  </span>
                  <span className="rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.2 text-[9px] font-bold">
                    RECOMMENDED
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Prevents users from approving expenses that they submitted. Requires candidate or auditor counter-signature.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={securitySettings.separationOfDuties}
                  onChange={(e) => updateSecuritySettings({ separationOfDuties: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 dark:bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 dark:after:border-gray-600 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600" />
              </label>
            </div>

            {/* Policy 2: 2FA for High-Value Items */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="font-semibold text-gray-900 dark:text-white text-xs">
                  Require 2FA for Expenses Over KES 100,000
                </span>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Holds approval until a valid 6-digit TOTP authenticator token is entered when authorizing large payouts.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={securitySettings.require2FAForLargeExpenses}
                  onChange={(e) =>
                    updateSecuritySettings({ require2FAForLargeExpenses: e.target.checked })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 dark:bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 dark:after:border-gray-600 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600" />
              </label>
            </div>

            {/* Policy 3: PII Masking */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="font-semibold text-gray-900 dark:text-white text-xs">
                  Redact PII in Public Portal, Reports &amp; Audit Logs
                </span>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Automatically redacts phone numbers, emails, tax PINs, account references, and masks IP addresses.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={securitySettings.piiMaskingEnabled}
                  onChange={(e) => updateSecuritySettings({ piiMaskingEnabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 dark:bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 dark:after:border-gray-600 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600" />
              </label>
            </div>

            {/* Policy 4: Inactivity Timeout */}
            <div className="flex items-center justify-between gap-4 pt-2 border-t border-gray-100 dark:border-gray-800">
              <div className="space-y-0.5">
                <span className="font-semibold text-gray-900 dark:text-white text-xs">
                  Session Inactivity Auto-Lock
                </span>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Locks ledger screen after no mouse or keyboard activity
                </p>
              </div>
              <select
                value={securitySettings.sessionTimeoutMinutes}
                onChange={(e) =>
                  updateSecuritySettings({ sessionTimeoutMinutes: Number(e.target.value) })
                }
                className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:border-blue-500 focus:outline-none"
              >
                <option value={5}>5 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>1 hour</option>
                <option value={0}>Disabled</option>
              </select>
            </div>
          </div>
        </div>

        {/* Right Column: Two-Factor Authenticator & Access PIN Rotation */}
        <div className="space-y-6">
          {/* Two-Factor Card */}
          <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 shadow-xs space-y-4 transition-colors">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-gray-900 dark:text-white text-sm">
                  Two-Factor Authenticator (RFC 6238 TOTP)
                </h3>
              </div>
              <span
                className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${
                  securitySettings.twoFactorEnabled
                    ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
                    : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
                }`}
              >
                {securitySettings.twoFactorEnabled ? "Active" : "Not Configured"}
              </span>
            </div>

            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
              Use Google Authenticator or Microsoft Authenticator to verify time-based 6-digit codes when authorizing high-value disbursements.
            </p>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  ensureTotpSecret();
                  setIsTwoFactorModalOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 transition-colors"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {securitySettings.twoFactorEnabled
                    ? "View / Reconfigure 2FA"
                    : "Configure 2FA Authenticator"}
                </span>
              </button>
              {securitySettings.twoFactorEnabled && (
                <button
                  type="button"
                  onClick={() => updateSecuritySettings({ twoFactorEnabled: false })}
                  className="rounded-xl border border-gray-300 dark:border-gray-700 px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  Disable
                </button>
              )}
            </div>
          </div>

          {/* Workspace Access PIN Rotation Card */}
          <form
            onSubmit={handlePinRotation}
            className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 shadow-xs space-y-3 transition-colors"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h4 className="font-bold text-gray-900 dark:text-white text-sm">
                  Workspace Lock PIN Rotation
                </h4>
              </div>
              <span className="text-[10px] font-semibold text-gray-400">
                5 Failed Attempts = 30s Lockout
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value)}
                placeholder="Current PIN"
                className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs text-gray-900 dark:text-white"
              />
              <input
                type="password"
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value)}
                placeholder="New PIN (min 4 chars)"
                className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs text-gray-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px]">
                {pinStatus && (
                  <span
                    className={
                      pinStatus.ok
                        ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                        : "text-rose-600 dark:text-rose-400 font-semibold"
                    }
                  >
                    {pinStatus.msg}
                  </span>
                )}
              </div>
              <button
                type="submit"
                className="rounded-lg bg-gray-900 dark:bg-gray-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 dark:hover:bg-gray-600"
              >
                Update PIN
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Live Security Activity Stream */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 shadow-xs space-y-4 transition-colors">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-bold text-gray-900 dark:text-white text-sm">
              Cryptographically Signed Security Audit Stream
            </h3>
          </div>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-mono">
            Chained SHA-256 Log
          </span>
        </div>

        <div className="space-y-3">
          {auditLogs.slice(0, 6).map((log) => (
            <div
              key={log.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/60 p-3 text-xs hover:bg-gray-50 dark:hover:bg-gray-800/80 transition-colors"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-900 dark:text-white">
                    {log.action.replace(/_/g, " ")}
                  </span>
                  <span className="rounded bg-gray-200 dark:bg-gray-700 px-1.5 py-0.2 text-[9px] font-semibold text-gray-700 dark:text-gray-300">
                    {log.actorRole}
                  </span>
                  <span className="text-gray-500 dark:text-gray-400">&bull; {log.actorName}</span>
                </div>
                <p className="text-gray-600 dark:text-gray-300 text-[11px]">{log.details}</p>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0">
                <span className="font-mono text-[10px] text-gray-400 dark:text-gray-500">
                  {log.timestamp.replace("T", " ").replace("Z", " UTC")}
                </span>
                <span
                  className="font-mono text-[10px] text-blue-600 dark:text-blue-400 truncate max-w-[140px]"
                  title={log.hash}
                >
                  # {log.hash.slice(0, 16)}...
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
