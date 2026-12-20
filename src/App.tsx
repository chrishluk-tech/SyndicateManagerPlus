import React, { useState, useMemo, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Users, 
  Ticket, 
  Wallet, 
  ChevronRight, 
  Trophy, 
  Calendar,
  CheckCircle2,
  AlertCircle,
  Menu,
  UserPlus,
  X,
  History,
  TrendingUp,
  LogOut,
  Info,
  ArrowRight,
  Trash2,
  Download,
  BarChart3,
  Pencil,
  MessageSquare,
  CheckCircle,
  Sun,
  Moon,
  Laptop,
  Send,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Plug
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useSyndicate } from './hooks/useSyndicate';
import { Button, Card, Badge } from './components/ui/Base';
import { ApiAgentsView } from './components/ApiAgentsView';
import { formatCurrency, cn } from './lib/utils';
import { PeriodStatus, PayoutType, Period, Member, PaymentModel, PayoutReport, Draw } from './types';
import { format, parseISO, differenceInDays, addDays, startOfDay, isBefore } from 'date-fns';
import { auth, loginWithGoogle, logout, onAuthStateChanged, User } from './lib/firebase';
import { Capacitor } from '@capacitor/core';

// --- Components ---

function StatCard({ label, value, icon: Icon, colorClass }: { label: string; value: string | number; icon: any; colorClass: string }) {
  return (
    <Card className="flex items-center gap-5 border-none shadow-sm bg-m3-card-bg hover:shadow-md transition-all duration-300 group cursor-default rounded-[28px] p-5">
      <div className={cn("p-4 rounded-[20px] transition-transform group-hover:scale-110 duration-300", colorClass)}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <p className="text-[11px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-1">{label}</p>
        <p className="text-3xl font-bold text-m3-on-surface tracking-tighter">{value}</p>
      </div>
    </Card>
  );
}

function DeleteConfirmButton({ 
  onDelete, 
  isDeleting, 
  confirmMessage = "Are you sure?", 
  label = "Delete", 
  deletingLabel = "Deleting...",
  className
}: { 
  onDelete: () => Promise<void>; 
  isDeleting: boolean; 
  confirmMessage?: string;
  label?: string;
  deletingLabel?: string;
  className?: string;
}) {
  const [showConfirm, setShowConfirm] = useState(false);

  if (showConfirm) {
    return (
      <div className="flex flex-col items-end gap-2 animate-in fade-in zoom-in-95 duration-200">
        <p className="text-[9px] font-bold text-red-600 uppercase tracking-tighter bg-red-50 px-2 py-0.5 rounded-full border border-red-100">{confirmMessage}</p>
        <div className="flex gap-2">
          <button 
            onClick={() => setShowConfirm(false)}
            className="text-[10px] font-bold text-slate-400 hover:text-slate-600 uppercase tracking-widest px-2 py-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button 
            disabled={isDeleting}
            onClick={async () => {
              await onDelete();
              setShowConfirm(false);
            }}
            className="text-[10px] font-bold text-red-600 hover:text-red-700 uppercase tracking-widest px-3 py-1 rounded-lg bg-red-50 hover:bg-red-100 transition-colors border border-red-200"
          >
            {isDeleting ? deletingLabel : "Confirm Delete"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <button 
      disabled={isDeleting}
      onClick={() => setShowConfirm(true)}
      className={cn(
        "text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5 transition-colors",
        isDeleting ? "text-slate-300 cursor-not-allowed" : "text-red-400 hover:text-red-600",
        className
      )}
    >
      {isDeleting ? (
        <div className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-400 animate-spin rounded-full" />
      ) : (
        <X className="w-3.5 h-3.5" />
      )}
      {isDeleting ? deletingLabel : label}
    </button>
  );
}

function PayoutConfirmationChecklist({
  report,
  payoutsConfirmed = {},
  onToggle,
  onSetAll,
  showWhatsApp = true,
}: {
  report: PayoutReport;
  payoutsConfirmed?: Record<string, boolean>;
  onToggle: (memberId: string, isConfirmed: boolean) => void;
  onSetAll?: (isConfirmed: boolean) => void;
  showWhatsApp?: boolean;
}) {
  const members = report.members || [];
  const confirmedCount = members.filter(m => payoutsConfirmed[m.id]).length;
  const progressPercent = members.length > 0 ? Math.round((confirmedCount / members.length) * 100) : 0;

  return (
    <div className="bg-slate-50 dark:bg-slate-800/60 rounded-[22px] sm:rounded-[28px] p-3 sm:p-5 border border-slate-200/60 dark:border-slate-700/50 space-y-3 sm:space-y-4">
      {/* Header & Progress */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-200/50 dark:border-slate-700/50">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-xs font-black uppercase tracking-[0.15em] text-m3-on-surface">
              Payment Sent Tracker
            </h4>
            <Badge variant="info" className="text-[9px] px-2 py-0.5 bg-m3-primary/10 text-m3-primary border-0 font-extrabold">
              {confirmedCount}/{members.length} Sent
            </Badge>
          </div>
          <p className="text-[10px] text-m3-on-surface-variant/60 font-medium mt-0.5 leading-snug">
            Confirm transfers sent to each participant after splitting the pot
          </p>
        </div>

        {onSetAll && members.length > 0 && (
          <div className="flex items-center gap-2 pt-1 sm:pt-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onSetAll(true)}
              className="h-8 px-3 text-[10px] font-black uppercase tracking-wider rounded-xl bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60"
            >
              <Check className="w-3 h-3 mr-1" /> All Sent
            </Button>
            {confirmedCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onSetAll(false)}
                className="h-8 px-2.5 text-[10px] font-bold text-slate-400 hover:text-slate-600 rounded-xl"
              >
                Reset
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
        <div 
          className="bg-emerald-500 h-full transition-all duration-500 rounded-full" 
          style={{ width: `${progressPercent}%` }} 
        />
      </div>

      {/* List of Participants */}
      <div className="space-y-2.5 max-h-72 sm:max-h-80 overflow-y-auto pr-1 custom-scrollbar">
        {members.map(m => {
          const isSent = !!payoutsConfirmed[m.id];
          const messageText = `Hi ${m.name}, I've sent your ${formatCurrency(m.amount)} payout share from the ${report.periodName} lottery syndicate pot!`;
          const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(messageText)}`;

          return (
            <div 
              key={m.id} 
              className={cn(
                "p-3 rounded-2xl border transition-all duration-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3",
                isSent 
                  ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/50" 
                  : "bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 shadow-xs"
              )}
            >
              {/* Member Info & Payout Amount */}
              <div className="flex items-center justify-between gap-2.5 min-w-0 flex-1">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={cn(
                    "w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black shrink-0 transition-colors",
                    isSent 
                      ? "bg-emerald-500 text-white" 
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700"
                  )}>
                    {isSent ? <CheckCircle2 className="w-4 h-4" /> : m.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-black text-m3-on-surface truncate">{m.name}</p>
                    <p className="text-[10px] text-m3-on-surface-variant/60 font-medium">
                      {m.drawsAttended ? `${m.drawsAttended} draws attended` : 'Participant'}
                    </p>
                  </div>
                </div>

                {/* Amount display */}
                <div className="text-right shrink-0 pl-1">
                  <span className="text-[9px] font-bold text-m3-on-surface-variant/50 uppercase tracking-wider block">Payout</span>
                  <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 tracking-tight">{formatCurrency(m.amount)}</span>
                </div>
              </div>

              {/* Action buttons (WhatsApp + Confirm Sent) */}
              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/70">
                {showWhatsApp && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 py-1.5 px-3 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 rounded-xl transition-all border border-emerald-200 dark:border-emerald-800/50"
                    title={`Send WhatsApp confirmation to ${m.name}`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>WhatsApp</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => onToggle(m.id, !isSent)}
                  className={cn(
                    "flex-1 sm:flex-initial flex items-center justify-center gap-1.5 py-1.5 px-3.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all active:scale-95 whitespace-nowrap",
                    isSent
                      ? "bg-emerald-500 text-white shadow-xs hover:bg-emerald-600"
                      : "bg-amber-100 text-amber-900 hover:bg-amber-200 border border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700/60"
                  )}
                >
                  {isSent ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Sent</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5 shrink-0" />
                      <span>Confirm Sent</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved as 'light' | 'dark' | 'system';
    }
    return 'system';
  });

  const [systemIsDark, setSystemIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      setSystemIsDark(e.matches);
    };
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const activeTheme = theme === 'system' ? (systemIsDark ? 'dark' : 'light') : theme;
    if (activeTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme, systemIsDark]);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'members' | 'draws' | 'payments' | 'history' | 'api'>('dashboard');
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [showManageParticipants, setShowManageParticipants] = useState(false);

  const { 
    members, 
    periods, 
    payments, 
    draws, 
    reports,
    loading, 
    isDeleting,
    error: syndicateError,
    activePeriod, 
    debtors,
    addMember, 
    updateMember,
    deleteMember,
    removeMember,
    startPeriod, 
    updatePeriod,
    deletePeriod,
    recordDraw, 
    updateDraw,
    deleteDraw,
    recordPayment, 
    closePeriod,
    calculateReport,
    togglePayoutConfirmed,
    setAllPayoutsConfirmed,
    wipeAllData,
    getExpectedDraws
  } = useSyndicate();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const currentWinnings = useMemo(() => {
    if (!activePeriod) return 0;
    return draws.filter(d => d.periodId === activePeriod.id).reduce((sum, d) => sum + d.amount, 0);
  }, [activePeriod, draws]);

  const overdueDraws = useMemo(() => {
    if (!activePeriod) return [];
    const expected = getExpectedDraws(activePeriod);
    return expected.filter(date => {
      const dateStr = format(date, 'yyyy-MM-dd');
      return !draws.some(d => d.periodId === activePeriod.id && d.date.startsWith(dateStr));
    });
  }, [activePeriod, draws, getExpectedDraws]);

  const totalPot = useMemo(() => {
    // Sum of all rolled over winnings from all time
    return periods
      .filter(p => p.payoutStatus === 'rolled_over')
      .reduce((sum, p) => {
        const periodDraws = draws.filter(d => d.periodId === p.id);
        return sum + periodDraws.reduce((s, d) => s + d.amount, 0);
      }, 0);
  }, [periods, draws]);

  const handleLogin = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await loginWithGoogle();
    } catch (error: any) {
      console.error("Login failed", error);
      if (error.code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in window was closed before completion. Please try again.');
      } else if (error.code === 'auth/popup-blocked') {
        setAuthError(
          Capacitor.isNativePlatform()
            ? 'Google Sign-In popup is blocked inside the Android WebView. Use the web app or configure native Firebase Auth (see ANDROID_RELEASE.md).'
            : 'The sign-in popup was blocked by your browser. Please allow popups for this site.'
        );
      } else if (
        Capacitor.isNativePlatform() &&
        (error.code === 'auth/operation-not-supported-in-this-environment' ||
          error.code === 'auth/unauthorized-domain' ||
          error.code === 'auth/web-storage-unsupported')
      ) {
        setAuthError('Google Sign-In in the Android APK requires Firebase native auth configuration. See ANDROID_RELEASE.md for setup details.');
      } else {
        setAuthError('An unexpected error occurred during sign-in. Please try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-m3-surface flex flex-col items-center justify-center p-6 space-y-4 safe-area-screen">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-m3-primary"></div>
        <p className="text-m3-on-surface-variant text-xs font-bold uppercase tracking-widest animate-pulse">Authenticating...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-m3-surface flex items-center justify-center p-6 safe-area-screen">
        <Card className="max-w-md w-full text-center space-y-6 py-12 border-m3-outline-variant rounded-[32px]">
          <div className="w-20 h-20 bg-m3-primary-container rounded-3xl flex items-center justify-center mx-auto mb-4">
            <Ticket className="w-10 h-10 text-m3-primary" />
          </div>
          <h1 className="text-3xl font-bold text-m3-on-surface tracking-tight">Syndicate Pro</h1>
          <p className="text-m3-on-surface-variant text-lg">Manage your lottery group with precision and ease.</p>
          
          {authError && (
            <div className="bg-red-50 border border-red-100 p-4 rounded-2xl flex items-start gap-3 text-left">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <p className="text-sm text-red-800">{authError}</p>
            </div>
          )}

          <Button onClick={handleLogin} size="lg" className="w-full" disabled={isSigningIn}>
            {isSigningIn ? 'Connecting...' : 'Sign in with Google'}
          </Button>
          <p className="text-[10px] text-m3-outline font-bold uppercase tracking-widest">Secure Access Only</p>
        </Card>
      </div>
    );
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView />;
      case 'members':
        return <MembersView />;
      case 'draws':
        return <DrawsView />;
      case 'payments':
        return <PaymentsView />;
      case 'history':
        return <HistoryView />;
      case 'api':
        return <ApiAgentsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen bg-m3-surface flex text-m3-on-surface font-sans relative">
      {/* Mobile Backdrop */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/20 backdrop-blur-xs z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside 
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-72 bg-m3-surface border-r border-m3-outline-variant transition-transform duration-300 transform lg:translate-x-0 lg:static lg:h-auto",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="safe-area-sidebar flex flex-col h-full relative">
          {/* Mobile Close Button */}
          <button 
            onClick={() => setSidebarOpen(false)}
            className="absolute top-[calc(1.5rem+env(safe-area-inset-top))] right-6 p-2 rounded-full hover:bg-m3-surface-variant lg:hidden"
          >
            <X className="w-5 h-5 text-m3-on-surface-variant" />
          </button>
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 bg-m3-primary rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
              <Ticket className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">Syndicate Pro</h1>
          </div>

          <nav className="space-y-1 flex-1">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
              { id: 'members', label: 'Members', icon: Users },
              { id: 'draws', label: 'Weekly Draws', icon: Trophy },
              { id: 'payments', label: 'Payments', icon: Wallet },
              { id: 'history', label: 'History', icon: History },
              { id: 'api', label: 'API & Agents', icon: Plug },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as any);
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-full transition-all font-medium text-sm",
                  activeTab === tab.id 
                    ? "bg-m3-secondary-container text-m3-on-secondary-container shadow-sm" 
                    : "text-m3-on-surface-variant hover:bg-m3-surface-variant/50 hover:text-m3-on-surface"
                )}
              >
                <tab.icon className="w-5 h-5" />
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="pt-8 border-t border-m3-outline-variant">
            <div className="flex items-center gap-3 px-4 mb-4">
              <img src={user.photoURL || ''} className="w-8 h-8 rounded-full border border-m3-outline-variant" alt="avatar" />
              <div className="overflow-hidden">
                <p className="text-xs font-bold truncate">{user.displayName}</p>
                <p className="text-[10px] text-m3-on-surface-variant truncate tracking-wide">{user.email}</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="w-full justify-start text-red-600 hover:bg-red-50" onClick={logout}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto safe-area-main">
        <header className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-4">
            <button 
              className="lg:hidden p-2 rounded-full bg-m3-card-bg border border-m3-outline-variant shadow-sm"
              onClick={() => setSidebarOpen(!isSidebarOpen)}
            >
              {isSidebarOpen ? <X className="w-5 h-5 text-m3-on-surface-variant" /> : <Menu className="w-5 h-5 text-m3-on-surface-variant" />}
            </button>
            <h2 className="text-2xl font-bold tracking-tight capitalize text-m3-on-surface">
              {activeTab === 'api' ? 'API & Agents' : activeTab}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (theme === 'system') setTheme('light');
                else if (theme === 'light') setTheme('dark');
                else setTheme('system');
              }}
              className="p-2.5 h-10 rounded-full bg-m3-card-bg border border-m3-outline-variant shadow-sm text-m3-on-surface hover:bg-m3-surface-variant/50 transition-all cursor-pointer hover:scale-105 active:scale-95 flex items-center justify-center gap-1.5 px-3"
              title={
                theme === 'system' 
                  ? "Theme: System Sync (Click to switch to Light)" 
                  : theme === 'light' 
                    ? "Theme: Light Override (Click to switch to Dark)" 
                    : "Theme: Dark Override (Click to switch to System Sync)"
              }
            >
              {theme === 'system' ? (
                <>
                  <Laptop className="w-4 h-4 text-indigo-500" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-m3-on-surface-variant/80">Auto</span>
                </>
              ) : theme === 'light' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-500" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-m3-on-surface-variant/80">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-400" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-m3-on-surface-variant/80">Dark</span>
                </>
              )}
            </button>
            <Badge variant={activePeriod ? "success" : "warning"} className="py-2 px-4 shadow-sm">
              {activePeriod ? `ACTIVE: ${activePeriod.name}` : "NO ACTIVE PERIOD"}
            </Badge>
          </div>
        </header>

        {syndicateError && (
          <div className="mb-6 bg-red-50 border border-red-100 p-4 rounded-2xl flex items-center gap-3 text-red-800 animate-in fade-in slide-in-from-top-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium">Error: {syndicateError}</p>
            <button onClick={() => window.location.reload()} className="ml-auto text-xs font-bold uppercase tracking-widest hover:underline">Retry</button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-m3-primary"></div>
          </div>
        ) : (
          renderContent()
        )}
      </main>

      <AnimatePresence>
        {showManageParticipants && activePeriod && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-m3-on-surface/40 backdrop-blur-sm"
              onClick={() => setShowManageParticipants(false)}
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-md bg-m3-surface rounded-[32px] p-8 shadow-2xl border border-m3-outline-variant"
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-xl font-bold text-m3-on-surface">Participants</h3>
                  <p className="text-xs text-m3-on-surface-variant font-medium mt-1">Manage who is tracked in <span className="font-bold text-m3-primary">{activePeriod.name}</span></p>
                </div>
                <button onClick={() => setShowManageParticipants(false)} className="p-2 hover:bg-m3-surface-variant rounded-full">
                  <X className="w-5 h-5 text-m3-outline" />
                </button>
              </div>

              <div className="max-h-[60vh] overflow-auto mb-6 pr-2 -mr-2 space-y-1">
                {members.map(m => {
                  const isTracked = activePeriod.memberIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      onClick={async () => {
                        const newIds = isTracked 
                          ? activePeriod.memberIds.filter(id => id !== m.id)
                          : [...activePeriod.memberIds, m.id];
                        await updatePeriod(activePeriod.id, { memberIds: newIds });
                      }}
                      className={cn(
                        "w-full flex items-center justify-between p-4 rounded-2xl transition-all border",
                        isTracked 
                          ? "bg-emerald-50 border-emerald-100 text-emerald-900 shadow-xs" 
                          : "bg-white border-slate-100 text-slate-400 grayscale opacity-60 hover:opacity-100"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold",
                          isTracked ? "bg-emerald-200 text-emerald-700" : "bg-slate-100"
                        )}>
                          {m.name.split(' ').map(n => n[0]).join('')}
                        </div>
                        <span className="font-bold text-sm">{m.name}</span>
                      </div>
                      {isTracked ? (
                        <div className="bg-emerald-500 text-white rounded-full p-1 shadow-sm">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                      ) : (
                        <div className="w-5.5 h-5.5 rounded-full border-2 border-slate-200" />
                      )}
                    </button>
                  );
                })}
              </div>

              <Button className="w-full h-14 rounded-2xl bg-m3-on-surface text-white hover:bg-m3-on-surface/90" onClick={() => setShowManageParticipants(false)}>
                Done
              </Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );

  // --- Views ---

  function DashboardView() {
    const [showStartPeriod, setShowStartPeriod] = useState(false);
    const [recordingPaymentForDebtor, setRecordingPaymentForDebtor] = useState<string | null>(null);
    const [debtorPaymentAmount, setDebtorPaymentAmount] = useState<string>('');
    const [debtorPaymentDate, setDebtorPaymentDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [isSubmittingDebtorPayment, setIsSubmittingDebtorPayment] = useState<string | null>(null);
    const [editingPeriod, setEditingPeriod] = useState<Period | null>(null);
    const [newPeriod, setNewPeriod] = useState<{
      name: string;
      start: string;
      end: string;
      status: PeriodStatus;
      frequency: 'weekly' | 'bi-weekly' | 'monthly';
      drawDays: number[];
      costPerDraw: number;
      paymentModel: PaymentModel;
    }>({ 
      name: '', 
      start: format(new Date(), 'yyyy-MM-dd'), 
      end: format(addDays(new Date(), 90), 'yyyy-MM-dd'), 
      status: PeriodStatus.OPEN,
      frequency: 'weekly',
      drawDays: [3, 6], // Wed/Sat default
      costPerDraw: 2.50,
      paymentModel: PaymentModel.PAY_AS_YOU_GO
    });

    const draftPeriod = periods.find(p => p.status === PeriodStatus.DRAFT);

    // Dynamic stats computation for active period
    const memberCost = activePeriod 
      ? (getExpectedDraws(activePeriod).length * (activePeriod.costPerDraw || 2.0))
      : 0;
    const expectedTotal = activePeriod ? activePeriod.memberIds.length * memberCost : 0;
    const totalCollected = activePeriod 
      ? payments.filter(p => p.periodId === activePeriod.id).reduce((sum, p) => sum + p.amount, 0)
      : 0;
    const collectionPercentage = expectedTotal > 0 ? Math.min(Math.round((totalCollected / expectedTotal) * 100), 100) : 0;
    const fullyPaidCount = activePeriod ? activePeriod.memberIds.length - debtors.length : 0;

    const activePeriodDrawsCount = activePeriod ? draws.filter(d => d.periodId === activePeriod.id).length : 0;
    const expectedDrawsCount = activePeriod ? getExpectedDraws(activePeriod).length : 0;
    const drawsPercentage = expectedDrawsCount > 0 ? Math.min(Math.round((activePeriodDrawsCount / expectedDrawsCount) * 100), 100) : 0;

    const handleUpdateActivePeriod = async (e: React.FormEvent) => {
      e.preventDefault();
      if (editingPeriod) {
        await updatePeriod(editingPeriod.id, {
          name: editingPeriod.name,
          startDate: editingPeriod.startDate,
          endDate: editingPeriod.endDate,
          costPerDraw: editingPeriod.costPerDraw,
          paymentModel: editingPeriod.paymentModel,
          frequency: editingPeriod.frequency,
          drawDays: editingPeriod.drawDays
        });
        setEditingPeriod(null);
      }
    };

    const handleStart = async (e: React.FormEvent) => {
      e.preventDefault();
      await startPeriod(
        newPeriod.name, 
        newPeriod.start, 
        newPeriod.end, 
        newPeriod.frequency,
        newPeriod.drawDays,
        newPeriod.costPerDraw,
        newPeriod.status,
        newPeriod.paymentModel
      );
      setShowStartPeriod(false);
    };

    return (
      <div className="space-y-8">
        {!activePeriod ? (
          <div className="space-y-8 max-w-4xl mx-auto py-8">
            {draftPeriod && (
              <Card className="border-m3-outline-variant bg-m3-surface-variant/10 rounded-[32px] overflow-hidden relative border-dashed p-0">
                <div className="absolute top-0 right-0 p-6 pointer-events-none opacity-10">
                  <Calendar className="w-24 h-24 rotate-12" />
                </div>
                <div className="p-6 md:p-8">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-4">
                        <Badge variant="info" className="px-3 py-1 bg-m3-primary-container text-m3-on-primary-container border-0 uppercase text-[10px] font-black tracking-widest">Draft Period</Badge>
                        <div className="h-1 w-1 rounded-full bg-m3-outline-variant" />
                        <p className="text-m3-on-surface-variant text-xs font-bold uppercase tracking-widest">In Preparation</p>
                      </div>
                      <h3 className="font-bold text-3xl text-m3-on-surface tracking-tight mb-2">{draftPeriod.name}</h3>
                      <p className="text-m3-on-surface-variant text-sm font-medium flex items-center gap-2">
                         <Calendar className="w-4 h-4" />
                         {format(parseISO(draftPeriod.startDate), 'MMM d')} — {format(parseISO(draftPeriod.endDate), 'MMM d, yyyy')}
                      </p>
                    </div>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      <Button variant="outline" className="w-full bg-white h-12 shadow-sm" onClick={() => setEditingPeriod(draftPeriod)}>
                        Edit Draft
                      </Button>
                      <div className="w-full">
                        <DeleteConfirmButton 
                          label="Delete Draft"
                          deletingLabel="Deleting..."
                          confirmMessage="Delete this draft?"
                          isDeleting={isDeleting}
                          onDelete={async () => {
                            console.log('Draft deletion starting for period:', draftPeriod.id);
                            await deletePeriod(draftPeriod.id);
                          }}
                          className="w-full justify-center h-12 border border-red-100 bg-white text-red-500 hover:bg-red-50 rounded-xl"
                        />
                      </div>
                      <Button className="w-full h-12 shadow-md bg-m3-primary hover:shadow-lg" onClick={() => updatePeriod(draftPeriod.id, { status: PeriodStatus.OPEN })}>
                        Activate Period
                      </Button>
                    </div>
                  </div>
                  
                  <div className="flex items-start gap-3 p-4 bg-white/50 rounded-2xl border border-m3-outline-variant/30">
                    <Info className="w-5 h-5 text-m3-primary mt-0.5" />
                    <p className="text-sm text-m3-on-surface-variant leading-relaxed font-medium transition-colors">
                      This period is currently in <span className="font-bold text-m3-on-surface">draft mode</span>. Members won't see this and you cannot record draws until it is activated. Review the dates and budget before going live.
                    </p>
                  </div>
                </div>
              </Card>
            )}
            <Card className="text-center p-12 space-y-6 md:p-20 bg-white border-0 shadow-sm rounded-[40px] relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-2 bg-m3-primary/10" />
              <div className="w-24 h-24 bg-m3-primary-container rounded-[32px] flex items-center justify-center mx-auto mb-8 shadow-inner rotate-3">
                <Calendar className="w-10 h-10 text-m3-on-primary-container" />
              </div>
              <div className="space-y-3">
                <h3 className="text-3xl font-black text-m3-on-surface tracking-tight">No Active Period</h3>
                <p className="text-m3-on-surface-variant font-medium max-w-sm mx-auto leading-relaxed">
                  Your syndicate is currently on standby. Create a new tracking period to start recording results.
                </p>
              </div>
              {!showStartPeriod ? (
                <div className="pt-6">
                  <Button onClick={() => setShowStartPeriod(true)} size="lg" className="w-full max-w-xs mx-auto h-14 bg-m3-primary rounded-2xl shadow-lg hover:shadow-xl active:scale-95 transition-all text-lg font-bold">
                    Start New Tracking
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleStart} className="text-left space-y-6 max-w-lg mx-auto mt-12 p-6 sm:p-10 bg-m3-surface-variant/30 rounded-[40px] border border-m3-outline-variant/30 shadow-inner relative">
                  <div className="flex items-center justify-between mb-8">
                    <h4 className="font-black text-xl text-m3-on-surface">Configuration</h4>
                    <Badge variant="info" className="bg-m3-primary text-white">STEP 1</Badge>
                  </div>
                  <div className="space-y-6">
                    <div>
                      <label className="text-[10px] font-black text-m3-on-surface-variant uppercase tracking-[0.2em] mb-2 block">Period Name</label>
                      <input 
                        type="text" 
                        required 
                        placeholder="e.g. 2024 Autumn Series" 
                        className="w-full bg-white rounded-2xl border-2 border-transparent px-5 py-4 focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 outline-hidden transition-all font-bold text-m3-on-surface"
                        value={newPeriod.name}
                        onChange={e => setNewPeriod({...newPeriod, name: e.target.value})}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-2 block">Start Date</label>
                        <input 
                          type="date" 
                          required 
                          className="w-full bg-white rounded-2xl border-2 border-transparent px-5 py-4 focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 outline-hidden transition-all font-bold text-m3-on-surface"
                          value={newPeriod.start}
                          onChange={e => setNewPeriod({...newPeriod, start: e.target.value})}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-2 block">End Date</label>
                        <input 
                          type="date" 
                          required 
                          className="w-full bg-white rounded-2xl border-2 border-transparent px-5 py-4 focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 outline-hidden transition-all font-bold text-m3-on-surface"
                          value={newPeriod.end}
                          onChange={e => setNewPeriod({...newPeriod, end: e.target.value})}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-m3-outline-variant/20">
                     <div>
                       <label className="text-[10px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-3 block">Frequency</label>
                       <div className="flex bg-slate-100/50 p-1 rounded-2xl gap-1">
                         {['weekly', 'bi-weekly', 'monthly'].map(f => (
                           <button
                             type="button"
                             key={f}
                             onClick={() => setNewPeriod({...newPeriod, frequency: f as any})}
                             className={cn(
                               "flex-1 py-3 px-2 rounded-xl text-[10px] font-black uppercase tracking-tighter transition-all",
                               newPeriod.frequency === f 
                                 ? "bg-white text-m3-primary shadow-sm scale-[1.02]" 
                                 : "text-m3-on-surface-variant/60 hover:text-m3-on-surface"
                             )}
                           >
                             {f}
                           </button>
                         ))}
                       </div>
                     </div>
                     <div>
                       <label className="text-[10px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-3 block">Payment Model</label>
                       <div className="flex bg-slate-100/50 p-1 rounded-2xl gap-1">
                         {[
                           { id: PaymentModel.UPFRONT, label: 'Up-Front' },
                           { id: PaymentModel.PAY_AS_YOU_GO, label: 'Per Draw' }
                         ].map(m => (
                           <button
                             type="button"
                             key={m.id}
                             onClick={() => setNewPeriod({...newPeriod, paymentModel: m.id})}
                             className={cn(
                               "flex-1 py-3 px-2 rounded-xl text-[10px] font-black uppercase tracking-tighter transition-all",
                               newPeriod.paymentModel === m.id 
                                 ? "bg-white text-m3-primary shadow-sm scale-[1.02]" 
                                 : "text-m3-on-surface-variant/60 hover:text-m3-on-surface"
                             )}
                           >
                             {m.label}
                           </button>
                         ))}
                       </div>
                     </div>
                   </div>

                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                     <div>
                         <label className="text-[10px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-3 block">Cost Per Draw (£)</label>
                         <input 
                           type="number" step="0.01" required 
                           className="w-full bg-white rounded-2xl border-2 border-transparent px-5 py-4 focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 outline-hidden transition-all font-bold text-m3-on-surface"
                           value={isNaN(newPeriod.costPerDraw) ? '' : newPeriod.costPerDraw}
                           onChange={e => {
                             const val = parseFloat(e.target.value);
                             setNewPeriod({...newPeriod, costPerDraw: isNaN(val) ? 0 : val});
                           }}
                         />
                     </div>
                     <div>
                         <label className="text-[10px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-3 block">Initial Status</label>
                         <div className="flex bg-slate-100/50 p-1 rounded-2xl gap-1">
                          {[
                            { id: PeriodStatus.DRAFT, label: 'Draft' },
                            { id: PeriodStatus.OPEN, label: 'Live' }
                          ].map(s => (
                            <button
                              type="button"
                              key={s.id}
                              onClick={() => setNewPeriod({...newPeriod, status: s.id})}
                              className={cn(
                                "flex-1 py-3 px-2 rounded-xl text-[10px] font-black uppercase tracking-tighter transition-all",
                                newPeriod.status === s.id 
                                  ? "bg-white text-indigo-600 shadow-sm scale-[1.02]" 
                                  : "text-m3-on-surface-variant/60 hover:text-m3-on-surface"
                              )}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                     </div>
                   </div>

                   <div className="pt-8">
                       <label className="text-[10px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-4 block">Active Draw Days</label>
                       <div className="flex flex-wrap gap-2">
                         {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, idx) => {
                           const isSelected = newPeriod.drawDays.includes(idx);
                           return (
                             <button
                               type="button"
                               key={day}
                               onClick={() => {
                                 const newDays = isSelected 
                                   ? newPeriod.drawDays.filter(d => d !== idx)
                                   : [...newPeriod.drawDays, idx];
                                 setNewPeriod({...newPeriod, drawDays: newDays});
                               }}
                               className={cn(
                                 "px-4 py-2.5 rounded-xl text-xs font-bold transition-all",
                                 isSelected 
                                   ? "bg-m3-primary text-white shadow-md scale-105" 
                                   : "bg-white text-m3-outline border border-m3-outline-variant/30 hover:border-m3-primary"
                               )}
                             >
                               {day}
                             </button>
                           );
                         })}
                       </div>
                    </div>
                    <div className="flex gap-4 pt-4">
                      <Button type="button" variant="ghost" onClick={() => setShowStartPeriod(false)} className="flex-1 h-14 rounded-2xl">Cancel</Button>
                      <Button type="submit" className="flex-1 h-14 rounded-2xl bg-m3-primary shadow-lg hover:shadow-xl transition-all">Create Period</Button>
                    </div>
                </form>
              )}
            </Card>
          </div>
        ) : (
          <>
            {overdueDraws.length > 0 && (
              <Card className="bg-red-50 border-red-100 border p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-red-100 rounded-lg text-red-600">
                    <AlertCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-red-900 text-sm">{overdueDraws.length} Overdue Draws</p>
                    <p className="text-red-700 text-xs">Some scheduled draws have not been recorded yet.</p>
                  </div>
                </div>
                <Button size="sm" className="bg-red-600 text-white hover:bg-red-700" onClick={() => setActiveTab('draws')}>
                  Record Results
                </Button>
              </Card>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <StatCard label="Current Winnings" value={formatCurrency(currentWinnings)} icon={Trophy} colorClass="bg-amber-100 text-amber-700" />
              <StatCard label="Rollover Pot" value={formatCurrency(totalPot)} icon={TrendingUp} colorClass="bg-m3-primary-container text-m3-on-primary-container" />
              <StatCard label="Payment Model" value={activePeriod.paymentModel === PaymentModel.UPFRONT ? 'Up-Front' : 'Per Draw'} icon={CheckCircle} colorClass="bg-indigo-100 text-indigo-700" />
              <StatCard label="Active Members" value={activePeriod.memberIds.length} icon={Users} colorClass="bg-emerald-100 text-emerald-700" />
              <StatCard label="Days Remaining" value={differenceInDays(parseISO(activePeriod.endDate), new Date()) > 0 ? differenceInDays(parseISO(activePeriod.endDate), new Date()) : 0} icon={Calendar} colorClass="bg-blue-100 text-blue-700" />
            </div>

            {debtors.length > 0 && (
              <div className="animate-in fade-in slide-in-from-right-4 duration-500">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-black text-xl text-m3-on-surface tracking-tight">Smart Reminders</h3>
                  <Badge variant="warning">{debtors.length} Unpaid</Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {debtors.map(debtor => (
                    <Card key={debtor.memberId} className="p-5 border-amber-200/50 bg-amber-50/20 dark:border-amber-900/15 dark:bg-amber-950/5 rounded-[28px] hover:shadow-md transition-all group relative overflow-hidden">
                      {recordingPaymentForDebtor === debtor.memberId ? (
                        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                          <p className="text-[10px] font-black text-emerald-900 dark:text-emerald-400 uppercase tracking-[0.15em] mb-1">Record Payment: {debtor.name}</p>
                          
                          <div className="space-y-3">
                            <div>
                              <label className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1 block">When was it paid?</label>
                              <input 
                                type="date"
                                required
                                className="w-full bg-white dark:bg-m3-surface rounded-xl border border-slate-200 dark:border-m3-outline-variant/30 px-3 py-2 text-xs font-bold text-m3-on-surface"
                                value={debtorPaymentDate}
                                onChange={e => setDebtorPaymentDate(e.target.value)}
                              />
                            </div>
                            
                            <div>
                              <label className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1 block">Amount (£)</label>
                              <input 
                                type="number"
                                step="0.01"
                                required
                                className="w-full bg-white dark:bg-m3-surface rounded-xl border border-slate-200 dark:border-m3-outline-variant/30 px-3 py-2 text-xs font-bold text-m3-on-surface"
                                value={debtorPaymentAmount}
                                onChange={e => setDebtorPaymentAmount(e.target.value)}
                              />
                            </div>
                          </div>

                          <div className="flex gap-2 pt-1">
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              className="flex-1 h-9 rounded-lg text-[9px] font-black uppercase tracking-wider"
                              onClick={() => setRecordingPaymentForDebtor(null)}
                              disabled={isSubmittingDebtorPayment === debtor.memberId}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              className="flex-1 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 shadow-sm"
                              disabled={isSubmittingDebtorPayment === debtor.memberId}
                              onClick={async () => {
                                const parsedAmt = parseFloat(debtorPaymentAmount);
                                if (isNaN(parsedAmt) || parsedAmt <= 0) return;
                                setIsSubmittingDebtorPayment(debtor.memberId);
                                try {
                                  await recordPayment(debtor.memberId, activePeriod.id, parsedAmt, debtorPaymentDate);
                                  setRecordingPaymentForDebtor(null);
                                } finally {
                                  setIsSubmittingDebtorPayment(null);
                                }
                              }}
                            >
                              {isSubmittingDebtorPayment === debtor.memberId ? (
                                <div className="w-3 h-3 border-2 border-white border-t-transparent animate-spin rounded-full" />
                              ) : (
                                "Record"
                              )}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col h-full justify-between">
                          <div className="flex justify-between items-start mb-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 flex items-center justify-center font-black text-xs shrink-0">
                                {debtor.name.split(' ').map(n => n[0]).join('')}
                              </div>
                              <div>
                                <p className="font-bold text-sm text-m3-on-surface line-clamp-1">{debtor.name}</p>
                                <p className="text-[10px] font-extrabold text-amber-900 dark:text-amber-300 bg-amber-100/60 dark:bg-amber-950/30 px-2 py-0.5 rounded-md uppercase tracking-wider leading-none mt-1 w-max">Owes {formatCurrency(debtor.balance)}</p>
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex gap-1.5 pt-2">
                            <Button 
                              size="sm" 
                              variant="outline" 
                              className="flex-1 h-9 rounded-xl bg-white dark:bg-m3-surface/30 border-amber-200/80 dark:border-amber-900/30 text-amber-900 dark:text-amber-400 text-[10px] font-black uppercase tracking-tight gap-1 hover:bg-amber-50 dark:hover:bg-amber-950/10"
                              onClick={() => {
                                const message = `Hi ${debtor.name}, just a friendly reminder for the lottery syndicate (${activePeriod.name}). The balance due is ${formatCurrency(debtor.balance)}. Thanks!`;
                                const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
                                window.location.href = url;
                              }}
                            >
                              <MessageSquare className="w-3 h-3" />
                              Remind
                            </Button>
                            <Button
                              size="sm"
                              className="flex-1 h-9 rounded-xl bg-emerald-600 text-white text-[10px] font-black uppercase tracking-tight gap-1 hover:bg-emerald-700 shadow-sm"
                              onClick={() => {
                                setRecordingPaymentForDebtor(debtor.memberId);
                                setDebtorPaymentAmount(debtor.balance.toFixed(2));
                                setDebtorPaymentDate(format(new Date(), 'yyyy-MM-dd'));
                              }}
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              Mark Paid
                            </Button>
                          </div>
                        </div>
                      )}
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {activePeriod && debtors.length === 0 && (
              <div className="flex items-center gap-4 p-6 bg-emerald-50/75 border border-emerald-200/50 dark:bg-emerald-950/20 dark:border-emerald-900/30 rounded-[28px] animate-in fade-in zoom-in-95 shadow-xs">
                <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-2xl">
                   <CheckCircle className="w-6 h-6" />
                </div>
                <div>
                   <h3 className="font-black text-emerald-950 dark:text-emerald-100 tracking-tight text-base leading-none mb-1">Everyone is Paid Up!</h3>
                   <p className="text-emerald-800 dark:text-emerald-400/80 text-[10px] font-bold uppercase tracking-widest">No outstanding balances for {activePeriod.name}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <Card className="lg:col-span-2 border-m3-outline-variant">
                <div className="flex flex-col gap-6 mb-8">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-[10px] font-bold text-m3-on-surface-variant uppercase tracking-[0.15em] mb-1.5">Active Period</p>
                      <h3 className="font-bold text-2xl text-m3-on-surface leading-tight">{activePeriod.name}</h3>
                    </div>
                    <Badge variant="success" className="h-fit py-1.5 px-4 shadow-sm">Open</Badge>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
                    <Button variant="secondary" size="sm" className="w-full gap-2 h-12 sm:h-11 shadow-sm hover:shadow-md transition-all active:scale-[0.98]" onClick={() => setShowManageParticipants(true)}>
                      <Users className="w-3.5 h-3.5" />
                      Members
                    </Button>
                    <Button variant="secondary" size="sm" className="w-full gap-2 h-12 sm:h-11 shadow-sm hover:shadow-md transition-all active:scale-[0.98]" onClick={() => setActiveTab('draws')}>
                      <History className="w-3.5 h-3.5" />
                      Record Win
                    </Button>
                    <Button variant="outline" size="sm" className="w-full gap-2 h-12 sm:h-11 border-m3-outline-variant/50 hover:bg-m3-surface-variant transition-all active:scale-[0.98]" onClick={() => setActiveTab('payments')}>
                      <Wallet className="w-3.5 h-3.5" />
                      Add Payment
                    </Button>
                    <Button variant="ghost" size="sm" className="w-full gap-2 h-12 sm:h-11 border border-m3-outline-variant/20 hover:bg-m3-surface-variant/50 transition-all active:scale-[0.98]" onClick={() => setEditingPeriod(activePeriod)}>
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      Settings
                    </Button>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="flex justify-between items-center text-sm py-4 px-1 border-b border-m3-outline-variant/30 hover:bg-slate-50/50 transition-colors rounded-lg">
                    <span className="text-m3-on-surface-variant font-medium flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-slate-400" />
                      Duration
                    </span>
                    <span className="font-bold text-m3-on-surface">{format(parseISO(activePeriod.startDate), 'MMM d')} — {format(parseISO(activePeriod.endDate), 'MMM d, yyyy')}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm py-4 px-1 border-b border-m3-outline-variant/30 hover:bg-slate-50/50 transition-colors rounded-lg">
                    <span className="text-m3-on-surface-variant font-medium flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      Status
                    </span>
                    <Badge variant="success" className="px-3">Active</Badge>
                  </div>
                  <div className="flex justify-between items-center text-sm py-4 px-1 border-b border-m3-outline-variant/30 hover:bg-slate-50/50 transition-colors rounded-lg">
                    <span className="text-m3-on-surface-variant font-medium flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      Winnings to Date
                    </span>
                    <span className="font-extrabold text-m3-primary text-base">{formatCurrency(currentWinnings)}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm py-4 px-1 hover:bg-slate-50/50 transition-colors rounded-lg">
                    <span className="text-m3-on-surface-variant font-medium flex items-center gap-2">
                      <Users className="w-4 h-4 text-m3-primary" />
                      Potential Share
                    </span>
                    <span className="font-bold text-m3-on-surface">
                      {activePeriod.memberIds.length > 0 
                        ? `${formatCurrency(currentWinnings / activePeriod.memberIds.length)} per person`
                        : <span className="text-slate-400 font-medium italic">No active members</span>}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm py-4 px-1 hover:bg-slate-50/50 transition-colors rounded-lg">
                    <span className="text-m3-on-surface-variant font-medium flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-emerald-500" />
                      Payment Model
                    </span>
                    <Badge variant="outline" className="border-m3-primary/30 text-m3-primary px-3 py-1 bg-m3-primary/5">
                      {activePeriod.paymentModel === PaymentModel.UPFRONT ? "Pay Up-Front" : "Pay Per Draw"}
                    </Badge>
                  </div>
                </div>
                
                <div className="mt-8 pt-8 border-t border-m3-outline-variant flex justify-between items-center">
                  <DeleteConfirmButton 
                    label="Delete Period"
                    deletingLabel="Deleting..."
                    confirmMessage="Permanently delete period & all data?"
                    isDeleting={isDeleting}
                    onDelete={async () => {
                      console.log('Active period deletion starting:', activePeriod?.id);
                      await deletePeriod(activePeriod!.id);
                    }}
                  />
                  <Button onClick={() => setActiveTab('history')} className="bg-m3-surface-variant text-m3-on-surface-variant hover:bg-emerald-50 hover:text-emerald-700 border border-m3-outline-variant">
                    Close & Complete Period
                  </Button>
                </div>
              </Card>

              <div className="space-y-6 lg:col-span-1">
                {/* 1. Syndicate Brief Card */}
                <Card className="bg-m3-primary text-m3-on-primary border-0 shadow-lg rounded-[28px] overflow-hidden relative p-5 flex flex-col justify-between">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-m3-on-primary/10 rounded-full -mr-16 -mt-16 blur-2xl animate-pulse" />
                  
                  <div>
                    <h3 className="font-extrabold text-base mb-3 flex items-center gap-2 relative z-10">
                      <div className="p-1.5 bg-m3-on-primary/10 rounded-lg">
                        <Info className="w-4 h-4 text-m3-on-primary" />
                      </div>
                      Syndicate Brief
                    </h3>
                    <p className="text-m3-on-primary/80 text-xs leading-relaxed font-semibold mb-4 relative z-10">
                      Managing <span className="underline decoration-white/20 underline-offset-2 font-black text-white">{activePeriod.name}</span> with <span className="px-1.5 py-0.5 bg-white/20 rounded font-black text-white">{activePeriod.memberIds.length}</span> members. Winnings divide automatically.
                    </p>
                    <div className="flex items-center justify-between bg-m3-on-primary/10 p-3 rounded-xl border border-m3-on-primary/5 relative z-10">
                      <div>
                        <p className="text-[8px] font-black text-m3-on-primary/70 uppercase tracking-widest leading-none mb-1">Model</p>
                        <p className="text-xs font-black text-white">{activePeriod.paymentModel === PaymentModel.UPFRONT ? "Up-Front Payments" : "Per-Draw Tracking"}</p>
                      </div>
                      <Badge className="bg-m3-on-primary text-m3-primary border-0 font-extrabold uppercase tracking-tight text-[8px] px-2 py-0.5">
                        {activePeriod.paymentModel === PaymentModel.UPFRONT ? "REGULAR" : "PAY-AS-GO"}
                      </Badge>
                    </div>
                  </div>
                  
                  <div className="mt-4 pt-3 border-t border-m3-on-primary/10 flex items-center gap-2 text-m3-on-primary/60 text-[8px] font-black uppercase tracking-widest relative z-10">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    System Active
                  </div>
                </Card>

                {/* 2. Syndicate Analytics Card */}
                <Card className="border-m3-outline-variant p-5 rounded-[28px] bg-white dark:bg-m3-surface-variant flex flex-col gap-5">
                  <div className="flex items-center justify-between border-b border-m3-outline-variant/10 dark:border-m3-outline-variant/30 pb-3">
                    <h3 className="font-black text-xs text-m3-on-surface uppercase tracking-wider flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-m3-primary" />
                      Syndicate Stats
                    </h3>
                    <Badge variant="outline" className="text-[8px] font-black tracking-tight px-1.5 py-0.5 bg-slate-50 dark:bg-m3-surface">Active Period</Badge>
                  </div>

                  {/* Stat Metric A: Collection rate */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-baseline">
                      <p className="text-[9px] font-extrabold text-m3-on-surface-variant uppercase tracking-wider">Payments Collected</p>
                      <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">{collectionPercentage}%</span>
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-m3-surface rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-emerald-500 rounded-full transition-all duration-550"
                        style={{ width: `${collectionPercentage}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[9px] text-slate-400 dark:text-slate-500 font-bold">
                      <span className="font-extrabold text-m3-on-surface/70">{formatCurrency(totalCollected)} of {formatCurrency(expectedTotal)}</span>
                      <span>{fullyPaidCount}/{activePeriod.memberIds.length} Paid</span>
                    </div>
                  </div>

                  {/* Stat Metric B: Draws completion */}
                  <div className="space-y-2 pt-1 border-t border-m3-outline-variant/10 dark:border-m3-outline-variant/30">
                    <div className="flex justify-between items-baseline">
                      <p className="text-[9px] font-extrabold text-m3-on-surface-variant uppercase tracking-wider">Draws Logged</p>
                      <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">{drawsPercentage}%</span>
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-m3-surface rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-indigo-500 rounded-full transition-all duration-550"
                        style={{ width: `${drawsPercentage}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[9px] text-slate-400 dark:text-slate-500 font-bold">
                      <span className="font-extrabold text-m3-on-surface/70">{activePeriodDrawsCount} of {expectedDrawsCount} Draws</span>
                      <span>{expectedDrawsCount - activePeriodDrawsCount} Left</span>
                    </div>
                  </div>

                  {/* Stat Metric C: Asset Summary Grid */}
                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-m3-outline-variant/10 dark:border-m3-outline-variant/30">
                    <div className="p-2.5 bg-slate-50/70 dark:bg-m3-surface rounded-xl border border-m3-outline-variant/10">
                      <p className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Rollover Pot</p>
                      <p className="text-sm font-black text-m3-on-surface leading-none">{formatCurrency(totalPot)}</p>
                    </div>
                    <div className="p-2.5 bg-slate-50/70 dark:bg-m3-surface rounded-xl border border-m3-outline-variant/10">
                      <p className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Total Assets</p>
                      <p className="text-sm font-black text-indigo-600 dark:text-indigo-400 leading-none">{formatCurrency(currentWinnings + totalPot)}</p>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          </>
        )}

        {/* Edit Period Modal */}
        <AnimatePresence>
          {editingPeriod && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-6 text-m3-on-surface">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingPeriod(null)} className="absolute inset-0 bg-m3-on-surface/40 backdrop-blur-sm" />
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative bg-white rounded-[32px] p-8 w-full max-w-lg shadow-2xl overflow-auto max-h-[90vh]">
                <h3 className="text-xl font-bold mb-6">Edit Period: {editingPeriod.name}</h3>
                <form onSubmit={handleUpdateActivePeriod} className="space-y-6 text-left">
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Period Name</label>
                      <input 
                        type="text" required 
                        className="w-full bg-white rounded-2xl border border-slate-200 px-4 py-3"
                        value={editingPeriod.name}
                        onChange={e => setEditingPeriod({...editingPeriod, name: e.target.value})}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Start Date</label>
                        <input 
                          type="date" required 
                          className="w-full bg-white rounded-2xl border border-slate-200 px-4 py-3"
                          value={editingPeriod.startDate}
                          onChange={e => setEditingPeriod({...editingPeriod, startDate: e.target.value})}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">End Date</label>
                        <input 
                          type="date" required 
                          className="w-full bg-white rounded-2xl border border-slate-200 px-4 py-3"
                          value={editingPeriod.endDate}
                          onChange={e => setEditingPeriod({...editingPeriod, endDate: e.target.value})}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 block">Frequency</label>
                      <div className="flex bg-slate-100 p-1 rounded-2xl gap-1">
                        {['weekly', 'bi-weekly', 'monthly'].map(f => (
                           <button
                             type="button"
                             key={f}
                             onClick={() => setEditingPeriod({...editingPeriod, frequency: f as any})}
                             className={cn(
                               "flex-1 py-2.5 px-2 rounded-xl text-[10px] font-black uppercase tracking-tighter transition-all",
                               editingPeriod.frequency === f 
                                 ? "bg-white text-indigo-600 shadow-sm" 
                                 : "text-slate-400 hover:text-slate-600"
                             )}
                           >
                             {f}
                           </button>
                         ))}
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 block">Payment Model</label>
                      <div className="flex bg-slate-100 p-1 rounded-2xl gap-1">
                        {[
                          { id: PaymentModel.UPFRONT, label: 'Up-Front' },
                          { id: PaymentModel.PAY_AS_YOU_GO, label: 'Per Draw' }
                        ].map(m => (
                           <button
                             type="button"
                             key={m.id}
                             onClick={() => setEditingPeriod({...editingPeriod, paymentModel: m.id})}
                             className={cn(
                               "flex-1 py-2.5 px-2 rounded-xl text-[10px] font-black uppercase tracking-tighter transition-all",
                               editingPeriod.paymentModel === m.id 
                                 ? "bg-white text-indigo-600 shadow-sm" 
                                 : "text-slate-400 hover:text-slate-600"
                             )}
                           >
                             {m.label}
                           </button>
                         ))}
                      </div>
                    </div>
                  </div>

                  <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block">Cost (£)</label>
                      <input 
                        type="number" step="0.01" required 
                        className="w-full bg-white rounded-2xl border border-slate-200 px-4 py-3"
                        value={isNaN(editingPeriod.costPerDraw) ? '' : editingPeriod.costPerDraw}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          setEditingPeriod({...editingPeriod, costPerDraw: isNaN(val) ? 0 : val});
                        }}
                      />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Draw Days</label>
                    <div className="flex flex-wrap gap-2">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, idx) => (
                        <button
                          key={day} type="button"
                          onClick={() => {
                            const newDays = editingPeriod.drawDays.includes(idx) 
                              ? editingPeriod.drawDays.filter(d => d !== idx)
                              : [...editingPeriod.drawDays, idx];
                            setEditingPeriod({...editingPeriod, drawDays: newDays});
                          }}
                          className={cn(
                            "px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all border",
                            editingPeriod.drawDays.includes(idx) ? "bg-indigo-600 text-white" : "bg-white text-slate-400"
                          )}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-4 pt-4">
                    <Button type="button" variant="ghost" onClick={() => setEditingPeriod(null)} className="flex-1">Cancel</Button>
                    <Button type="submit" className="flex-1">Save Period</Button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  function MembersView() {
    const [name, setName] = useState('');
    const [editingMember, setEditingMember] = useState<Member | null>(null);

    const handleAdd = async (e: React.FormEvent) => {
      e.preventDefault();
      await addMember(name);
      setName('');
    };

    const handleUpdate = async (e: React.FormEvent) => {
      e.preventDefault();
      if (editingMember) {
        await updateMember(editingMember.id, { name: editingMember.name, active: editingMember.active });
        setEditingMember(null);
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <Card className="rounded-[32px] border-m3-outline-variant/30 overflow-hidden">
            <div className="flex items-center justify-between mb-8 px-2">
              <h3 className="font-black text-2xl text-m3-on-surface tracking-tight">Syndicate Members</h3>
              <Badge variant="info" className="px-4 py-1.5">{members.length} Total</Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {members.sort((a,b) => (a.active === b.active) ? a.name.localeCompare(b.name) : (a.active ? -1 : 1)).map(m => (
                <div key={m.id} className="p-4 rounded-3xl bg-m3-surface-variant/20 border border-m3-outline-variant/10 flex justify-between items-center group hover:bg-m3-surface-variant/40 transition-all active:scale-[0.98]">
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm shadow-sm",
                      m.active ? "bg-m3-primary text-white" : "bg-slate-200 text-slate-500"
                    )}>
                      {m.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <p className={cn("font-bold text-base leading-none mb-1", m.active ? "text-m3-on-surface" : "text-slate-500 font-medium italic")}>
                        {m.name}
                      </p>
                      <p className="text-[10px] text-m3-on-surface-variant font-bold uppercase tracking-[0.1em]">Joined {format(parseISO(m.joinedAt), 'MMM yyyy')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setEditingMember(m)} className="h-9 w-9 p-0 rounded-full">
                       <LayoutDashboard className="w-4 h-4" />
                    </Button>
                    <DeleteConfirmButton 
                      label=""
                      deletingLabel=""
                      confirmMessage="Perm Delete?"
                      isDeleting={isDeleting}
                      onDelete={async () => {
                        await deleteMember(m.id);
                      }}
                      className="h-9 w-9 p-0 rounded-full text-red-400 hover:text-red-600 hover:bg-red-50"
                    />
                  </div>
                </div>
              ))}
              {members.length === 0 && (
                <div className="col-span-full py-20 text-center space-y-4">
                   <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto text-slate-300">
                     <Users className="w-8 h-8" />
                   </div>
                   <p className="text-slate-400 font-medium">No members in your syndicate yet.</p>
                </div>
              )}
            </div>
          </Card>
        </div>

        <Card className="h-fit border-m3-outline-variant rounded-[32px] overflow-hidden p-8 shadow-sm">
          <h3 className="font-black text-xl mb-6 text-m3-on-surface">Add New Member</h3>
          <form onSubmit={handleAdd} className="space-y-6">
            <div>
              <label className="text-[11px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-2 block">Full Name</label>
              <input 
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Charlie Smith"
                type="text" required className="w-full bg-m3-surface-variant/30 rounded-2xl border-2 border-transparent px-5 py-4 focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 transition-all font-bold text-m3-on-surface" />
            </div>
            <Button type="submit" className="w-full h-14 rounded-2xl bg-m3-primary shadow-lg hover:shadow-xl active:scale-[0.98] transition-all font-bold">
               Create Member
            </Button>
          </form>
        </Card>

        {/* Edit Modal */}
        <AnimatePresence>
          {editingMember && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingMember(null)} className="absolute inset-0 bg-m3-on-surface/40 backdrop-blur-sm" />
              <motion.div initial={{ scale: 0.9, y: 20, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.9, y: 20, opacity: 0 }} className="relative bg-white rounded-[40px] p-10 w-full max-w-md shadow-2xl">
                <div className="flex items-center gap-3 mb-8">
                  <div className="p-3 bg-m3-primary-container rounded-2xl text-m3-on-primary-container">
                    <Users className="w-6 h-6" />
                  </div>
                  <h3 className="text-2xl font-black text-m3-on-surface tracking-tight">Modify Profile</h3>
                </div>
                
                <form onSubmit={handleUpdate} className="space-y-6">
                  <div>
                    <label className="text-[11px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-2 block">Display Name</label>
                    <input 
                      value={editingMember.name}
                      onChange={e => setEditingMember({...editingMember, name: e.target.value})}
                      type="text" required className="w-full bg-m3-surface-variant/30 rounded-2xl border-2 border-transparent px-5 py-4 focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 transition-all font-bold text-m3-on-surface" />
                  </div>
                  <div className="flex items-center gap-4 py-4 px-5 bg-m3-surface-variant/20 rounded-2xl border border-m3-outline-variant/10">
                    <input 
                      type="checkbox" 
                      id="active-check"
                      checked={editingMember.active}
                      onChange={e => setEditingMember({...editingMember, active: e.target.checked})}
                      className="w-5 h-5 text-m3-primary border-m3-outline-variant rounded-md focus:ring-m3-primary cursor-pointer transition-all"
                    />
                    <label htmlFor="active-check" className="text-sm font-bold text-m3-on-surface cursor-pointer select-none">Active Syndicate Member</label>
                  </div>
                  <div className="flex gap-4 pt-4">
                    <Button type="button" variant="ghost" onClick={() => setEditingMember(null)} className="flex-1 h-14 rounded-2xl font-bold">Close</Button>
                    <Button type="submit" className="flex-1 h-14 rounded-2xl bg-m3-primary shadow-lg font-black tracking-tight">Update Details</Button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  function DrawsView() {
    const [adHocAmount, setAdHocAmount] = useState('');
    const [adHocDate, setAdHocDate] = useState(format(new Date(), 'yyyy-MM-dd'));
    const [isSubmittingAdHoc, setIsSubmittingAdHoc] = useState(false);
    const [editingDraw, setEditingDraw] = useState<Draw | null>(null);
    const [weekInputs, setWeekInputs] = useState<Record<string, string>>({});
    const [submittingDate, setSubmittingDate] = useState<string | null>(null);
    const [showAllScheduled, setShowAllScheduled] = useState(false);

    if (!activePeriod) return <DashboardView />;

    const periodDraws = draws
      .filter(d => d.periodId === activePeriod.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    // Expected scheduled draws up to today (these require results if not recorded)
    const expectedUpToToday = getExpectedDraws(activePeriod, false);
    // All scheduled draws for the entire period
    const allExpected = getExpectedDraws(activePeriod, true);

    const pending = expectedUpToToday
      .filter(d => {
        const dateStr = format(d, 'yyyy-MM-dd');
        return !draws.some(dr => dr.periodId === activePeriod.id && dr.date.startsWith(dateStr));
      })
      .sort((a, b) => a.getTime() - b.getTime()); // Chronological: earliest missing first

    // Helper to calculate week info relative to active period start
    const getWeekInfo = (d: Date) => {
      const start = startOfDay(parseISO(activePeriod.startDate));
      const diff = differenceInDays(d, start);
      const weekNum = Math.max(1, Math.floor(diff / 7) + 1);
      return {
        weekNum,
        label: `Week ${weekNum}`
      };
    };

    const handleRecordWeek = async (dateStr: string, customAmount?: string) => {
      const valStr = customAmount !== undefined ? customAmount : (weekInputs[dateStr] ?? '');
      const parsed = parseFloat(valStr);
      if (isNaN(parsed) || parsed < 0) return;

      setSubmittingDate(dateStr);
      try {
        await recordDraw(activePeriod.id, parsed, dateStr);
        setWeekInputs(prev => {
          const next = { ...prev };
          delete next[dateStr];
          return next;
        });
      } finally {
        setSubmittingDate(null);
      }
    };

    const handleRecordAdHoc = async (e: React.FormEvent) => {
      e.preventDefault();
      const parsed = parseFloat(adHocAmount);
      if (isNaN(parsed) || parsed < 0) return;

      setIsSubmittingAdHoc(true);
      try {
        await recordDraw(activePeriod.id, parsed, adHocDate);
        setAdHocAmount('');
        setAdHocDate(format(new Date(), 'yyyy-MM-dd'));
      } finally {
        setIsSubmittingAdHoc(false);
      }
    };

    const handleUpdate = async (e: React.FormEvent) => {
      e.preventDefault();
      if (editingDraw) {
        await updateDraw(editingDraw.id, {
          amount: editingDraw.amount,
          date: editingDraw.date
        });
        setEditingDraw(null);
      }
    };

    return (
      <div className="space-y-10">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-m3-outline-variant/30">
          <div>
            <h3 className="font-black text-2xl text-m3-on-surface tracking-tight">Draws & Weekly Results</h3>
            <p className="text-m3-on-surface-variant text-xs font-bold uppercase tracking-widest mt-1">
              Active Period: {activePeriod.name}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-xl bg-amber-100/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 font-extrabold text-xs flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              <span>{formatCurrency(currentWinnings)} Won</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-m3-surface-variant/40 text-m3-on-surface font-extrabold text-xs flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-m3-primary" />
              <span>{periodDraws.length} Recorded</span>
            </div>
            {pending.length > 0 && (
              <div className="px-3 py-1.5 rounded-xl bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300 font-extrabold text-xs flex items-center gap-1.5 animate-pulse">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{pending.length} Awaiting Result</span>
              </div>
            )}
          </div>
        </div>

        {/* 1. Weekly Draws: Directly type in under the week */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={cn(
                "p-2.5 rounded-xl",
                pending.length > 0 
                  ? "bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400" 
                  : "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400"
              )}>
                {pending.length > 0 ? <AlertCircle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="font-black text-xl text-m3-on-surface tracking-tight">
                  {pending.length > 0 ? "Awaiting Weekly Draw Results" : "Scheduled Draws Up To Date"}
                </h4>
                <p className="text-m3-on-surface-variant text-xs font-semibold">
                  {pending.length > 0 
                    ? "Type the winnings directly below each week, or click No Win to record £0." 
                    : "All past scheduled draws have results recorded."}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAllScheduled(!showAllScheduled)}
              className="gap-1.5 self-start sm:self-auto rounded-xl text-xs font-bold border-m3-outline-variant/60"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{showAllScheduled ? "Hide Full Schedule" : `All Scheduled Weeks (${allExpected.length})`}</span>
              {showAllScheduled ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </Button>
          </div>

          {/* Pending Weeks Grid */}
          {pending.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-2">
              {pending.map(pDate => {
                const dateStr = format(pDate, 'yyyy-MM-dd');
                const { label } = getWeekInfo(pDate);
                const isSubmitting = submittingDate === dateStr;

                return (
                  <Card 
                    key={dateStr} 
                    className="border-2 border-amber-300/80 dark:border-amber-700/50 bg-linear-to-b from-amber-50/90 via-amber-50/40 to-white dark:from-amber-950/30 dark:via-amber-950/10 dark:to-m3-card-bg rounded-[28px] p-5 shadow-xs hover:shadow-md transition-all relative overflow-hidden"
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-200/90 text-amber-950 dark:bg-amber-900/60 dark:text-amber-200">
                            {label}
                          </span>
                          <span className="text-xs font-extrabold text-amber-900/80 dark:text-amber-300">
                            {format(pDate, 'EEEE')} Draw
                          </span>
                        </div>
                        <p className="font-black text-lg text-m3-on-surface mt-1.5">
                          {format(pDate, 'MMM do, yyyy')}
                        </p>
                      </div>
                      <Badge variant="warning" className="bg-amber-200 text-amber-900 border-0 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider">
                        Needs Result
                      </Badge>
                    </div>

                    {/* Inline typing box directly under this week */}
                    <div className="mt-4 pt-3.5 border-t border-amber-200/70 dark:border-amber-900/40">
                      <label className="text-[10px] font-black text-amber-900/80 dark:text-amber-300 uppercase tracking-widest mb-1.5 block">
                        Winnings for this week (£)
                      </label>
                      <div className="space-y-2.5">
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-black text-slate-400 text-base">£</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={weekInputs[dateStr] ?? ''}
                            onChange={(e) => setWeekInputs({ ...weekInputs, [dateStr]: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleRecordWeek(dateStr);
                              }
                            }}
                            disabled={isSubmitting}
                            className="w-full bg-white dark:bg-m3-surface rounded-xl border border-amber-200 dark:border-slate-700 pl-8 pr-3 py-2.5 font-black text-lg text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition-all shadow-2xs"
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isSubmitting}
                            onClick={() => handleRecordWeek(dateStr, '0')}
                            className="flex-1 bg-white/95 dark:bg-m3-surface border-amber-200 text-amber-900 dark:text-amber-300 font-bold h-10 rounded-xl hover:bg-amber-100/60 text-xs shadow-2xs"
                            title="Record £0 for this draw"
                          >
                            No Win (£0)
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isSubmitting || !weekInputs[dateStr]?.trim()}
                            onClick={() => handleRecordWeek(dateStr)}
                            className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-black h-10 rounded-xl shadow-xs text-xs flex items-center justify-center gap-1.5"
                          >
                            {isSubmitting ? (
                              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent animate-spin rounded-full" />
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Save Result</span>
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Full Schedule List / Accordion */}
          {showAllScheduled && (
            <div className="bg-m3-surface-variant/20 rounded-[32px] p-6 border border-m3-outline-variant/30 space-y-4 animate-in fade-in duration-300">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-black text-base text-m3-on-surface">Full Period Schedule</h4>
                  <p className="text-xs text-m3-on-surface-variant font-medium">
                    All {allExpected.length} expected draws from {format(parseISO(activePeriod.startDate), 'MMM d')} to {format(parseISO(activePeriod.endDate), 'MMM d, yyyy')}
                  </p>
                </div>
                <Badge variant="info" className="text-[10px] font-bold">
                  {allExpected.length} Scheduled
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
                {allExpected.map(schedDate => {
                  const dateStr = format(schedDate, 'yyyy-MM-dd');
                  const { label } = getWeekInfo(schedDate);
                  const recorded = draws.find(dr => dr.periodId === activePeriod.id && dr.date.startsWith(dateStr));
                  const isPast = isBefore(startOfDay(schedDate), startOfDay(new Date()));
                  const isTodayDate = format(new Date(), 'yyyy-MM-dd') === dateStr;
                  const isSubmitting = submittingDate === dateStr;

                  if (recorded) {
                    return (
                      <div key={dateStr} className="p-4 rounded-2xl bg-white dark:bg-m3-surface/60 border border-emerald-200/80 dark:border-emerald-900/40 flex justify-between items-center shadow-2xs">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                              {label}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500">
                              {format(schedDate, 'EEE, MMM d')}
                            </span>
                          </div>
                          <p className="font-black text-base text-m3-on-surface">
                            {formatCurrency(recorded.amount)}
                          </p>
                          <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {activePeriod.memberIds.length > 0 
                              ? `Share: ${formatCurrency(recorded.amount / activePeriod.memberIds.length)}` 
                              : 'Recorded'}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingDraw(recorded)}
                          className="h-8 px-2.5 rounded-lg text-slate-500 hover:text-m3-primary hover:bg-m3-primary/10 text-xs font-bold gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </Button>
                      </div>
                    );
                  }

                  return (
                    <div key={dateStr} className="p-4 rounded-2xl bg-white dark:bg-m3-surface/40 border border-m3-outline-variant/30 shadow-2xs space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                              {label}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500">
                              {format(schedDate, 'EEEE')}
                            </span>
                          </div>
                          <p className="font-bold text-sm text-m3-on-surface">
                            {format(schedDate, 'MMM do, yyyy')}
                          </p>
                        </div>
                        <Badge 
                          variant={isTodayDate ? "warning" : isPast ? "warning" : "default"} 
                          className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5"
                        >
                          {isTodayDate ? "Today" : isPast ? "Due" : "Upcoming"}
                        </Badge>
                      </div>

                      {/* Inline typing box under this week */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                        <div className="relative">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-xs">£</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Winnings £"
                            value={weekInputs[dateStr] ?? ''}
                            onChange={(e) => setWeekInputs({ ...weekInputs, [dateStr]: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleRecordWeek(dateStr);
                              }
                            }}
                            disabled={isSubmitting}
                            className="w-full bg-slate-50 dark:bg-m3-surface rounded-lg border border-slate-200 dark:border-slate-700 pl-6 pr-2 py-1.5 text-xs font-bold text-m3-on-surface focus:outline-none focus:ring-1 focus:ring-m3-primary"
                          />
                        </div>
                        <div className="flex gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isSubmitting}
                            onClick={() => handleRecordWeek(dateStr, '0')}
                            className="flex-1 h-7 text-[10px] font-bold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                          >
                            £0
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isSubmitting || !weekInputs[dateStr]?.trim()}
                            onClick={() => handleRecordWeek(dateStr)}
                            className="flex-1 h-7 text-[10px] font-bold rounded-lg bg-m3-primary text-white"
                          >
                            {isSubmitting ? "Saving..." : "Save"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 2. Side-by-side section: Reward History + Ad-Hoc / Manual Entry */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Reward History */}
          <Card className="lg:col-span-2 rounded-[32px] border-m3-outline-variant/30 overflow-hidden">
            <div className="flex items-center justify-between px-2 mb-6">
              <div>
                <h3 className="font-black text-2xl text-m3-on-surface tracking-tight">Reward History</h3>
                <p className="text-m3-on-surface-variant text-xs font-bold uppercase tracking-widest mt-1">
                  Recorded Winnings for {activePeriod.name}
                </p>
              </div>
              <Badge variant="success" className="px-3 py-1 font-extrabold text-xs">
                {periodDraws.length} Recorded
              </Badge>
            </div>

            <div className="space-y-3">
              {periodDraws.map(d => (
                <div 
                  key={d.id} 
                  className="p-4 rounded-2xl bg-m3-surface-variant/10 border border-m3-outline-variant/5 flex justify-between items-center hover:bg-m3-surface-variant/20 transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 shadow-xs">
                      <Trophy className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-black text-lg text-m3-on-surface leading-none mb-1">
                        {formatCurrency(d.amount)}
                      </p>
                      <p className="text-[10px] font-bold text-m3-on-surface-variant uppercase tracking-widest">
                        {format(parseISO(d.date), 'EEEE, MMM do, yyyy')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="px-3 py-1 bg-white dark:bg-m3-surface rounded-lg border border-m3-outline-variant/10 shadow-2xs inline-block">
                      <p className="text-[10px] font-black text-m3-primary uppercase tracking-tighter">
                        Share: {activePeriod.memberIds.length > 0 
                          ? formatCurrency(d.amount / activePeriod.memberIds.length) 
                          : 'N/A'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => setEditingDraw(d)}
                        className="p-2 text-m3-primary hover:bg-m3-primary/10 rounded-xl transition-all"
                        title="Edit draw winnings"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <DeleteConfirmButton 
                        label=""
                        deletingLabel=""
                        confirmMessage="Delete Draw?"
                        isDeleting={isDeleting}
                        onDelete={async () => {
                          await deleteDraw(d.id);
                        }}
                        className="h-8 w-8 p-0 rounded-full text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
                      />
                    </div>
                  </div>
                </div>
              ))}

              {periodDraws.length === 0 && (
                <div className="py-20 text-center">
                  <div className="w-16 h-16 bg-slate-50 dark:bg-m3-surface rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                    <Trophy className="w-8 h-8" />
                  </div>
                  <p className="text-slate-400 font-medium italic">No draw results recorded for this period yet.</p>
                </div>
              )}
            </div>

            {/* Edit Draw Modal */}
            <AnimatePresence>
              {editingDraw && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm">
                  <motion.div 
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    className="relative bg-white dark:bg-m3-card-bg rounded-[32px] p-8 w-full max-w-sm shadow-2xl border border-m3-outline-variant/30"
                  >
                    <h3 className="text-xl font-bold mb-6 text-m3-on-surface">Edit Draw Entry</h3>
                    <form onSubmit={handleUpdate} className="space-y-6">
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Amount (£)</label>
                        <input 
                          type="number" step="0.01" min="0" required 
                          value={editingDraw.amount}
                          onChange={e => setEditingDraw({...editingDraw, amount: parseFloat(e.target.value) || 0})}
                          className="w-full bg-slate-50 dark:bg-m3-surface rounded-2xl border border-slate-200 dark:border-slate-700 px-4 py-3 font-bold text-m3-on-surface"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Date</label>
                        <input 
                          type="date" required 
                          value={editingDraw.date}
                          onChange={e => setEditingDraw({...editingDraw, date: e.target.value})}
                          className="w-full bg-slate-50 dark:bg-m3-surface rounded-2xl border border-slate-200 dark:border-slate-700 px-4 py-3 font-bold text-m3-on-surface"
                        />
                      </div>
                      <div className="flex gap-3 pt-2">
                        <Button type="button" variant="ghost" className="flex-1 rounded-xl" onClick={() => setEditingDraw(null)}>Cancel</Button>
                        <Button type="submit" className="flex-1 bg-m3-primary text-white rounded-xl shadow-md">Save Changes</Button>
                      </div>
                    </form>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </Card>

          {/* Ad-Hoc / Manual Entry Box (kept for ad-hoc draws as requested) */}
          <Card 
            className="h-fit border-m3-outline-variant/40 rounded-[32px] p-8 shadow-sm bg-white dark:bg-m3-card-bg"
            id="record-draw-form"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-xl text-m3-on-surface">Ad-Hoc Draw Entry</h3>
              <Badge variant="info" className="bg-indigo-600 text-white font-extrabold text-[10px]">AD-HOC</Badge>
            </div>
            <p className="text-xs text-m3-on-surface-variant font-medium mb-6 leading-relaxed">
              Use this box for any ad-hoc, bonus tickets, Christmas raffles, or extra draws outside the regular weekly schedule.
            </p>
            <form onSubmit={handleRecordAdHoc} className="space-y-6">
              <div>
                <label className="text-[11px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-2 block">Winnings (£)</label>
                <div className="relative group">
                  <span className="absolute left-5 top-1/2 -translate-y-1/2 text-m3-outline/40 font-bold z-10 transition-colors group-focus-within:text-m3-primary text-xl">£</span>
                  <input 
                    type="number" 
                    step="0.01" 
                    min="0"
                    required 
                    value={adHocAmount}
                    onChange={e => setAdHocAmount(e.target.value)}
                    className="w-full bg-white dark:bg-m3-surface rounded-2xl border-2 border-slate-100 dark:border-slate-700 !pl-10 pr-6 py-4 font-black text-2xl text-m3-on-surface focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 transition-all outline-hidden shadow-2xs" 
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-2 block">Draw Date</label>
                <input 
                  type="date" 
                  required 
                  value={adHocDate}
                  onChange={e => setAdHocDate(e.target.value)}
                  className="w-full bg-white dark:bg-m3-surface rounded-2xl border-2 border-slate-100 dark:border-slate-700 px-5 py-3.5 font-bold text-m3-on-surface focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 transition-all outline-hidden shadow-2xs" 
                />
              </div>
              <Button 
                type="submit" 
                disabled={isSubmittingAdHoc || !adHocAmount.trim()}
                className="w-full h-14 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl shadow-md hover:shadow-lg active:scale-98 transition-all text-base font-black tracking-tight mt-2 flex items-center justify-center gap-2"
              >
                {isSubmittingAdHoc ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent animate-spin rounded-full" />
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Record Ad-Hoc Draw</span>
                  </>
                )}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    );
  }

  function PaymentsView() {
    const [selectedMember, setSelectedMember] = useState('');
    const [amount, setAmount] = useState('10.00');

    if (!activePeriod) return <DashboardView />;

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      await recordPayment(selectedMember, activePeriod.id, parseFloat(amount));
      setSelectedMember('');
    };

    const periodPayments = payments.filter(p => p.periodId === activePeriod.id);
    const { deletePayment, markMemberPaidForPeriod } = useSyndicate();
    
    // Calculate total due based on payment model
    const expectedCount = useMemo(() => {
      if (activePeriod.paymentModel === PaymentModel.UPFRONT) {
        // Up-front model: Every member owes for the entire period defined
        return getExpectedDraws(activePeriod, true).length;
      }
      // Pay-as-you-go: Owe for draws that should have occurred up to today
      return getExpectedDraws(activePeriod).length;
    }, [activePeriod, getExpectedDraws]);

    const totalDuePerMember = expectedCount * activePeriod.costPerDraw;

    // Pre-calculate balances and sort members
    const sortedMemberIds = useMemo(() => {
      const memberBalances = activePeriod.memberIds.map(mid => {
        const totalPaid = periodPayments
          .filter(p => p.memberId === mid)
          .reduce((sum, p) => sum + p.amount, 0);
        return { mid, balance: totalPaid - totalDuePerMember };
      });

      return memberBalances
        .sort((a, b) => {
          // Sort by balance (lowest/most negative first)
          if (a.balance !== b.balance) return a.balance - b.balance;
          // Then by name
          const nameA = members.find(m => m.id === a.mid)?.name || '';
          const nameB = members.find(m => m.id === b.mid)?.name || '';
          return nameA.localeCompare(nameB);
        })
        .map(item => item.mid);
    }, [activePeriod.memberIds, periodPayments, totalDuePerMember, members]);

    const [isProcessingShortcut, setIsProcessingShortcut] = useState<string | null>(null);
    const [expandedHistory, setExpandedHistory] = useState<string | null>(null);

    const handleMarkPaid = async (mid: string) => {
      setIsProcessingShortcut(mid);
      try {
        await markMemberPaidForPeriod(mid, activePeriod);
      } finally {
        setIsProcessingShortcut(null);
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-10">
        <Card className="lg:col-span-2 rounded-[32px] overflow-hidden border-m3-outline-variant/30">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-6 px-2">
            <div>
              <h3 className="font-black text-2xl text-m3-on-surface tracking-tight mb-1">Fee Tracking</h3>
              <p className="text-m3-on-surface-variant text-xs font-bold uppercase tracking-widest leading-none">Period: {activePeriod.name}</p>
            </div>
            <div className="flex flex-col items-end gap-3 w-full md:w-auto">
              <Button 
                variant="outline" 
                size="sm" 
                className="bg-white border-m3-outline-variant/30 text-[10px] uppercase font-black tracking-[0.2em] px-4 py-2.5 h-auto rounded-xl shadow-xs"
                onClick={() => setShowManageParticipants(true)}
              >
                Sync Members
              </Button>
              <div className="text-right p-3 bg-m3-surface-variant/30 rounded-2xl border border-m3-outline-variant/10 w-full md:w-auto">
                <div className="flex flex-col items-end">
                  <p className="text-[10px] font-black text-m3-on-surface-variant/50 uppercase tracking-[0.15em] mb-1">
                    {activePeriod.paymentModel === PaymentModel.UPFRONT ? "Total Period Cost" : "Debt to Date"}
                  </p>
                  <p className="text-sm font-black text-m3-on-surface leading-none">
                    {expectedCount} draws × {formatCurrency(activePeriod.costPerDraw)} = <span className="text-m3-primary">{formatCurrency(totalDuePerMember)} Due</span>
                  </p>
                  <div className="mt-2 text-[8px] font-black uppercase tracking-widest text-m3-on-surface-variant/40 bg-white/50 px-2 py-0.5 rounded-full border border-m3-outline-variant/10">
                    Model: {activePeriod.paymentModel === PaymentModel.UPFRONT ? "Up-Front" : "Per Draw"}
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="divide-y divide-m3-outline-variant/10">
            {activePeriod.memberIds.length === 0 && (
              <div className="py-24 text-center">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-[28px] bg-m3-surface-variant/40 text-m3-on-surface-variant/30 mb-6 font-black text-3xl">
                  <UserPlus className="w-10 h-10" />
                </div>
                <h4 className="text-m3-on-surface font-black text-xl mb-2">No Participants</h4>
                <p className="text-m3-on-surface-variant text-sm mb-8 max-w-xs mx-auto font-medium">To track payments, you need to add members to this tracking period.</p>
                <Button 
                  variant="outline" 
                   className="bg-white h-12 px-8 rounded-2xl font-bold shadow-sm"
                  onClick={async () => {
                    const activeIds = members.filter(m => m.active).map(m => m.id);
                    if (activeIds.length > 0) {
                      await updatePeriod(activePeriod.id, { memberIds: activeIds });
                    } else {
                      setActiveTab('members');
                    }
                  }}
                >
                  Sync Active Members
                </Button>
              </div>
            )}
            {sortedMemberIds.map(mid => {
              const m = members.find(mem => mem.id === mid);
              const memberPayments = periodPayments
                .filter(p => p.memberId === mid)
                .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());
              
              const totalPaid = memberPayments.reduce((sum, p) => sum + p.amount, 0);
              const balance = totalPaid - totalDuePerMember;
              const isExpanded = expandedHistory === mid;
              
              return (
                <div key={mid} className={cn(
                  "p-5 rounded-3xl border transition-all duration-300 my-2",
                  balance >= 0 ? "bg-emerald-50/20 border-emerald-100" : "bg-white border-m3-outline-variant/10 shadow-xs hover:border-m3-primary/30"
                )}>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-5">
                      <div className={cn(
                        "w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm transition-transform hover:scale-105", 
                        balance >= 0 ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-400"
                      )}>
                        {balance >= 0 ? <CheckCircle2 className="w-6 h-6" /> : <AlertCircle className="w-6 h-6" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-3">
                          <p className="font-black text-lg text-m3-on-surface tracking-tight leading-none">{m?.name || 'Unknown'}</p>
                          {memberPayments.length > 0 && (
                            <button 
                              onClick={() => setExpandedHistory(isExpanded ? null : mid)}
                              className="p-2 hover:bg-m3-surface-variant/30 rounded-xl text-m3-on-surface-variant/40 transition-all active:scale-90"
                              title="Show Payment History"
                            >
                              <History className={cn("w-4 h-4 transition-transform duration-300", isExpanded && "rotate-180")} />
                            </button>
                          )}
                        </div>
                        <p className="text-[10px] font-bold text-m3-on-surface-variant/50 uppercase tracking-widest mt-1">
                          {totalPaid > 0 ? `Total Contributed: ${formatCurrency(totalPaid)}` : "No contributions yet"}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      {balance >= 0 ? (
                        <div className="flex flex-col items-end gap-1">
                           <Badge variant="success" className="bg-emerald-500 text-white border-0 py-1.5 px-4 rounded-full shadow-sm">Paid Up</Badge>
                           {balance > 0 && <span className="text-[10px] font-black text-emerald-600 uppercase tracking-tighter">+{formatCurrency(balance)} Credit</span>}
                        </div>
                      ) : (
                        <div className="flex flex-col items-end">
                          <Badge variant="warning" className="bg-amber-50 text-amber-600 border border-amber-100 py-1.5 px-4 rounded-full font-bold">Owes {formatCurrency(Math.abs(balance))}</Badge>
                          <div className="flex items-center gap-2 mt-3">
                             <button 
                               onClick={() => {
                                 setSelectedMember(mid);
                                 setAmount(isNaN(balance) ? '0.00' : Math.abs(balance).toFixed(2));
                               }}
                               className="text-[10px] text-m3-primary font-black uppercase tracking-widest bg-m3-primary/10 px-3 py-1.5 rounded-lg hover:bg-m3-primary/20 transition-all"
                             >
                               Set £
                             </button>
                             <button 
                               disabled={isProcessingShortcut === mid}
                               onClick={() => handleMarkPaid(mid)}
                               className="text-[10px] bg-m3-primary text-white px-4 py-2 rounded-xl font-black uppercase tracking-widest hover:shadow-md transition-all active:scale-95 flex items-center gap-2"
                             >
                               {isProcessingShortcut === mid ? (
                                 <div className="w-3 h-3 border-2 border-white border-t-transparent animate-spin rounded-full" />
                               ) : (
                                 <CheckCircle2 className="w-3.5 h-3.5" />
                               )}
                               Quick Pay
                             </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <AnimatePresence>
                    {isExpanded && memberPayments.length > 0 && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-5 pt-5 border-t border-m3-outline-variant/10">
                          <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-3">Timeline</p>
                          <div className="space-y-2">
                            {memberPayments.map(p => (
                              <div key={p.id} className="flex items-center justify-between bg-m3-surface-variant/5 px-4 py-3 rounded-2xl border border-m3-outline-variant/5 hover:bg-m3-surface-variant/10 transition-colors">
                                <div className="flex items-center gap-4">
                                  <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]" />
                                  <span className="text-sm font-black text-m3-on-surface">{formatCurrency(p.amount)}</span>
                                  <span className="text-[10px] text-m3-on-surface-variant/60 font-bold uppercase tracking-tighter">{format(new Date(p.paidAt), 'MMM d, HH:mm')}</span>
                                </div>
                                <button 
                                  onClick={() => {
                                    if(confirm(`Undo payment of ${formatCurrency(p.amount)}?`)) {
                                      deletePayment(p.id);
                                    }
                                  }}
                                  className="p-2 text-m3-on-surface-variant/20 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                                  title="Undo Payment"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="h-fit rounded-[32px] p-8 border-m3-outline-variant/20 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 p-6 opacity-5 pointer-events-none">
             <Wallet className="w-24 h-24" />
          </div>
          <div className="flex items-center justify-between mb-10 relative z-10">
            <h3 className="font-black text-2xl text-m3-on-surface tracking-tight">Post Payment</h3>
            <Badge variant="info" className="bg-m3-primary/10 text-m3-primary border-0 font-black">ENTRY</Badge>
          </div>
          <form onSubmit={handleSubmit} className="space-y-8 relative z-10">
            <div>
              <label className="text-[11px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-2 block">Participant</label>
              <select 
                required 
                value={selectedMember}
                onChange={e => setSelectedMember(e.target.value)}
                className="w-full bg-m3-surface-variant/30 rounded-2xl border-2 border-transparent px-5 py-4 focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 transition-all font-bold text-m3-on-surface appearance-none outline-hidden"
              >
                <option value="">Select member...</option>
                {activePeriod.memberIds
                  .map(mid => {
                    const m = members.find(mem => mem.id === mid);
                    return <option key={mid} value={mid}>{m?.name}</option>;
                  })}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-black text-m3-on-surface-variant/60 uppercase tracking-[0.2em] mb-2 block">Payment Amount (£)</label>
              <div className="relative group">
                <span className="absolute left-5 top-1/2 -translate-y-1/2 text-m3-outline/40 font-black z-10 group-focus-within:text-m3-primary transition-colors text-xl">£</span>
                <input 
                  type="number" step="0.01" required 
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-white rounded-3xl border-2 border-slate-100/50 !pl-10 pr-6 py-5 font-black text-2xl text-m3-on-surface focus:border-m3-primary focus:ring-4 focus:ring-m3-primary/10 transition-all outline-hidden"
                />
              </div>
            </div>
            <Button type="submit" className="w-full h-16 bg-m3-primary rounded-2xl shadow-lg hover:shadow-xl active:scale-95 transition-all text-lg font-black tracking-tight mt-4">
               Record Transaction
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  function HistoryView() {
    const [completingPeriod, setCompletingPeriod] = useState<Period | null>(null);
    const [payoutType, setPayoutType] = useState<PayoutType>(PayoutType.ROLLOVER);
    const [completingPayoutsConfirmed, setCompletingPayoutsConfirmed] = useState<Record<string, boolean>>({});
    const [activePayoutModalReport, setActivePayoutModalReport] = useState<{ report: PayoutReport; periodId: string } | null>(null);

    const handleClose = async () => {
      if (completingPeriod) {
        if (overdueDraws.length > 0) {
          const confirmed = window.confirm(`There are ${overdueDraws.length} overdue draws that haven't been recorded. Are you sure you want to close this period anyway? Any pending results will be ignored.`);
          if (!confirmed) return;
        }
        await closePeriod(completingPeriod.id, payoutType, completingPayoutsConfirmed);
        setCompletingPeriod(null);
        setCompletingPayoutsConfirmed({});
      }
    };

    const currentReport = completingPeriod ? calculateReport(completingPeriod) : null;

    const exportToCSV = (report: PayoutReport) => {
      const headers = ['Member Name', 'Total Winnings Share (£)', 'Contribution (£)', 'Draws Attended'];
      const rows = report.members.map(m => [
        `"${m.name}"`,
        m.amount.toFixed(2),
        m.contribution.toFixed(2),
        m.drawsAttended
      ]);
      
      const csvContent = [
        [`"Period: ${report.periodName}"`],
        [`"Settled At: ${new Date().toLocaleDateString()}"`],
        [],
        headers,
        ...rows,
        [],
        ['"Total Syndicate Winnings"', report.totalWinnings.toFixed(2)],
        ['"Total Syndicate Contributions"', report.totalContributions.toFixed(2)],
        ['"Syndicate Profit/Loss"', (report.totalWinnings - report.totalContributions).toFixed(2)]
      ].map(e => e.join(",")).join("\n");

      const fileName = `${report.periodName.replace(/\s+/g, '_')}_Report.csv`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });

      if (Capacitor.isNativePlatform() && typeof navigator.share === 'function') {
        const csvFile = new File([blob], fileName, { type: 'text/csv' });
        if (!navigator.canShare || navigator.canShare({ files: [csvFile] })) {
          navigator.share({
            title: `${report.periodName} Payout Report`,
            files: [csvFile],
          }).catch(() => {
            // User cancelled or share sheet unavailable; ignore silently
          });
          return;
        }
      }

      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      link.setAttribute("href", url);
      link.setAttribute("download", fileName);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const closedPeriods = periods.filter(p => p.status === PeriodStatus.CLOSED);
    const overallMetrics = useMemo(() => {
      let totalWinnings = 0;
      let totalContributions = 0;
      let totalDraws = 0;
      
      closedPeriods.forEach(p => {
        const report = reports.find(r => r.periodId === p.id) || calculateReport(p);
        totalWinnings += report.totalWinnings || 0;
        totalContributions += report.totalContributions || 0;
        totalDraws += report.drawCount || 0;
      });

      return { totalWinnings, totalContributions, totalDraws };
    }, [closedPeriods, reports, calculateReport]);

    return (
      <div className="space-y-12 pb-20">
        {/* Syndicate Performance Overview */}
        {closedPeriods.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
             <Card className="p-8 border-0 bg-m3-surface-variant/10 rounded-[40px] flex flex-col justify-between">
                <div>
                   <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-2">Lifetime Winnings</p>
                   <h3 className="text-4xl font-black text-m3-primary tracking-tighter">{formatCurrency(overallMetrics.totalWinnings)}</h3>
                </div>
                <div className="mt-8 pt-4 border-t border-m3-outline-variant/20">
                   <p className="text-[10px] font-bold text-m3-on-surface-variant/60 uppercase">Across {closedPeriods.length} historical periods</p>
                </div>
             </Card>
             <Card className="p-8 border-0 bg-m3-surface-variant/10 rounded-[40px] flex flex-col justify-between">
                <div>
                   <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-2">Syndicate ROI</p>
                   {overallMetrics.totalContributions > 0 ? (
                     <div className="flex items-end gap-2">
                        <h3 className={cn(
                          "text-4xl font-black tracking-tighter",
                          overallMetrics.totalWinnings >= overallMetrics.totalContributions ? "text-emerald-600" : "text-amber-600"
                        )}>
                          {((overallMetrics.totalWinnings / overallMetrics.totalContributions) * 100).toFixed(1)}%
                        </h3>
                        <p className="text-xs font-bold mb-1.5 opacity-60">return</p>
                     </div>
                   ) : (
                     <h3 className="text-4xl font-black text-m3-outline-variant tracking-tighter">N/A</h3>
                   )}
                </div>
                <div className="mt-8 pt-4 border-t border-m3-outline-variant/20">
                   <p className="text-[10px] font-bold text-m3-on-surface-variant/60 uppercase">Net Result: {formatCurrency(overallMetrics.totalWinnings - overallMetrics.totalContributions)}</p>
                </div>
             </Card>
             <Card className="p-8 border-0 bg-m3-surface-variant/10 rounded-[40px] flex flex-col justify-between">
                <div>
                   <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-2">Total Syndicate Spend</p>
                   <h3 className="text-4xl font-black text-m3-on-surface tracking-tighter">{formatCurrency(overallMetrics.totalContributions)}</h3>
                </div>
                <div className="mt-8 pt-4 border-t border-m3-outline-variant/20">
                   <p className="text-[10px] font-bold text-m3-on-surface-variant/60 uppercase">Total draws tracked: {overallMetrics.totalDraws}</p>
                </div>
             </Card>
          </div>
        )}
        {/* Active Period to Close */}
        {activePeriod && (
          <Card className="rounded-[40px] border-m3-primary/30 border-2 bg-m3-primary/[0.03] p-8 overflow-hidden relative group">
            <div className="absolute top-0 right-0 -m-8 opacity-5 group-hover:opacity-10 transition-opacity">
               <TrendingUp className="w-48 h-48" />
            </div>
            
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-6 relative z-10">
              <div>
                <Badge variant="info" className="mb-4 bg-m3-primary text-white border-0 px-4 py-1.5 rounded-full text-[10px] font-black tracking-widest shadow-sm">ACTIVE QUARTER</Badge>
                <h3 className="font-black text-3xl text-m3-on-surface tracking-tight mb-2">{activePeriod.name}</h3>
                <div className="flex items-center gap-3">
                   <Calendar className="w-4 h-4 text-m3-on-surface-variant/40" />
                   <p className="text-m3-on-surface-variant text-xs font-black uppercase tracking-widest opacity-60">
                    {format(parseISO(activePeriod.startDate), 'MMM d')} — {format(parseISO(activePeriod.endDate), 'MMM d, yyyy')}
                  </p>
                </div>
              </div>
              <Button 
                onClick={() => {
                  setCompletingPeriod(activePeriod);
                  setPayoutType(PayoutType.ROLLOVER);
                }}
                className="bg-m3-primary h-14 px-8 rounded-2xl font-black text-sm tracking-tight shadow-lg hover:shadow-xl active:scale-95 transition-all flex items-center gap-3"
              >
                End & Settle Quarter
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
            
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-6 pt-8 border-t border-m3-outline-variant/20 relative z-10">
              <div className="bg-white/40 p-5 rounded-[24px] border border-white/60 backdrop-blur-sm">
                <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-3">Total Pot</p>
                <p className="text-3xl font-black text-m3-primary tracking-tighter leading-none">{formatCurrency(draws.filter(d => d.periodId === activePeriod.id).reduce((s,d) => s + d.amount, 0))}</p>
              </div>
              <div className="bg-white/40 p-5 rounded-[24px] border border-white/60 backdrop-blur-sm">
                <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-3">Participants</p>
                <div className="flex items-center gap-3">
                  <p className="text-3xl font-black text-m3-on-surface tracking-tighter leading-none">{activePeriod.memberIds.length}</p>
                  <p className="text-[10px] font-bold text-m3-on-surface-variant opacity-40 uppercase tracking-tighter leading-none mt-1">Active</p>
                </div>
              </div>
              <div className="hidden lg:flex flex-col justify-center items-end text-right">
                <div className="flex items-center gap-2 mb-2">
                   <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                   <p className="text-[11px] font-black text-emerald-600 uppercase tracking-widest">Quarter Complete</p>
                </div>
                <p className="text-[10px] text-m3-on-surface-variant/40 font-bold uppercase tracking-tighter max-w-[140px]">Settlement ready based on final draw volume</p>
              </div>
            </div>
          </Card>
        )}

        <div className="flex items-center justify-between mb-2">
           <h3 className="font-black text-2xl text-m3-on-surface tracking-tight">Period Archives</h3>
           <div className="w-20 h-1 bg-m3-outline-variant/30 rounded-full" />
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {periods.filter(p => p.status === PeriodStatus.CLOSED).map(p => {
            const savedReport = reports.find(r => r.periodId === p.id);
            const report = savedReport || calculateReport(p);
            return (
              <Card key={p.id} className="relative overflow-hidden border-m3-outline-variant/30 rounded-[24px] sm:rounded-[32px] p-4 sm:p-6 hover:shadow-md transition-shadow group">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h4 className="font-black text-xl text-m3-on-surface tracking-tight mb-1">{p.name}</h4>
                    <div className="flex items-center gap-3 flex-wrap">
                      <p className="text-[10px] text-m3-on-surface-variant/50 font-black uppercase tracking-wider">Settled on {p.closedAt ? format(parseISO(p.closedAt), 'MMM d, yyyy') : 'N/A'}</p>
                      <Badge variant="outline" className="text-[8px] font-black uppercase tracking-tighter px-2 py-0.5 border-m3-outline-variant/30 text-m3-on-surface-variant/50 rounded-lg">
                        {p.paymentModel === PaymentModel.UPFRONT ? 'Up-Front' : 'Per Draw'}
                      </Badge>
                    </div>
                  </div>
                  <DeleteConfirmButton 
                    label="" 
                    deletingLabel=""
                    confirmMessage="Clear?"
                    isDeleting={isDeleting}
                    onDelete={async () => {
                      await deletePeriod(p.id);
                    }}
                    className="p-3 rounded-2xl hover:bg-red-50 text-m3-outline-variant/40 hover:text-red-500 transition-all lg:opacity-0 group-hover:opacity-100"
                  />
                </div>

                <div className="flex items-center justify-between bg-m3-surface-variant/20 p-4 rounded-2xl mb-4 border border-m3-outline-variant/10">
                   <div>
                      <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-widest mb-1">Final Pot (at closure)</p>
                      <p className="text-2xl font-black text-m3-primary tracking-tighter leading-none">{formatCurrency(report.totalWinnings)}</p>
                   </div>
                   <Badge variant="success" className={cn(
                     "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest",
                     p.payoutType === PayoutType.ROLLOVER ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                   )}>
                     {p.payoutType === PayoutType.ROLLOVER ? "Rolled Over" : "Cashed Out"}
                   </Badge>
                </div>

                <details className="group/details">
                  <summary className="text-[11px] font-black text-m3-primary/60 cursor-pointer hover:text-m3-primary uppercase tracking-[0.2em] list-none flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2">
                    <span className="flex items-center gap-2">
                      <ChevronRight className="w-4 h-4 group-open/details:rotate-90 transition-transform" />
                      View Participants Breakdown
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {p.payoutType === PayoutType.CASH && (
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="h-8 px-2.5 text-[10px] gap-1.5 rounded-xl border-emerald-200 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 font-black"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setActivePayoutModalReport({ report, periodId: p.id });
                          }}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          Payouts ({report.members.filter(m => (p.payoutsConfirmed || report.payoutsConfirmed || {})[m.id]).length}/{report.members.length})
                        </Button>
                      )}
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-8 px-3 text-[10px] gap-2 rounded-xl border border-m3-outline-variant/30 hover:bg-m3-primary/10"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          exportToCSV(report);
                        }}
                      >
                        <Download className="w-3 h-3" />
                        CSV Export
                      </Button>
                      {savedReport && <Badge variant="info" className="text-[8px] px-2 py-0 border-0 bg-m3-primary/10 text-m3-primary">Saved Data</Badge>}
                    </div>
                  </summary>
                  <div className="mt-4 space-y-4">
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                       <div className="grid grid-cols-4 gap-2 mb-2 px-3 py-1 text-[8px] font-black uppercase text-m3-on-surface-variant/40 border-b border-m3-outline-variant/10">
                          <div className="col-span-2">Member</div>
                          <div className="text-right">Contrib</div>
                          <div className="text-right">Share</div>
                       </div>
                       {report.members.map(m => (
                         <div key={m.id} className="flex justify-between items-center bg-white dark:bg-slate-900 p-3 rounded-xl border border-m3-outline-variant/10 gap-3">
                           <div className="flex items-center gap-2.5 min-w-0">
                             <div className="w-8 h-8 rounded-xl bg-m3-surface-variant/30 flex items-center justify-center text-xs font-black text-m3-on-surface-variant/60 uppercase shrink-0">{m.name[0]}</div>
                             <div className="min-w-0">
                                <p className="text-xs font-black text-m3-on-surface/80 truncate">{m.name}</p>
                                <p className="text-[8px] font-bold text-m3-on-surface-variant/40 uppercase tracking-tighter">{m.drawsAttended} draws</p>
                             </div>
                           </div>
                           <div className="text-right shrink-0">
                              <p className="font-black text-sm text-m3-on-surface tracking-tighter">{formatCurrency(m.amount)}</p>
                              <p className="text-[9px] font-bold text-emerald-600/60 dark:text-emerald-400 tracking-tighter">Spent {formatCurrency(m.contribution)}</p>
                           </div>
                         </div>
                       ))}
                    </div>

                    {p.payoutType === PayoutType.CASH && (
                      <div className="pt-3 border-t border-slate-200/60 dark:border-slate-800">
                        <PayoutConfirmationChecklist
                          report={report}
                          payoutsConfirmed={p.payoutsConfirmed || report.payoutsConfirmed || {}}
                          onToggle={(mid, isConfirmed) => {
                            togglePayoutConfirmed(p.id, mid, isConfirmed);
                          }}
                          onSetAll={(isConfirmed) => {
                            setAllPayoutsConfirmed(p.id, report.members.map(m => m.id), isConfirmed);
                          }}
                        />
                      </div>
                    )}
                  </div>
                </details>
              </Card>
            );
          })}
          {periods.filter(p => p.status === PeriodStatus.CLOSED).length === 0 && (
            <div className="col-span-full py-20 text-center bg-m3-surface-variant/10 rounded-[40px] border-2 border-dashed border-m3-outline-variant/20">
               <History className="w-12 h-12 text-m3-outline-variant/30 mx-auto mb-4" />
               <p className="text-m3-on-surface-variant/40 font-black uppercase tracking-widest text-xs">Archives currently empty</p>
            </div>
          )}
        </div>

        {/* Danger Zone */}
        <div className="pt-20">
          <div className="flex items-center gap-4 mb-8">
            <h3 className="font-black text-2xl text-red-600 tracking-tight">Danger Zone</h3>
            <div className="flex-1 h-px bg-red-100" />
          </div>
          
          <Card className="border-red-200 bg-red-50/30 rounded-[40px] p-8 md:p-12 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none rotate-12">
               <AlertCircle className="w-48 h-48 text-red-600" />
            </div>
            
            <div className="max-w-2xl relative z-10">
              <div className="flex items-center gap-3 mb-6">
                 <div className="p-3 bg-red-100 rounded-2xl text-red-600 shadow-sm">
                    <Trash2 className="w-6 h-6" />
                 </div>
                 <h4 className="font-black text-xl text-red-900 tracking-tight uppercase">Full System Reset</h4>
              </div>
              
              <p className="text-red-700/80 font-medium leading-relaxed mb-10 text-sm md:text-base">
                Wiping the system will permanently delete <span className="font-black text-red-900 underline decoration-red-200">all</span> data including periods, 
                members, draws, and payment histories. This action is irreversible and should only be used if 
                you want to restart the entire syndicate tracking from scratch.
              </p>
              
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <DeleteConfirmButton 
                  label="Wipe Everything & Start Fresh"
                  deletingLabel="Wiping Database..."
                  confirmMessage="ARE YOU 100% SURE? This will delete all history, members, and active progress. This cannot be undone."
                  isDeleting={isDeleting}
                  onDelete={async () => {
                    await wipeAllData();
                    setActiveTab('dashboard');
                  }}
                  className="w-full sm:w-auto h-16 px-10 bg-red-600 hover:bg-red-700 text-white font-black text-sm uppercase tracking-widest rounded-2xl shadow-xl hover:shadow-red-200/50 transition-all active:scale-95"
                />
                <p className="text-[10px] text-red-400 font-bold uppercase tracking-[0.2em] italic">Admin Authorization Required</p>
              </div>
            </div>
          </Card>
        </div>

        {/* Completion Modal */}
        <AnimatePresence>
          {completingPeriod && currentReport && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
              <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-m3-on-surface/40 backdrop-blur-sm"
                onClick={() => setCompletingPeriod(null)}
              />
              <motion.div 
                initial={{ scale: 0.9, opacity: 0, y: 20 }} 
                animate={{ scale: 1, opacity: 1, y: 0 }} 
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                className="relative w-full max-w-2xl bg-m3-surface rounded-[24px] sm:rounded-[32px] p-4 sm:p-8 shadow-2xl border border-m3-outline-variant max-h-[90vh] overflow-auto"
              >
                <div className="flex justify-between items-start mb-8">
                  <div>
                    <h3 className="text-2xl font-black text-m3-on-surface tracking-tight leading-none mb-2">Quarterly Settlement</h3>
                    <p className="text-m3-on-surface-variant text-sm font-medium">Review and finalize <span className="font-bold text-m3-primary">{completingPeriod.name}</span></p>
                  </div>
                  <button onClick={() => setCompletingPeriod(null)} className="p-2 hover:bg-m3-surface-variant rounded-full group">
                    <X className="w-6 h-6 text-m3-outline group-hover:text-m3-on-surface" />
                  </button>
                </div>

                {overdueDraws.length > 0 && completingPeriod.id === activePeriod?.id && (
                  <div className="mb-8 p-5 bg-amber-50 border border-amber-200 rounded-[28px] flex items-start gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
                    <div className="p-2.5 bg-amber-100 rounded-2xl text-amber-600 shadow-sm">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-black text-amber-900 mb-1">Unrecorded Draws Pending</p>
                      <p className="text-xs text-amber-700/80 leading-relaxed font-medium">
                        There are <span className="font-black text-amber-800">{overdueDraws.length} scheduled draws</span> that haven't been recorded for this period. 
                        Closing now will finalize the pot <span className="underline decoration-amber-300 font-bold">without</span> these potential winnings.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                   <div className="p-6 bg-m3-surface-variant/20 rounded-[32px] border border-m3-outline-variant/10">
                      <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-2">Total Pool Pot</p>
                      <p className="text-4xl font-black text-m3-on-surface tracking-tighter mb-4">{formatCurrency(currentReport.totalWinnings)}</p>
                      
                      <div className="space-y-2 pt-4 border-t border-m3-outline-variant/10">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-m3-on-surface-variant opacity-60">Current Quarter Wins</span>
                          <span>{formatCurrency(draws.filter(d => d.periodId === completingPeriod.id).reduce((s,d) => s + d.amount, 0))}</span>
                        </div>
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-m3-on-surface-variant opacity-60">Existing Rollovers</span>
                          <span className="text-amber-600">{formatCurrency(currentReport.totalWinnings - draws.filter(d => d.periodId === completingPeriod.id).reduce((s,d) => s + d.amount, 0))}</span>
                        </div>
                      </div>
                   </div>

                   <div className="space-y-3">
                      <label className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-1 block">Settlement Strategy</label>
                      <button 
                         onClick={() => setPayoutType(PayoutType.ROLLOVER)}
                         className={cn(
                           "w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all text-left",
                           payoutType === PayoutType.ROLLOVER ? "bg-amber-50 border-amber-400 font-black" : "bg-white border-slate-100 text-slate-400"
                         )}
                      >
                        <div className={cn("p-2 rounded-xl", payoutType === PayoutType.ROLLOVER ? "bg-amber-200 text-amber-900" : "bg-slate-100 text-slate-400")}><TrendingUp className="w-5 h-5" /></div>
                        <div>
                          <p className="text-xs font-black text-m3-on-surface">Continue Pot (Rollover)</p>
                          <p className="text-[9px] opacity-60 font-bold uppercase tracking-tighter">Funds carry into next series</p>
                        </div>
                      </button>
                      <button 
                         onClick={() => setPayoutType(PayoutType.CASH)}
                         className={cn(
                           "w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all text-left",
                           payoutType === PayoutType.CASH ? "bg-emerald-50 border-emerald-400 font-black" : "bg-white border-slate-100 text-slate-400"
                         )}
                      >
                        <div className={cn("p-2 rounded-xl", payoutType === PayoutType.CASH ? "bg-emerald-200 text-emerald-900" : "bg-slate-100 text-slate-400")}><Wallet className="w-5 h-5" /></div>
                        <div>
                          <p className="text-xs font-black text-m3-on-surface">Liquidate Pot (Cash Out)</p>
                          <p className="text-[9px] opacity-60 font-bold uppercase tracking-tighter">Distribute all funds to members</p>
                        </div>
                      </button>
                   </div>
                </div>

                {payoutType === PayoutType.CASH ? (
                  <div className="mb-10">
                    <PayoutConfirmationChecklist
                      report={currentReport}
                      payoutsConfirmed={completingPayoutsConfirmed}
                      onToggle={(mid, isConfirmed) => {
                        setCompletingPayoutsConfirmed(prev => ({ ...prev, [mid]: isConfirmed }));
                      }}
                      onSetAll={(isConfirmed) => {
                        const updated: Record<string, boolean> = {};
                        currentReport.members.forEach(m => { updated[m.id] = isConfirmed; });
                        setCompletingPayoutsConfirmed(updated);
                      }}
                    />
                    <p className="mt-3 text-[10px] text-m3-on-surface-variant/40 font-bold leading-relaxed px-4">
                      * Confirm payments sent as you transfer each participant's share.
                    </p>
                  </div>
                ) : (
                  <div className="mb-10">
                     <p className="text-[10px] font-black text-m3-on-surface-variant/40 uppercase tracking-[0.2em] mb-4">Participant Shares Breakdown</p>
                     <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar bg-slate-50 p-4 rounded-[28px] border border-slate-100 shadow-inner">
                        {currentReport.members.map(m => (
                          <div key={m.id} className="flex justify-between items-center bg-white dark:bg-slate-900 p-3 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800 gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-xl bg-m3-primary/10 flex items-center justify-center text-[10px] font-black text-m3-primary uppercase shrink-0">{m.name.split(' ').map(n=>n[0]).join('')}</div>
                              <span className="text-xs font-bold text-m3-on-surface truncate">{m.name}</span>
                            </div>
                            <span className="font-extrabold text-sm text-m3-on-surface tracking-tighter shrink-0">{formatCurrency(m.amount)}</span>
                          </div>
                        ))}
                     </div>
                     <p className="mt-3 text-[10px] text-m3-on-surface-variant/40 font-bold leading-relaxed px-4">
                       * Winnings are shared only among members active during the period they occurred. 
                       Rollovers from previous periods are allocated based on original participation records.
                     </p>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-4 pt-8 border-t border-m3-outline-variant/10">
                  <Button variant="ghost" onClick={() => setCompletingPeriod(null)} className="sm:flex-1 h-12 sm:h-16 rounded-2xl font-bold order-2 sm:order-1">Cancel</Button>
                  <Button onClick={handleClose} className="sm:flex-1 h-14 sm:h-16 bg-m3-on-surface text-white rounded-2xl font-black text-lg sm:text-xl tracking-tight shadow-xl hover:shadow-2xl active:scale-[0.98] transition-all order-1 sm:order-2">
                    {payoutType === PayoutType.ROLLOVER ? 'Commit Rollover' : 'Finalize Cash Payout'}
                  </Button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Standalone Payout Confirmation Modal */}
        <AnimatePresence>
          {activePayoutModalReport && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-m3-on-surface/40 backdrop-blur-sm"
                onClick={() => setActivePayoutModalReport(null)}
              />
              <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                className="relative w-full max-w-lg bg-m3-surface dark:bg-slate-900 rounded-[24px] sm:rounded-[32px] p-4 sm:p-6 shadow-2xl border border-m3-outline-variant max-h-[90vh] overflow-auto"
              >
                <div className="flex justify-between items-center mb-6">
                  <div>
                    <h3 className="text-xl font-black text-m3-on-surface tracking-tight">
                      Split Pot Payout Checklist
                    </h3>
                    <p className="text-xs font-bold text-m3-on-surface-variant/60">
                      {activePayoutModalReport.report.periodName} • Total Pot: {formatCurrency(activePayoutModalReport.report.totalWinnings)}
                    </p>
                  </div>
                  <button
                    onClick={() => setActivePayoutModalReport(null)}
                    className="p-2 hover:bg-m3-surface-variant rounded-full"
                  >
                    <X className="w-5 h-5 text-m3-outline" />
                  </button>
                </div>

                <PayoutConfirmationChecklist
                  report={activePayoutModalReport.report}
                  payoutsConfirmed={
                    reports.find(r => r.periodId === activePayoutModalReport.periodId)?.payoutsConfirmed ||
                    periods.find(p => p.id === activePayoutModalReport.periodId)?.payoutsConfirmed ||
                    activePayoutModalReport.report.payoutsConfirmed ||
                    {}
                  }
                  onToggle={(mid, isConfirmed) => {
                    togglePayoutConfirmed(activePayoutModalReport.periodId, mid, isConfirmed);
                  }}
                  onSetAll={(isConfirmed) => {
                    setAllPayoutsConfirmed(
                      activePayoutModalReport.periodId,
                      activePayoutModalReport.report.members.map(m => m.id),
                      isConfirmed
                    );
                  }}
                />

                <div className="mt-6 pt-4 border-t border-m3-outline-variant/10 text-right">
                  <Button
                    onClick={() => setActivePayoutModalReport(null)}
                    className="bg-m3-primary text-white font-bold px-6 h-11 rounded-xl"
                  >
                    Done
                  </Button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }
}
