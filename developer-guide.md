# Site Factory — Developer Guide

**Who this is for:** A junior developer joining the project who needs to understand how to add components, variants, pages, tokens, and schema fields without breaking existing customer sites.

**The golden rule:** Every visual decision lives in `site.json`. Every structural decision lives in a component file. Never mix them.

---

## Table of Contents

1. [How the system fits together](#1-how-the-system-fits-together)
2. [The five files you touch most](#2-the-five-files-you-touch-most)
3. [How the schema works](#3-how-the-schema-works)
4. [Complete walkthrough — adding the Hero component](#4-complete-walkthrough--adding-the-hero-component)
5. [Adding a component variant](#5-adding-a-component-variant)
6. [How tokens and theme work](#6-how-tokens-and-theme-work)
7. [Adding a new page](#7-adding-a-new-page)
8. [Adding a new token scale](#8-adding-a-new-token-scale)
9. [Adding a new customer site](#9-adding-a-new-customer-site)
10. [Rules and things to never do](#10-rules-and-things-to-never-do)
11. [Common mistakes and how to fix them](#11-common-mistakes-and-how-to-fix-them)

---

## 1. How the system fits together

Before touching any file, understand this flow. Every feature you add follows it.

```
site.json
  │
  │  loadConfig() reads and validates with Zod
  ▼
schema.ts  ← defines what site.json is allowed to contain
  │
  │  if validation fails → build stops with a clear error
  │  if validation passes → typed SiteConfig object
  ▼
index.astro  ← loads config, maps sections array
  │
  ▼
SectionRenderer.astro  ← reads component name, picks the right file
  │
  ▼
Component file  ← receives typed props, reads token variables, renders HTML
  │
  ▼
Base.astro  ← wraps everything in <html>, injects theme tokens, handles SEO
  │
  ▼
Astro builds → pure HTML + ~8kb CSS + optional lazy React island
  │
  ▼
Cloudflare edge → delivered in under 200ms globally
```

### What lives where

```
packages/core/src/
  lib/
    schema.ts       The contract. Defines every field in site.json.
    config.ts       Reads site.json and runs it through the schema.
  components/
    astro/          Static components. Zero JavaScript. Pure HTML output.
    islands/        React components. Interactive. Load lazily on scroll.
    ui/             shadcn primitives. Building blocks for islands.
  layouts/
    Base.astro      The HTML shell. Every page uses this. Never has content.
  styles/
    tokens.css      CSS variable scales for spacing, radius, shadow, type.
    global.css      Imports Tailwind and tokens. Base body styles.

customers/
  _template/
    site.json       The only file that defines a customer site.
    src/pages/      One .astro file per page. Always 3 lines.
    public/images/  Customer images.
```

---

## 2. The five files you touch most

When you add or change anything, you will almost always touch these files in this order:

### 1. `packages/core/src/lib/schema.ts`
Define what the new feature is allowed to contain. This is always first — if you don't define it here the build will reject it.

### 2. `customers/_template/site.json`
Add the new feature's data to the template config. This proves the schema works and gives you something to develop against.

### 3. `packages/core/src/components/astro/ComponentName.astro` (or `.tsx` for islands)
Build the component that renders the data.

### 4. `packages/core/src/components/SectionRenderer.astro`
Register the component so the renderer knows it exists.

### 5. `packages/core/src/styles/tokens.css` (only when adding new token scales)
Add new CSS variable definitions if the component needs a token that doesn't exist yet.

---

## 3. How the schema works

The schema is the most important file in the project. It is written using a library called **Zod**, which lets you describe the shape of data in TypeScript and then validate real data against that description at runtime.

### Basic Zod concepts

```typescript
// z.string() means this must be a string
const name = z.string()

// z.string().optional() means it can be a string or absent
const tagline = z.string().optional()

// z.string().default('hello') means if absent, use 'hello'
const greeting = z.string().default('hello')

// z.enum([...]) means only these specific values are allowed
const size = z.enum(['sm', 'md', 'lg'])

// z.object({}) groups multiple fields together
const address = z.object({
  street: z.string(),
  city:   z.string(),
})

// z.array(...) means a list of the given type
const links = z.array(z.object({
  label: z.string(),
  href:  z.string(),
}))
```

### What Zod does at build time

When `loadConfig()` runs, it calls `SiteConfigSchema.parse(rawJson)`. If the JSON doesn't match the schema, Zod throws an error like this:

```
ZodError: pages.home.sections[0].headline — Required
```

The build stops. Nothing broken deploys. The developer fixes the JSON and rebuilds.

This is intentional. The schema is the quality gate.

### The discriminated union — how sections work

Sections use a special Zod pattern called a **discriminated union**. This means each section object has a `component` field that tells TypeScript exactly which other fields to expect.

```typescript
const SectionSchema = z.discriminatedUnion('component', [
  z.object({
    component: z.literal('Hero'),   // if component is "Hero"...
    headline:  z.string(),          // ...then headline is required
    ctaLabel:  z.string(),          // ...and ctaLabel is required
  }),
  z.object({
    component: z.literal('Services'), // if component is "Services"...
    items:     z.array(...),          // ...then items is required
  }),
])
```

The benefit: TypeScript knows exactly which props a component receives based on its `component` value. No guessing, no runtime surprises.

### What happens when Zod types are used in components

At the top of every component you write:

```astro
---
import type { SiteConfig } from '../../lib/schema'

interface Props {
  headline: string    // TypeScript knows this because of the schema
  ctaLabel: string    // TypeScript knows this too
  config:   SiteConfig
}
---
```

If you try to access a prop that doesn't exist in the schema, TypeScript shows an error in your editor before the build even runs. This is the system catching mistakes early.

---

## 4. Complete walkthrough — adding the Hero component

This is a full end-to-end example. Follow every step in order.

### Step 1 — Define Hero in the schema

Open `packages/core/src/lib/schema.ts`. Find `SectionSchema` and add the Hero variant inside the `discriminatedUnion` array:

```typescript
const SectionSchema = z.discriminatedUnion('component', [

  z.object({
    component:       z.literal('Hero'),
    headline:        z.string(),
    subheadline:     z.string().optional(),
    ctaLabel:        z.string().default('Contact us'),
    ctaHref:         z.string().default('#contact'),
    backgroundImage: z.string().optional(),
    imageAlt:        z.string().optional(),
  }),

  // ... other sections
])
```

**What each field means:**
- `z.literal('Hero')` — the discriminator. This is what tells Zod and TypeScript that when `component` is `"Hero"`, these are the fields.
- `z.string()` — required string. Build fails if missing.
- `z.string().optional()` — can be absent. Component must handle the missing case.
- `z.string().default('Contact us')` — if absent in JSON, use this value automatically.

### Step 2 — Add Hero data to `site.json`

Open `customers/_template/site.json`. Find `pages.home.sections` and add a Hero section:

```json
"pages": {
  "home": {
    "seo": { ... },
    "sections": [
      {
        "component": "Hero",
        "headline": "Main headline here",
        "subheadline": "Supporting text that explains the value",
        "ctaLabel": "Contact us",
        "ctaHref": "#contact",
        "backgroundImage": "/images/hero.jpg",
        "imageAlt": "Descriptive text for the hero image"
      }
    ]
  }
}
```

**Important:** The `component` value must exactly match the `z.literal()` value in the schema. `"Hero"` not `"hero"` not `"HERO"`.

### Step 3 — Create the component file

Create `packages/core/src/components/astro/Hero.astro`:

```astro
---
import { Image } from 'astro:assets'
import type { SiteConfig } from '../../lib/schema'

interface Props {
  headline:         string
  subheadline?:     string
  ctaLabel:         string
  ctaHref:          string
  backgroundImage?: string
  imageAlt?:        string
  config:           SiteConfig
}

const {
  headline,
  subheadline,
  ctaLabel,
  ctaHref,
  backgroundImage,
  imageAlt,
} = Astro.props
---

<section style="
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 90vh;
  padding: var(--py-section) var(--px-section);
  text-align: center;
  background-color: var(--color-bg);
  overflow: hidden;
">

  {backgroundImage && (
    <Image
      src={backgroundImage}
      alt={imageAlt ?? headline}
      width={1920}
      height={1080}
      style="
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
      "
      loading="eager"
      fetchpriority="high"
    />
  )}

  {backgroundImage && (
    <div style="
      position: absolute;
      inset: 0;
      background: rgba(0,0,0,0.5);
    " />
  )}

  <div style="
    position: relative;
    z-index: 1;
    max-width: var(--max-width-prose);
    margin: 0 auto;
  ">
    <h1 style="
      font-family: var(--font-heading);
      font-size:   var(--text-h1);
      color:       var(--color-text);
      line-height: 1.1;
      margin-bottom: var(--space-lg);
    ">
      {headline}
    </h1>

    {subheadline && (
      <p style="
        font-family: var(--font-body);
        font-size:   var(--text-h3);
        color:       var(--color-text);
        opacity:     0.8;
        line-height: var(--leading-body);
        margin-bottom: var(--space-xl);
      ">
        {subheadline}
      </p>
    )}

    <a
      href={ctaHref}
      style="
        display:          inline-block;
        padding:          var(--py-btn) var(--px-btn);
        background-color: var(--color-primary);
        color:            #ffffff;
        font-family:      var(--font-body);
        font-size:        var(--text-body);
        font-weight:      600;
        text-decoration:  none;
        border-radius:    var(--radius-md);
        border:           var(--border-width) solid var(--color-primary);
        box-shadow:       var(--shadow-btn);
      "
    >
      {ctaLabel}
    </a>
  </div>

</section>
```

**Notice what this component does NOT contain:**
- No hardcoded colors (`#c0392b`)
- No hardcoded sizes (`padding: 24px`)
- No hardcoded font names (`font-family: 'Inter'`)
- No knowledge of which customer it's rendering for

Everything comes from token variables. This component works identically for every customer.

### Step 4 — Register in SectionRenderer

Open `packages/core/src/components/SectionRenderer.astro`. Add Hero:

```astro
---
import type { Section, SiteConfig } from '../lib/schema'
import Hero from './astro/Hero.astro'          // add this import
// ... other imports

interface Props { section: Section; config: SiteConfig }
const { section, config } = Astro.props
---

{section.component === 'Hero' && <Hero {...section} config={config} />}
{/* ... other components */}
```

**Why `{...section}` works:** Because of the discriminated union in the schema, TypeScript knows that when `section.component === 'Hero'`, the section object contains exactly `headline`, `subheadline`, `ctaLabel`, `ctaHref`, `backgroundImage`, and `imageAlt`. The spread passes all of them as props automatically with full type safety.

### Step 5 — Run and verify

```bash
pnpm dev:template
```

Open `http://localhost:4321`. You should see the Hero section rendered with your placeholder content from `site.json`.

---

## 5. Adding a component variant

A variant is a different visual presentation of the same component, controlled by a field in `site.json`. The component file handles all variants — the customer never touches component code.

### When to make a variant vs a new component

**Make a variant when:** The same content type looks different (Hero with video vs image, Services in 2 columns vs 3 columns, Hero with text on left vs centred).

**Make a new component when:** The content structure is genuinely different (Hero has a headline and CTA, but Testimonials has quotes and authors — completely different data).

### Example — Hero variants

Hero has three sensible variants:
- `centered` — text centred, full-width background image (what we built above)
- `split` — text on left, image on right, no overlay
- `minimal` — no image, just text on a solid colour background

### Step 1 — Add the variant field to schema

In `schema.ts`, add a `variant` field to the Hero section:

```typescript
z.object({
  component:       z.literal('Hero'),
  variant:         z.enum(['centered', 'split', 'minimal']).default('centered'),
  headline:        z.string(),
  subheadline:     z.string().optional(),
  ctaLabel:        z.string().default('Contact us'),
  ctaHref:         z.string().default('#contact'),
  backgroundImage: z.string().optional(),
  imageAlt:        z.string().optional(),
}),
```

The `default('centered')` means existing sites that don't specify a variant automatically get `centered`. No existing `site.json` files break.

### Step 2 — Add variant to `site.json`

```json
{
  "component": "Hero",
  "variant": "split",
  "headline": "Expert plumbing in Helsinki",
  "subheadline": "Available 24/7 for emergencies",
  "ctaLabel": "Call now",
  "ctaHref": "tel:+35890000000",
  "backgroundImage": "/images/plumber.jpg",
  "imageAlt": "Plumber working on pipes"
}
```

Omitting `variant` gives `centered`. Including it switches the layout.

### Step 3 — Update the component to handle variants

Update `Hero.astro` to read the variant and render differently:

```astro
---
import { Image } from 'astro:assets'
import type { SiteConfig } from '../../lib/schema'

interface Props {
  variant:          'centered' | 'split' | 'minimal'
  headline:         string
  subheadline?:     string
  ctaLabel:         string
  ctaHref:          string
  backgroundImage?: string
  imageAlt?:        string
  config:           SiteConfig
}

const {
  variant = 'centered',
  headline,
  subheadline,
  ctaLabel,
  ctaHref,
  backgroundImage,
  imageAlt,
} = Astro.props

// Decide layout based on variant
const isCentered = variant === 'centered'
const isSplit    = variant === 'split'
const isMinimal  = variant === 'minimal'
---

{/* ── CENTERED variant ── full-width image, overlaid text */}
{isCentered && (
  <section style="
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 90vh;
    padding: var(--py-section) var(--px-section);
    text-align: center;
    overflow: hidden;
  ">
    {backgroundImage && (
      <Image
        src={backgroundImage}
        alt={imageAlt ?? headline}
        width={1920}
        height={1080}
        style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;"
        loading="eager"
        fetchpriority="high"
      />
    )}
    <div style="position:absolute;inset:0;background:rgba(0,0,0,0.5);" />
    <div style="position:relative;z-index:1;max-width:var(--max-width-prose);margin:0 auto;">
      <h1 style="font-family:var(--font-heading);font-size:var(--text-h1);color:#ffffff;line-height:1.1;margin-bottom:var(--space-lg);">
        {headline}
      </h1>
      {subheadline && (
        <p style="font-size:var(--text-h3);color:rgba(255,255,255,0.85);margin-bottom:var(--space-xl);">
          {subheadline}
        </p>
      )}
      <a href={ctaHref} style="display:inline-block;padding:var(--py-btn) var(--px-btn);background-color:var(--color-primary);color:#fff;font-weight:600;text-decoration:none;border-radius:var(--radius-md);">
        {ctaLabel}
      </a>
    </div>
  </section>
)}

{/* ── SPLIT variant ── text left, image right, no overlay */}
{isSplit && (
  <section style="
    display: grid;
    grid-template-columns: 1fr 1fr;
    min-height: 80vh;
    background-color: var(--color-bg);
  ">
    <div style="
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: var(--py-section) var(--px-section);
    ">
      <h1 style="font-family:var(--font-heading);font-size:var(--text-h1);color:var(--color-text);line-height:1.1;margin-bottom:var(--space-lg);">
        {headline}
      </h1>
      {subheadline && (
        <p style="font-size:var(--text-h3);color:var(--color-text);opacity:0.8;margin-bottom:var(--space-xl);">
          {subheadline}
        </p>
      )}
      <a href={ctaHref} style="display:inline-block;padding:var(--py-btn) var(--px-btn);background-color:var(--color-primary);color:#fff;font-weight:600;text-decoration:none;border-radius:var(--radius-md);align-self:flex-start;">
        {ctaLabel}
      </a>
    </div>
    {backgroundImage && (
      <Image
        src={backgroundImage}
        alt={imageAlt ?? headline}
        width={960}
        height={800}
        style="width:100%;height:100%;object-fit:cover;"
        loading="eager"
        fetchpriority="high"
      />
    )}
  </section>
)}

{/* ── MINIMAL variant ── no image, solid background, text only */}
{isMinimal && (
  <section style="
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 60vh;
    padding: var(--py-section) var(--px-section);
    text-align: center;
    background-color: var(--color-primary);
  ">
    <div style="max-width:var(--max-width-prose);">
      <h1 style="font-family:var(--font-heading);font-size:var(--text-h1);color:#ffffff;line-height:1.1;margin-bottom:var(--space-lg);">
        {headline}
      </h1>
      {subheadline && (
        <p style="font-size:var(--text-h3);color:rgba(255,255,255,0.85);margin-bottom:var(--space-xl);">
          {subheadline}
        </p>
      )}
      <a href={ctaHref} style="display:inline-block;padding:var(--py-btn) var(--px-btn);background-color:#ffffff;color:var(--color-primary);font-weight:600;text-decoration:none;border-radius:var(--radius-md);">
        {ctaLabel}
      </a>
    </div>
  </section>
)}

{/* Responsive: stack split variant on mobile */}
<style>
  @media (max-width: 768px) {
    section[data-variant="split"] {
      grid-template-columns: 1fr;
    }
  }
</style>
```

### Step 4 — How a customer selects a variant

The developer editing `site.json` picks the variant by name:

```json
{ "component": "Hero", "variant": "centered" }   ← full-width image
{ "component": "Hero", "variant": "split"    }   ← image beside text
{ "component": "Hero", "variant": "minimal"  }   ← no image, solid colour
```

No component code changes. No CSS changes. One field in one JSON file.

### The variant rule

A variant must use the same data fields as the base component, or a subset of them. If your variant needs completely different fields, it's not a variant — it's a new component.

```
Hero centered  → uses headline, subheadline, ctaLabel, ctaHref, backgroundImage ✓
Hero split     → uses the same fields ✓
Hero minimal   → uses headline, subheadline, ctaLabel, ctaHref (no image) ✓
               → still the same schema, just image is optional so it works ✓
```

---

## 6. How tokens and theme work

### Two types of values

**Token scales** — predefined steps like `radius: "md"` or `density: "loose"`. Defined in `tokens.css`. Applied via `data-*` attributes on `<html>`. A customer picks from a fixed menu.

**Dynamic values** — free-form strings like `primaryColor: "#c0392b"` or `fontHeading: "Playfair Display"`. Injected by `Base.astro` as CSS custom properties. A customer writes any value.

### How `tokens.css` works

```css
/* When <html data-density="loose"> is set... */
:root[data-density="loose"] {
  --py-section: 120px;   /* ...these variables activate */
  --px-btn:     36px;
  --gap-cards:  36px;
}

/* When <html data-density="tight"> is set... */
:root[data-density="tight"] {
  --py-section: 48px;    /* ...these activate instead */
  --px-btn:     12px;
  --gap-cards:  16px;
}
```

`Base.astro` reads `theme.density` from `site.json` and sets it on `<html>`:

```astro
<html data-density={theme.density}>
```

The browser activates the matching CSS block. All components using `var(--py-section)` automatically get the right value.

### How dynamic tokens work

```astro
<!-- Base.astro injects free-form values -->
<style define:vars={{
  primary: theme.primaryColor,   // "#c0392b" from site.json
}}>
  :root {
    --color-primary: var(--primary);
  }
</style>
```

Components then use `var(--color-primary)` and automatically get the customer's colour.

### Token reference — use only these in components

```
--color-primary       Brand colour
--color-accent        Secondary colour
--color-text          Body text colour
--color-bg            Page background
--font-heading        Heading font family
--font-body           Body font family
--text-h1           Hero headline size
--text-h2             Section heading size
--text-h3             Card heading size
--text-body           Body text size
--text-small          Small text, captions
--leading-body        Line height
--py-section          Vertical section padding
--px-section          Horizontal section padding
--py-btn              Button vertical padding
--px-btn              Button horizontal padding
--py-input            Input vertical padding
--px-input            Input horizontal padding
--gap-cards           Gap between cards in a grid
--max-width-content   Maximum content width
--max-width-prose     Maximum text column width
--radius-sm           Small corner radius
--radius-md           Default corner radius
--radius-lg           Large corner radius
--radius-pill         Pill / fully rounded
--shadow-card         Card shadow
--shadow-btn          Button shadow
--shadow-input        Input shadow
--border-width        Border thickness
--space-xs through --space-2xl   General spacing scale
```

### Adding a new token scale

If you need a new visual axis — for example, `buttonStyle: "filled" | "outline" | "ghost"` — follow these steps:

**1. Add to ThemeSchema in `schema.ts`:**

```typescript
const ThemeSchema = z.object({
  // existing fields...
  buttonStyle: z.enum(['filled', 'outline', 'ghost']).default('filled'),
})
```

**2. Add the scale to `tokens.css`:**

```css
:root[data-button="filled"] {
  --btn-bg:     var(--color-primary);
  --btn-color:  #ffffff;
  --btn-border: var(--color-primary);
}
:root[data-button="outline"] {
  --btn-bg:     transparent;
  --btn-color:  var(--color-primary);
  --btn-border: var(--color-primary);
}
:root[data-button="ghost"] {
  --btn-bg:     transparent;
  --btn-color:  var(--color-primary);
  --btn-border: transparent;
}
```

**3. Apply the attribute in `Base.astro`:**

```astro
<html
  data-density={theme.density}
  data-radius={theme.radius}
  data-button={theme.buttonStyle}    {/* add this */}
>
```

**4. Use in components:**

```astro
<a href={ctaHref} style="
  background-color: var(--btn-bg);
  color:            var(--btn-color);
  border:           var(--border-width) solid var(--btn-border);
">
  {ctaLabel}
</a>
```

**5. Add to `site.json`:**

```json
"theme": {
  "buttonStyle": "outline"
}
```

Every component using `--btn-bg` automatically updates. Every customer site using the token gets the new scale.

---

## 7. Adding a new page

A new page needs four things: a schema entry, a page file, a nav link in `site.json`, and content sections.

### Step 1 — Add the page to the schema

In `schema.ts`, `SiteConfigSchema` already has optional pages. If your page is one of them, it's ready:

```typescript
pages: z.object({
  home:     PageSchema,
  about:    PageSchema.optional(),    // already defined
  services: PageSchema.optional(),    // already defined
  contact:  PageSchema.optional(),    // already defined
  privacy:  PageSchema.optional(),    // already defined
})
```

If you need a page that isn't listed, add it:

```typescript
pages: z.object({
  home:     PageSchema,
  about:    PageSchema.optional(),
  services: PageSchema.optional(),
  contact:  PageSchema.optional(),
  privacy:  PageSchema.optional(),
  blog:     PageSchema.optional(),    // new
})
```

### Step 2 — Create the page file

Create `customers/_template/src/pages/about.astro`:

```astro
---
import { loadConfig } from '@factory/core/lib/config'
import Base from '@factory/core/layouts/Base.astro'
import SectionRenderer from '@factory/core/components/SectionRenderer.astro'
import rawConfig from '../../site.json'

const config = loadConfig(rawConfig)
const page   = config.pages.about

// If this page isn't configured in site.json, redirect to home
if (!page) return Astro.redirect('/')
---

<Base config={config} pageSeo={page.seo}>
  {page.sections.map(section => (
    <SectionRenderer section={section} config={config} />
  ))}
</Base>
```

This is identical for every page — only the `config.pages.X` reference changes.

### Step 3 — Add content to `site.json`

```json
"pages": {
  "home": { ... },
  "about": {
    "seo": {
      "title": "About Us — Business Name",
      "description": "Learn about our story, our team, and why customers choose us for their needs in Helsinki.",
      "breadcrumbs": [
        { "name": "Home",     "url": "https://example.fi" },
        { "name": "About Us", "url": "https://example.fi/about" }
      ]
    },
    "sections": [
      {
        "component": "Hero",
        "variant": "minimal",
        "headline": "Our Story",
        "ctaLabel": "Meet the team",
        "ctaHref": "#team"
      },
      {
        "component": "Split",
        "headline": "Family owned since 2008",
        "text": "We started with one van and a commitment to quality...",
        "image": "/images/founders.jpg",
        "imageAlt": "The founders in 2008",
        "imagePosition": "right"
      },
      {
        "component": "Team",
        "title": "Meet the team",
        "items": [
          { "name": "Mikael Virtanen", "role": "Founder & Head Plumber" }
        ]
      }
    ]
  }
}
```

### Step 4 — Add to nav

```json
"nav": {
  "links": [
    { "label": "Services", "href": "/services" },
    { "label": "About",    "href": "/about"    },
    { "label": "Contact",  "href": "#contact"  }
  ]
}
```

The page is live at `localhost:4321/about`. No build config changes needed — Astro picks up new files in `src/pages/` automatically.

---

## 8. Adding a new token scale

This is for when you want a new axis of visual control that no existing token covers.

**Example scenario:** You want customers to control the header height — `"compact"` for a minimal header, `"default"` for a standard header, `"tall"` for a large branded header.

### The complete process

**1. Schema:**
```typescript
const ThemeSchema = z.object({
  // existing...
  headerHeight: z.enum(['compact', 'default', 'tall']).default('default'),
})
```

**2. `tokens.css`:**
```css
:root[data-header="compact"] { --header-height: 52px;  --header-logo-size: 1rem;   }
:root[data-header="default"] { --header-height: 72px;  --header-logo-size: 1.25rem; }
:root[data-header="tall"]    { --header-height: 100px; --header-logo-size: 1.5rem;  }
```

**3. `Base.astro`:**
```astro
<html data-header={theme.headerHeight}>
```

**4. `Header.astro`:**
```astro
<header style="height: var(--header-height);">
  <a style="font-size: var(--header-logo-size);">
    {business.name}
  </a>
</header>
```

**5. `site.json`:**
```json
"theme": {
  "headerHeight": "tall"
}
```

Done. The token is available to any component that needs it.

---

## 9. Adding a new customer site

This is the process you repeat for every customer. It should take under 2 hours.

```bash
# 1. Copy the template
cp -r customers/_template customers/customer-slug

# 2. Update the package name (must be unique — Turborepo uses this)
# Edit customers/customer-slug/package.json
# Change "name": "template" to "name": "customer-slug"

# 3. Update the site URL
# Edit customers/customer-slug/astro.config.ts
# Change site: 'https://example.fi' to the real domain

# 4. Fill in site.json
# Replace all placeholder content with real customer data

# 5. Add images
# Drop all images into customers/customer-slug/public/images/

# 6. Add a dev script to root package.json
# "dev:slug": "turbo dev --filter=customer-slug"

# 7. Install and run
pnpm install
pnpm dev:slug
```

### What changes between customers

Only these things:
- `site.json` — everything
- `astro.config.ts` — the `site` URL
- `package.json` — the `name` field
- `public/images/` — their photos

**Component files never change for individual customers.** If you're editing a component file to make one customer look different, you're doing it wrong — that difference belongs in `site.json`.

---

## 10. Rules and things to never do

### Component rules

| Do | Don't |
|---|---|
| Use `var(--color-primary)` | Hardcode `#c0392b` |
| Use `var(--py-section)` | Hardcode `padding: 80px` |
| Use `var(--radius-md)` | Hardcode `border-radius: 12px` |
| Use `var(--font-heading)` | Hardcode `font-family: 'Playfair Display'` |
| Make variants via a `variant` field | Create a new component for layout variations |
| Handle optional props with `{prop && (...)}` | Assume optional props are always present |

### Schema rules

| Do | Don't |
|---|---|
| Add `.optional()` to new fields on existing components | Make existing required fields required after sites are live |
| Use `.default()` for common values | Add required fields without defaults to existing schemas |
| Add new section types freely | Remove or rename existing section types |
| Use `z.enum()` for fixed choices | Use `z.string()` when only specific values make sense |

### File rules

| Do | Don't |
|---|---|
| Put content in `site.json` | Put content in component files |
| Put structure in component files | Put structure decisions in `site.json` |
| Edit `packages/core` for all-customer changes | Edit `packages/core` for one-customer changes |
| Edit `customers/name/` for one-customer changes | Edit `_template` for a real customer |

---

## 11. Common mistakes and how to fix them

### "My new section doesn't render"

**Cause:** Forgot to register it in `SectionRenderer.astro`.

**Fix:** Add the import and the render line:
```astro
import FAQ from './astro/FAQ.astro'
{section.component === 'FAQ' && <FAQ {...section} config={config} />}
```

### "Build fails with ZodError"

**Cause:** `site.json` has a field that doesn't match the schema.

**Fix:** Read the error message — it tells you exactly which field and why:
```
ZodError: pages.home.sections[2].items[0].alt — Required
```
Go to that path in `site.json` and fix it.

### "TypeScript says property does not exist"

**Cause:** You're trying to use a prop that isn't in the component's `interface Props`.

**Fix:** Either add it to the interface (and the schema if it comes from `site.json`), or you're accessing the wrong prop name.

### "Component looks the same for all customers despite different theme"

**Cause:** You hardcoded a value instead of using a token variable.

**Fix:** Find the hardcoded value in the component and replace it with `var(--token-name)`.

### "New token has no effect"

Two possible causes:

1. The `data-*` attribute isn't set on `<html>` in `Base.astro`. Check that you added it.
2. The token name in the component doesn't match the token name in `tokens.css`. Check spelling exactly.

### "Adding a field broke existing sites"

**Cause:** You added a required field (no `.optional()` or `.default()`) to an existing schema that existing `site.json` files don't have.

**Fix:** Always add `.optional()` or `.default()` to new fields on existing schemas. Only make a field required if every existing customer site already has it.

### "pnpm can't find @factory/core"

**Cause:** Either `pnpm-workspace.yaml` doesn't include `packages/*`, or you haven't run `pnpm install` after adding the dependency.

**Fix:**
```bash
# Check workspace config
cat pnpm-workspace.yaml   # should include packages/* and customers/*

# Reinstall
pnpm install
```

### "Component imports work in VS Code but fail at runtime"

**Cause:** The import path is in `tsconfig.json` paths but not in `packages/core/package.json` exports.

**Fix:** Make sure `packages/core/package.json` has the wildcard export:
```json
"exports": {
  "./*": "./src/*"
}
```

---

*This guide covers the system as of Astro 6, pnpm workspaces, and Zod v3. When adding a feature, always follow the schema-first approach: define it, validate it, build it, register it.*
