/**
 * The section catalog: the single source of truth for what a page can contain.
 *
 * Everything the owner can do by hand, and everything the assistant can do, is
 * bounded by these definitions. A new kind of section (or a new field on an
 * existing one) is a code change: add an entry here, add a renderer in
 * client/src/features/page/sections/ (TypeScript fails the build until you do), and
 * the editor form, the AI tool catalog and validation all pick it up.
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Form field specs: drive the generic manual editor and human-readable diffs.
// ---------------------------------------------------------------------------

interface BaseField {
  key: string;
  label: string;
  help?: string;
}

export type FieldSpec =
  | (BaseField & { kind: 'text' | 'textarea'; placeholder?: string })
  | (BaseField & { kind: 'time' })
  | (BaseField & { kind: 'checkbox' })
  | (BaseField & { kind: 'select'; options: { value: string; label: string }[] })
  | (BaseField & { kind: 'group'; fields: FieldSpec[]; layout?: 'row' })
  | (BaseField & {
      kind: 'list';
      itemLabel: string;
      /** Key used to name an item in change summaries ("Added: Pumpkin pie"). */
      itemTitleKey?: string;
      fields: FieldSpec[];
      newItem: Record<string, unknown>;
      maxItems: number;
      minItems?: number;
    });

export interface SectionDefinition<S extends z.ZodObject = z.ZodObject> {
  /** Name shown to the owner ("Opening hours"). */
  label: string;
  /** Shown in the "add a section" picker and in the assistant's catalog. */
  description: string;
  /** Optional cap on how many of this type a page may have. */
  maxPerPage?: number;
  schema: S;
  defaults: z.infer<S>;
  fields: FieldSpec[];
  /** Short name for one specific section, e.g. its heading. */
  title?: (props: z.infer<S>) => string;
}

function defineSection<S extends z.ZodObject>(def: SectionDefinition<S>): SectionDefinition<S> {
  return def;
}

// ---------------------------------------------------------------------------
// Reusable schema pieces
// ---------------------------------------------------------------------------

const text = (max: number) => z.string().max(max, `Keep this under ${max} characters`);
const requiredText = (max: number, emptyMessage: string) => text(max).min(1, emptyMessage);

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time like 07:30 or 18:00');

const daySchema = z
  .strictObject({ closed: z.boolean(), open: time, close: time })
  .refine((d) => d.closed || d.open < d.close, {
    message: 'Closing time must be after opening time',
    path: ['close'],
  });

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

const headingField: FieldSpec = { kind: 'text', key: 'heading', label: 'Heading' };

// ---------------------------------------------------------------------------
// Section types
// ---------------------------------------------------------------------------

const hero = defineSection({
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

const textSection = defineSection({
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

const menuItem = z.strictObject({
  name: requiredText(60, 'Every item needs a name'),
  description: text(200),
  price: text(30),
});

const menu = defineSection({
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

const gallery = defineSection({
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

const hours = defineSection({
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

const contact = defineSection({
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

const banner = defineSection({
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

export const sectionDefinitions = {
  hero,
  text: textSection,
  menu,
  gallery,
  hours,
  contact,
  banner,
};

export type SectionDefinitions = typeof sectionDefinitions;
export type SectionType = keyof SectionDefinitions;
export const SECTION_TYPES = Object.keys(sectionDefinitions) as [SectionType, ...SectionType[]];

export type PropsOf<T extends SectionType> = z.infer<SectionDefinitions[T]['schema']>;

/** A section on the page. Discriminated on `type`, so `props` narrows per type. */
export type Section<T extends SectionType = SectionType> = T extends SectionType
  ? { id: string; type: T; props: PropsOf<T> }
  : never;

export function isSectionType(value: string): value is SectionType {
  return Object.hasOwn(sectionDefinitions, value);
}

/** Type-erased access for generic code (validation, forms, diffs). */
export function getDefinition(type: SectionType): SectionDefinition {
  return sectionDefinitions[type] as unknown as SectionDefinition;
}

export function sectionTitle(section: Section): string {
  const def = getDefinition(section.type);
  const specific = def.title?.(section.props)?.trim();
  return specific ? specific : def.label;
}
