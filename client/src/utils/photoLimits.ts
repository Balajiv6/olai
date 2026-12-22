/** Profile photo limits: the picture is stored inline in the data document, so it must stay small and be a real image. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/heic', 'image/heif'];

export type PhotoIssue = 'type' | 'size';

/** Null when the file can be used as a profile photo. SVG is refused on purpose. */
export function photoIssue(file: Pick<File, 'type' | 'size'>): PhotoIssue | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'type';
  if (file.size > MAX_PHOTO_BYTES) return 'size';
  return null;
}
