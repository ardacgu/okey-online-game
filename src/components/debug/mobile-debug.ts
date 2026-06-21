export function isMobileDebugEnabled(debugMobile: string | undefined, isDevelopment: boolean): boolean {
  return isDevelopment && debugMobile === '1';
}
