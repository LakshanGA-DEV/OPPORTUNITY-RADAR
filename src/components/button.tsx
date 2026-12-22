'use client';

import { useSyncExternalStore, type ComponentProps } from 'react';

const never = () => () => {};

/** False in the HTML the server sends, true once this page can respond to clicks. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false);

/**
 * For every button that needs JavaScript. It stays disabled until the page is ready, because a click before
 * that is lost, and an early form submit would make the browser put the fields (private notes) in the address.
 * Browsers also refuse to submit with the Enter key while a form's submit button is disabled.
 *
 * While work is running (`disabled`), it ignores clicks but stays focusable, so keyboard users keep their place.
 */
export function Button({ disabled, onClick, ...props }: ComponentProps<'button'>) {
  const ready = useReady();
  return <button {...props} disabled={!ready} aria-disabled={disabled || undefined} onClick={(e) => { if (disabled) e.preventDefault(); else onClick?.(e); }} />;
}
