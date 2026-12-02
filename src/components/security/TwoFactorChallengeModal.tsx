"use client";

import React, { useState } from "react";
import { useApp } from "@/context/AppContext";
import { computeTotpCode } from "@/lib/crypto";
import { ShieldCheck, X, KeyRound, AlertCircle } from "lucide-react";

export const TwoFactorChallengeModal = () => {
  const {
    pending2FAApprovalExpense,
    confirm2FAApproval,
    cancel2FAApproval,
    securitySettings,
    formatMoney,
    ensureTotpSecret,
  } = useApp();

  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);

  if (!pending2FAApprovalExpense) return null;

  const handleRevealDemo = async () => {
    const secret = securitySettings.totpSecret || ensureTotpSecret();
    const token = await computeTotpCode(secret);
    setDemoCode(token);
  };

  const handleClose = () => {
    setCode("");
    setError("");
    setDemoCode(null);
    cancel2FAApproval();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await confirm2FAApproval(code);
    if (!result.ok) {
      setError(result.error || "Invalid 6-digit TOTP code.");
      return;
    }
    setCode("");
    setError("");
    setDemoCode(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-purple-200 dark:border-purple-900/60 bg-white dark:bg-gray-900 p-6 shadow-2xl space-y-4 text-gray-900 dark:text-gray-100">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-gray-900 dark:text-white">
                High-Value Approval 2FA Challenge
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Payout exceeds {formatMoney(securitySettings.largeExpenseThreshold)} threshold
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 p-3.5 text-xs space-y-1">
          <p className="font-bold text-gray-900 dark:text-white">
            {pending2FAApprovalExpense.description}
          </p>
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span>{pending2FAApprovalExpense.vendorName || "Direct Supplier"}</span>
            <strong className="text-sm text-purple-700 dark:text-purple-300">
              {formatMoney(pending2FAApprovalExpense.amount)}
            </strong>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Enter 6-Digit Authenticator Code
              </label>
              <button
                type="button"
                onClick={handleRevealDemo}
                className="flex items-center gap-1 text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline"
              >
                <KeyRound className="h-3 w-3" />
                <span>{demoCode ? `Current Code: ${demoCode}` : "Show Authenticator Token"}</span>
              </button>
            </div>
            <input
              type="text"
              maxLength={6}
              autoFocus
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError("");
              }}
              placeholder="000000"
              className="w-full text-center text-xl font-mono tracking-widest rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 py-2.5 text-gray-900 dark:text-white focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 p-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              Cancel Approval
            </button>
            <button
              type="submit"
              className="rounded-xl bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-700"
            >
              Authorize Payout
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
