export enum PayoutStatus {
  PENDING = 'pending',
  ROLLED_OVER = 'rolled_over',
  PAID = 'paid'
}

export enum PeriodStatus {
  OPEN = 'open',
  CLOSED = 'closed',
  DRAFT = 'draft'
}

export enum PayoutType {
  ROLLOVER = 'rollover',
  CASH = 'cash',
  NONE = 'none'
}

export enum PaymentModel {
  UPFRONT = 'up-front',
  PAY_AS_YOU_GO = 'pay-as-you-go'
}

export interface Member {
  id: string;
  name: string;
  joinedAt: string;
  active: boolean;
}

export interface Period {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: PeriodStatus;
  memberIds: string[];
  payoutStatus: PayoutStatus;
  payoutType: PayoutType;
  closedAt?: string;
  payoutsConfirmed?: Record<string, boolean>;
  frequency: 'weekly' | 'bi-weekly' | 'monthly';
  drawDays: number[]; // 0-6
  costPerDraw: number;
  paymentModel?: PaymentModel;
}

export interface Payment {
  id: string;
  memberId: string;
  periodId: string;
  amount: number;
  paidAt: string;
}

export interface Draw {
  id: string;
  periodId: string;
  amount: number;
  date: string;
}

export interface PayoutReport {
  periodId: string;
  periodName: string;
  totalWinnings: number;
  totalContributions: number;
  drawCount: number;
  payoutPerPerson: number;
  members: {
    id: string;
    name: string;
    amount: number;
    contribution: number;
    drawsAttended: number;
  }[];
  payoutType: PayoutType;
  payoutsConfirmed?: Record<string, boolean>;
}
