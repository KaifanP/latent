type Job = () => Promise<void>;

const queue: Job[] = [];
let processing = false;

export function enqueueIngest(job: Job): void {
  queue.push(job);
  void drain();
}

export function pendingIngestJobs(): number {
  return queue.length + (processing ? 1 : 0);
}

async function drain(): Promise<void> {
  if (processing) return;
  processing = true;
  while (queue.length > 0) {
    const job = queue.shift();
    if (!job) break;
    try {
      await job();
    } catch (err) {
      console.error("[ingest-queue] job failed", err);
    }
  }
  processing = false;
}
