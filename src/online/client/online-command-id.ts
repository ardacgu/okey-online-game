export function createOnlineCommandId(randomUuid: (() => string) | null = globalThis.crypto?.randomUUID?.bind(globalThis.crypto) ?? null): string {
  return randomUuid?.() ?? 'client-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}
