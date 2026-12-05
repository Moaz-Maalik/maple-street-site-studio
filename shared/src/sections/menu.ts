import { z } from 'zod';
import { defineSection } from './define';
import { headingField, requiredText, text } from './schema-helpers';

const menuItem = z.strictObject({
  name: requiredText(60, 'Every item needs a name'),
  description: text(200),
  price: text(30),
});

export const menuSection = defineSection({
  label: 'Menu',
  description: 'A list of items, each with a name, an optional description and a price.',
  schema: z.strictObject({
    heading: text(80),
    intro: text(300),
    items: z.array(menuItem).max(50, 'A menu can have at most 50 items'),
  }),
  defaults: {
    heading: 'Menu',
    intro: '',
    items: [{ name: 'New item', description: '', price: '' }],
  },
  fields: [
    headingField,
    { kind: 'textarea', key: 'intro', label: 'Intro (optional)' },
    {
      kind: 'list',
      key: 'items',
      label: 'Items',
      itemLabel: 'item',
      itemTitleKey: 'name',
      maxItems: 50,
      newItem: { name: '', description: '', price: '' },
      fields: [
        { kind: 'text', key: 'name', label: 'Name' },
        { kind: 'text', key: 'description', label: 'Description' },
        { kind: 'text', key: 'price', label: 'Price', placeholder: '$4.50' },
      ],
    },
  ],
  title: (p) => p.heading,
});
