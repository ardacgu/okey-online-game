import { OnlineGameService } from '../application/online-game-service';
import { getInMemoryOnlineGameRepository } from '../repository/in-memory-online-game-repository';

const globalService = globalThis as typeof globalThis & {
  __okeyOnlineGameService?: OnlineGameService;
};

export function getOnlineGameService(): OnlineGameService {
  globalService.__okeyOnlineGameService ??= new OnlineGameService(getInMemoryOnlineGameRepository());

  return globalService.__okeyOnlineGameService;
}
