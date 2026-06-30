import { validateShopPurchaseRequest } from '@/online/shop/shop-purchase-contracts';

export async function POST(request: Request): Promise<Response> {
  const body = await readRequestBody(request);
  const validation = validateShopPurchaseRequest(body);

  if (!validation.ok) {
    return Response.json(
      {
        ok: false,
        error: validation.error,
      },
      { status: 400 },
    );
  }

  return Response.json(
    {
      ok: false,
      error: 'SERVER_ERROR',
      message: 'Online shop purchases are not enabled yet.',
    },
    { status: 501 },
  );
}

async function readRequestBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
