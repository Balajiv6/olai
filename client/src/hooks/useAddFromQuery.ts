import { useActionFromQuery } from './useActionFromQuery';

/** Opens a page's add form once when the URL has `?add=1` (used by the dashboard quick-add), then clears the param. */
export function useAddFromQuery(openAdd: () => void): void {
  useActionFromQuery('add', openAdd);
}
