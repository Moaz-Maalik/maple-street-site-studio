import { z } from 'zod';
import { defineSection } from './define';
import { headingField, text } from './schema-helpers';

export const gallerySection = defineSection({
  label: 'Photos',
  description: 'A row of photos with captions. Photos are placeholders for now.',
  schema: z.strictObject({
    heading: text(80),
    photos: z
      .array(z.strictObject({ caption: text(80) }))
      .min(1, 'Add at least one photo')
      .max(12, 'At most 12 photos'),
  }),
  defaults: { heading: 'Photos', photos: [{ caption: 'Photo' }, { caption: 'Photo' }] },
  fields: [
    headingField,
    {
      kind: 'list',
      key: 'photos',
      label: 'Photos',
      itemLabel: 'photo',
      itemTitleKey: 'caption',
      maxItems: 12,
      minItems: 1,
      newItem: { caption: '' },
      fields: [{ kind: 'text', key: 'caption', label: 'Caption' }],
    },
  ],
  title: (p) => p.heading,
});
