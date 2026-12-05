/** Small building blocks shared by the section schemas. */
import { z } from 'zod';
import type { FieldSpec } from './define';

export const text = (max: number) => z.string().max(max, `Keep this under ${max} characters`);
export const requiredText = (max: number, emptyMessage: string) => text(max).min(1, emptyMessage);

export const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time like 07:30 or 18:00');

export const headingField: FieldSpec = { kind: 'text', key: 'heading', label: 'Heading' };
