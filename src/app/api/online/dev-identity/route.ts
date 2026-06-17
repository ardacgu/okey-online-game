import { issueDevelopmentIdentity } from '@/online/server/dev-identity';
import { errorJson, okJson, readJson } from '@/online/server/http';
import { assertRecord, parseDisplayName } from '@/online/server/validation';

export async function POST(request: Request) {
  try {
    const body = assertRecord(await readJson(request));
    const identity = issueDevelopmentIdentity(parseDisplayName(body.displayName));

    return okJson({ ok: true, ...identity });
  } catch (error) {
    return errorJson(error);
  }
}
