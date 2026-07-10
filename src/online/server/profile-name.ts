import { OnlineGameError } from '../domain/errors';

export type FixedProfileName = Readonly<{
  displayName: string;
  normalizedName: string;
}>;

export const fixedProfileNameMinLength = 3;
export const fixedProfileNameMaxLength = 16;

const lettersAndNumbersPattern = /^[\p{L}\p{N}]+$/u;

export function parseFixedProfileName(value: unknown): FixedProfileName {
  if (typeof value !== 'string') {
    throw new OnlineGameError('VALIDATION_ERROR', 'Bitte gib einen Spielernamen an.');
  }

  const displayName = value.trim();
  const length = Array.from(displayName).length;

  if (length < fixedProfileNameMinLength || length > fixedProfileNameMaxLength) {
    throw new OnlineGameError(
      'VALIDATION_ERROR',
      `Der Spielername muss ${fixedProfileNameMinLength} bis ${fixedProfileNameMaxLength} Zeichen lang sein.`,
    );
  }

  if (!lettersAndNumbersPattern.test(displayName)) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Nur Buchstaben und Zahlen sind erlaubt.');
  }

  return {
    displayName,
    normalizedName: displayName.toLocaleLowerCase('de-DE'),
  };
}
