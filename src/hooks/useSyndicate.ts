import { useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  getDocs,
  addDoc, 
  updateDoc, 
  doc, 
  deleteDoc,
  query, 
  orderBy,
  writeBatch
} from 'firebase/firestore';
import { db, auth, onAuthStateChanged } from '../lib/firebase';
import { Member, Period, Payment, Draw, PeriodStatus, PayoutStatus, PayoutType, PayoutReport, PaymentModel } from '../types';
import { differenceInDays, parseISO, format, addDays, isBefore, startOfDay, getDay, isEqual } from 'date-fns';

export interface PayoutReportDoc extends PayoutReport {
  id: string;
  closedAt: string;
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function useSyndicate() {
  const [members, setMembers] = useState<Member[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [draws, setDraws] = useState<Draw[]>([]);
  const [reports, setReports] = useState<PayoutReportDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<any>(null);

  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.email === 'chrishluk@gmail.com';

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setIsAuthenticated(!!u);
      setUser(u);
      if (!u) {
        setMembers([]);
        setPeriods([]);
        setPayments([]);
        setDraws([]);
        setReports([]);
        setLoading(false);
      }
    });

    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;

    setLoading(true);

    const unsubMembers = onSnapshot(collection(db, 'members'), 
      (snapshot) => {
        setMembers(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Member)));
        setLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'members')
    );

    const unsubPeriods = onSnapshot(query(collection(db, 'periods'), orderBy('startDate', 'desc')), 
      (snapshot) => {
        setPeriods(snapshot.docs.map(d => {
          const data = d.data();
          return { 
            id: d.id, 
            memberIds: [], 
            drawDays: [3, 6], // Default to Wed/Sat if missing for old records
            frequency: 'weekly',
            costPerDraw: 2.00,
            paymentModel: PaymentModel.PAY_AS_YOU_GO,
            ...data 
          } as Period;
        }));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'periods')
    );

    const unsubPayments = onSnapshot(collection(db, 'payments'), 
      (snapshot) => {
        setPayments(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Payment)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'payments')
    );

    const unsubDraws = onSnapshot(collection(db, 'draws'), 
      (snapshot) => {
        setDraws(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Draw)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'draws')
    );

    const unsubReports = onSnapshot(query(collection(db, 'reports'), orderBy('closedAt', 'desc')), 
      (snapshot) => {
        setReports(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as PayoutReportDoc)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'reports')
    );

    return () => {
      unsubMembers();
      unsubPeriods();
      unsubPayments();
      unsubDraws();
      unsubReports();
    };
  }, [isAuthenticated]);

  const activePeriod = periods.find(p => p.status === PeriodStatus.OPEN);

  const getPeriodCost = (period: Period) => {
    const start = startOfDay(parseISO(period.startDate));
    const periodEnd = startOfDay(parseISO(period.endDate));
    const today = startOfDay(new Date());
    
    // For PAY_AS_YOU_GO, we only count draws up to today.
    // For UPFRONT, we count the entire period.
    const end = (period.paymentModel === PaymentModel.PAY_AS_YOU_GO)
      ? (isBefore(today, periodEnd) ? today : periodEnd)
      : periodEnd;

    const allDraws: Date[] = [];
    let cur = start;
    while (isBefore(cur, end) || isEqual(cur, end)) {
      if (period.drawDays?.includes(getDay(cur))) {
        allDraws.push(new Date(cur));
      }
      cur = addDays(cur, 1);
    }
    
    let filtered = allDraws;
    if (period.frequency === 'bi-weekly') {
      filtered = allDraws.filter(d => Math.floor(differenceInDays(d, start) / 7) % 2 === 0);
    } else if (period.frequency === 'monthly') {
      const mSet = new Set();
      filtered = allDraws.filter(d => {
        const k = format(d, 'yyyy-MM');
        if (!mSet.has(k)) { mSet.add(k); return true; }
        return false;
      });
    }

    const cost = isNaN(period.costPerDraw) ? 2.0 : (period.costPerDraw || 2.0);
    return filtered.length * cost;
  };

  const debtors = activePeriod ? activePeriod.memberIds.map(mId => {
    const member = members.find(m => m.id === mId);
    if (!member) return null;
    
    const totalDue = getPeriodCost(activePeriod);
    const paid = payments
      .filter(p => p.memberId === mId && p.periodId === activePeriod.id)
      .reduce((sum, p) => sum + p.amount, 0);
    
    return {
      memberId: mId,
      name: member.name,
      totalDue,
      paid,
      balance: totalDue - paid
    };
  }).filter((d): d is NonNullable<typeof d> => d !== null && d.balance > 0.01)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })) : [];

  const addMember = async (name: string) => {
    try {
      await addDoc(collection(db, 'members'), {
        name,
        joinedAt: new Date().toISOString(),
        active: true
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'members');
    }
  };

  const updateMember = async (id: string, updates: Partial<Pick<Member, 'name' | 'active'>>) => {
    try {
      const memberDoc = doc(db, 'members', id);
      await updateDoc(memberDoc, updates);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `members/${id}`);
    }
  };

  const deleteMember = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'members', id));
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `members/${id}`);
    }
  };

  const removeMember = async (id: string) => {
    await updateMember(id, { active: false });
  };

  const startPeriod = async (
    name: string, 
    startDate: string, 
    endDate: string, 
    frequency: 'weekly' | 'bi-weekly' | 'monthly',
    drawDays: number[],
    costPerDraw: number,
    status: PeriodStatus = PeriodStatus.OPEN,
    paymentModel: PaymentModel = PaymentModel.PAY_AS_YOU_GO
  ) => {
    try {
      const activeMembers = members.filter(m => m.active).map(m => m.id);
      await addDoc(collection(db, 'periods'), {
        name,
        startDate,
        endDate,
        status,
        memberIds: activeMembers,
        payoutStatus: PayoutStatus.PENDING,
        payoutType: PayoutType.NONE,
        frequency,
        drawDays,
        costPerDraw,
        paymentModel
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'periods');
    }
  };

  const updatePeriod = async (id: string, updates: Partial<Period>) => {
    try {
      const periodDoc = doc(db, 'periods', id);
      await updateDoc(periodDoc, updates as any);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `periods/${id}`);
    }
  };

  const deletePeriod = async (id: string) => {
    if (!id) {
      console.warn('deletePeriod called without ID');
      return;
    }
    console.log('useSyndicate: deletePeriod starting for ID:', id);
    setIsDeleting(true);
    setError(null);
    try {
      const batch = writeBatch(db);
      
      const periodDraws = draws.filter(d => d.periodId === id);
      console.log(`useSyndicate: Found ${periodDraws.length} draws to delete`);
      periodDraws.forEach(draw => {
        batch.delete(doc(db, 'draws', draw.id));
      });

      const periodPayments = payments.filter(p => p.periodId === id);
      console.log(`useSyndicate: Found ${periodPayments.length} payments to delete`);
      periodPayments.forEach(payment => {
        batch.delete(doc(db, 'payments', payment.id));
      });

      console.log(`useSyndicate: Deleting period doc: periods/${id}`);
      batch.delete(doc(db, 'periods', id));
      
      await batch.commit();
      console.log('useSyndicate: Batch commit successful');
    } catch (e: any) {
      console.error('useSyndicate: Delete failed:', e);
      setError(e.message || 'Failed to delete period');
      handleFirestoreError(e, OperationType.DELETE, `periods/${id}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const recordDraw = async (periodId: string, amount: number, date: string) => {
    try {
      await addDoc(collection(db, 'draws'), {
        periodId,
        amount,
        date
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'draws');
    }
  };

  const updateDraw = async (id: string, updates: Partial<Draw>) => {
    try {
      const drawDoc = doc(db, 'draws', id);
      await updateDoc(drawDoc, updates as any);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `draws/${id}`);
    }
  };

  const deleteDraw = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'draws', id));
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `draws/${id}`);
    }
  };

  const recordPayment = async (memberId: string, periodId: string, amount: number, customDate?: string) => {
    try {
      await addDoc(collection(db, 'payments'), {
        memberId,
        periodId,
        amount,
        paidAt: customDate ? new Date(customDate).toISOString() : new Date().toISOString()
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'payments');
    }
  };

  const deletePayment = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'payments', id));
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `payments/${id}`);
    }
  };

  const closePeriod = async (periodId: string, payoutType: PayoutType, payoutsConfirmed?: Record<string, boolean>) => {
    try {
      const period = periods.find(p => p.id === periodId);
      if (!period) return;

      const report = calculateReport(period);
      const closedAt = new Date().toISOString();

      const batch = writeBatch(db);
      const periodDoc = doc(db, 'periods', periodId);
      
      batch.update(periodDoc, {
        status: PeriodStatus.CLOSED,
        payoutStatus: payoutType === PayoutType.ROLLOVER ? PayoutStatus.ROLLED_OVER : PayoutStatus.PAID,
        payoutType,
        closedAt,
        ...(payoutsConfirmed ? { payoutsConfirmed } : {})
      });

      // Save report snapshot
      const reportRef = doc(collection(db, 'reports'));
      batch.set(reportRef, {
        ...report,
        closedAt,
        payoutType,
        ...(payoutsConfirmed ? { payoutsConfirmed } : {})
      });

      // Auto-create next period in draft
      const lastEndDate = parseISO(period.endDate);
      const nextStart = addDays(lastEndDate, 1);
      const durationDays = differenceInDays(lastEndDate, parseISO(period.startDate));
      const nextEnd = addDays(nextStart, durationDays);

      // If we are paying out cash, all previous rolled over periods should also be considered paid
      if (payoutType === PayoutType.CASH) {
        const rolledOverPeriods = periods.filter(p => p.payoutStatus === PayoutStatus.ROLLED_OVER);
        for (const rp of rolledOverPeriods) {
            batch.update(doc(db, 'periods', rp.id), { payoutStatus: PayoutStatus.PAID });
        }
      }

      await batch.commit();

      const nextName = format(nextStart, 'MMMM yyyy');

      await startPeriod(
        nextName,
        format(nextStart, 'yyyy-MM-dd'),
        format(nextEnd, 'yyyy-MM-dd'),
        period.frequency || 'weekly',
        period.drawDays || [3, 6],
        period.costPerDraw || 2.00,
        PeriodStatus.DRAFT,
        period.paymentModel || PaymentModel.PAY_AS_YOU_GO
      );

    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `periods/${periodId}`);
    }
  };

  const getExpectedDraws = (period: Period, ignoreToday: boolean = false) => {
    if (!period.startDate || !period.endDate) return [];
    const startObj = parseISO(period.startDate);
    const endObj = parseISO(period.endDate);
    
    if (isNaN(startObj.getTime()) || isNaN(endObj.getTime())) return [];

    const start = startOfDay(startObj);
    const end = startOfDay(endObj);
    const today = startOfDay(new Date());
    const limitDate = ignoreToday ? end : (isBefore(today, end) ? today : end);
    
    const expected: Date[] = [];
    let current = start;

    while (isBefore(current, limitDate) || isEqual(current, limitDate)) {
      if (period.drawDays?.includes(getDay(current))) {
        expected.push(new Date(current));
      }
      current = addDays(current, 1);
      if (expected.length > 500) break; // Safety break for infinite loops with bad dates
    }
    
    if (period.frequency === 'bi-weekly') {
      return expected.filter(d => {
        const diff = differenceInDays(d, start);
        if (isNaN(diff)) return false;
        const weeksDiff = Math.floor(diff / 7);
        return weeksDiff % 2 === 0;
      });
    }
    
    if (period.frequency === 'monthly') {
       const months: string[] = [];
       return expected.filter(d => {
         const monthKey = format(d, 'yyyy-MM');
         if (!months.includes(monthKey)) {
           months.push(monthKey);
           return true;
         }
         return false;
       });
    }

    return expected;
  };

  const markMemberPaidForPeriod = async (memberId: string, period: Period) => {
    // getExpectedDraws uses today limit?
    // Actually for "paid for period" we want ALL draws in the period, not just up to today.
    
    const start = startOfDay(parseISO(period.startDate));
    const end = startOfDay(parseISO(period.endDate));
    const allDraws: Date[] = [];
    let cur = start;
    while (isBefore(cur, end) || isEqual(cur, end)) {
      if (period.drawDays?.includes(getDay(cur))) {
        allDraws.push(new Date(cur));
      }
      cur = addDays(cur, 1);
    }
    
    let filtered = allDraws;
    if (period.frequency === 'bi-weekly') {
      filtered = allDraws.filter(d => Math.floor(differenceInDays(d, start) / 7) % 2 === 0);
    } else if (period.frequency === 'monthly') {
      const mSet = new Set();
      filtered = allDraws.filter(d => {
        const k = format(d, 'yyyy-MM');
        if (!mSet.has(k)) { mSet.add(k); return true; }
        return false;
      });
    }

    const cost = isNaN(period.costPerDraw) ? 2.0 : (period.costPerDraw || 2.0);
    const totalAmount = filtered.length * cost;
    const existingTotal = payments
      .filter(p => p.memberId === memberId && p.periodId === period.id)
      .reduce((sum, p) => sum + p.amount, 0);
    
    const remaining = totalAmount - existingTotal;
    if (remaining > 0) {
      await recordPayment(memberId, period.id, remaining);
    }
  };

  const calculateReport = (period: Period): PayoutReport => {
    // 1. Current Period Data
    const periodDraws = draws.filter(d => d.periodId === period.id);
    const periodWinnings = periodDraws.reduce((sum, d) => sum + d.amount, 0);
    const currentMemberIds = period.memberIds || [];
    const currentShare = currentMemberIds.length > 0 ? periodWinnings / currentMemberIds.length : 0;
    const expectedDraws = getExpectedDraws(period);
    const drawCount = periodDraws.length;

    // 2. Rollover Data
    const pendingRollovers = periods
      .filter(p => p.status === PeriodStatus.CLOSED && p.payoutStatus === PayoutStatus.ROLLED_OVER && p.id !== period.id);

    const shares: Record<string, number> = {};
    const contributions: Record<string, number> = {};
    const drawsAttended: Record<string, number> = {};
    
    // Initialize current participants
    currentMemberIds.forEach(id => {
      shares[id] = currentShare;
      contributions[id] = (period.costPerDraw || 0) * expectedDraws.length;
      drawsAttended[id] = expectedDraws.length;
    });

    let totalWinnings = periodWinnings;
    let totalContributions = (period.costPerDraw || 0) * expectedDraws.length * currentMemberIds.length;

    pendingRollovers.forEach(rp => {
      const rpDraws = draws.filter(d => d.periodId === rp.id);
      const rpWinnings = rpDraws.reduce((s, d) => s + d.amount, 0);
      totalWinnings += rpWinnings;
      
      const rpMemberIds = rp.memberIds || [];
      const rpExpectedDraws = getExpectedDraws(rp);
      totalContributions += (rp.costPerDraw || 0) * rpExpectedDraws.length * rpMemberIds.length;

      if (rpMemberIds.length > 0) {
        const rpShare = rpWinnings / rpMemberIds.length;
        rpMemberIds.forEach(id => {
          shares[id] = (shares[id] || 0) + rpShare;
          contributions[id] = (contributions[id] || 0) + (rp.costPerDraw || 0) * rpExpectedDraws.length;
          drawsAttended[id] = (drawsAttended[id] || 0) + rpExpectedDraws.length;
        });
      }
    });

    // 3. Compile Report
    const memberNameMap = members.reduce((acc, m) => {
      acc[m.id] = m.name;
      return acc;
    }, {} as Record<string, string>);

    const reportMembers = Object.entries(shares)
      .map(([id, amount]) => ({
        id,
        name: memberNameMap[id] || 'Unknown Member',
        amount,
        contribution: contributions[id] || 0,
        drawsAttended: drawsAttended[id] || 0
      }))
      .filter(m => m.amount > 0 || m.contribution > 0)
      .sort((a, b) => b.amount - a.amount);

    return {
      periodId: period.id,
      periodName: period.name,
      totalWinnings,
      totalContributions,
      drawCount,
      payoutPerPerson: currentMemberIds.length > 0 ? totalWinnings / currentMemberIds.length : 0, 
      members: reportMembers,
      payoutType: period.payoutType,
      payoutsConfirmed: period.payoutsConfirmed || (reports.find(r => r.periodId === period.id)?.payoutsConfirmed || {})
    };
  };

  const togglePayoutConfirmed = async (periodIdOrReportId: string, memberId: string, isConfirmed: boolean) => {
    try {
      const report = reports.find(r => r.id === periodIdOrReportId || r.periodId === periodIdOrReportId);
      const period = periods.find(p => p.id === periodIdOrReportId || (report && p.id === report.periodId));

      const batch = writeBatch(db);

      if (report) {
        const updatedConfirmed = {
          ...(report.payoutsConfirmed || {}),
          [memberId]: isConfirmed
        };
        batch.update(doc(db, 'reports', report.id), { payoutsConfirmed: updatedConfirmed });
      }

      if (period) {
        const updatedConfirmed = {
          ...(period.payoutsConfirmed || {}),
          [memberId]: isConfirmed
        };
        batch.update(doc(db, 'periods', period.id), { payoutsConfirmed: updatedConfirmed });
      }

      await batch.commit();
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `reports/${periodIdOrReportId}`);
    }
  };

  const setAllPayoutsConfirmed = async (periodIdOrReportId: string, memberIds: string[], isConfirmed: boolean) => {
    try {
      const report = reports.find(r => r.id === periodIdOrReportId || r.periodId === periodIdOrReportId);
      const period = periods.find(p => p.id === periodIdOrReportId || (report && p.id === report.periodId));

      const updatedConfirmed: Record<string, boolean> = {};
      memberIds.forEach(id => { updatedConfirmed[id] = isConfirmed; });

      const batch = writeBatch(db);

      if (report) {
        batch.update(doc(db, 'reports', report.id), { payoutsConfirmed: updatedConfirmed });
      }

      if (period) {
        batch.update(doc(db, 'periods', period.id), { payoutsConfirmed: updatedConfirmed });
      }

      await batch.commit();
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `reports/${periodIdOrReportId}`);
    }
  };

  const wipeAllData = async () => {
    setIsDeleting(true);
    try {
      const batch = writeBatch(db);
      
      periods.forEach(p => batch.delete(doc(db, 'periods', p.id)));
      members.forEach(m => batch.delete(doc(db, 'members', m.id)));
      draws.forEach(d => batch.delete(doc(db, 'draws', d.id)));
      payments.forEach(p => batch.delete(doc(db, 'payments', p.id)));
      
      // Clear reports which are usually fewer but still important
      const reportsSnap = await getDocs(collection(db, 'reports'));
      reportsSnap.forEach(r => batch.delete(r.ref));

      await batch.commit();
      console.log('System Wipe: All data cleared');
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, 'entire-database');
    } finally {
      setIsDeleting(false);
    }
  };

  return {
    members,
    periods,
    payments,
    draws,
    reports,
    loading,
    isDeleting,
    error,
    isAdmin,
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
    deletePayment,
    markMemberPaidForPeriod,
    closePeriod,
    calculateReport,
    togglePayoutConfirmed,
    setAllPayoutsConfirmed,
    wipeAllData,
    getExpectedDraws: (period: Period, ignoreToday?: boolean) => getExpectedDraws(period, ignoreToday)
  };
}
