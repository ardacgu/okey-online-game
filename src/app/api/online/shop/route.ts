import { getStaticShopReadModel } from '@/online/shop/shop-read-service';

export function GET(): Response {
  return Response.json(getStaticShopReadModel());
}
