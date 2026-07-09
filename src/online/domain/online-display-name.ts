export function generateGuestDisplayName(random = Math.random): string {
  const suffix = Math.floor(random() * 9000) + 1000;

  return 'Spieler ' + suffix;
}
