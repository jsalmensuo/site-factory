import { z } from 'zod'

/* ================================================================
   SCHEMA.TS
   packages/core/src/lib/schema.ts

   Responsibilities:
     - Validate site.json structure
     - Set sensible defaults
     - Export types for everything

   NOT responsible for:
     - Resolving action fields (loadConfig does this)
     - CSS token resolution (components use var() directly)
     - Business data injection (loadConfig does this)
     - Any logic that needs cross-field or external data
================================================================ */


/* ================================================================
   PRIMITIVES
================================================================ */

/* ---- LINK ----
 * A navigational destination.
 * href   — literal URL or path
 * action — resolved by loadConfig into a href:
 *           phone → tel:+358...
 *           email → mailto:info@...
 *           maps  → https://maps.google.com/?q=...
 */
export const LinkSchema = z.object({
  label:  z.string(),
  href:   z.string().optional(),
  action: z.enum(['phone', 'email', 'maps']).optional(),
}).refine(
  d => d.href !== undefined || d.action !== undefined,
  'Link must have either href or action'
)

/* ---- BUTTON ----
 * A link with visual intent.
 * type controls appearance, independent of action.
 */
export const ButtonSchema = z.object({
  label:  z.string(),
  href:   z.string().optional(),
  action: z.enum(['phone', 'email', 'maps']).optional(),
  type:   z.enum(['primary', 'outline', 'ghost']).default('primary'),
}).refine(
  d => d.href !== undefined || d.action !== undefined,
  'Button must have either href or action'
)

/* ---- IMAGE ----
 * A single image.
 * action: 'og' resolved by loadConfig to seo.og.image
 * sizes  — passed to the img sizes attribute for responsive loading
 * eager  — true for above-the-fold images
 */
export const ImageSchema = z.object({
  src:    z.string().optional(),
  alt:    z.string(),
  action: z.enum(['og']).optional(),
  fit:    z.enum(['cover', 'contain', 'auto']).default('cover'),
  sizes:  z.string().default('(min-width: 768px) 50vw, 100vw'),
  eager:  z.boolean().default(false),
}).refine(
  d => d.src !== undefined || d.action !== undefined,
  'Image must have either src or action'
)

/* ---- BACKGROUND ----
 * What sits behind a container section.
 * none  — transparent
 * color — solid color, hex or token name (primary, accent, text, bg)
 *         token names are kept as-is — components use var(--color-*)
 * image — full bleed with optional dark overlay
 */
export const BackgroundSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('none'),
  }),
  z.object({
    type:  z.literal('color'),
    value: z.string(), // hex or token: primary | accent | text | bg
  }),
  z.object({
    type:    z.literal('image'),
    src:     z.string().optional(),
    alt:     z.string().default(''),
    action:  z.enum(['og']).optional(),
    overlay: z.number().min(0).max(1).default(0.4),
    fit:     z.enum(['cover', 'contain']).default('cover'),
  }),
])

/* ---- LAYOUT ----
 * Positional and spacing instructions for a container section.
 * type      — arrangement of children
 * minHeight — how tall the section is
 * gap       — space between columns or cards
 * align     — cross-axis alignment of content
 */
export const LayoutSchema = z.object({
  type:      z.enum(['stack', 'split', 'grid']).default('stack'),
  minHeight: z.enum(['full', 'medium', 'compact', 'auto']).default('auto'),
  gap:       z.enum(['tight', 'default', 'loose']).default('default'),
  align:     z.enum(['start', 'center', 'end']).default('center'),
})

/* ---- HEADING LEVEL ----
 * Controls which HTML heading element renders.
 * Set explicitly in site.json when semantic level matters.
 * Defaults differ per section — Hero defaults h1, others h2.
 */
export const HeadingLevelSchema = z.enum(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])


/* ================================================================
   COLUMN SCHEMAS
   Each exported individually for ColumnRenderer typing.
   Added to the Column union at the bottom of this section.
================================================================ */

export const ContentColumnSchema = z.object({
  type:         z.literal('content'),
  headingLevel: HeadingLevelSchema.optional(),
  headline:     z.string().optional(),
  subheadline:  z.string().optional(),
  text:         z.string().optional(),
  cta:          ButtonSchema.optional(),
  textAlign:    z.enum(['left', 'center', 'right']).default('left'),
})

export const ImageColumnSchema = z.object({
  type:  z.literal('image'),
  image: ImageSchema,
})

export const BlankColumnSchema = z.object({
  type: z.literal('blank'),
})

export const ContactColumnSchema = z.object({
  type:    z.literal('contact'),
  heading: z.string().optional(),
  // Renders: business.phone + email + address + maps link
  // All values injected by loadConfig — nothing to configure here
})

export const HoursColumnSchema = z.object({
  type:    z.literal('hours'),
  heading: z.string().optional(),
  // Renders: business.hours automatically
})

export const BrandColumnSchema = z.object({
  type:    z.literal('brand'),
  heading: z.string().optional(),
  // Renders: business.name + tagline + social links
})

export const NavColumnSchema = z.object({
  type:    z.literal('nav'),
  heading: z.string().optional(),
  links:   z.array(LinkSchema),
})

export const CtaColumnSchema = z.object({
  type:    z.literal('cta'),
  heading: z.string().optional(),
  text:    z.string().optional(),
  button:  ButtonSchema,
})

export const TextColumnSchema = z.object({
  type:    z.literal('text'),
  heading: z.string().optional(),
  content: z.string(),
})

// Union of every column type.
// ColumnRenderer and container sections import this.
export type Column =
  | z.infer<typeof ContentColumnSchema>
  | z.infer<typeof ImageColumnSchema>
  | z.infer<typeof BlankColumnSchema>
  | z.infer<typeof ContactColumnSchema>
  | z.infer<typeof HoursColumnSchema>
  | z.infer<typeof BrandColumnSchema>
  | z.infer<typeof NavColumnSchema>
  | z.infer<typeof CtaColumnSchema>
  | z.infer<typeof TextColumnSchema>


/* ================================================================
   SECTION SCHEMAS
   Each exported individually for component prop typing.
   All added to SectionSchema discriminated union below.

   Container sections — have background + layout + columns
   List sections      — have background + layout + title + items
   Simple sections    — have only what they need
================================================================ */

/* ---- HERO ---- */
export const HeroSectionSchema = z.object({
  component:    z.literal('Hero'),
  background:   BackgroundSchema.default({ type: 'none' }),
  layout:       LayoutSchema.default({
    type:      'stack',
    minHeight: 'full',
    gap:       'default',
    align:     'center',
  }),
  columns: z.array(
    z.discriminatedUnion('type', [
      ContentColumnSchema.extend({
        headingLevel: HeadingLevelSchema.default('h1')
    }),
      ImageColumnSchema,
      BlankColumnSchema,
    ])
  ).min(1).max(2),
})

/* ---- CTA ---- */
export const CTASectionSchema = z.object({
  component:  z.literal('CTA'),
  background: BackgroundSchema.default({ type: 'color', value: 'primary' }),
  layout:     LayoutSchema.default({
    type:      'stack',
    minHeight: 'compact',
    gap:       'default',
    align:     'center',
  }),
  columns: z.array(
    z.discriminatedUnion('type', [
      ContentColumnSchema,
      BlankColumnSchema,
    ])
  ).min(1).max(2),
})

/* ---- SERVICES ---- */
export const ServicesSectionSchema = z.object({
  component:  z.literal('Services'),
  background: BackgroundSchema.default({ type: 'none' }),
  layout:     LayoutSchema.default({
    type:      'grid',
    minHeight: 'auto',
    gap:       'default',
    align:     'start',
  }),
  title: z.string().optional(),
  items: z.array(z.object({
    name:        z.string(),
    description: z.string().optional(),
    image:       ImageSchema.optional(),
    button:      ButtonSchema.optional(),
  })),
})

/* ---- PRICING ---- */
export const PricingSectionSchema = z.object({
  component:  z.literal('Pricing'),
  background: BackgroundSchema.default({ type: 'none' }),
  layout:     LayoutSchema.default({
    type:      'grid',
    minHeight: 'auto',
    gap:       'default',
    align:     'start',
  }),
  title: z.string().optional(),
  items: z.array(z.object({
    name:        z.string(),
    price:       z.string(),
    description: z.string().optional(),
    features:    z.array(z.string()),
    highlighted: z.boolean().default(false),
    button:      ButtonSchema,
  })),
})

/* ---- HOURS ---- */
export const HoursSectionSchema = z.object({
  component: z.literal('Hours'),
  title:     z.string().default('Opening Hours'),
})

/* ---- CONTACT FORM ---- */
export const ContactFormSectionSchema = z.object({
  component: z.literal('ContactForm'),
  title:     z.string().default('Get in touch'),
  actionUrl: z.string().default('/api/contact'),
})

/* ---- MAP ---- */
export const MapSectionSchema = z.object({
  component: z.literal('Map'),
  title:     z.string().default('Find us'),
  embedUrl:  z.string().url().optional(),
  // if embedUrl omitted, derived from business.location in loadConfig
})

/* ---- RICHTEXT ---- */
export const RichTextSectionSchema = z.object({
  component: z.literal('RichText'),
  title:     z.string().optional(),
  content:   z.string(),
  layout:    LayoutSchema.optional(),
})

// The main section union — drives SectionRenderer
export const SectionSchema = z.discriminatedUnion('component', [
  HeroSectionSchema,
  CTASectionSchema,
  ServicesSectionSchema,
  PricingSectionSchema,
  HoursSectionSchema,
  ContactFormSectionSchema,
  MapSectionSchema,
  RichTextSectionSchema,
])

// Individual section types for component prop typing
export type HeroSection        = z.infer<typeof HeroSectionSchema>
export type CTASection         = z.infer<typeof CTASectionSchema>
export type ServicesSection    = z.infer<typeof ServicesSectionSchema>
export type PricingSection     = z.infer<typeof PricingSectionSchema>
export type HoursSection       = z.infer<typeof HoursSectionSchema>
export type ContactFormSection = z.infer<typeof ContactFormSectionSchema>
export type MapSection         = z.infer<typeof MapSectionSchema>
export type RichTextSection    = z.infer<typeof RichTextSectionSchema>
export type Section            = z.infer<typeof SectionSchema>


/* ================================================================
   VERSION
================================================================ */

const VersionSchema = z.literal('1.0')


/* ================================================================
   THEME
================================================================ */

export const ThemeSchema = z.object({
  primaryColor: z.string(),
  accentColor:  z.string().optional(),
  textColor:    z.string().default('#111111'),
  bgColor:      z.string().default('#ffffff'),
  fontHeading:  z.string().default('Inter'),
  fontBody:     z.string().default('Inter'),
  typeScale:    z.enum(['compact', 'default', 'large']).default('default'),
  radius:       z.enum(['none', 'sm', 'md', 'lg']).default('md'),
  density:      z.enum(['tight', 'default', 'loose']).default('default'),
  shadow:       z.enum(['none', 'sm', 'md', 'lg']).default('sm'),
  borderWidth:  z.enum(['none', 'thin', 'medium', 'thick']).default('thin'),
})


/* ================================================================
   BUSINESS
================================================================ */

export const BusinessSchema = z.object({
  name:     z.string(),
  url:      z.string().url('Must include https://'),
  tagline:  z.string().optional(),
  phone:    z.string().optional(),
  email:    z.string().email().optional(),
  address: z.object({
    street:   z.string(),
    city:     z.string(),
    postcode: z.string(),
    country:  z.string().length(2, 'Use 2-letter country code: FI, SE, GB'),
  }).optional(),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }).optional(),
  hours: z.array(z.object({
    days:  z.string(),
    open:  z.string(),
    close: z.string(),
  })).optional(),
  social: z.object({
    facebook:  z.string().url().optional(),
    instagram: z.string().url().optional(),
  }).optional(),
})


/* ================================================================
   NAV
================================================================ */

export const LogoSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('text'),
    text: z.string(),
    href: z.string().default('/'),
  }),
  z.object({
    type: z.literal('image'),
    src:  z.string(),
    alt:  z.string(),
    href: z.string().default('/'),
  }),
])

export const NavSchema = z.object({
  logo:   LogoSchema.optional(),
  layout: z.enum(['links-left', 'links-center', 'links-right']).default('links-right'),
  links:  z.array(LinkSchema),
  cta:    ButtonSchema.optional(),
})


/* ================================================================
   FOOTER
================================================================ */

export const FooterSchema = z.object({
  columns: z.array(
    z.discriminatedUnion('type', [
      BrandColumnSchema,
      NavColumnSchema,
      ContactColumnSchema,
      HoursColumnSchema,
      CtaColumnSchema,
      TextColumnSchema,
    ])
  ).min(1).max(4),

  bottomBar: z.object({
    copyright:  z.string().optional(),
    showSocial: z.boolean().default(false),
    links:      z.array(LinkSchema).default([]),
  }).default({
    showSocial: false,
    links:      [],
  }),
})


/* ================================================================
   SEO
================================================================ */

export const PageSeoSchema = z.object({
  pageTitle: z.string()
    .min(5,  'Page title too short')
    .max(40, 'Page title too long — business name appended automatically'),
  description: z.string()
    .min(120, 'Description too short — aim for 120–160 chars')
    .max(160, 'Description too long — truncated in SERPs'),
  breadcrumbs: z.array(z.object({
    name: z.string(),
    url:  z.string(),
  })).default([]),
})

export const SeoSchema = z.object({
  titleTemplate:      z.string().default('{pageTitle} — {businessName}'),
  defaultDescription: z.string()
    .min(120, 'Default description too short')
    .max(160, 'Default description too long'),
  canonicalBase: z.string().url('Must include https://'),
  locale:        z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/, 'Use ISO format: fi, en, en-US'),
  og: z.object({
    image:       z.string().url(),
    imageAlt:    z.string().min(1, 'OG image alt text required'),
    imageWidth:  z.literal(1200).default(1200),
    imageHeight: z.literal(630).default(630),
  }),
  jsonLd: z.discriminatedUnion('type', [
    z.object({
      type:            z.literal('LocalBusiness'),
      priceRange:      z.enum(['€', '€€', '€€€', '€€€€']).optional(),
      aggregateRating: z.object({
        ratingValue: z.string(),
        reviewCount: z.string(),
      }).optional(),
    }),
    z.object({
      type:          z.literal('Restaurant'),
      servesCuisine: z.string(),
      priceRange:    z.enum(['€', '€€', '€€€', '€€€€']).optional(),
      aggregateRating: z.object({
        ratingValue: z.string(),
        reviewCount: z.string(),
      }).optional(),
    }),
  ]),
  robots: z.object({
    index:  z.boolean().default(true),
    follow: z.boolean().default(true),
  }).default({ index: true, follow: true }),
  verification: z.object({
    google: z.string().optional(),
    bing:   z.string().optional(),
  }).optional(),
})


/* ================================================================
   PAGE
================================================================ */

const PageSchema = z.object({
  seo:      PageSeoSchema,
  sections: z.array(SectionSchema),
})


/* ================================================================
   ROOT CONFIG
================================================================ */

export const SiteConfigSchema = z.object({
  version:  VersionSchema,
  business: BusinessSchema,
  theme:    ThemeSchema,
  nav:      NavSchema,
  footer:   FooterSchema,
  seo:      SeoSchema,
  pages: z.object({
    home: PageSchema,
  }).catchall(PageSchema.optional()),
})


/* ================================================================
   EXPORTS
================================================================ */

export type SiteConfig = z.infer<typeof SiteConfigSchema>
export type Theme      = z.infer<typeof ThemeSchema>
export type PageSeo    = z.infer<typeof PageSeoSchema>
export type Nav        = z.infer<typeof NavSchema>
export type Logo       = z.infer<typeof LogoSchema>
export type Business   = z.infer<typeof BusinessSchema>
export type Footer     = z.infer<typeof FooterSchema>
export type Seo        = z.infer<typeof SeoSchema>
export type Link       = z.infer<typeof LinkSchema>
export type Button     = z.infer<typeof ButtonSchema>
export type Image      = z.infer<typeof ImageSchema>
export type Background = z.infer<typeof BackgroundSchema>
export type Layout     = z.infer<typeof LayoutSchema>