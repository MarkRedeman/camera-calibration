import type { KeyboardEvent } from 'react';

/** Arrow navigation for sibling radio buttons and tabs, skipping disabled choices. */
export function moveChoice(event: KeyboardEvent<HTMLButtonElement>) {
  const button = event.currentTarget;
  const options = Array.from(button.parentElement?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? []);
  const index = options.indexOf(button);
  if (index < 0) return;
  let next: number;
  switch (event.key) {
    case 'ArrowRight': case 'ArrowDown': next = (index + 1) % options.length; break;
    case 'ArrowLeft': case 'ArrowUp': next = (index + options.length - 1) % options.length; break;
    case 'Home': next = 0; break;
    case 'End': next = options.length - 1; break;
    default: return;
  }
  event.preventDefault();
  options[next]?.focus();
  options[next]?.click();
}
