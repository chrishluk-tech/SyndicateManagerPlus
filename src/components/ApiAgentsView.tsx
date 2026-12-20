import React, { useState } from 'react';
import { Copy, Check, KeyRound, ExternalLink, ShieldCheck, Terminal, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { Card, Button, Badge } from './ui/Base';
import { auth } from '../lib/firebase';
import firebaseConfig from '../../firebase-applet-config.json';

interface EndpointItem {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  description: string;
  sampleBody?: string;
}

const ENDPOINTS: EndpointItem[] = [
  { method: 'GET', path: '/api/v1/summary', description: 'Full syndicate snapshot (active period, pot, debtors, recent draws)' },
  { method: 'GET', path: '/api/v1/members', description: 'List syndicate members (?active=true|false)' },
  { method: 'POST', path: '/api/v1/members', description: 'Add a new member', sampleBody: '{"name":"Alex Smith","active":true}' },
  { method: 'GET', path: '/api/v1/periods/active', description: 'Active period with debtors and payout split report' },
  { method: 'GET', path: '/api/v1/periods/:id/debtors', description: 'Outstanding balances for a specific period' },
  { method: 'GET', path: '/api/v1/periods/:id/report', description: 'Payout split report (including pending rollovers)' },
  { method: 'PATCH', path: '/api/v1/periods/:id/payout-confirmations', description: 'Confirm payout sent (single member or all)', sampleBody: '{"memberId":"MEMBER_ID","isConfirmed":true}' },
  { method: 'GET', path: '/api/v1/draws', description: 'List draw winnings (?periodId=...)' },
  { method: 'POST', path: '/api/v1/draws', description: 'Record a draw winning', sampleBody: '{"periodId":"PERIOD_ID","amount":25,"date":"2026-12-20T00:00:00.000Z"}' },
  { method: 'GET', path: '/api/v1/payments', description: 'List payments (?periodId=...&memberId=...)' },
  { method: 'POST', path: '/api/v1/payments', description: 'Record a member payment', sampleBody: '{"memberId":"MEMBER_ID","periodId":"PERIOD_ID","amount":10}' },
  { method: 'GET', path: '/api/v1/reports', description: 'List saved historical payout reports' },
];

const METHOD_STYLES: Record<EndpointItem['method'], string> = {
  GET: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  POST: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300',
  PATCH: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  DELETE: 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300',
};

export function ApiAgentsView() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [loadingToken, setLoadingToken] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const openApiUrl = `${origin}/openapi.json`;
  const apiBaseUrl = `${origin}/api/v1`;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setTokenError('Clipboard access was blocked by your browser.');
    }
  };

  const handleGenerateToken = async (forceRefresh = false) => {
    setLoadingToken(true);
    setTokenError(null);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        setTokenError('Please sign in first to generate an access token.');
        return;
      }
      const idToken = await currentUser.getIdToken(forceRefresh);
      setToken(idToken);
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Could not fetch access token.');
    } finally {
      setLoadingToken(false);
    }
  };

  const sampleCurl = `curl -H "Authorization: Bearer ${token || '<YOUR_FIREBASE_ID_TOKEN>'}" \\\n  "${apiBaseUrl}/summary"`;

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <Card className="rounded-[28px] p-5 sm:p-8 border-m3-outline-variant/40 bg-m3-card-bg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xl sm:text-2xl font-black text-m3-on-surface tracking-tight">
                AI Agent API (OpenAPI 3.1)
              </h3>
              <Badge variant="info" className="bg-m3-primary/10 text-m3-primary border-0 font-black uppercase text-[10px]">
                Read & Write
              </Badge>
            </div>
            <p className="text-sm text-m3-on-surface-variant font-medium">
              Connect Syndicate Pro to AI agents like Muse using the OpenAPI spec below. Every call runs through your existing Firestore security rules.
            </p>
          </div>
          <a
            href={openApiUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-m3-primary text-m3-on-primary text-xs font-black uppercase tracking-wider shrink-0 hover:opacity-90 transition-opacity"
          >
            View openapi.json
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Discovery URLs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-m3-on-surface-variant/60">OpenAPI Spec URL</p>
              <p className="text-xs font-bold text-m3-on-surface truncate mt-0.5">{openApiUrl}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyText('openapi', openApiUrl)}
              className="shrink-0 h-8 px-3 rounded-xl text-[11px] font-bold"
            >
              {copiedKey === 'openapi' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </Button>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-m3-on-surface-variant/60">Base API URL</p>
              <p className="text-xs font-bold text-m3-on-surface truncate mt-0.5">{apiBaseUrl}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyText('base', apiBaseUrl)}
              className="shrink-0 h-8 px-3 rounded-xl text-[11px] font-bold"
            >
              {copiedKey === 'base' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </Button>
          </div>
        </div>
      </Card>

      {/* Token Card */}
      <Card className="rounded-[28px] p-5 sm:p-6 border-m3-outline-variant/40 bg-m3-card-bg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-m3-primary-container text-m3-primary shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-black text-m3-on-surface">Bearer Access Token (Firebase ID Token)</h4>
              <p className="text-xs text-m3-on-surface-variant/80">
                Generated in memory only (never saved to browser storage). Tokens expire after ~1 hour for safety.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Button
              size="sm"
              onClick={() => handleGenerateToken(!!token)}
              disabled={loadingToken}
              className="h-9 px-4 rounded-xl text-xs font-bold gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingToken ? 'animate-spin' : ''}`} />
              {token ? 'Refresh Token' : 'Generate Token'}
            </Button>
            {token && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowToken((prev) => !prev)}
                  className="h-9 px-3 rounded-xl text-xs font-bold gap-1.5"
                >
                  {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showToken ? 'Hide' : 'Show'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyText('token', token)}
                  className="h-9 px-3 rounded-xl text-xs font-bold gap-1.5"
                >
                  {copiedKey === 'token' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'token' ? 'Copied' : 'Copy'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setToken(null);
                    setShowToken(false);
                  }}
                  className="h-9 px-3 rounded-xl text-xs font-bold text-slate-500"
                >
                  Clear
                </Button>
              </>
            )}
          </div>
        </div>

        {tokenError && (
          <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
            {tokenError}
          </p>
        )}

        {token && (
          <div className="bg-slate-900 text-slate-100 rounded-2xl p-3.5 text-xs font-mono break-all">
            {showToken ? token : `${token.slice(0, 24)}••••••••••••••••••••${token.slice(-16)}`}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-m3-on-surface-variant/70">
              <Terminal className="w-3.5 h-3.5" />
              Quick Test (cURL)
            </div>
            <button
              type="button"
              onClick={() => copyText('curl', sampleCurl)}
              className="text-[11px] font-bold text-m3-primary hover:underline flex items-center gap-1"
            >
              {copiedKey === 'curl' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedKey === 'curl' ? 'Copied' : 'Copy command'}
            </button>
          </div>
          <pre className="bg-slate-900 text-slate-100 rounded-2xl p-4 text-[11px] overflow-x-auto leading-relaxed">
            {sampleCurl}
          </pre>
        </div>
      </Card>

      {/* Endpoints Reference */}
      <Card className="rounded-[28px] p-5 sm:p-6 border-m3-outline-variant/40 bg-m3-card-bg space-y-4">
        <h4 className="text-base font-black text-m3-on-surface">Available Read & Write Endpoints</h4>
        <div className="space-y-2.5">
          {ENDPOINTS.map((ep) => (
            <div
              key={`${ep.method}-${ep.path}`}
              className="p-3 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex flex-col gap-1.5"
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black tracking-wider ${METHOD_STYLES[ep.method]}`}>
                  {ep.method}
                </span>
                <code className="text-xs font-bold text-m3-on-surface break-all">{ep.path}</code>
              </div>
              <p className="text-xs text-m3-on-surface-variant">{ep.description}</p>
              {ep.sampleBody && (
                <code className="text-[11px] bg-white dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800 rounded-lg px-2.5 py-1 text-m3-on-surface-variant overflow-x-auto">
                  {ep.sampleBody}
                </code>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Optional Static API Key Upgrade Info */}
      <Card className="rounded-[28px] p-5 sm:p-6 border-m3-outline-variant/40 bg-m3-surface-variant/20 space-y-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-m3-primary shrink-0" />
          <h4 className="text-sm font-black text-m3-on-surface">Want a Non-Expiring Static API Key Later?</h4>
        </div>
        <p className="text-xs text-m3-on-surface-variant leading-relaxed">
          Right now this API uses your Firebase sign-in token so it works whether your Firebase project (
          <code className="font-bold">{firebaseConfig.projectId}</code>) is on AI Studio Starter Tier or your own Google Cloud account. To check: open the{' '}
          <a
            href={`https://console.cloud.google.com/iam-admin/iam?project=${encodeURIComponent(firebaseConfig.projectId)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-m3-primary font-bold underline"
          >
            Google Cloud IAM Console
          </a>
          . If you don't see IAM/billing controls, it's a Starter Tier project; you can upgrade anytime following the{' '}
          <a
            href="https://docs.cloud.google.com/docs/starter-tier"
            target="_blank"
            rel="noopener noreferrer"
            className="text-m3-primary font-bold underline"
          >
            Starter Tier upgrade guide
          </a>
          , then ask me to switch the API to a server-side static API key.
        </p>
      </Card>
    </div>
  );
}
