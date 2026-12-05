/** The sample bakery page: seeded on first run, and used by tests and the eval. */
import { PAGE_SCHEMA_VERSION, type PageDoc } from '../page';

export const SAMPLE_PAGE_ID = 'maple-street-bakery';
export const SAMPLE_BUSINESS_NAME = 'Maple Street Bakery';

const weekday = { closed: false, open: '07:00', close: '18:00' };

export function samplePage(): PageDoc {
  return {
    schemaVersion: PAGE_SCHEMA_VERSION,
    sections: [
      {
        id: 'hero',
        type: 'hero',
        props: {
          headline: 'Fresh from the oven, every morning',
          tagline:
            'Sourdough, pastries and seasonal pies, baked by hand on Maple Street since 2009.',
          photoCaption: 'Golden loaves cooling on the front counter',
        },
      },
      {
        id: 'about',
        type: 'text',
        props: {
          heading: 'About us',
          body:
            'Maple Street Bakery is a small, family-run bakery located in the heart of the neighborhood. We have been in operation since 2009 and we produce a wide range of baked goods on the premises each day, including breads, pastries, cakes and pies.\n\nOur ingredients are sourced from local suppliers wherever possible. Our sourdough is made with a starter that is over ten years old. We also take custom orders for birthdays, weddings and other events, which can be arranged by contacting us at least one week in advance.',
        },
      },
      {
        id: 'menu',
        type: 'menu',
        props: {
          heading: 'Our menu',
          intro: 'Baked fresh every day. Ask at the counter about today’s specials.',
          items: [
            { name: 'Country sourdough', description: 'Our signature loaf, 24-hour ferment', price: '$8.00' },
            { name: 'Butter croissant', description: 'Flaky, all-butter, laminated in-house', price: '$4.25' },
            { name: 'Cinnamon roll', description: 'With brown-butter glaze', price: '$4.75' },
            { name: 'Apple pie (whole)', description: 'Local apples, lattice top', price: '$28.00' },
            { name: 'Drip coffee', description: '', price: '$2.75' },
          ],
        },
      },
      {
        id: 'photos',
        type: 'gallery',
        props: {
          heading: 'From our kitchen',
          photos: [
            { caption: 'Morning bake' },
            { caption: 'Croissants, fresh out of the oven' },
            { caption: 'Our storefront on Maple Street' },
          ],
        },
      },
      {
        id: 'hours',
        type: 'hours',
        props: {
          heading: 'Opening hours',
          days: {
            monday: weekday,
            tuesday: weekday,
            wednesday: weekday,
            thursday: weekday,
            friday: weekday,
            saturday: { closed: false, open: '08:00', close: '16:00' },
            sunday: { closed: true, open: '08:00', close: '14:00' },
          },
          note: 'Closed on public holidays.',
        },
      },
      {
        id: 'contact',
        type: 'contact',
        props: {
          heading: 'Visit or call',
          phone: '(555) 014-2290',
          email: 'hello@maplestreetbakery.example',
          address: '214 Maple Street\nSpringfield',
          instagram: '@maplestreetbakery',
        },
      },
    ],
  };
}
