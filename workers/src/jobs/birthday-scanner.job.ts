import type { PrismaClient } from '../../../backend/node_modules/.prisma/client';

function daysUntilNext(date: Date | null, fromDate = new Date()): number | null {
  if (!date) return null;
  const todayUtc = Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate());
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  let year = fromDate.getUTCFullYear();
  let candidate = Date.UTC(year, month, day);
  if (candidate < todayUtc) {
    year += 1;
    candidate = Date.UTC(year, month, day);
  }
  return Math.round((candidate - todayUtc) / 86_400_000);
}

export interface ScanSummary {
  tenantsScanned: number;
  upcomingBirthdays: number;
  upcomingAnniversaries: number;
  autoBirthdayEligible: number;
  autoBirthdaySkippedDuplicate: number;
}

export async function runBirthdayScannerJob(
  prisma: PrismaClient,
  withinDays = 7,
): Promise<ScanSummary> {
  const tenants = await prisma.tenant.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      whatsappLiveEnabled: true,
      whatsappAutoDailyBirthday: true,
      whatsappAutoSendHourIst: true,
    },
  });

  const startOfTodayUtc = new Date();
  startOfTodayUtc.setUTCHours(0, 0, 0, 0);

  let upcomingBirthdays = 0;
  let upcomingAnniversaries = 0;
  let autoBirthdayEligible = 0;
  let autoBirthdaySkippedDuplicate = 0;

  for (const tenant of tenants) {
    const customers = await prisma.customer.findMany({
      where: { tenantId: tenant.id, status: { not: 'OPTED_OUT' } },
      select: {
        id: true,
        fullName: true,
        birthday: true,
        anniversaryDate: true,
        whatsappConsent: true,
      },
    });

    const bdays = customers.filter((c) => {
      const d = daysUntilNext(c.birthday);
      return d !== null && d <= withinDays;
    });
    const annivs = customers.filter((c) => {
      const d = daysUntilNext(c.anniversaryDate);
      return d !== null && d <= withinDays;
    });

    upcomingBirthdays += bdays.length;
    upcomingAnniversaries += annivs.length;

    const todayBirthdays = customers.filter(
      (c) => daysUntilNext(c.birthday) === 0 && c.whatsappConsent,
    );

    let tenantEligibleToday = 0;
    let tenantSkippedToday = 0;

    if (tenant.whatsappAutoDailyBirthday && todayBirthdays.length > 0) {
      for (const cust of todayBirthdays) {
        // Duplicate-send protection: skip if a birthday WhatsApp was already sent today
        const alreadySent = await prisma.message.findFirst({
          where: {
            tenantId: tenant.id,
            customerId: cust.id,
            templateName: 'jewelwish_birthday_greeting',
            createdAt: { gte: startOfTodayUtc },
          },
          select: { id: true },
        });
        if (alreadySent) {
          tenantSkippedToday++;
          autoBirthdaySkippedDuplicate++;
        } else {
          tenantEligibleToday++;
          autoBirthdayEligible++;
        }
      }
      console.log(
        `[BirthdayScanner] AUTO-DAILY ${tenant.name} (${tenant.whatsappLiveEnabled ? 'LIVE' : 'SIMULATION'}, ${tenant.whatsappAutoSendHourIst}:00 IST): ${tenantEligibleToday} eligible today, ${tenantSkippedToday} skipped (already wished today).`,
      );
    }

    console.log(
      `[BirthdayScanner] ${tenant.name}: ${bdays.length} birthday(s), ${annivs.length} anniversary(ies) within ${withinDays} days.`,
    );
  }

  return {
    tenantsScanned: tenants.length,
    upcomingBirthdays,
    upcomingAnniversaries,
    autoBirthdayEligible,
    autoBirthdaySkippedDuplicate,
  };
}
