export interface QueueJob<TPayload = unknown> {
  id: string;
  name: string;
  payload: TPayload;
  scheduledAt: Date;
}

export interface IJobQueue {
  readonly driverName: string;
  enqueue<TPayload>(name: string, payload: TPayload): Promise<QueueJob<TPayload>>;
  process<TPayload>(name: string, handler: (job: QueueJob<TPayload>) => Promise<void>): void;
}

/**
 * Default zero-dependency in-process queue for local Windows MVP.
 * Does NOT require Redis or Docker.
 */
export class InProcessJobQueue implements IJobQueue {
  public readonly driverName = 'in-process';
  private handlers = new Map<string, (job: QueueJob<any>) => Promise<void>>();

  process<TPayload>(name: string, handler: (job: QueueJob<TPayload>) => Promise<void>): void {
    this.handlers.set(name, handler);
  }

  async enqueue<TPayload>(name: string, payload: TPayload): Promise<QueueJob<TPayload>> {
    const job: QueueJob<TPayload> = {
      id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      payload,
      scheduledAt: new Date(),
    };
    const handler = this.handlers.get(name);
    if (handler) {
      await handler(job);
    }
    return job;
  }
}

/**
 * Placeholder adapter showing where BullMQ + Redis will plug in when scaling
 * beyond a single Node.js instance.
 */
export class BullMQAdapterStub implements IJobQueue {
  public readonly driverName = 'bullmq-redis-stub';

  constructor(private readonly redisUrl: string) {}

  process<TPayload>(_name: string, _handler: (job: QueueJob<TPayload>) => Promise<void>): void {
    // Wire BullMQ Worker here when REDIS_URL is configured and bullmq is installed.
  }

  async enqueue<TPayload>(_name: string, _payload: TPayload): Promise<QueueJob<TPayload>> {
    throw new Error(
      `BullMQ adapter is not yet activated (REDIS_URL=${this.redisUrl ? 'set' : 'empty'}). Use InProcessJobQueue for local dev.`,
    );
  }
}
