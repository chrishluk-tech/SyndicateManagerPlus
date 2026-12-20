import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const rawFirebaseConfig = fs.readFileSync(
  path.resolve(__dirname, 'firebase-applet-config.json'),
  'utf8',
);
const firebaseConfig = JSON.parse(rawFirebaseConfig) as FirebaseAppletConfig;

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${encodeURIComponent(DATABASE_ID)}/documents`;

const ALLOWED_COLLECTIONS = new Set([
  'members',
  'periods',
  'payments',
  'draws',
  'reports',
]);

const VALID_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_PERIOD_STATUSES = new Set(['open', 'closed', 'draft']);
const VALID_PAYOUT_STATUSES = new Set(['pending', 'rolled_over', 'paid']);
const VALID_PAYOUT_TYPES = new Set(['rollover', 'cash', 'none']);
const VALID_FREQUENCIES = new Set(['weekly', 'bi-weekly', 'monthly']);
const VALID_PAYMENT_MODELS = new Set(['up-front', 'pay-as-you-go']);

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

interface AuthenticatedRequest extends Request {
  idToken?: string;
}

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFirestoreValue) } };
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) return (val.arrayValue.values || []).map(fromFirestoreValue);
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

function toPlainDoc(doc: FirestoreDocument): Record<string, unknown> {
  const parts = doc.name.split('/');
  const id = parts[parts.length - 1];
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields || {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function toFirestoreFields(data: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return fields;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function assertCollection(col: string): string {
  if (!ALLOWED_COLLECTIONS.has(col)) {
    throw new HttpError(400, 'Invalid collection');
  }
  return col;
}

function assertDocId(id: string | undefined, label = 'id'): string {
  if (!id || !VALID_ID_RE.test(id)) {
    throw new HttpError(400, `Invalid ${label}`);
  }
  return id;
}

function parseFiniteNumber(value: unknown, field: string, { min = 0 } = {}): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) {
    throw new HttpError(400, `${field} must be a finite number >= ${min}`);
  }
  return value;
}

function parseNonEmptyString(value: unknown, field: string, maxLen = 100): string {
  if (typeof value !== 'string') {
    throw new HttpError(400, `${field} must be a string`);
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) {
    throw new HttpError(400, `${field} must be between 1 and ${maxLen} characters`);
  }
  return trimmed;
}

function parseIsoDateOrDateTime(value: unknown, field: string, dateOnly = false): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `${field} must be an ISO date string`);
  }
  const s = value.trim();
  if (dateOnly && !DATE_ONLY_RE.test(s)) {
    throw new HttpError(400, `${field} must use YYYY-MM-DD format`);
  }
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, `${field} is not a valid date`);
  }
  return dateOnly ? s : parsed.toISOString();
}

async function firestoreRequest(
  idToken: string,
  method: string,
  relativePath: string,
  body?: unknown,
): Promise<unknown> {
  const url = `${FIRESTORE_BASE}${relativePath}`;
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${idToken}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 204) return null;

  const text = await response.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { message: text };
    }
  }

  if (!response.ok) {
    const errObj = json as { error?: { message?: string; status?: string } } | null;
    const msg = errObj?.error?.message || `Firestore request failed (${response.status})`;
    if (response.status === 401 || response.status === 403) {
      throw new HttpError(response.status, msg);
    }
    if (response.status === 404) {
      throw new HttpError(404, msg);
    }
    throw new HttpError(response.status >= 400 && response.status < 600 ? response.status : 502, msg);
  }
  return json;
}

async function listCollection(idToken: string, collectionName: string): Promise<Record<string, unknown>[]> {
  const col = assertCollection(collectionName);
  const docs: Record<string, unknown>[] = [];
  let pageToken = '';

  for (let page = 0; page < 10; page++) {
    const qs = new URLSearchParams({ pageSize: '200' });
    if (pageToken) qs.set('pageToken', pageToken);
    const result = (await firestoreRequest(
      idToken,
      'GET',
      `/${col}?${qs.toString()}`,
    )) as { documents?: FirestoreDocument[]; nextPageToken?: string } | null;

    if (result?.documents) {
      docs.push(...result.documents.map(toPlainDoc));
    }
    if (!result?.nextPageToken) break;
    pageToken = result.nextPageToken;
  }

  return docs;
}

async function getDocument(idToken: string, collectionName: string, id: string): Promise<Record<string, unknown>> {
  const col = assertCollection(collectionName);
  const docId = assertDocId(id);
  const doc = (await firestoreRequest(
    idToken,
    'GET',
    `/${col}/${encodeURIComponent(docId)}`,
  )) as FirestoreDocument;
  return toPlainDoc(doc);
}

async function createDocument(
  idToken: string,
  collectionName: string,
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const col = assertCollection(collectionName);
  const doc = (await firestoreRequest(idToken, 'POST', `/${col}`, {
    fields: toFirestoreFields(data),
  })) as FirestoreDocument;
  return toPlainDoc(doc);
}

async function patchDocument(
  idToken: string,
  collectionName: string,
  id: string,
  updates: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const col = assertCollection(collectionName);
  const docId = assertDocId(id);
  const keys = Object.keys(updates).filter((k) => updates[k] !== undefined);
  if (keys.length === 0) {
    throw new HttpError(400, 'No valid fields provided for update');
  }
  const params = new URLSearchParams();
  for (const k of keys) {
    params.append('updateMask.fieldPaths', k);
  }
  const doc = (await firestoreRequest(
    idToken,
    'PATCH',
    `/${col}/${encodeURIComponent(docId)}?${params.toString()}`,
    { fields: toFirestoreFields(updates) },
  )) as FirestoreDocument;
  return toPlainDoc(doc);
}

async function deleteDocument(idToken: string, collectionName: string, id: string): Promise<void> {
  const col = assertCollection(collectionName);
  const docId = assertDocId(id);
  await firestoreRequest(idToken, 'DELETE', `/${col}/${encodeURIComponent(docId)}`);
}

// --- Syndicate calculation helpers ---

function startOfUtcDay(dateStr: string): Date {
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00.000Z` : dateStr);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function diffUtcDays(a: Date, b: Date): number {
  return Math.floor((a.getTime() - b.getTime()) / 86400000);
}

function getScheduledDraws(period: Record<string, unknown>, upToToday: boolean): Date[] {
  const startStr = typeof period.startDate === 'string' ? period.startDate : '';
  const endStr = typeof period.endDate === 'string' ? period.endDate : '';
  if (!startStr || !endStr) return [];

  const start = startOfUtcDay(startStr);
  const periodEnd = startOfUtcDay(endStr);
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const limit = upToToday && today < periodEnd ? today : periodEnd;

  const drawDays = Array.isArray(period.drawDays)
    ? (period.drawDays as number[]).filter((n) => typeof n === 'number')
    : [3, 6];

  const all: Date[] = [];
  let cur = start;
  while (cur <= limit && all.length < 500) {
    if (drawDays.includes(cur.getUTCDay())) {
      all.push(new Date(cur.getTime()));
    }
    cur = addUtcDays(cur, 1);
  }

  const frequency = typeof period.frequency === 'string' ? period.frequency : 'weekly';
  if (frequency === 'bi-weekly') {
    return all.filter((d) => Math.floor(diffUtcDays(d, start) / 7) % 2 === 0);
  }
  if (frequency === 'monthly') {
    const seen = new Set<string>();
    return all.filter((d) => {
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  return all;
}

function getPeriodCost(period: Record<string, unknown>): number {
  const paymentModel = typeof period.paymentModel === 'string' ? period.paymentModel : 'pay-as-you-go';
  const upToToday = paymentModel !== 'up-front';
  const scheduled = getScheduledDraws(period, upToToday);
  const cost = typeof period.costPerDraw === 'number' && Number.isFinite(period.costPerDraw)
    ? period.costPerDraw
    : 2.0;
  return Number((scheduled.length * cost).toFixed(2));
}

function computeDebtors(
  period: Record<string, unknown>,
  members: Record<string, unknown>[],
  payments: Record<string, unknown>[],
) {
  const periodId = String(period.id);
  const memberIds = Array.isArray(period.memberIds) ? (period.memberIds as string[]) : [];
  const totalDue = getPeriodCost(period);
  const memberMap = new Map(members.map((m) => [String(m.id), m]));

  return memberIds
    .map((mId) => {
      const member = memberMap.get(mId);
      if (!member) return null;
      const paid = payments
        .filter((p) => p.memberId === mId && p.periodId === periodId)
        .reduce((sum, p) => sum + (typeof p.amount === 'number' ? p.amount : 0), 0);
      const balance = Number((totalDue - paid).toFixed(2));
      return {
        memberId: mId,
        name: String(member.name || 'Unknown Member'),
        totalDue,
        paid: Number(paid.toFixed(2)),
        balance,
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null && d.balance > 0.01)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function computeReport(
  period: Record<string, unknown>,
  periods: Record<string, unknown>[],
  members: Record<string, unknown>[],
  draws: Record<string, unknown>[],
  reports: Record<string, unknown>[],
) {
  const periodId = String(period.id);
  const periodDraws = draws.filter((d) => d.periodId === periodId);
  const periodWinnings = periodDraws.reduce((s, d) => s + (typeof d.amount === 'number' ? d.amount : 0), 0);
  const memberIds = Array.isArray(period.memberIds) ? (period.memberIds as string[]) : [];
  const expectedCount = getScheduledDraws(period, true).length;
  const costPerDraw = typeof period.costPerDraw === 'number' ? period.costPerDraw : 0;

  const shares: Record<string, number> = {};
  const contributions: Record<string, number> = {};
  const drawsAttended: Record<string, number> = {};

  const currentShare = memberIds.length > 0 ? periodWinnings / memberIds.length : 0;
  for (const id of memberIds) {
    shares[id] = currentShare;
    contributions[id] = costPerDraw * expectedCount;
    drawsAttended[id] = expectedCount;
  }

  let totalWinnings = periodWinnings;
  let totalContributions = costPerDraw * expectedCount * memberIds.length;

  const pendingRollovers = periods.filter(
    (p) => p.status === 'closed' && p.payoutStatus === 'rolled_over' && p.id !== periodId,
  );
  for (const rp of pendingRollovers) {
    const rpId = String(rp.id);
    const rpDraws = draws.filter((d) => d.periodId === rpId);
    const rpWinnings = rpDraws.reduce((s, d) => s + (typeof d.amount === 'number' ? d.amount : 0), 0);
    totalWinnings += rpWinnings;

    const rpMemberIds = Array.isArray(rp.memberIds) ? (rp.memberIds as string[]) : [];
    const rpExpected = getScheduledDraws(rp, true).length;
    const rpCost = typeof rp.costPerDraw === 'number' ? rp.costPerDraw : 0;
    totalContributions += rpCost * rpExpected * rpMemberIds.length;

    if (rpMemberIds.length > 0) {
      const rpShare = rpWinnings / rpMemberIds.length;
      for (const id of rpMemberIds) {
        shares[id] = (shares[id] || 0) + rpShare;
        contributions[id] = (contributions[id] || 0) + rpCost * rpExpected;
        drawsAttended[id] = (drawsAttended[id] || 0) + rpExpected;
      }
    }
  }

  const memberNameMap = new Map(members.map((m) => [String(m.id), String(m.name || 'Unknown Member')]));
  const reportMembers = Object.entries(shares)
    .map(([id, amount]) => ({
      id,
      name: memberNameMap.get(id) || 'Unknown Member',
      amount: Number(amount.toFixed(2)),
      contribution: Number((contributions[id] || 0).toFixed(2)),
      drawsAttended: drawsAttended[id] || 0,
    }))
    .filter((m) => m.amount > 0 || m.contribution > 0)
    .sort((a, b) => b.amount - a.amount);

  const savedReport = reports.find((r) => r.periodId === periodId);
  const payoutsConfirmed =
    (period.payoutsConfirmed as Record<string, boolean> | undefined) ||
    (savedReport?.payoutsConfirmed as Record<string, boolean> | undefined) ||
    {};

  return {
    periodId,
    periodName: String(period.name || ''),
    totalWinnings: Number(totalWinnings.toFixed(2)),
    totalContributions: Number(totalContributions.toFixed(2)),
    drawCount: periodDraws.length,
    payoutPerPerson: memberIds.length > 0 ? Number((totalWinnings / memberIds.length).toFixed(2)) : 0,
    members: reportMembers,
    payoutType: String(period.payoutType || 'none'),
    payoutsConfirmed,
  };
}

function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Syndicate Pro API',
      version: '1.0.0',
      description:
        'Read and write REST API for managing Syndicate Pro members, periods, draws, payments, debtors, and payout confirmations. Calls are authenticated with a Firebase ID token and enforced by Firestore security rules.',
    },
    servers: [{ url: baseUrl }],
    security: [{ BearerAuth: [] }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'Firebase ID Token',
          description: 'Firebase Auth ID token for an authorized Syndicate Pro account (admin required for writes).',
        },
      },
      schemas: {
        Member: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            joinedAt: { type: 'string', format: 'date-time' },
            active: { type: 'boolean' },
          },
        },
        Period: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            startDate: { type: 'string', format: 'date' },
            endDate: { type: 'string', format: 'date' },
            status: { type: 'string', enum: ['open', 'closed', 'draft'] },
            memberIds: { type: 'array', items: { type: 'string' } },
            payoutStatus: { type: 'string', enum: ['pending', 'rolled_over', 'paid'] },
            payoutType: { type: 'string', enum: ['rollover', 'cash', 'none'] },
            frequency: { type: 'string', enum: ['weekly', 'bi-weekly', 'monthly'] },
            drawDays: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 6 } },
            costPerDraw: { type: 'number' },
            paymentModel: { type: 'string', enum: ['up-front', 'pay-as-you-go'] },
            payoutsConfirmed: { type: 'object', additionalProperties: { type: 'boolean' } },
          },
        },
        Draw: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            periodId: { type: 'string' },
            amount: { type: 'number' },
            date: { type: 'string', format: 'date-time' },
          },
        },
        Payment: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            memberId: { type: 'string' },
            periodId: { type: 'string' },
            amount: { type: 'number' },
            paidAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    paths: {
      '/api/v1/health': {
        get: {
          summary: 'Health check',
          security: [],
          responses: { '200': { description: 'Service status' } },
        },
      },
      '/api/v1/summary': {
        get: {
          summary: 'Get full syndicate status snapshot (ideal for AI agent context)',
          responses: { '200': { description: 'Current syndicate summary' } },
        },
      },
      '/api/v1/members': {
        get: {
          summary: 'List members',
          parameters: [
            { name: 'active', in: 'query', schema: { type: 'boolean' } },
          ],
          responses: { '200': { description: 'Array of members' } },
        },
        post: {
          summary: 'Add a new syndicate member',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name'],
                  properties: {
                    name: { type: 'string' },
                    active: { type: 'boolean', default: true },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Created member' } },
        },
      },
      '/api/v1/members/{id}': {
        get: {
          summary: 'Get a member by ID',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Member object' } },
        },
        patch: {
          summary: 'Update a member',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    active: { type: 'boolean' },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Updated member' } },
        },
        delete: {
          summary: 'Delete a member',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '204': { description: 'Member deleted' } },
        },
      },
      '/api/v1/periods': {
        get: {
          summary: 'List periods',
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['open', 'closed', 'draft'] } },
          ],
          responses: { '200': { description: 'Array of periods' } },
        },
        post: {
          summary: 'Create a period',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'startDate', 'endDate', 'frequency', 'drawDays', 'costPerDraw'],
                  properties: {
                    name: { type: 'string' },
                    startDate: { type: 'string', format: 'date' },
                    endDate: { type: 'string', format: 'date' },
                    frequency: { type: 'string', enum: ['weekly', 'bi-weekly', 'monthly'] },
                    drawDays: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 6 } },
                    costPerDraw: { type: 'number' },
                    paymentModel: { type: 'string', enum: ['up-front', 'pay-as-you-go'] },
                    status: { type: 'string', enum: ['open', 'closed', 'draft'] },
                    memberIds: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Created period' } },
        },
      },
      '/api/v1/periods/active': {
        get: {
          summary: 'Get active open period with debtors and calculated payout summary',
          responses: { '200': { description: 'Active period overview' } },
        },
      },
      '/api/v1/periods/{id}': {
        get: {
          summary: 'Get period by ID',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Period object' } },
        },
        patch: {
          summary: 'Update a period',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Period' } },
            },
          },
          responses: { '200': { description: 'Updated period' } },
        },
      },
      '/api/v1/periods/{id}/debtors': {
        get: {
          summary: 'Calculate outstanding member balances for a period',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'List of members with balance > 0' } },
        },
      },
      '/api/v1/periods/{id}/report': {
        get: {
          summary: 'Calculate full payout split report (including pending rollovers)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Payout report breakdown' } },
        },
      },
      '/api/v1/periods/{id}/payout-confirmations': {
        patch: {
          summary: 'Confirm payout sent for one member or all participants in a period',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['isConfirmed'],
                  properties: {
                    memberId: { type: 'string' },
                    isConfirmed: { type: 'boolean' },
                    all: { type: 'boolean' },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Updated payout confirmation map' } },
        },
      },
      '/api/v1/draws': {
        get: {
          summary: 'List recorded draw winnings',
          parameters: [{ name: 'periodId', in: 'query', schema: { type: 'string' } }],
          responses: { '200': { description: 'Array of draws' } },
        },
        post: {
          summary: 'Record a draw winning',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['periodId', 'amount', 'date'],
                  properties: {
                    periodId: { type: 'string' },
                    amount: { type: 'number', minimum: 0 },
                    date: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Created draw' } },
        },
      },
      '/api/v1/draws/{id}': {
        patch: {
          summary: 'Update a draw entry',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    periodId: { type: 'string' },
                    amount: { type: 'number', minimum: 0 },
                    date: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Updated draw' } },
        },
        delete: {
          summary: 'Delete a draw entry',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '204': { description: 'Draw deleted' } },
        },
      },
      '/api/v1/payments': {
        get: {
          summary: 'List recorded member payments',
          parameters: [
            { name: 'periodId', in: 'query', schema: { type: 'string' } },
            { name: 'memberId', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Array of payments' } },
        },
        post: {
          summary: 'Record a member payment',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['memberId', 'periodId', 'amount'],
                  properties: {
                    memberId: { type: 'string' },
                    periodId: { type: 'string' },
                    amount: { type: 'number', minimum: 0 },
                    paidAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Created payment' } },
        },
      },
      '/api/v1/payments/{id}': {
        delete: {
          summary: 'Delete a payment record',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '204': { description: 'Payment deleted' } },
        },
      },
      '/api/v1/reports': {
        get: {
          summary: 'List saved historical payout reports',
          parameters: [{ name: 'periodId', in: 'query', schema: { type: 'string' } }],
          responses: { '200': { description: 'Array of payout reports' } },
        },
      },
    },
  };
}

// --- Express App ---

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// Public discovery endpoints
app.get('/api/v1/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    version: '1.0.0',
    auth: 'firebase-id-token',
    projectId: PROJECT_ID,
    databaseId: DATABASE_ID,
  });
});

app.get('/openapi.json', (req: Request, res: Response) => {
  const configuredUrl = process.env.APP_URL?.trim();
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const baseUrl = configuredUrl || `${proto}://${host}`;
  res.json(buildOpenApiSpec(baseUrl.replace(/\/$/, '')));
});

// Bearer auth middleware for all protected /api/v1 routes
function requireBearerToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Missing Authorization: Bearer <FIREBASE_ID_TOKEN> header',
    });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 20 || /\s/.test(token)) {
    res.status(401).json({ error: 'Invalid Bearer token format' });
    return;
  }
  req.idToken = token;
  next();
}

function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response) => Promise<void>,
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

const api = express.Router();
api.use(requireBearerToken);

// Summary
api.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const token = req.idToken!;
    const [members, periods, payments, draws, reports] = await Promise.all([
      listCollection(token, 'members'),
      listCollection(token, 'periods'),
      listCollection(token, 'payments'),
      listCollection(token, 'draws'),
      listCollection(token, 'reports'),
    ]);

    periods.sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
    const activePeriod = periods.find((p) => p.status === 'open') || null;
    const debtors = activePeriod ? computeDebtors(activePeriod, members, payments) : [];
    const activeReport = activePeriod ? computeReport(activePeriod, periods, members, draws, reports) : null;
    const recentDraws = [...draws]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, 10);

    res.json({
      memberCount: members.length,
      activeMemberCount: members.filter((m) => m.active === true).length,
      activePeriod,
      activePeriodReport: activeReport,
      debtorsCount: debtors.length,
      totalOutstandingDebt: Number(debtors.reduce((s, d) => s + d.balance, 0).toFixed(2)),
      debtors,
      recentDraws,
      closedPeriodsCount: periods.filter((p) => p.status === 'closed').length,
    });
  }),
);

// Members
api.get(
  '/members',
  asyncHandler(async (req, res) => {
    const members = await listCollection(req.idToken!, 'members');
    const activeFilter = req.query.active;
    const filtered =
      activeFilter === 'true'
        ? members.filter((m) => m.active === true)
        : activeFilter === 'false'
          ? members.filter((m) => m.active === false)
          : members;
    filtered.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    res.json(filtered);
  }),
);

api.get(
  '/members/:id',
  asyncHandler(async (req, res) => {
    const member = await getDocument(req.idToken!, 'members', req.params.id);
    res.json(member);
  }),
);

api.post(
  '/members',
  asyncHandler(async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const name = parseNonEmptyString(body.name, 'name', 100);
    const active = body.active === undefined ? true : Boolean(body.active);
    const created = await createDocument(req.idToken!, 'members', {
      name,
      active,
      joinedAt: new Date().toISOString(),
    });
    res.status(201).json(created);
  }),
);

api.patch(
  '/members/:id',
  asyncHandler(async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = parseNonEmptyString(body.name, 'name', 100);
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') throw new HttpError(400, 'active must be a boolean');
      updates.active = body.active;
    }
    const updated = await patchDocument(req.idToken!, 'members', req.params.id, updates);
    res.json(updated);
  }),
);

api.delete(
  '/members/:id',
  asyncHandler(async (req, res) => {
    await deleteDocument(req.idToken!, 'members', req.params.id);
    res.status(204).end();
  }),
);

// Periods
api.get(
  '/periods',
  asyncHandler(async (req, res) => {
    const periods = await listCollection(req.idToken!, 'periods');
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
    const filtered = statusFilter ? periods.filter((p) => p.status === statusFilter) : periods;
    filtered.sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
    res.json(filtered);
  }),
);

api.get(
  '/periods/active',
  asyncHandler(async (req, res) => {
    const token = req.idToken!;
    const [members, periods, payments, draws, reports] = await Promise.all([
      listCollection(token, 'members'),
      listCollection(token, 'periods'),
      listCollection(token, 'payments'),
      listCollection(token, 'draws'),
      listCollection(token, 'reports'),
    ]);
    periods.sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
    const active = periods.find((p) => p.status === 'open');
    if (!active) {
      throw new HttpError(404, 'No active open period found');
    }
    res.json({
      period: active,
      costPerMemberToDate: getPeriodCost(active),
      debtors: computeDebtors(active, members, payments),
      report: computeReport(active, periods, members, draws, reports),
    });
  }),
);

api.get(
  '/periods/:id',
  asyncHandler(async (req, res) => {
    const period = await getDocument(req.idToken!, 'periods', req.params.id);
    res.json(period);
  }),
);

api.post(
  '/periods',
  asyncHandler(async (req, res) => {
    const token = req.idToken!;
    const body = (req.body || {}) as Record<string, unknown>;
    const name = parseNonEmptyString(body.name, 'name', 100);
    const startDate = parseIsoDateOrDateTime(body.startDate, 'startDate', true);
    const endDate = parseIsoDateOrDateTime(body.endDate, 'endDate', true);
    const frequency = String(body.frequency || '');
    if (!VALID_FREQUENCIES.has(frequency)) {
      throw new HttpError(400, 'frequency must be weekly, bi-weekly, or monthly');
    }
    if (!Array.isArray(body.drawDays) || body.drawDays.length === 0 || body.drawDays.length > 7) {
      throw new HttpError(400, 'drawDays must be an array of 1 to 7 integers (0-6)');
    }
    const drawDays = body.drawDays.map((d) => {
      if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d > 6) {
        throw new HttpError(400, 'drawDays values must be integers between 0 and 6');
      }
      return d;
    });
    const costPerDraw = parseFiniteNumber(body.costPerDraw, 'costPerDraw', { min: 0 });
    const status = body.status === undefined ? 'open' : String(body.status);
    if (!VALID_PERIOD_STATUSES.has(status)) {
      throw new HttpError(400, 'status must be open, closed, or draft');
    }
    const paymentModel = body.paymentModel === undefined ? 'pay-as-you-go' : String(body.paymentModel);
    if (!VALID_PAYMENT_MODELS.has(paymentModel)) {
      throw new HttpError(400, 'paymentModel must be up-front or pay-as-you-go');
    }

    let memberIds: string[];
    if (body.memberIds !== undefined) {
      if (!Array.isArray(body.memberIds) || body.memberIds.length > 50) {
        throw new HttpError(400, 'memberIds must be an array of up to 50 member IDs');
      }
      memberIds = body.memberIds.map((id) => assertDocId(typeof id === 'string' ? id : undefined, 'memberId'));
    } else {
      const members = await listCollection(token, 'members');
      memberIds = members.filter((m) => m.active === true).map((m) => String(m.id)).slice(0, 50);
    }

    const created = await createDocument(token, 'periods', {
      name,
      startDate,
      endDate,
      status,
      memberIds,
      payoutStatus: 'pending',
      payoutType: 'none',
      frequency,
      drawDays,
      costPerDraw,
      paymentModel,
    });
    res.status(201).json(created);
  }),
);

api.patch(
  '/periods/:id',
  asyncHandler(async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = parseNonEmptyString(body.name, 'name', 100);
    if (body.startDate !== undefined) updates.startDate = parseIsoDateOrDateTime(body.startDate, 'startDate', true);
    if (body.endDate !== undefined) updates.endDate = parseIsoDateOrDateTime(body.endDate, 'endDate', true);
    if (body.status !== undefined) {
      const s = String(body.status);
      if (!VALID_PERIOD_STATUSES.has(s)) throw new HttpError(400, 'Invalid status');
      updates.status = s;
    }
    if (body.payoutStatus !== undefined) {
      const ps = String(body.payoutStatus);
      if (!VALID_PAYOUT_STATUSES.has(ps)) throw new HttpError(400, 'Invalid payoutStatus');
      updates.payoutStatus = ps;
    }
    if (body.payoutType !== undefined) {
      const pt = String(body.payoutType);
      if (!VALID_PAYOUT_TYPES.has(pt)) throw new HttpError(400, 'Invalid payoutType');
      updates.payoutType = pt;
    }
    if (body.frequency !== undefined) {
      const f = String(body.frequency);
      if (!VALID_FREQUENCIES.has(f)) throw new HttpError(400, 'Invalid frequency');
      updates.frequency = f;
    }
    if (body.paymentModel !== undefined) {
      const pm = String(body.paymentModel);
      if (!VALID_PAYMENT_MODELS.has(pm)) throw new HttpError(400, 'Invalid paymentModel');
      updates.paymentModel = pm;
    }
    if (body.costPerDraw !== undefined) {
      updates.costPerDraw = parseFiniteNumber(body.costPerDraw, 'costPerDraw', { min: 0 });
    }
    if (body.drawDays !== undefined) {
      if (!Array.isArray(body.drawDays) || body.drawDays.length === 0 || body.drawDays.length > 7) {
        throw new HttpError(400, 'drawDays must be an array of 1 to 7 integers (0-6)');
      }
      updates.drawDays = body.drawDays.map((d) => {
        if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d > 6) {
          throw new HttpError(400, 'drawDays values must be integers between 0 and 6');
        }
        return d;
      });
    }
    if (body.memberIds !== undefined) {
      if (!Array.isArray(body.memberIds) || body.memberIds.length > 50) {
        throw new HttpError(400, 'memberIds must be an array of up to 50 member IDs');
      }
      updates.memberIds = body.memberIds.map((id) =>
        assertDocId(typeof id === 'string' ? id : undefined, 'memberId'),
      );
    }
    if (body.payoutsConfirmed !== undefined) {
      if (typeof body.payoutsConfirmed !== 'object' || body.payoutsConfirmed === null || Array.isArray(body.payoutsConfirmed)) {
        throw new HttpError(400, 'payoutsConfirmed must be a boolean map');
      }
      const clean: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(body.payoutsConfirmed as Record<string, unknown>)) {
        assertDocId(k, 'memberId');
        if (typeof v !== 'boolean') throw new HttpError(400, 'payoutsConfirmed values must be booleans');
        clean[k] = v;
      }
      updates.payoutsConfirmed = clean;
    }
    const updated = await patchDocument(req.idToken!, 'periods', req.params.id, updates);
    res.json(updated);
  }),
);

api.get(
  '/periods/:id/debtors',
  asyncHandler(async (req, res) => {
    const token = req.idToken!;
    const periodId = assertDocId(req.params.id, 'periodId');
    const [period, members, payments] = await Promise.all([
      getDocument(token, 'periods', periodId),
      listCollection(token, 'members'),
      listCollection(token, 'payments'),
    ]);
    res.json({
      periodId,
      periodName: period.name,
      costPerMemberToDate: getPeriodCost(period),
      debtors: computeDebtors(period, members, payments),
    });
  }),
);

api.get(
  '/periods/:id/report',
  asyncHandler(async (req, res) => {
    const token = req.idToken!;
    const periodId = assertDocId(req.params.id, 'periodId');
    const [period, periods, members, draws, reports] = await Promise.all([
      getDocument(token, 'periods', periodId),
      listCollection(token, 'periods'),
      listCollection(token, 'members'),
      listCollection(token, 'draws'),
      listCollection(token, 'reports'),
    ]);
    res.json(computeReport(period, periods, members, draws, reports));
  }),
);

api.patch(
  '/periods/:id/payout-confirmations',
  asyncHandler(async (req, res) => {
    const token = req.idToken!;
    const periodId = assertDocId(req.params.id, 'periodId');
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.isConfirmed !== 'boolean') {
      throw new HttpError(400, 'isConfirmed must be a boolean');
    }

    const [period, reports] = await Promise.all([
      getDocument(token, 'periods', periodId),
      listCollection(token, 'reports'),
    ]);
    const matchingReport = reports.find((r) => r.periodId === periodId);
    const currentMap = {
      ...((matchingReport?.payoutsConfirmed as Record<string, boolean>) || {}),
      ...((period.payoutsConfirmed as Record<string, boolean>) || {}),
    };

    if (body.all === true) {
      const memberIds = Array.isArray(period.memberIds) ? (period.memberIds as string[]) : [];
      for (const mId of memberIds) currentMap[mId] = body.isConfirmed;
    } else {
      const memberId = assertDocId(typeof body.memberId === 'string' ? body.memberId : undefined, 'memberId');
      currentMap[memberId] = body.isConfirmed;
    }

    await patchDocument(token, 'periods', periodId, { payoutsConfirmed: currentMap });
    if (matchingReport?.id) {
      await patchDocument(token, 'reports', String(matchingReport.id), { payoutsConfirmed: currentMap });
    }

    res.json({ periodId, payoutsConfirmed: currentMap });
  }),
);

// Draws (strictly 3 fields matching firestore.rules isValidDraw)
api.get(
  '/draws',
  asyncHandler(async (req, res) => {
    const draws = await listCollection(req.idToken!, 'draws');
    const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : '';
    const filtered = periodId ? draws.filter((d) => d.periodId === periodId) : draws;
    filtered.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    res.json(filtered);
  }),
);

api.post(
  '/draws',
  asyncHandler(async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const periodId = assertDocId(typeof body.periodId === 'string' ? body.periodId : undefined, 'periodId');
    const amount = parseFiniteNumber(body.amount, 'amount', { min: 0 });
    const date = parseIsoDateOrDateTime(body.date, 'date', false);
    const created = await createDocument(req.idToken!, 'draws', { periodId, amount, date });
    res.status(201).json(created);
  }),
);

api.patch(
  '/draws/:id',
  asyncHandler(async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (body.periodId !== undefined) {
      updates.periodId = assertDocId(typeof body.periodId === 'string' ? body.periodId : undefined, 'periodId');
    }
    if (body.amount !== undefined) updates.amount = parseFiniteNumber(body.amount, 'amount', { min: 0 });
    if (body.date !== undefined) updates.date = parseIsoDateOrDateTime(body.date, 'date', false);
    const updated = await patchDocument(req.idToken!, 'draws', req.params.id, updates);
    res.json(updated);
  }),
);

api.delete(
  '/draws/:id',
  asyncHandler(async (req, res) => {
    await deleteDocument(req.idToken!, 'draws', req.params.id);
    res.status(204).end();
  }),
);

// Payments (matches firestore.rules isValidPayment)
api.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const payments = await listCollection(req.idToken!, 'payments');
    const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : '';
    const memberId = typeof req.query.memberId === 'string' ? req.query.memberId : '';
    const filtered = payments.filter((p) => {
      if (periodId && p.periodId !== periodId) return false;
      if (memberId && p.memberId !== memberId) return false;
      return true;
    });
    filtered.sort((a, b) => String(b.paidAt || '').localeCompare(String(a.paidAt || '')));
    res.json(filtered);
  }),
);

api.post(
  '/payments',
  asyncHandler(async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const memberId = assertDocId(typeof body.memberId === 'string' ? body.memberId : undefined, 'memberId');
    const periodId = assertDocId(typeof body.periodId === 'string' ? body.periodId : undefined, 'periodId');
    const amount = parseFiniteNumber(body.amount, 'amount', { min: 0 });
    const paidAt =
      body.paidAt === undefined
        ? new Date().toISOString()
        : parseIsoDateOrDateTime(body.paidAt, 'paidAt', false);
    const created = await createDocument(req.idToken!, 'payments', {
      memberId,
      periodId,
      amount,
      paidAt,
    });
    res.status(201).json(created);
  }),
);

api.delete(
  '/payments/:id',
  asyncHandler(async (req, res) => {
    await deleteDocument(req.idToken!, 'payments', req.params.id);
    res.status(204).end();
  }),
);

// Reports
api.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const reports = await listCollection(req.idToken!, 'reports');
    const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : '';
    const filtered = periodId ? reports.filter((r) => r.periodId === periodId) : reports;
    filtered.sort((a, b) => String(b.closedAt || '').localeCompare(String(a.closedAt || '')));
    res.json(filtered);
  }),
);

app.use('/api/v1', api);

// Unknown API route handler
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found. See /openapi.json for available routes.' });
});

// Error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  void _next;
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const syntaxErr = err as { type?: string };
  if (syntaxErr?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body' });
    return;
  }
  console.error('API Error:', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({ error: 'Internal server error' });
});

// Serve frontend (Vite middleware in dev, static dist in production)
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Syndicate Pro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
