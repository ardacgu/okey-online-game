import { OnlineGameService } from '../application/online-game-service';
import { getOnlineGameRepository } from '../repository/repository-factory';

const globalService = globalThis as typeof globalThis & {
  __okeyOnlineGameService?: OnlineGameService;
};

export function getOnlineGameService(): OnlineGameService {
  globalService.__okeyOnlineGameService ??= new OnlineGameService(getOnlineGameRepository());

  return globalService.__okeyOnlineGameService;
}
