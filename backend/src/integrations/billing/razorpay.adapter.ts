import type { SaaSPlanCode } from '@jewelwish/shared';
import { env } from '../../config/env';

export interface ChangePlanResult {
  provider: string;
  isSimulated: boolean;
  externalSubscriptionId: string;
  status: 'ACTIVE';
}

export interface IBillingProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  readonly isSimulated: boolean;
  changeSubscriptionPlan(tenantId: string, planCode: SaaSPlanCode): Promise<ChangePlanResult>;
}

export class MockRazorpayBillingProvider implements IBillingProvider {
  public readonly name = 'mock-razorpay';
  public readonly isConfigured = true;
  public readonly isSimulated = true;

  async changeSubscriptionPlan(tenantId: string, planCode: SaaSPlanCode): Promise<ChangePlanResult> {
    return {
      provider: this.name,
      isSimulated: true,
      externalSubscriptionId: `sub_mock_${planCode.toLowerCase()}_${tenantId.slice(0, 8)}`,
      status: 'ACTIVE',
    };
  }
}

export class RazorpayBillingStub implements IBillingProvider {
  public readonly name = 'razorpay';
  public readonly isConfigured: boolean;
  public readonly isSimulated = false;

  constructor(keyId: string, keySecret: string) {
    this.isConfigured = Boolean(keyId && keySecret);
  }

  async changeSubscriptionPlan(_tenantId: string, _planCode: SaaSPlanCode): Promise<ChangePlanResult> {
    throw new Error(
      'Live Razorpay Subscriptions API is not yet enabled. Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET and map plan IDs to activate live UPI Autopay / card billing.',
    );
  }
}

export const billingProvider: IBillingProvider =
  env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
    ? new RazorpayBillingStub(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET)
    : new MockRazorpayBillingProvider();
