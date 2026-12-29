import { Router } from 'express';
import { z } from 'zod';
import { ConsentAction, ConsentChannel, CustomerStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError, asyncHandler, sendSuccess } from '../../lib/http';
import { recordAuditLog } from '../../lib/audit';
import { daysUntilNextOccurrence, formatDateOnly, parseDateOnly } from '../../lib/dates';
import { validate } from '../../middleware/validate.middleware';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth.middleware';

export const customersRouter = Router();

customersRouter.use(requireAuth);

const languageEnum = z.enum(['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn']);
const statusEnum = z.enum(['ACTIVE', 'VIP', 'INACTIVE', 'OPTED_OUT']);

const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  mobileNumber: z.string().trim().min(8).max(20),
  email: z.string().trim().email().nullable().optional().or(z.literal('')),
  birthday: z.string().trim().min(8),
  anniversaryDate: z.string().trim().nullable().optional().or(z.literal('')),
  preferredLanguage: languageEnum.default('en'),
  whatsappConsent: z.boolean().default(true),
  voiceConsent: z.boolean().default(true),
  status: statusEnum.default('ACTIVE'),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const updateCustomerSchema = createCustomerSchema.partial();

const idParamSchema = z.object({
  id: z.string().uuid(),
});

const optOutSchema = z.object({
  channel: z.enum(['WHATSAPP', 'VOICE', 'ALL']).default('ALL'),
  action: z.enum(['OPT_IN', 'OPT_OUT']).default('OPT_OUT'),
  notes: z.string().trim().max(400).optional(),
});

const csvImportSchema = z.object({
  csvText: z.string().min(5).max(500_000),
});

function serializeCustomer(c: any) {
  return {
    id: c.id,
    tenantId: c.tenantId,
    fullName: c.fullName,
    mobileNumber: c.mobileNumber,
    email: c.email,
    birthday: formatDateOnly(c.birthday),
    anniversaryDate: formatDateOnly(c.anniversaryDate),
    daysUntilBirthday: daysUntilNextOccurrence(c.birthday),
    daysUntilAnniversary: daysUntilNextOccurrence(c.anniversaryDate),
    preferredLanguage: c.preferredLanguage,
    whatsappConsent: c.whatsappConsent,
    voiceConsent: c.voiceConsent,
    optedOutAt: c.optedOutAt,
    status: c.status,
    notes: c.notes,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

customersRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const language = typeof req.query.language === 'string' ? req.query.language : '';
    const occasionFilter = typeof req.query.occasion === 'string' ? req.query.occasion : '';
    const withinDays = Math.min(Math.max(Number(req.query.days ?? 30) || 30, 1), 365);
    const page = Math.max(Number(req.query.page ?? 1) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit ?? 20) || 20, 1), 200);

    const where: any = { tenantId };
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { mobileNumber: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status && ['ACTIVE', 'VIP', 'INACTIVE', 'OPTED_OUT'].includes(status)) {
      where.status = status;
    }
    if (language && ['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn'].includes(language)) {
      where.preferredLanguage = language;
    }

    // For birthday/anniversary month-day rolling windows we filter accurately in memory
    if (occasionFilter === 'upcoming_birthday' || occasionFilter === 'upcoming_anniversary' || occasionFilter === 'has_anniversary') {
      const all = await prisma.customer.findMany({
        where,
        orderBy: { fullName: 'asc' },
      });
      const filtered = all
        .map(serializeCustomer)
        .filter((c) => {
          if (occasionFilter === 'upcoming_birthday') {
            return c.daysUntilBirthday !== null && c.daysUntilBirthday <= withinDays;
          }
          if (occasionFilter === 'upcoming_anniversary') {
            return c.daysUntilAnniversary !== null && c.daysUntilAnniversary <= withinDays;
          }
          return c.anniversaryDate !== null;
        })
        .sort((a, b) => {
          if (occasionFilter === 'upcoming_birthday') {
            return (a.daysUntilBirthday ?? 999) - (b.daysUntilBirthday ?? 999);
          }
          if (occasionFilter === 'upcoming_anniversary') {
            return (a.daysUntilAnniversary ?? 999) - (b.daysUntilAnniversary ?? 999);
          }
          return a.fullName.localeCompare(b.fullName);
        });

      const total = filtered.length;
      const start = (page - 1) * limit;
      const sliced = filtered.slice(start, start + limit);

      sendSuccess(res, sliced, 200, {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
      return;
    }

    const [total, items] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    sendSuccess(res, items.map(serializeCustomer), 200, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  }),
);

customersRouter.post(
  '/',
  validate({ body: createCustomerSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const body = req.body as z.infer<typeof createCustomerSchema>;

    const birthday = parseDateOnly(body.birthday);
    const anniversaryDate = body.anniversaryDate ? parseDateOnly(body.anniversaryDate) : null;
    const status =
      !body.whatsappConsent && !body.voiceConsent ? CustomerStatus.OPTED_OUT : (body.status as CustomerStatus);

    const created = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          tenantId,
          fullName: body.fullName,
          mobileNumber: body.mobileNumber,
          email: body.email || null,
          birthday,
          anniversaryDate,
          preferredLanguage: body.preferredLanguage,
          whatsappConsent: body.whatsappConsent,
          voiceConsent: body.voiceConsent,
          optedOutAt: status === CustomerStatus.OPTED_OUT ? new Date() : null,
          status,
          notes: body.notes ?? null,
        },
      });

      await tx.consentRecord.createMany({
        data: [
          {
            tenantId,
            customerId: customer.id,
            channel: ConsentChannel.WHATSAPP,
            action: body.whatsappConsent ? ConsentAction.OPT_IN : ConsentAction.OPT_OUT,
            source: 'DASHBOARD_CREATE',
          },
          {
            tenantId,
            customerId: customer.id,
            channel: ConsentChannel.VOICE,
            action: body.voiceConsent ? ConsentAction.OPT_IN : ConsentAction.OPT_OUT,
            source: 'DASHBOARD_CREATE',
          },
        ],
      });

      return customer;
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'CUSTOMER_CREATED',
      entityType: 'Customer',
      entityId: created.id,
      metadata: { fullName: created.fullName },
      ipAddress: req.ip,
    });

    sendSuccess(res, serializeCustomer(created), 201);
  }),
);

customersRouter.post(
  '/import-csv',
  validate({ body: csvImportSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const { csvText } = req.body as z.infer<typeof csvImportSchema>;
    const rawLines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length < 2) {
      throw new AppError(400, 'INVALID_CSV', 'CSV must include a header row and at least one customer row.');
    }

    const headers = parseCsvLine(rawLines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
    const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));

    const nameIdx = idx(['full_name', 'fullname', 'name']);
    const mobileIdx = idx(['mobile_number', 'mobile', 'phone', 'phone_number']);
    const emailIdx = idx(['email']);
    const bdayIdx = idx(['birthday', 'dob', 'date_of_birth']);
    const annivIdx = idx(['anniversary_date', 'anniversary']);
    const langIdx = idx(['preferred_language', 'language', 'lang']);
    const waIdx = idx(['whatsapp_consent', 'whatsapp']);
    const voiceIdx = idx(['voice_consent', 'voice']);
    const notesIdx = idx(['notes']);

    if (nameIdx === -1 || mobileIdx === -1 || bdayIdx === -1) {
      throw new AppError(
        400,
        'MISSING_COLUMNS',
        'CSV header must contain full_name, mobile_number, and birthday columns.',
      );
    }

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (let i = 1; i < rawLines.length; i++) {
      const cols = parseCsvLine(rawLines[i]);
      const fullName = cols[nameIdx]?.trim();
      const mobileNumber = cols[mobileIdx]?.trim();
      const bdayRaw = cols[bdayIdx]?.trim();

      if (!fullName || !mobileNumber || !bdayRaw) {
        skipped++;
        errors.push(`Row ${i + 1}: missing required full_name, mobile_number, or birthday.`);
        continue;
      }

      try {
        const birthday = parseDateOnly(bdayRaw);
        const annivRaw = annivIdx >= 0 ? cols[annivIdx]?.trim() : '';
        const anniversaryDate = annivRaw ? parseDateOnly(annivRaw) : null;
        const langRaw = (langIdx >= 0 ? cols[langIdx]?.trim().toLowerCase() : 'en') || 'en';
        const preferredLanguage = ['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn'].includes(langRaw)
          ? langRaw
          : 'en';
        const parseBool = (val: string | undefined, fallback: boolean) => {
          if (!val) return fallback;
          return ['true', 'yes', '1', 'y'].includes(val.toLowerCase());
        };
        const whatsappConsent = waIdx >= 0 ? parseBool(cols[waIdx], true) : true;
        const voiceConsent = voiceIdx >= 0 ? parseBool(cols[voiceIdx], true) : true;

        await prisma.customer.upsert({
          where: {
            tenantId_mobileNumber: { tenantId, mobileNumber },
          },
          update: {
            fullName,
            email: (emailIdx >= 0 ? cols[emailIdx] : '') || null,
            birthday,
            anniversaryDate,
            preferredLanguage,
            whatsappConsent,
            voiceConsent,
            notes: (notesIdx >= 0 ? cols[notesIdx] : '') || null,
          },
          create: {
            tenantId,
            fullName,
            mobileNumber,
            email: (emailIdx >= 0 ? cols[emailIdx] : '') || null,
            birthday,
            anniversaryDate,
            preferredLanguage,
            whatsappConsent,
            voiceConsent,
            status:
              !whatsappConsent && !voiceConsent ? CustomerStatus.OPTED_OUT : CustomerStatus.ACTIVE,
            notes: (notesIdx >= 0 ? cols[notesIdx] : '') || null,
          },
        });
        imported++;
      } catch (err) {
        skipped++;
        errors.push(
          `Row ${i + 1}: ${err instanceof Error ? err.message : 'Unable to parse customer row.'}`,
        );
      }
    }

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'CUSTOMERS_CSV_IMPORTED',
      entityType: 'Customer',
      metadata: { imported, skipped },
      ipAddress: req.ip,
    });

    sendSuccess(res, { imported, skipped, errors: errors.slice(0, 20) });
  }),
);

customersRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const customer = await prisma.customer.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId! },
      include: {
        consentRecords: { orderBy: { recordedAt: 'desc' }, take: 20 },
        calls: { orderBy: { createdAt: 'desc' }, take: 15 },
        messages: { orderBy: { createdAt: 'desc' }, take: 15 },
        mediaAssets: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });

    if (!customer) {
      throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    }

    sendSuccess(res, {
      ...serializeCustomer(customer),
      consentRecords: customer.consentRecords,
      calls: customer.calls,
      messages: customer.messages,
      mediaAssets: customer.mediaAssets,
    });
  }),
);

customersRouter.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateCustomerSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const existing = await prisma.customer.findFirst({
      where: { id: req.params.id, tenantId },
    });

    if (!existing) {
      throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    }

    const body = req.body as z.infer<typeof updateCustomerSchema>;
    const updated = await prisma.$transaction(async (tx) => {
      const nextWa = body.whatsappConsent ?? existing.whatsappConsent;
      const nextVoice = body.voiceConsent ?? existing.voiceConsent;
      const nextStatus =
        body.status !== undefined
          ? (body.status as CustomerStatus)
          : !nextWa && !nextVoice
            ? CustomerStatus.OPTED_OUT
            : existing.status === CustomerStatus.OPTED_OUT
              ? CustomerStatus.ACTIVE
              : existing.status;

      const customer = await tx.customer.update({
        where: { id: existing.id },
        data: {
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.mobileNumber !== undefined ? { mobileNumber: body.mobileNumber } : {}),
          ...(body.email !== undefined ? { email: body.email || null } : {}),
          ...(body.birthday !== undefined ? { birthday: parseDateOnly(body.birthday) } : {}),
          ...(body.anniversaryDate !== undefined
            ? { anniversaryDate: body.anniversaryDate ? parseDateOnly(body.anniversaryDate) : null }
            : {}),
          ...(body.preferredLanguage !== undefined
            ? { preferredLanguage: body.preferredLanguage }
            : {}),
          whatsappConsent: nextWa,
          voiceConsent: nextVoice,
          status: nextStatus,
          optedOutAt:
            !nextWa && !nextVoice
              ? existing.optedOutAt ?? new Date()
              : nextStatus === CustomerStatus.OPTED_OUT
                ? existing.optedOutAt ?? new Date()
                : null,
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
      });

      if (body.whatsappConsent !== undefined && body.whatsappConsent !== existing.whatsappConsent) {
        await tx.consentRecord.create({
          data: {
            tenantId,
            customerId: existing.id,
            channel: ConsentChannel.WHATSAPP,
            action: body.whatsappConsent ? ConsentAction.OPT_IN : ConsentAction.OPT_OUT,
            source: 'DASHBOARD_EDIT',
          },
        });
      }
      if (body.voiceConsent !== undefined && body.voiceConsent !== existing.voiceConsent) {
        await tx.consentRecord.create({
          data: {
            tenantId,
            customerId: existing.id,
            channel: ConsentChannel.VOICE,
            action: body.voiceConsent ? ConsentAction.OPT_IN : ConsentAction.OPT_OUT,
            source: 'DASHBOARD_EDIT',
          },
        });
      }

      return customer;
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'CUSTOMER_UPDATED',
      entityType: 'Customer',
      entityId: updated.id,
      metadata: { updatedFields: Object.keys(body) },
      ipAddress: req.ip,
    });

    sendSuccess(res, serializeCustomer(updated));
  }),
);

customersRouter.post(
  '/:id/opt-out',
  validate({ params: idParamSchema, body: optOutSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const { channel, action, notes } = req.body as z.infer<typeof optOutSchema>;
    const existing = await prisma.customer.findFirst({
      where: { id: req.params.id, tenantId },
    });

    if (!existing) {
      throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    }

    const optIn = action === 'OPT_IN';
    const nextWa = channel === 'WHATSAPP' || channel === 'ALL' ? optIn : existing.whatsappConsent;
    const nextVoice = channel === 'VOICE' || channel === 'ALL' ? optIn : existing.voiceConsent;
    const nextStatus =
      !nextWa && !nextVoice
        ? CustomerStatus.OPTED_OUT
        : existing.status === CustomerStatus.OPTED_OUT
          ? CustomerStatus.ACTIVE
          : existing.status;

    const updated = await prisma.$transaction(async (tx) => {
      const cust = await tx.customer.update({
        where: { id: existing.id },
        data: {
          whatsappConsent: nextWa,
          voiceConsent: nextVoice,
          status: nextStatus,
          optedOutAt: !nextWa && !nextVoice ? new Date() : null,
        },
      });

      const channels: ConsentChannel[] =
        channel === 'ALL'
          ? [ConsentChannel.WHATSAPP, ConsentChannel.VOICE]
          : [channel as ConsentChannel];

      await tx.consentRecord.createMany({
        data: channels.map((ch) => ({
          tenantId,
          customerId: existing.id,
          channel: ch,
          action: optIn ? ConsentAction.OPT_IN : ConsentAction.OPT_OUT,
          source: 'CONSENT_ACTION',
          notes: notes ?? null,
        })),
      });

      return cust;
    });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: optIn ? 'CUSTOMER_OPTED_IN' : 'CUSTOMER_OPTED_OUT',
      entityType: 'Customer',
      entityId: updated.id,
      metadata: { channel, notes },
      ipAddress: req.ip,
    });

    sendSuccess(res, serializeCustomer(updated));
  }),
);

customersRouter.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const tenantId = req.tenantId!;
    const existing = await prisma.customer.findFirst({
      where: { id: req.params.id, tenantId },
    });

    if (!existing) {
      throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    }

    await prisma.customer.delete({ where: { id: existing.id } });

    await recordAuditLog({
      tenantId,
      userId: req.user!.id,
      action: 'CUSTOMER_DELETED',
      entityType: 'Customer',
      entityId: existing.id,
      metadata: { fullName: existing.fullName },
      ipAddress: req.ip,
    });

    sendSuccess(res, { id: existing.id, deleted: true });
  }),
);
