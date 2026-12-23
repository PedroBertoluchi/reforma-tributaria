export const ordinal = (primeiro: string, segundo: string): number =>
  primeiro < segundo ? -1 : Number(primeiro > segundo);
