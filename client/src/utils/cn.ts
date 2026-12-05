/** Join class names, skipping empty ones: cn('btn', isPrimary && 'btn--primary'). */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
