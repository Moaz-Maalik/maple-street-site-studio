import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

type Tone = 'neutral' | 'added' | 'removed' | 'updated' | 'moved' | 'current' | 'undone';

export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cn('pill', tone !== 'neutral' && `pill--${tone}`)}>{children}</span>;
}
