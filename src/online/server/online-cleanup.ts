import { OnlineCleanupService, type OnlineCleanupPolicy } from '../application/online-cleanup-service';
import { getOnlineGameRepository } from '../repository/repository-factory';

export async function runOnlineCleanup(policy: OnlineCleanupPolicy = {}) {
  const service = new OnlineCleanupService(getOnlineGameRepository());

  return service.cleanup(policy);
}
