export type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'info' | 'accent';

/** CSS class that sets `--tone` / `--tone-bg` for a tone. */
export const toneClass = (tone: Tone = 'neutral') => `pp-tone-${tone}`;
