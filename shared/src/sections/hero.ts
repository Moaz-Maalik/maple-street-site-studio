import { z } from 'zod';
import { defineSection } from './define';
import { requiredText, text } from './schema-helpers';

export const heroSection = defineSection({
  label: 'Header',
  description: 'The big headline at the top of the page, a short tagline, and a main photo.',
  maxPerPage: 1,
  schema: z.strictObject({
    headline: requiredText(80, 'Add a headline'),
    tagline: text(200),
    photoCaption: text(80),
  }),
  defaults: { headline: 'Your headline here', tagline: '', photoCaption: 'Main photo' },
  fields: [
    { kind: 'text', key: 'headline', label: 'Headline' },
    { kind: 'textarea', key: 'tagline', label: 'Tagline' },
    {
      kind: 'text',
      key: 'photoCaption',
      label: 'Photo description',
      help: 'Photos are placeholders for now. Describe what the photo should show.',
    },
  ],
  title: (p) => p.headline,
});
