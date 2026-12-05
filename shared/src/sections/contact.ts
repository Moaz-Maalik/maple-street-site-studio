import { z } from 'zod';
import { defineSection } from './define';
import { headingField, text } from './schema-helpers';

export const contactSection = defineSection({
  label: 'Contact',
  description: 'Phone, email, address and Instagram handle.',
  maxPerPage: 1,
  schema: z.strictObject({
    heading: text(80),
    phone: text(30),
    email: z.union([z.literal(''), z.email('That does not look like an email address')]),
    address: text(200),
    instagram: text(60),
  }),
  defaults: { heading: 'Contact us', phone: '', email: '', address: '', instagram: '' },
  fields: [
    headingField,
    { kind: 'text', key: 'phone', label: 'Phone' },
    { kind: 'text', key: 'email', label: 'Email' },
    { kind: 'textarea', key: 'address', label: 'Address' },
    { kind: 'text', key: 'instagram', label: 'Instagram', placeholder: '@yourbakery' },
  ],
  title: (p) => p.heading,
});
