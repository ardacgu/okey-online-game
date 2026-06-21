export function isMobileDebugEnabled(debugMobile: string | undefined, isDevelopment: boolean): boolean {
  return isDevelopment && debugMobile === '1';
}

export function isDevelopmentDebugEnabled(isDevelopment: boolean): boolean {
  return isDevelopment;
}
