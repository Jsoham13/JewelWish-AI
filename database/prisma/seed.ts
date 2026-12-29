import path from 'path';
import dotenv from '../../backend/node_modules/dotenv';
import bcrypt from '../../backend/node_modules/bcryptjs';
import {
  PrismaClient,
  UserRole,
  CustomerStatus,
  ConsentChannel,
  ConsentAction,
  DiscountType,
  OfferStatus,
  CampaignType,
  CampaignStatus,
  CampaignChannel,
  RecipientStatus,
  CallStatus,
  MessageChannel,
  MessageStatus,
  MediaAssetType,
  SubscriptionStatus,
} from '../../backend/node_modules/.prisma/client';

dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

const prisma = new PrismaClient();

function daysFromNowDate(daysOffset: number, birthYear: number): Date {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  target.setUTCDate(target.getUTCDate() + daysOffset);
  return new Date(Date.UTC(birthYear, target.getUTCMonth(), target.getUTCDate()));
}

function daysAgo(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

function dateOnlyOffset(daysOffset: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysOffset));
}

async function seed() {
  console.log('Seeding JewelWish AI database...');

  const tenantSlug = 'royal-heritage-jewellers';

  // Clean existing demo tenant records so seed is fully idempotent
  const existingTenant = await prisma.tenant.findUnique({ where: { slug: tenantSlug } });
  if (existingTenant) {
    console.log(`Found existing demo tenant "${existingTenant.name}". Refreshing demo dataset...`);
    await prisma.tenant.delete({ where: { id: existingTenant.id } });
  }

  // 1. Demo Store Tenant
  const tenant = await prisma.tenant.create({
    data: {
      name: 'Royal Heritage Jewellers',
      slug: tenantSlug,
      tagline: 'Timeless Gold & Heirloom Craftsmanship Since 1978',
      primaryColor: '#C9A45C',
      phone: '+91-22-4000-0198',
      email: 'concierge@royalheritage.demo',
      address: '42 Heritage Arcade, Zaveri Bazaar Road',
      city: 'Mumbai',
      state: 'Maharashtra',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      defaultLanguage: 'en',
      simulationMode: true,
      whatsappBusinessId: 'DEMO_WABA_0001',
      whatsappPhoneId: 'DEMO_PHONE_0001',
      whatsappDisplayName: 'Royal Heritage Jewellers (Demo)',
      exotelCallerId: '+91-22-4000-0100',
      isActive: true,
    },
  });

  // 2. Demo Admin Account (password is hashed via bcryptjs)
  const adminPasswordHash = await bcrypt.hash('JewelWish@2026', 10);
  const adminUser = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      fullName: 'Aarav Mehta',
      email: 'admin@royalheritage.demo',
      passwordHash: adminPasswordHash,
      role: UserRole.OWNER,
      isActive: true,
    },
  });

  // 3. Subscription record
  await prisma.subscription.create({
    data: {
      tenantId: tenant.id,
      planName: 'Royal Studio Pro (Demo Sandbox)',
      status: SubscriptionStatus.ACTIVE,
      monthlyPrice: 4999.0,
      currency: 'INR',
      maxCustomers: 5000,
      maxCampaigns: 200,
      startsAt: daysAgo(45),
      renewsAt: dateOnlyOffset(320),
    },
  });

  // 4. Fictional Customers (18 records, diverse birthdays/anniversaries/languages/consents)
  const customerSeeds = [
    {
      fullName: 'Priya Sharma',
      mobileNumber: '+919000000001',
      email: 'priya.sharma@example.demo',
      birthday: daysFromNowDate(2, 1991),
      anniversaryDate: daysFromNowDate(40, 2018),
      preferredLanguage: 'hi',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.VIP,
      notes: 'Prefers bridal kundan sets and rose-gold bangles. Enjoys Hindi greetings.',
    },
    {
      fullName: 'Rohan Kulkarni',
      mobileNumber: '+919000000002',
      email: 'rohan.kulkarni@example.demo',
      birthday: daysFromNowDate(5, 1986),
      anniversaryDate: daysFromNowDate(12, 2015),
      preferredLanguage: 'mr',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.VIP,
      notes: 'Annual gold coin buyer. Prefers Marathi voice wishes.',
    },
    {
      fullName: 'Ananya Nair',
      mobileNumber: '+919000000003',
      email: 'ananya.nair@example.demo',
      birthday: daysFromNowDate(9, 1994),
      anniversaryDate: null,
      preferredLanguage: 'en',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.ACTIVE,
      notes: 'Interested in minimalist 18K diamond pendants.',
    },
    {
      fullName: 'Kavita Desai',
      mobileNumber: '+919000000004',
      email: 'kavita.desai@example.demo',
      birthday: daysFromNowDate(14, 1982),
      anniversaryDate: daysFromNowDate(6, 2010),
      preferredLanguage: 'gu',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.VIP,
      notes: 'Legacy family account. Interested in antique 22K necklaces.',
    },
    {
      fullName: 'Suresh Iyer',
      mobileNumber: '+919000000005',
      email: 'suresh.iyer@example.demo',
      birthday: daysFromNowDate(18, 1979),
      anniversaryDate: daysFromNowDate(18, 2008),
      preferredLanguage: 'ta',
      whatsappConsent: true,
      voiceConsent: false,
      status: CustomerStatus.ACTIVE,
      notes: 'WhatsApp updates only; prefers not to receive outbound voice calls.',
    },
    {
      fullName: 'Meera Reddy',
      mobileNumber: '+919000000006',
      email: 'meera.reddy@example.demo',
      birthday: daysFromNowDate(24, 1990),
      anniversaryDate: daysFromNowDate(21, 2017),
      preferredLanguage: 'te',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.VIP,
      notes: 'Collector of temple jewellery and silver gifting articles.',
    },
    {
      fullName: 'Vikram Singhania',
      mobileNumber: '+919000000007',
      email: 'vikram.singhania@example.demo',
      birthday: daysFromNowDate(0, 1985),
      anniversaryDate: daysFromNowDate(95, 2014),
      preferredLanguage: 'en',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.VIP,
      notes: 'Birthday today! Interested in solitaire cufflinks and watches.',
    },
    {
      fullName: 'Neha Joshi',
      mobileNumber: '+919000000008',
      email: 'neha.joshi@example.demo',
      birthday: daysFromNowDate(48, 1993),
      anniversaryDate: daysFromNowDate(4, 2020),
      preferredLanguage: 'hi',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.ACTIVE,
      notes: 'Anniversary coming up shortly. Browsed lightweight mangalsutras.',
    },
    {
      fullName: 'Siddharth Rao',
      mobileNumber: '+919000000009',
      email: 'siddharth.rao@example.demo',
      birthday: daysFromNowDate(72, 1988),
      anniversaryDate: null,
      preferredLanguage: 'en',
      whatsappConsent: false,
      voiceConsent: false,
      status: CustomerStatus.OPTED_OUT,
      notes: 'Customer requested full opt-out from marketing calls and WhatsApp.',
      optedOutAt: daysAgo(12),
    },
    {
      fullName: 'PoojaPatel',
      mobileNumber: '+919000000010',
      email: 'pooja.patel@example.demo',
      birthday: daysFromNowDate(110, 1992),
      anniversaryDate: daysFromNowDate(15, 2019),
      preferredLanguage: 'gu',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.ACTIVE,
      notes: 'Enjoys festive silver idol collections.',
    },
    {
      fullName: 'Arjun Malhotra',
      mobileNumber: '+919000000011',
      email: 'arjun.malhotra@example.demo',
      birthday: daysFromNowDate(135, 1984),
      anniversaryDate: daysFromNowDate(200, 2012),
      preferredLanguage: 'hi',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.ACTIVE,
      notes: 'Frequent buyer during Dhanteras and Akshaya Tritiya.',
    },
    {
      fullName: 'Divya Krishnan',
      mobileNumber: '+919000000012',
      email: 'divya.krishnan@example.demo',
      birthday: daysFromNowDate(160, 1995),
      anniversaryDate: null,
      preferredLanguage: 'ta',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.ACTIVE,
      notes: 'Prefers jhumkas and antique gold chokers.',
    },
    {
      fullName: 'Manish Agarwal',
      mobileNumber: '+919000000013',
      email: 'manish.agarwal@example.demo',
      birthday: daysFromNowDate(190, 1976),
      anniversaryDate: daysFromNowDate(26, 2005),
      preferredLanguage: 'hi',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.VIP,
      notes: 'Corporate gifting enquiries for silver coins.',
    },
    {
      fullName: 'Sneha Sawant',
      mobileNumber: '+919000000014',
      email: 'sneha.sawant@example.demo',
      birthday: daysFromNowDate(215, 1989),
      anniversaryDate: daysFromNowDate(145, 2016),
      preferredLanguage: 'mr',
      whatsappConsent: true,
      voiceConsent: false,
      status: CustomerStatus.ACTIVE,
      notes: 'Prefers Maharashtrian nath designs and WhatsApp catalogues.',
    },
    {
      fullName: 'Karthik Gowda',
      mobileNumber: '+919000000015',
      email: 'karthik.gowda@example.demo',
      birthday: daysFromNowDate(245, 1990),
      anniversaryDate: daysFromNowDate(240, 2018),
      preferredLanguage: 'en',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.ACTIVE,
      notes: 'Interested in 22K chains and wedding rings.',
    },
    {
      fullName: 'Nandini Verma',
      mobileNumber: '+919000000016',
      email: 'nandini.verma@example.demo',
      birthday: daysFromNowDate(275, 1987),
      anniversaryDate: daysFromNowDate(82, 2013),
      preferredLanguage: 'en',
      whatsappConsent: false,
      voiceConsent: true,
      status: CustomerStatus.INACTIVE,
      notes: 'Inactive for 8 months. Voice reminders still permitted.',
    },
    {
      fullName: 'Rajeshwari Naidu',
      mobileNumber: '+919000000017',
      email: 'rajeshwari.naidu@example.demo',
      birthday: daysFromNowDate(305, 1981),
      anniversaryDate: daysFromNowDate(180, 2006),
      preferredLanguage: 'te',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.VIP,
      notes: 'High-value diamond bridal customer.',
    },
    {
      fullName: 'Tanvi Bhosale',
      mobileNumber: '+919000000018',
      email: 'tanvi.bhosale@example.demo',
      birthday: daysFromNowDate(330, 1996),
      anniversaryDate: null,
      preferredLanguage: 'mr',
      whatsappConsent: true,
      voiceConsent: true,
      status: CustomerStatus.ACTIVE,
      notes: 'First-time buyer of 18K rose gold bracelet.',
    },
  ];

  // Fix tiny typo in Pooja Patel display name
  customerSeeds[9].fullName = 'Pooja Patel';

  const customers = [];
  for (const c of customerSeeds) {
    const created = await prisma.customer.create({
      data: {
        tenantId: tenant.id,
        fullName: c.fullName,
        mobileNumber: c.mobileNumber,
        email: c.email,
        birthday: c.birthday,
        anniversaryDate: c.anniversaryDate,
        preferredLanguage: c.preferredLanguage,
        whatsappConsent: c.whatsappConsent,
        voiceConsent: c.voiceConsent,
        optedOutAt: c.optedOutAt ?? null,
        status: c.status,
        notes: c.notes,
      },
    });
    customers.push(created);

    await prisma.consentRecord.createMany({
      data: [
        {
          tenantId: tenant.id,
          customerId: created.id,
          channel: ConsentChannel.WHATSAPP,
          action: c.whatsappConsent ? ConsentAction.OPT_IN : ConsentAction.OPT_OUT,
          source: 'SEED_IMPORT',
          notes: 'Initial demo store consent record',
          recordedAt: c.optedOutAt ?? daysAgo(30),
        },
        {
          tenantId: tenant.id,
          customerId: created.id,
          channel: ConsentChannel.VOICE,
          action: c.voiceConsent ? ConsentAction.OPT_IN : ConsentAction.OPT_OUT,
          source: 'SEED_IMPORT',
          notes: 'Initial demo store consent record',
          recordedAt: c.optedOutAt ?? daysAgo(30),
        },
      ],
    });
  }

  // 5. Sample Store Rates (Clearly marked isSampleRate: true)
  const sampleRates = [
    {
      daysOffset: -3,
      gold24kPerGram: 7610.0,
      gold22kPerGram: 6975.0,
      gold18kPerGram: 5708.0,
      silverPerGram: 92.0,
      notes: 'Sample fictional demo rate (NOT a live market price).',
    },
    {
      daysOffset: -2,
      gold24kPerGram: 7635.0,
      gold22kPerGram: 6998.0,
      gold18kPerGram: 5726.0,
      silverPerGram: 92.8,
      notes: 'Sample fictional demo rate (NOT a live market price).',
    },
    {
      daysOffset: -1,
      gold24kPerGram: 7660.0,
      gold22kPerGram: 7022.0,
      gold18kPerGram: 5745.0,
      silverPerGram: 93.75,
      notes: 'Sample fictional demo rate (NOT a live market price).',
    },
    {
      daysOffset: 0,
      gold24kPerGram: 7680.0,
      gold22kPerGram: 7040.0,
      gold18kPerGram: 5760.0,
      silverPerGram: 94.5,
      notes: 'Sample fictional store rate for demo purposes only (NOT live market data).',
    },
  ];

  for (const r of sampleRates) {
    await prisma.storeRate.create({
      data: {
        tenantId: tenant.id,
        gold24kPerGram: r.gold24kPerGram,
        gold22kPerGram: r.gold22kPerGram,
        gold18kPerGram: r.gold18kPerGram,
        silverPerGram: r.silverPerGram,
        currency: 'INR',
        effectiveDate: dateOnlyOffset(r.daysOffset),
        isSampleRate: true,
        notes: r.notes,
        updatedByUserId: adminUser.id,
        createdAt: daysAgo(Math.abs(r.daysOffset)),
      },
    });
  }

  // 6. Offers (6 records: 3 Active, 1 Scheduled, 2 Expired)
  const offers = await Promise.all([
    prisma.offer.create({
      data: {
        tenantId: tenant.id,
        name: 'Birthday Making Charge Privilege',
        description: 'Enjoy 25% off making charges on 22K gold jewellery during your birthday week.',
        discountType: DiscountType.MAKING_CHARGE_PERCENT,
        discountValue: 25.0,
        makingChargeDiscount: 25.0,
        promoCode: 'BDAY25MC',
        startDate: dateOnlyOffset(-30),
        expiryDate: dateOnlyOffset(60),
        status: OfferStatus.ACTIVE,
        createdByUserId: adminUser.id,
      },
    }),
    prisma.offer.create({
      data: {
        tenantId: tenant.id,
        name: 'Anniversary Diamond Delight',
        description: 'Flat ₹5,000 privilege on diamond heirloom collections above ₹50,000.',
        discountType: DiscountType.FIXED_AMOUNT,
        discountValue: 5000.0,
        makingChargeDiscount: 10.0,
        promoCode: 'ANNIV5K',
        startDate: dateOnlyOffset(-15),
        expiryDate: dateOnlyOffset(45),
        status: OfferStatus.ACTIVE,
        createdByUserId: adminUser.id,
      },
    }),
    prisma.offer.create({
      data: {
        tenantId: tenant.id,
        name: 'Winter Heritage Gala',
        description: '12% off on selected antique kundan & temple jewellery sets plus reduced making charges.',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 12.0,
        makingChargeDiscount: 15.0,
        promoCode: 'HERITAGE12',
        startDate: dateOnlyOffset(-10),
        expiryDate: dateOnlyOffset(25),
        status: OfferStatus.ACTIVE,
        createdByUserId: adminUser.id,
      },
    }),
    prisma.offer.create({
      data: {
        tenantId: tenant.id,
        name: 'New Year Gold Exchange Fest',
        description: 'Zero deduction on old 22K gold exchange and 20% off making charges.',
        discountType: DiscountType.MAKING_CHARGE_PERCENT,
        discountValue: 20.0,
        makingChargeDiscount: 20.0,
        promoCode: 'NYGOLD20',
        startDate: dateOnlyOffset(10),
        expiryDate: dateOnlyOffset(40),
        status: OfferStatus.SCHEDULED,
        createdByUserId: adminUser.id,
      },
    }),
    prisma.offer.create({
      data: {
        tenantId: tenant.id,
        name: 'Diwali Making Charge Bonanza',
        description: 'Seasonal festive waiver of 30% on gold jewellery making charges.',
        discountType: DiscountType.MAKING_CHARGE_PERCENT,
        discountValue: 30.0,
        makingChargeDiscount: 30.0,
        promoCode: 'DIWALI30',
        startDate: dateOnlyOffset(-75),
        expiryDate: dateOnlyOffset(-45),
        status: OfferStatus.EXPIRED,
        createdByUserId: adminUser.id,
      },
    }),
    prisma.offer.create({
      data: {
        tenantId: tenant.id,
        name: 'Silver Gifting Weekend',
        description: 'Flat ₹1,000 off on handcrafted sterling silver articles.',
        discountType: DiscountType.FIXED_AMOUNT,
        discountValue: 1000.0,
        makingChargeDiscount: null,
        promoCode: 'SILVER1K',
        startDate: dateOnlyOffset(-50),
        expiryDate: dateOnlyOffset(-20),
        status: OfferStatus.EXPIRED,
        createdByUserId: adminUser.id,
      },
    }),
  ]);

  // 7. Sample Media Asset metadata (simulated historical greeting cards)
  const asset1 = await prisma.mediaAsset.create({
    data: {
      tenantId: tenant.id,
      customerId: customers[0].id,
      offerId: offers[0].id,
      type: MediaAssetType.GREETING_CARD,
      templateKey: 'royal-velvet-gold',
      language: 'hi',
      recipientName: customers[0].fullName,
      fileName: 'sample-greeting-priya.png',
      filePath: `${tenant.id}/sample-greeting-priya.png`,
      mimeType: 'image/png',
      fileSizeBytes: 0,
      metadata: {
        occasion: 'BIRTHDAY',
        isSeedPlaceholder: true,
        note: 'Generate live PNG cards anytime from Greeting Studio.',
      },
      createdByUserId: adminUser.id,
    },
  });

  // 8. Sample Simulated Campaigns (4 campaigns covering all types)
  const birthdayCampaign = await prisma.campaign.create({
    data: {
      tenantId: tenant.id,
      name: 'December VIP Birthday Wishes',
      type: CampaignType.BIRTHDAY,
      status: CampaignStatus.COMPLETED,
      channel: CampaignChannel.BOTH,
      isSimulated: true,
      greetingMessage:
        'Warmest birthday wishes from Royal Heritage Jewellers! Celebrate with our exclusive Birthday Making Charge Privilege and today’s sample gold rates.',
      language: 'en',
      offerId: offers[0].id,
      includeRates: true,
      includeGreetingCard: true,
      templateKey: 'royal-velvet-gold',
      executedAt: daysAgo(5),
      completedAt: daysAgo(5),
      createdByUserId: adminUser.id,
    },
  });

  const anniversaryCampaign = await prisma.campaign.create({
    data: {
      tenantId: tenant.id,
      name: 'Golden Anniversary Concierge',
      type: CampaignType.ANNIVERSARY,
      status: CampaignStatus.COMPLETED,
      channel: CampaignChannel.WHATSAPP,
      isSimulated: true,
      greetingMessage:
        'Happy Anniversary! Wishing you another luminous year together. Enjoy ₹5,000 off our Diamond Heirloom Collection.',
      language: 'en',
      offerId: offers[1].id,
      includeRates: false,
      includeGreetingCard: true,
      templateKey: 'pearl-anniversary',
      executedAt: daysAgo(12),
      completedAt: daysAgo(12),
      createdByUserId: adminUser.id,
    },
  });

  const festiveCampaign = await prisma.campaign.create({
    data: {
      tenantId: tenant.id,
      name: 'Winter Heritage Collection Showcase',
      type: CampaignType.FESTIVAL,
      status: CampaignStatus.COMPLETED,
      channel: CampaignChannel.BOTH,
      isSimulated: true,
      greetingMessage:
        'You are warmly invited to preview our Winter Heritage Gala. Enjoy 12% privilege on selected antique sets and sample daily rates inside.',
      language: 'hi',
      offerId: offers[2].id,
      includeRates: true,
      includeGreetingCard: true,
      templateKey: 'heritage-arch',
      executedAt: daysAgo(19),
      completedAt: daysAgo(19),
      createdByUserId: adminUser.id,
    },
  });

  await prisma.campaign.create({
    data: {
      tenantId: tenant.id,
      name: 'New Year Gold Exchange Preview',
      type: CampaignType.PROMOTIONAL,
      status: CampaignStatus.DRAFT,
      channel: CampaignChannel.BOTH,
      isSimulated: true,
      greetingMessage:
        'Start the new year with timeless gold. Zero deduction on old 22K gold exchange coming soon at Royal Heritage Jewellers.',
      language: 'en',
      offerId: offers[3].id,
      includeRates: true,
      includeGreetingCard: true,
      templateKey: 'champagne-heirloom',
      scheduledAt: dateOnlyOffset(10),
      createdByUserId: adminUser.id,
    },
  });

  // Recipients, Simulated Calls & Simulated Messages
  const birthdayTargets = [customers[0], customers[1], customers[2], customers[3], customers[4], customers[8]];
  for (let i = 0; i < birthdayTargets.length; i++) {
    const cust = birthdayTargets[i];
    const hasAnyConsent = cust.voiceConsent || cust.whatsappConsent;
    const personalizedMsg = `Warmest birthday wishes, ${cust.fullName}! From Royal Heritage Jewellers, enjoy 25% off making charges (code BDAY25MC). Sample 22K Gold: ₹7,040/g.`;

    await prisma.campaignRecipient.create({
      data: {
        tenantId: tenant.id,
        campaignId: birthdayCampaign.id,
        customerId: cust.id,
        status: hasAnyConsent ? RecipientStatus.COMPLETED : RecipientStatus.SKIPPED_NO_CONSENT,
        personalizedMessage: personalizedMsg,
        voiceStatus: cust.voiceConsent ? CallStatus.COMPLETED : CallStatus.SKIPPED_NO_CONSENT,
        whatsappStatus: cust.whatsappConsent ? MessageStatus.DELIVERED : MessageStatus.SKIPPED_NO_CONSENT,
        mediaAssetId: i === 0 ? asset1.id : null,
        processedAt: daysAgo(5),
        errorMessage: hasAnyConsent ? null : 'Customer opted out of marketing communications.',
      },
    });

    if (cust.voiceConsent) {
      await prisma.call.create({
        data: {
          tenantId: tenant.id,
          customerId: cust.id,
          campaignId: birthdayCampaign.id,
          provider: 'mock-exotel',
          externalCallId: `SIM_CALL_BDAY_${i + 1}`,
          isSimulated: true,
          status: CallStatus.COMPLETED,
          language: cust.preferredLanguage,
          durationSeconds: 42 + i * 7,
          scriptSummary: `Simulated birthday wish in ${cust.preferredLanguage.toUpperCase()} with sample 22K rate & BDAY25MC offer.`,
          transcript: [
            {
              speaker: 'AI_AGENT',
              timestampSec: 0,
              text: `Namaste ${cust.fullName}! Calling from Royal Heritage Jewellers to wish you a very happy birthday in advance.`,
            },
            {
              speaker: 'CUSTOMER',
              timestampSec: 9,
              text: 'Oh thank you so much! That is very thoughtful.',
            },
            {
              speaker: 'AI_AGENT',
              timestampSec: 16,
              text: 'As a birthday privilege, you enjoy 25% off making charges this week. Today’s sample 22K rate is ₹7,040 per gram.',
            },
            {
              speaker: 'CUSTOMER',
              timestampSec: 28,
              text: 'Wonderful, I will drop by the showroom with my family soon.',
            },
          ],
          startedAt: daysAgo(5),
          endedAt: daysAgo(5),
        },
      });
    }

    if (cust.whatsappConsent) {
      await prisma.message.create({
        data: {
          tenantId: tenant.id,
          customerId: cust.id,
          campaignId: birthdayCampaign.id,
          mediaAssetId: i === 0 ? asset1.id : null,
          channel: MessageChannel.WHATSAPP,
          provider: 'mock-whatsapp',
          externalMessageId: `SIM_WA_BDAY_${i + 1}`,
          isSimulated: true,
          templateName: 'jewelwish_birthday_greeting',
          language: cust.preferredLanguage,
          body: personalizedMsg,
          status: i % 2 === 0 ? MessageStatus.READ : MessageStatus.DELIVERED,
          sentAt: daysAgo(5),
          deliveredAt: daysAgo(5),
          readAt: i % 2 === 0 ? daysAgo(4) : null,
        },
      });
    }
  }

  const anniversaryTargets = [customers[3], customers[5], customers[7], customers[9]];
  for (let i = 0; i < anniversaryTargets.length; i++) {
    const cust = anniversaryTargets[i];
    const body = `Happy Anniversary, ${cust.fullName}! Celebrate with Royal Heritage Jewellers and enjoy ₹5,000 privilege on diamond collections (code ANNIV5K).`;
    await prisma.campaignRecipient.create({
      data: {
        tenantId: tenant.id,
        campaignId: anniversaryCampaign.id,
        customerId: cust.id,
        status: RecipientStatus.COMPLETED,
        personalizedMessage: body,
        whatsappStatus: MessageStatus.DELIVERED,
        processedAt: daysAgo(12),
      },
    });
    await prisma.message.create({
      data: {
        tenantId: tenant.id,
        customerId: cust.id,
        campaignId: anniversaryCampaign.id,
        channel: MessageChannel.WHATSAPP,
        provider: 'mock-whatsapp',
        externalMessageId: `SIM_WA_ANNIV_${i + 1}`,
        isSimulated: true,
        templateName: 'jewelwish_anniversary_wish',
        language: cust.preferredLanguage,
        body,
        status: MessageStatus.DELIVERED,
        sentAt: daysAgo(12),
        deliveredAt: daysAgo(12),
      },
    });
  }

  const festiveTargets = [customers[10], customers[12], customers[14], customers[16], customers[17]];
  for (let i = 0; i < festiveTargets.length; i++) {
    const cust = festiveTargets[i];
    const body = `Season’s greetings, ${cust.fullName}! Visit the Winter Heritage Gala for 12% off antique collections. Sample 24K Gold: ₹7,680/g.`;
    await prisma.campaignRecipient.create({
      data: {
        tenantId: tenant.id,
        campaignId: festiveCampaign.id,
        customerId: cust.id,
        status: RecipientStatus.COMPLETED,
        personalizedMessage: body,
        voiceStatus: i === 2 ? CallStatus.NO_ANSWER : CallStatus.COMPLETED,
        whatsappStatus: MessageStatus.DELIVERED,
        processedAt: daysAgo(19),
      },
    });
    await prisma.call.create({
      data: {
        tenantId: tenant.id,
        customerId: cust.id,
        campaignId: festiveCampaign.id,
        provider: 'mock-exotel',
        externalCallId: `SIM_CALL_FEST_${i + 1}`,
        isSimulated: true,
        status: i === 2 ? CallStatus.NO_ANSWER : CallStatus.COMPLETED,
        language: cust.preferredLanguage,
        durationSeconds: i === 2 ? 0 : 38 + i * 5,
        scriptSummary: 'Simulated festive invitation call (Winter Heritage Gala).',
        transcript:
          i === 2
            ? []
            : [
                {
                  speaker: 'AI_AGENT',
                  timestampSec: 0,
                  text: `Warm greetings ${cust.fullName} from Royal Heritage Jewellers. You are invited to our Winter Heritage Gala.`,
                },
                {
                  speaker: 'CUSTOMER',
                  timestampSec: 12,
                  text: 'Please send me the details on WhatsApp.',
                },
              ],
        startedAt: daysAgo(19),
        endedAt: daysAgo(19),
      },
    });
    await prisma.message.create({
      data: {
        tenantId: tenant.id,
        customerId: cust.id,
        campaignId: festiveCampaign.id,
        channel: MessageChannel.WHATSAPP,
        provider: 'mock-whatsapp',
        externalMessageId: `SIM_WA_FEST_${i + 1}`,
        isSimulated: true,
        templateName: 'jewelwish_festive_gold_update',
        language: cust.preferredLanguage,
        body,
        status: MessageStatus.DELIVERED,
        sentAt: daysAgo(19),
        deliveredAt: daysAgo(19),
      },
    });
  }

  // 9. Audit Logs
  await prisma.auditLog.createMany({
    data: [
      {
        tenantId: tenant.id,
        userId: adminUser.id,
        action: 'TENANT_SEEDED',
        entityType: 'Tenant',
        entityId: tenant.id,
        metadata: { mode: 'SIMULATION_DEMO', customersCreated: customers.length },
        createdAt: daysAgo(20),
      },
      {
        tenantId: tenant.id,
        userId: adminUser.id,
        action: 'RATES_UPDATED',
        entityType: 'StoreRate',
        metadata: { gold24k: 7680, gold22k: 7040, gold18k: 5760, silver: 94.5, isSampleRate: true },
        createdAt: daysAgo(0),
      },
      {
        tenantId: tenant.id,
        userId: adminUser.id,
        action: 'CAMPAIGN_SIMULATED',
        entityType: 'Campaign',
        entityId: birthdayCampaign.id,
        metadata: { campaignName: birthdayCampaign.name, recipients: birthdayTargets.length },
        createdAt: daysAgo(5),
      },
    ],
  });

  console.log('Seed completed successfully:');
  console.log(`  Store:     ${tenant.name} (${tenant.slug})`);
  console.log(`  Admin:     ${adminUser.email}`);
  console.log(`  Customers: ${customers.length}`);
  console.log(`  Rates:     ${sampleRates.length} (sample rates)`);
  console.log(`  Offers:    ${offers.length}`);
  console.log(`  Campaigns: 4 (simulated)`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
