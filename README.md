# Site Factory

Deploy 100+ small business websites from config files. One codebase. PageSpeed 100. Minimal maintenance.

**Stack:** Astro 6 · React islands · shadcn/ui · Radix UI · Tailwind CSS v4 · TypeScript · Zod · pnpm workspaces · Turborepo · Cloudflare Pages

---

## Table of Contents

1. [Mental Model](#1-mental-model)
2. [Environment Setup](#2-environment-setup)
3. [Repository Structure](#3-repository-structure)
4. [Stack Decisions](#4-stack-decisions)
5. [Package Dependencies](#5-package-dependencies)
6. [The Token System](#6-the-token-system)
7. [The Schema](#7-the-schema)
8. [Key Files](#8-key-files)
9. [Customer Sites](#9-customer-sites)
10. [Commands](#10-commands)
11. [Deployment](#11-deployment)
12. [PageSpeed 100 Checklist](#12-pagespeed-100-checklist)

> For a detailed guide on adding components, variants, pages, tokens, and schema fields see **developer-guide.md**.

---

## 1. Mental Model

```
site.json       The only file that defines a customer site.
                Content, theme, section order — all here.
                Validated by Zod at build time.
                Wrong config = build fails with a clear error.

schema.ts       The contract. Every field site.json can contain
                is defined here. Source of truth for all types.

tokens.css      CSS variable scales for spacing, radius, shadow,
                and typography. Activated by data-* attributes
                on <html>. Components never hardcode visual values.

Base.astro      The HTML shell for every page. Injects theme
                tokens, handles <head>, SEO, JSON-LD, fonts.
                Contains no content — only structure.

SectionRenderer Build-time router. Picks the right component
                per section. Evaporates in the HTML output.

Components      Purely structural. Read token variables.
                Zero knowledge of which customer they render for.
                Zero hardcoded colors, sizes, or spacing.

index.astro     Three lines per page. Loads config, renders Base,
                maps sections. Identical for every customer.
```

### Data flow

```
site.json
  → loadConfig() validates with Zod
    → index.astro maps sections
      → SectionRenderer picks component
        → Component reads token vars, renders HTML
          → Base.astro wraps with <head>, theme, SEO
            → Astro builds: pure HTML + ~8kb CSS + 1 lazy React island
              → Cloudflare edge: sub-200ms globally
```

### What ships to the browser

| Asset | Size | Notes |
|---|---|---|
| HTML | ~15–30kb | All static sections, zero JS |
| CSS | ~6–12kb | Tailwind purged at build time |
| React island | ~45kb | ContactForm only, lazy on scroll |
| Analytics | 0kb | Cloudflare Web Analytics, no JS |

---

## 2. Environment Setup

### Use WSL2, not native Windows

pnpm symlinks, Turborepo file watching, and Cloudflare's `wrangler` CLI all behave correctly on Linux. On native Windows they have known edge cases. VS Code runs on Windows and connects to WSL2 transparently.

```bash
# In Windows Terminal as Administrator
wsl --install
# Reboot, set up Ubuntu username and password
```

### Toolchain (inside WSL2)

```bash
# Node via nvm — never install Node directly
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install --lts
nvm use --lts
node -v   # v22+

# pnpm
npm install -g pnpm
pnpm -v   # v11+

# Open VS Code from WSL2 — installs Remote WSL extension automatically
code .
```

### VS Code extensions

- **Astro** (astro-build.astro-vscode)
- **Tailwind CSS IntelliSense** (bradlc.vscode-tailwindcss)
- **ESLint**
- **Prettier**

---

## 3. Repository Structure

```
site-factory/
│
├── packages/
│   └── core/                         Shared code. All customers import from here.
│       ├── src/
│       │   ├── lib/
│       │   │   ├── schema.ts         Zod schema — the contract for site.json
│       │   │   └── config.ts         loadConfig() — validates site.json
│       │   ├── components/
│       │   │   ├── astro/            Static components (zero JS output)
│       │   │   │   ├── Header.astro
│       │   │   │   ├── Hero.astro
│       │   │   │   ├── Services.astro
│       │   │   │   ├── Split.astro
│       │   │   │   ├── Hours.astro
│       │   │   │   ├── Gallery.astro
│       │   │   │   ├── Testimonials.astro
│       │   │   │   ├── Stats.astro
│       │   │   │   ├── Team.astro
│       │   │   │   ├── Pricing.astro
│       │   │   │   ├── FAQ.astro
│       │   │   │   ├── CTA.astro
│       │   │   │   ├── Map.astro
│       │   │   │   ├── RichText.astro
│       │   │   │   └── Footer.astro
│       │   │   ├── islands/          React islands (interactive, lazy-loaded)
│       │   │   │   ├── ContactForm.tsx
│       │   │   │   └── MobileNav.tsx
│       │   │   ├── ui/               shadcn primitives (owned code)
│       │   │   │   ├── sheet.tsx
│       │   │   │   ├── button.tsx
│       │   │   │   └── ...
│       │   │   └── SectionRenderer.astro
│       │   ├── layouts/
│       │   │   └── Base.astro        HTML shell for every page
│       │   └── styles/
│       │       ├── tokens.css        Design token scales
│       │       ├── global.css        Tailwind import + base styles
│       │       └── css.d.ts          TypeScript declaration for CSS imports
│       ├── tsconfig.json
│       └── package.json              name: "@factory/core"
│
├── customers/
│   ├── _template/                    Copy this to start every new customer
│   │   ├── src/
│   │   │   └── pages/
│   │   │       └── index.astro       3 lines — identical for every customer
│   │   ├── public/
│   │   │   └── images/
│   │   ├── site.json                 THE customer config file
│   │   ├── astro.config.ts
│   │   ├── tsconfig.json
│   │   └── package.json
│   │
│   ├── customer-slug/                Real customer — same structure as _template
│   └── ...
│
├── pnpm-workspace.yaml
├── turbo.json
├── tsconfig.base.json
├── package.json                      Root — Turborepo scripts only, no dependencies
├── README.md                         This file
└── developer-guide.md                How to add components, variants, pages, tokens
```

### Files per new customer site

A new customer is **4 files you actually write:**

1. `site.json` — all content and theme config
2. `src/pages/index.astro` — 3 lines, copy-paste identical
3. `astro.config.ts` — site URL only
4. `package.json` — unique name field only

Everything else is inherited from `packages/core`.

---

## 4. Stack Decisions

### Astro 6

Ships zero JS by default. Every static section (Hero, Services, Hours) outputs pure HTML. Only interactive components (ContactForm, MobileNav) ship JavaScript, and only lazily when scrolled into view. Cloudflare acquired the Astro team in 2026 — first-party integration, no surprises.

### React islands

shadcn/ui is React-native. Interactive components use React. Everything else is Astro. The React runtime (~45kb) loads once per page, only for the one island that needs it, only when it's visible.

### shadcn/ui + Radix UI

Components are copied into the repo — you own the code. No upstream breaking changes propagate to 100 customer sites. Radix UI handles accessibility, keyboard navigation, and focus management. Install once with `radix-ui`, import specific primitives per component.

### Tailwind CSS v4

Installed via `@tailwindcss/vite` (not `@astrojs/tailwind`). Purges unused classes at build time. CSS output per site is ~6–12kb. Works natively with CSS custom properties — our token system and Tailwind read the same variables.

### Zod

Config validation at build time. Invalid `site.json` stops the build with a human-readable error message. The schema doubles as documentation — if it's in the schema it's supported, if it's not it's rejected.

### pnpm workspaces + Turborepo

pnpm hard-links packages across 100 customer sites — shared packages exist once on disk. Turborepo caches build outputs — changing one customer's `site.json` only rebuilds that customer's site. At 100 sites this is the difference between a 2-minute and a 40-minute CI run.

### Cloudflare Pages + Workers

Static sites served from the edge globally. Sub-50ms TTFB. Image Resizing built in. Cloudflare Web Analytics — zero JS, no third-party scripts, no PageSpeed penalty. Workers handles contact forms when needed.

### Never use `fs` or `path`

Components and config loaders run in the Cloudflare Workers runtime, not Node.js. `fs`, `path`, and `process` are not available. `site.json` is imported as a JSON module in `index.astro` and passed to `loadConfig()` — no filesystem access needed.

---

## 5. Package Dependencies

### Root `package.json` — devDependencies only

```json
{
  "name": "site-factory",
  "private": true,
  "packageManager": "pnpm@11.x.x",
  "devDependencies": {
    "turbo": "latest"
  }
}
```

Nothing else. Root manages the monorepo, not code.

### `packages/core/package.json` — everything core uses

```json
{
  "name": "@factory/core",
  "version": "1.0.0",
  "type": "module",
  "exports": { "./*": "./src/*" },
  "dependencies": {
    "astro-seo": "latest",
    "zod": "^3.x.x",
    "react": "^19.x.x",
    "react-dom": "^19.x.x",
    "radix-ui": "^1.x.x",
    "lucide-react": "latest",
    "hugeicons": "latest",
    "clsx": "latest",
    "tailwind-merge": "latest",
    "class-variance-authority": "latest"
  },
  "devDependencies": {
    "@types/node": "latest",
    "@types/react": "latest",
    "@types/react-dom": "latest"
  }
}
```

### `customers/_template/package.json` — Astro build pipeline

```json
{
  "name": "template",
  "private": true,
  "type": "module",
  "dependencies": {
    "@factory/core": "workspace:*",
    "@astrojs/cloudflare": "latest",
    "@astrojs/react": "latest",
    "@astrojs/sitemap": "latest",
    "astro": "^6.x.x",
    "react": "^19.x.x",
    "react-dom": "^19.x.x",
    "tailwindcss": "^4.x.x",
    "@tailwindcss/vite": "latest"
  },
  "devDependencies": {
    "typescript": "latest"
  }
}
```

Note: `react` and `react-dom` must be in the customer's own `package.json` because `@astrojs/react` needs them available at the customer level.

---

## 6. The Token System

Components contain zero hardcoded visual values. All visual decisions flow from `site.json` through two layers:

### Layer 1 — Token scales (`tokens.css`)

Fixed scales activated by `data-*` attributes on `<html>`. Set by `Base.astro` from `site.json` theme fields.

```css
:root[data-density="default"] {
  --py-section: 80px;
  --px-section: 40px;
  --py-btn:     12px;
  --px-btn:     24px;
  --gap-cards:  24px;
}

:root[data-radius="none"] { --radius-md: 0px; }
:root[data-radius="md"]   { --radius-md: 12px; }
:root[data-radius="lg"]   { --radius-md: 20px; }
```

### Layer 2 — Dynamic tokens (`Base.astro`)

Free-form values from `site.json` injected as CSS custom properties:

```astro
<style define:vars={{
  primary: theme.primaryColor,   // "#c0392b"
  fontHeading: `"${theme.fontHeading}", serif`,
}}>
  :root {
    --color-primary: var(--primary);
    --font-heading:  var(--fontHeading);
  }
</style>
```

### Theme fields in `site.json`

| Field | Type | Controls |
|---|---|---|
| `primaryColor` | hex string | `--color-primary` |
| `accentColor` | hex string | `--color-accent` |
| `textColor` | hex string | `--color-text` |
| `bgColor` | hex string | `--color-bg` |
| `fontHeading` | font name | `--font-heading` |
| `fontBody` | font name | `--font-body` |
| `typeScale` | `compact` `default` `large` | All `--text-*` variables |
| `density` | `tight` `default` `loose` | All spacing variables |
| `radius` | `none` `sm` `md` `lg` | All `--radius-*` variables |
| `shadow` | `none` `sm` `md` `lg` | All `--shadow-*` variables |
| `borderWidth` | `none` `thin` `medium` `thick` | `--border-width` |

### Result for customers

Sharp rectangle law firm:
```json
"theme": { "radius": "none", "density": "tight", "shadow": "none", "borderWidth": "medium" }
```

Warm rounded restaurant:
```json
"theme": { "radius": "lg", "density": "loose", "shadow": "md", "borderWidth": "none" }
```

Same components. Zero code changes.

---

## 7. The Schema

`packages/core/src/lib/schema.ts` defines everything a `site.json` can contain. If a field is present but wrong, or a required field is missing, the build fails with a precise error before anything deploys.

### Structure

```
SiteConfigSchema
  ├── business       Name, phone, email, address, social links
  ├── theme          All visual token selections
  ├── nav            Links and optional CTA for the header
  ├── seo            Site-level: locale, canonical URL, OG, JSON-LD,
  │                  robots, verification tokens, aggregate rating, geo
  └── pages
        ├── home     Required. PageSchema = { seo, sections[] }
        ├── about    Optional PageSchema
        ├── services Optional PageSchema
        ├── contact  Optional PageSchema
        └── privacy  Optional PageSchema
```

### Page SEO vs Site SEO

**Site-level SEO** (`seo.*`) — applies globally: locale, canonical URL, OG image, JSON-LD structured data, robots, verification tokens.

**Page-level SEO** (`pages.home.seo`) — per-page title, description, and breadcrumbs. Overrides site-level in `<title>` and `<meta description>`. Required on every page.

### Available section components

```
Hero          Full-width opener. Variants: centered, split, minimal.
Services      Grid of service cards. Configurable columns.
Split         Text beside image. imagePosition: left | right.
Stats         Numbers with labels.
Testimonials  Customer quotes with optional star rating.
Gallery       Image grid.
Team          Staff cards with photo, name, role.
Pricing       Pricing tiers with feature lists.
FAQ           Questions and answers.
CTA           Standalone call-to-action band.
Hours         Opening hours table.
Map           Embedded map iframe.
RichText      Freeform prose block.
ContactForm   React island. Name, email, message, submit.
```

Header and Footer are not sections — they are always present via `Base.astro`.

### Zod validation rules enforced at build time

- Page title: 10–60 characters
- Meta description: 120–160 characters
- OG image: must be `.jpg`, `.png`, or `.webp`
- OG image alt text: required, non-empty
- Locale: ISO format (`fi`, `en`, `en-US`)
- Canonical URL: must include `https://`
- Country codes: 2-letter ISO (`FI`, `SE`, `GB`)
- Opening hours: schema.org format (`Mo-Fr 09:00-17:00`)
- Gallery image alt text: required on every image

---

## 8. Key Files

### `packages/core/src/lib/config.ts`

```typescript
import { SiteConfigSchema, type SiteConfig } from './schema'

export function loadConfig(raw: unknown): SiteConfig {
  return SiteConfigSchema.parse(raw)
}
```

Simple. Takes raw JSON, validates it, returns a typed object. No filesystem access. Safe in Cloudflare Workers.

### `packages/core/src/layouts/Base.astro`

Accepts two props:
- `config: SiteConfig` — the full validated config
- `pageSeo?: PageSeo` — optional page-level SEO override

Renders: `<html>` with all `data-*` token attributes, `<head>` with SEO tags, JSON-LD for business and breadcrumbs, verification meta tags, CSS variable injection, body base styles.

Does not render: any visible content. That comes through `<slot />`.

### `packages/core/src/components/SectionRenderer.astro`

Imports every component. Renders the matching one based on `section.component`. The `{...section}` spread works with full type safety because Zod's discriminated union means TypeScript already knows which props exist for each component type.

### `customers/_template/src/pages/index.astro`

```astro
---
import { loadConfig } from '@factory/core/lib/config'
import Base from '@factory/core/layouts/Base.astro'
import SectionRenderer from '@factory/core/components/SectionRenderer.astro'
import rawConfig from '../../site.json'

const config = loadConfig(rawConfig)
const page   = config.pages.home
---

<Base config={config} pageSeo={page.seo}>
  {page.sections.map(section => (
    <SectionRenderer section={section} config={config} />
  ))}
</Base>
```

This is the entire file. Every customer page looks like this. Every additional page (`about.astro`, `services.astro`) is identical except `config.pages.home` becomes `config.pages.about` etc.

### `customers/_template/astro.config.ts`

```typescript
import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import cloudflare from '@astrojs/cloudflare'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  site: 'https://example.fi',   // change per customer
  output: 'static',
  adapter: cloudflare(),
  integrations: [react(), sitemap()],
  vite: {
    plugins: [tailwindcss()],   // v4 goes in vite.plugins, not integrations
  },
})
```

### `packages/core/src/styles/global.css`

```css
@import "tailwindcss";
@import "./tokens.css";
```

Imported once in `Base.astro`. Tailwind and all token scales are available everywhere.

---

## 9. Customer Sites

### `site.json` structure

```json
{
  "business": {
    "name": "Business Name",
    "tagline": "One line description",
    "phone": "+358 9 000 0000",
    "email": "info@example.fi",
    "address": "Street 1, 00100 Helsinki",
    "social": {
      "instagram": "https://instagram.com/handle"
    }
  },
  "theme": {
    "primaryColor": "#000000",
    "accentColor": "#555555",
    "textColor": "#111111",
    "bgColor": "#ffffff",
    "fontHeading": "Inter",
    "fontBody": "Inter",
    "typeScale": "default",
    "radius": "md",
    "density": "default",
    "shadow": "sm",
    "borderWidth": "thin"
  },
  "nav": {
    "links": [
      { "label": "Services", "href": "#services" },
      { "label": "Contact",  "href": "#contact"  }
    ],
    "ctaLabel": "Get in touch",
    "ctaHref": "#contact"
  },
  "seo": {
    "locale": "fi",
    "canonicalUrl": "https://example.fi",
    "og": {
      "title": "Business Name — What They Do",
      "description": "Social sharing description here.",
      "image": "https://example.fi/images/og-image.jpg",
      "imageAlt": "Descriptive alt text"
    },
    "jsonLd": {
      "type": "LocalBusiness",
      "name": "Business Name",
      "telephone": "+35890000000",
      "address": {
        "streetAddress": "Street 1",
        "addressLocality": "Helsinki",
        "postalCode": "00100",
        "addressCountry": "FI"
      },
      "geo": { "latitude": 60.1699, "longitude": 24.9384 },
      "openingHours": ["Mo-Fr 09:00-17:00", "Sa 10:00-14:00"],
      "priceRange": "€€"
    },
    "robots": { "index": true, "follow": true },
    "verification": {
      "google": "your-google-verification-token"
    }
  },
  "pages": {
    "home": {
      "seo": {
        "title": "Business Name — What They Do in Helsinki",
        "description": "120-160 character description targeting the main service and location keyword.",
        "breadcrumbs": [
          { "name": "Home", "url": "https://example.fi" }
        ]
      },
      "sections": [
        {
          "component": "Hero",
          "variant": "centered",
          "headline": "Main headline",
          "subheadline": "Supporting text",
          "ctaLabel": "Contact us",
          "ctaHref": "#contact",
          "backgroundImage": "/images/hero.jpg",
          "imageAlt": "Descriptive alt text"
        }
      ]
    }
  }
}
```

### Adding a new customer

```bash
# 1. Copy template
cp -r customers/_template customers/customer-slug

# 2. Set unique package name in customers/customer-slug/package.json
#    "name": "customer-slug"

# 3. Set real domain in customers/customer-slug/astro.config.ts
#    site: 'https://realdomain.fi'

# 4. Fill in site.json with real content

# 5. Add images to public/images/
#    hero.jpg      1920×1080 minimum, <500kb
#    og-image.jpg  1200×630 exactly

# 6. Add script to root package.json
#    "dev:slug":   "turbo dev --filter=customer-slug"
#    "build:slug": "turbo build --filter=customer-slug"

# 7. Install and run
pnpm install
pnpm dev:slug
```

---

## 10. Commands

### From the monorepo root

```bash
pnpm install                              Install all dependencies
pnpm dev:template                         Dev server for the template
pnpm dev:customer-slug                    Dev server for a specific customer
pnpm build                                Build all customer sites
pnpm build:template                       Build one specific customer
turbo build --filter=customer-slug        Same, using turbo directly
turbo build --filter=[HEAD^1]             Build only sites changed since last commit
```

### From inside a customer folder

```bash
pnpm dev                                  Dev server
pnpm build                                Production build
pnpm preview                              Preview production build locally
npx wrangler pages dev dist/              Preview in Cloudflare Workers runtime exactly
```

### pnpm install flags

```bash
pnpm add package-name --filter @factory/core    Install to core package
pnpm add package-name -w                        Install to workspace root
pnpm add package-name                           Install to current directory's package
```

---

## 11. Deployment

### Cloudflare Pages — one time per customer

1. Push monorepo to GitHub
2. Cloudflare Dashboard → Pages → Create a project → Connect GitHub
3. Set build settings:
   - Build command: `pnpm turbo build --filter=CUSTOMER-SLUG`
   - Output directory: `customers/CUSTOMER-SLUG/dist`
   - Root directory: *(leave empty)*
4. Environment variables:
   - `NODE_VERSION` = `22`
5. Deploy

Every push to `main` triggers a rebuild automatically. Turborepo cache means only changed sites rebuild.

### Local Cloudflare preview

```bash
cd customers/customer-slug
pnpm build
npx wrangler pages dev dist/
```

This runs inside the actual Cloudflare Workers runtime. Production behaviour, not just a static server.

---

## 12. PageSpeed 100 Checklist

### Automatic — no action needed

- Zero JS on static sections (Astro default)
- CSS purged at build time (Tailwind v4)
- Sub-50ms TTFB from Cloudflare edge
- HTTPS (Cloudflare automatic)
- Sitemap generated (`@astrojs/sitemap`)
- JSON-LD structured data (Base.astro)
- Open Graph and Twitter cards (astro-seo)
- Robots meta tag (Base.astro)
- React island loads only on scroll (`client:visible`)

### Required in every `site.json`

- `seo.verification.google` — connect to Google Search Console
- `seo.jsonLd.geo` — latitude/longitude for local search ranking
- Page-level title 10–60 chars (Zod enforced)
- Page-level description 120–160 chars (Zod enforced)
- `imageAlt` on hero and all gallery images (Zod enforced on gallery)

### Required in components

- `fetchpriority="high"` on the hero image (LCP)
- `loading="eager"` on hero, `loading="lazy"` on all others
- `width` and `height` on all `<Image>` tags (prevents CLS)
- Semantic HTML: `<header>`, `<main>`, `<section>`, `<footer>`, `<nav>`
- H1 in Hero, H2 per section, H3 in cards — never skip levels

### The one rule that kills Best Practices 100

**Never add Google Analytics, Google Tag Manager, Meta Pixel, or any third-party script.** Each is an uncontrolled external dependency that costs points. Use Cloudflare Web Analytics — enable it in the Cloudflare dashboard, zero code changes, zero JS.

### Colour contrast

Primary colour must be at least 4.5:1 contrast ratio against the background. Check at [webaim.org/resources/contrastchecker](https://webaim.org/resources/contrastchecker) before finalising a customer's `primaryColor`. A contrast failure will drop Accessibility below 100.

---

*Astro 6 · pnpm 11 · Turborepo 2 · Cloudflare Pages*
