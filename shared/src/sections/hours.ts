import { z } from 'zod';
import { defineSection, type FieldSpec } from './define';
import { headingField, text, time } from './schema-helpers';

export const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABELS: Record<Day, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

const daySchema = z
  .strictObject({ closed: z.boolean(), open: time, close: time })
  .refine((d) => d.closed || d.open < d.close, {
    message: 'Closing time must be after opening time',
    path: ['close'],
  });

export const hoursSection = defineSection({
  label: 'Opening hours',
  description: 'Opening and closing times for each day of the week, plus an optional note.',
  maxPerPage: 1,
  schema: z.strictObject({
    heading: text(80),
    days: z.strictObject({
      monday: daySchema,
      tuesday: daySchema,
      wednesday: daySchema,
      thursday: daySchema,
      friday: daySchema,
      saturday: daySchema,
      sunday: daySchema,
    }),
    note: text(200),
  }),
  defaults: {
    heading: 'Opening hours',
    days: Object.fromEntries(
      DAYS.map((d) => [d, { closed: false, open: '08:00', close: '17:00' }]),
    ) as Record<Day, { closed: boolean; open: string; close: string }>,
    note: '',
  },
  fields: [
    headingField,
    {
      kind: 'group',
      key: 'days',
      label: 'Days',
      fields: DAYS.map(
        (d): FieldSpec => ({
          kind: 'group',
          key: d,
          label: DAY_LABELS[d],
          layout: 'row',
          fields: [
            { kind: 'checkbox', key: 'closed', label: 'Closed' },
            { kind: 'time', key: 'open', label: 'Opens' },
            { kind: 'time', key: 'close', label: 'Closes' },
          ],
        }),
      ),
    },
    { kind: 'text', key: 'note', label: 'Note (optional)', placeholder: 'Closed on public holidays' },
  ],
  title: (p) => p.heading,
});
