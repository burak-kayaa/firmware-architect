// The name the player gives the system.

export const NAME_MAX = 28;

/** One line, no control characters or halves of emoji, at most NAME_MAX characters. */
export const cleanName = (name: string): string =>
  [...name.replace(/[\p{Cc}\p{Cs}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
