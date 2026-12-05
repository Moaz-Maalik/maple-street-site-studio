import { z } from 'zod';
import { defineSection } from './define';
import { requiredText } from './schema-helpers';

export const bannerSection = defineSection({
  label: 'Announcement banner',
  description: 'One short, eye-catching line, such as a holiday closure or a special offer.',
  schema: z.strictObject({
    message: requiredText(160, 'Add a message'),
    style: z.enum(['highlight', 'subtle']),
  }),
  defaults: { message: 'Something new is happening!', style: 'highlight' },
  fields: [
    { kind: 'text', key: 'message', label: 'Message' },
    {
      kind: 'select',
      key: 'style',
      label: 'Style',
      options: [
        { value: 'highlight', label: 'Bold' },
        { value: 'subtle', label: 'Quiet' },
      ],
    },
  ],
  title: (p) => p.message,
});
