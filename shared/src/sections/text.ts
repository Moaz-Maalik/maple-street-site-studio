import { z } from 'zod';
import { defineSection } from './define';
import { headingField, requiredText, text } from './schema-helpers';

export const textSection = defineSection({
  label: 'Text',
  description:
    'A heading with one or more paragraphs. Use for the about blurb, news, policies, pre-order details, and anything else that is mostly words.',
  schema: z.strictObject({
    heading: text(80),
    body: requiredText(2000, 'Add some text'),
  }),
  defaults: { heading: 'New section', body: 'Write something here.' },
  fields: [
    headingField,
    {
      kind: 'textarea',
      key: 'body',
      label: 'Text',
      help: 'Leave a blank line between paragraphs.',
    },
  ],
  title: (p) => p.heading,
});
