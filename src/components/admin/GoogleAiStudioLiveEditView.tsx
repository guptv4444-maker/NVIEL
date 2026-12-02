import React, { useState } from 'react';
import {
  Sparkles,
  ExternalLink,
  Code,
  Layers,
  ShieldCheck,
  Zap,
  Play,
  Copy,
  Check,
  FileCode,
  Terminal,
  Globe,
  Sliders,
  Cpu,
  Lock,
  ArrowRight,
  Info
} from 'lucide-react';
import { AdminAuthProfile } from '../../types';

interface GoogleAiStudioLiveEditViewProps {
  authProfile: AdminAuthProfile | null;
}

export const GoogleAiStudioLiveEditView: React.FC<GoogleAiStudioLiveEditViewProps> = ({ authProfile }) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'workspace' | 'capabilities' | 'audit'>('overview');
  const [copiedLink, setCopiedLink] = useState(false);
  const isFounder = authProfile?.role === 'FOUNDER';

  const studioUrl = 'https://ai.studio/build';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(studioUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-850 to-amber-950/80 text-white p-6 sm:p-7 rounded-3xl border border-stone-800 shadow-xl relative overflow-hidden">
        {/* Glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                <Sparkles className="w-5 h-5 animate-pulse" />
              </div>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400">
                AI Studio Live Development Environment
              </span>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                ACTIVE PIPELINE
              </span>
            </div>

            <h1 className="font-serif font-black text-xl sm:text-2xl text-white tracking-tight">
              Google AI Studio Live Edit Console
            </h1>

            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
              Real-time generative development workspace accessible to authorized Employees and Founder. Build, modify, verify and deploy marketplace features live with Antigravity AI Engine.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <a
              href={studioUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-stone-950 font-bold text-xs rounded-xl flex items-center justify-center space-x-2 shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              <span>Open Google AI Studio</span>
              <ExternalLink className="w-4 h-4" />
            </a>

            <button
              onClick={handleCopyLink}
              className="px-4 py-3 bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold text-xs rounded-xl flex items-center justify-center space-x-2 border border-stone-700 transition"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copiedLink ? 'Studio Link Copied' : 'Copy Studio URL'}</span>
            </button>
          </div>
        </div>

        {/* Status Bar */}
        <div className="mt-6 pt-4 border-t border-stone-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-400">
          <div className="flex items-center space-x-4">
            <span className="flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-stone-300 font-semibold">Dev Server: Port 3000 (0.0.0.0)</span>
            </span>
            <span>•</span>
            <span className="text-stone-300">Live Agent: Antigravity (Gemini 2.5)</span>
            <span>•</span>
            <span className="text-stone-300">RBAC Clearance: {authProfile?.role || 'EMPLOYEE'}</span>
          </div>

          <div className="text-[11px] font-mono text-amber-400/90">
            Session: {authProfile?.email || 'authenticated'}
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex border-b border-stone-200 dark:border-stone-800 space-x-6 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'overview'
              ? 'border-amber-600 text-amber-600 dark:text-amber-400 font-bold'
              : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
          }`}
        >
          🚀 Live Architecture & Modules
        </button>
        <button
          onClick={() => setActiveTab('workspace')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'workspace'
              ? 'border-amber-600 text-amber-600 dark:text-amber-400 font-bold'
              : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
          }`}
        >
          ⚡ Live Edit Workflow Guide
        </button>
        <button
          onClick={() => setActiveTab('capabilities')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'capabilities'
              ? 'border-amber-600 text-amber-600 dark:text-amber-400 font-bold'
              : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
          }`}
        >
          🛡️ Permissions & Security Boundary
        </button>
      </div>

      {/* Tab 1: Architecture & Live Modules */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Card 1: Frontend Engine */}
          <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
              Frontend Client Layer
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              React 18 + Vite SPA with Tailwind CSS styling, Motion animations, Lucide icons and dual Customer/Creator dashboards.
            </p>
            <div className="pt-2 text-[11px] font-mono text-stone-600 dark:text-stone-400 space-y-1">
              <div>• Entry: <span className="text-amber-600 dark:text-amber-400">src/main.tsx</span></div>
              <div>• Main App: <span className="text-amber-600 dark:text-amber-400">src/App.tsx</span></div>
              <div>• Port: <span className="text-emerald-600 dark:text-emerald-400">3000 (Vite / Express Proxy)</span></div>
            </div>
          </div>

          {/* Card 2: Server API & Security Engine */}
          <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
              <Cpu className="w-5 h-5" />
            </div>
            <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
              Backend API & RBAC
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Express server with modular endpoints for admin analytics, escrow payments, settlements, and breach detection.
            </p>
            <div className="pt-2 text-[11px] font-mono text-stone-600 dark:text-stone-400 space-y-1">
              <div>• Server Entry: <span className="text-teal-600 dark:text-teal-400">server.ts</span></div>
              <div>• Admin Auth: <span className="text-teal-600 dark:text-teal-400">server/admin/adminAuthService.ts</span></div>
              <div>• Breach Alert: <span className="text-teal-600 dark:text-teal-400">server/admin/securityAlertService.ts</span></div>
            </div>
          </div>

          {/* Card 3: Security & Zero-Trust Guard */}
          <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
              Zero-Trust Protection
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Strict isolation preventing employees from modifying Founder profile or bank info with instant automated email/WhatsApp alerts.
            </p>
            <div className="pt-2 text-[11px] font-mono text-stone-600 dark:text-stone-400 space-y-1">
              <div>• Founder Email: <span className="text-stone-900 dark:text-stone-100 font-bold">guptvikash17@gmail.com</span></div>
              <div>• Alert Channels: <span className="text-emerald-600 dark:text-emerald-400">Email + WhatsApp</span></div>
              <div>• Platform Cut: <span className="text-amber-600 dark:text-amber-400">5% Platform Fee</span></div>
            </div>
          </div>

        </div>
      )}

      {/* Tab 2: Workflow Guide */}
      {activeTab === 'workspace' && (
        <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-4 sm:space-y-6">
          <div>
            <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
              How Google AI Studio Live Edit Operates
            </h3>
            <p className="text-xs text-stone-500 mt-1">
              Step-by-step workflow for testing and deploying changes in real-time
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-amber-500 text-white font-bold text-xs flex items-center justify-center">
                1
              </div>
              <h4 className="font-semibold text-xs text-stone-900 dark:text-stone-100">Natural Prompting</h4>
              <p className="text-xs text-stone-500 leading-relaxed">
                Describe desired UI improvements, backend business rules, or security triggers directly in English or Hindi.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-amber-500 text-white font-bold text-xs flex items-center justify-center">
                2
              </div>
              <h4 className="font-semibold text-xs text-stone-900 dark:text-stone-100">Automated Compilation</h4>
              <p className="text-xs text-stone-500 leading-relaxed">
                The agent performs surgical code edits, lints the project, builds bundles via Vite, and verifies zero regression.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-amber-500 text-white font-bold text-xs flex items-center justify-center">
                3
              </div>
              <h4 className="font-semibold text-xs text-stone-900 dark:text-stone-100">Instant Preview Refresh</h4>
              <p className="text-xs text-stone-500 leading-relaxed">
                Preview container hot-reloads the active session on port 3000 with complete state persistence.
              </p>
            </div>
          </div>

          <div className="p-4 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900/60 flex items-start space-x-3 text-xs text-amber-900 dark:text-amber-200">
            <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold block">Live Edit Access Rule:</span>
              <span>
                Google AI Studio Live Edit is accessible to the Founder, and to Employees when explicitly granted the "ACCESS_AI_STUDIO" permission. Sensitive Founder credentials and bank details remain immutably protected by the backend security barrier.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Permissions Matrix */}
      {activeTab === 'capabilities' && (
        <div className="bg-white dark:bg-stone-800 p-6 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-4">
          <div>
            <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
              Clearance & Action Matrix
            </h3>
            <p className="text-xs text-stone-500 mt-1">
              Explicit capability distribution between Founder and Staff
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-700 text-stone-400 font-bold uppercase text-[10px]">
                  <th className="py-2.5 px-3">Capability / Feature</th>
                  <th className="py-2.5 px-3">Founder (guptvikash17@gmail.com)</th>
                  <th className="py-2.5 px-3">Employees / Staff</th>
                  <th className="py-2.5 px-3">Enforcement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-700">
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900 dark:text-stone-100">Google AI Studio Live Edit</td>
                  <td className="py-3 px-3 text-emerald-600 dark:text-emerald-400 font-bold">✓ Full Access</td>
                  <td className="py-3 px-3 text-emerald-600 dark:text-emerald-400 font-bold">✓ Requires Permission</td>
                  <td className="py-3 px-3 text-stone-500">Shared Live Workspace (Gated)</td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900 dark:text-stone-100">5% Platform Fee Financial Ledger</td>
                  <td className="py-3 px-3 text-emerald-600 dark:text-emerald-400 font-bold">✓ Full Access</td>
                  <td className="py-3 px-3 text-red-600 dark:text-red-400 font-bold">✗ Blocked (403)</td>
                  <td className="py-3 px-3 text-stone-500">Zero Financial Disclosure</td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900 dark:text-stone-100">Founder Bank Account & Payouts</td>
                  <td className="py-3 px-3 text-emerald-600 dark:text-emerald-400 font-bold">✓ Full Edit & View</td>
                  <td className="py-3 px-3 text-red-600 dark:text-red-400 font-bold">✗ Blocked + Security Alert</td>
                  <td className="py-3 px-3 text-red-600 dark:text-red-400 font-semibold">Immediate Email & WhatsApp Alert</td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900 dark:text-stone-100">Operations & User Logistics</td>
                  <td className="py-3 px-3 text-emerald-600 dark:text-emerald-400 font-bold">✓ Full Access</td>
                  <td className="py-3 px-3 text-emerald-600 dark:text-emerald-400 font-bold">✓ Full Access</td>
                  <td className="py-3 px-3 text-stone-500">Operational Collaboration</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
};
