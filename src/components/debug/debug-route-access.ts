export function canUseDebugRoutes(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.ENABLE_DEBUG_ROUTES === '1';
}
