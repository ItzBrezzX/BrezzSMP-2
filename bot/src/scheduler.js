import { deleteDoneMessage } from './reportManager.js';

export class DeletionScheduler {
  constructor(client, config) { this.client = client; this.config = config; this.timers = new Map(); }
  schedule(ticketId, messageId, deleteAt) {
    this.cancel(ticketId);
    const delay = Math.max(0, Date.parse(deleteAt) - Date.now());
    const timer = setTimeout(async () => {
      this.timers.delete(ticketId);
      try {
        const result = await deleteDoneMessage(this.client, this.config, messageId, ticketId);
        if (!result.deleted && !result.skipped) console.error(`Deletion was not completed for ${ticketId}.`);
      } catch (error) {
        console.error(`Scheduled deletion failed for ${ticketId}:`, error.message);
        this.schedule(ticketId, messageId, new Date(Date.now() + 60_000).toISOString());
      }
    }, Math.min(delay, 2147483647));
    timer.unref?.();
    this.timers.set(ticketId, timer);
  }
  cancel(ticketId) { const timer = this.timers.get(ticketId); if (timer) clearTimeout(timer); this.timers.delete(ticketId); }
  stop() { for (const timer of this.timers.values()) clearTimeout(timer); this.timers.clear(); }
}
