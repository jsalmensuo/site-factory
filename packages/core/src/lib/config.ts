import { SiteConfigSchema, BusinessSchema, SeoSchema } from './schema'
import type { SiteConfig, Business, Seo, PageSeo, Section } from './schema'

/* ================================================================
   CONFIG.TS
   packages/core/src/lib/config.ts

   Responsibilities:
     1. Pre-validate business + seo to build resolver context
     2. Parse and validate the full site.json
     3. Walk the config tree and resolve all action fields
     4. Build mergedSeo per page
     5. Return ResolvedConfig — fully resolved, ready to render

   NOT responsible for:
     - CSS token resolution (components use var() directly)
     - Component rendering decisions
     - Any per-component logic
================================================================ */


/* ================================================================
   TYPES
================================================================ */

export type MergedSeo = {
  title:       string
  description: string
  canonical:   string
  breadcrumbs: { name: string; url: string }[]
  og: {
    title:       string
    description: string
    image:       string
    imageAlt:    string
    imageWidth:  number
    imageHeight: number
  }
}

type ResolvedPage = {
  seo:       PageSeo
  sections:  Section[]
  mergedSeo: MergedSeo
}

// What loadConfig() returns — pages always have mergedSeo.
// Use this type everywhere instead of SiteConfig.
export type ResolvedConfig = Omit<SiteConfig, 'pages'> & {
  pages: Record<string, ResolvedPage | undefined>
}

// Context available to the resolver — built from validated business + seo
type ResolverContext = {
  business: Business
  seo:      Seo
}


/* ================================================================
   RESOLVE ACTIONS
   One generic function that walks the entire config tree.
   Finds every object with an `action` field and resolves it
   to a concrete href or src value.

   Any new action type is added here only — nothing else changes.
   Any field anywhere in site.json with an `action` property
   gets resolved automatically with zero additional wiring.
================================================================ */

function resolveActions(node: unknown, ctx: ResolverContext): void {
  // Only process plain objects and arrays — skip primitives
  if (node === null || typeof node !== 'object') return

  // Recurse into arrays
  if (Array.isArray(node)) {
    for (const item of node) resolveActions(item, ctx)
    return
  }

  const obj = node as Record<string, unknown>

  // If this object has an action field, resolve it
  if (typeof obj.action === 'string') {
    const { business, seo } = ctx

    switch (obj.action) {
      // ── LINK / BUTTON ACTIONS ──────────────────────────────
      case 'phone':
        obj.href  = business.phone ? `tel:${business.phone}` : '#'
        obj.label ??= business.phone ?? ''
        break

      case 'email':
        obj.href  = business.email ? `mailto:${business.email}` : '#'
        obj.label ??= business.email ?? ''
        break

      case 'maps':
        obj.href = business.location
          ? `https://maps.google.com/?q=${business.location.lat},${business.location.lng}`
          : '#'
        break

      // ── IMAGE ACTIONS ──────────────────────────────────────
      case 'og':
        obj.src = seo.og.image
        obj.alt ??= seo.og.imageAlt
        break
    }

    // Clear action after resolution — components never see it
    delete obj.action
  }

  // Recurse into all child values
  for (const value of Object.values(obj)) {
    resolveActions(value, ctx)
  }
}


/* ================================================================
   RESOLVE TEMPLATES
   Replaces {tokens} in strings with business values.
   Applied to nav logo text, footer copyright, and title templates.
================================================================ */

function resolveTemplate(template: string, ctx: ResolverContext): string {
  const { business } = ctx
  return template
    .replace('{year}',         String(new Date().getFullYear()))
    .replace('{businessName}', business.name)
    .replace('{phone}',        business.phone   ?? '')
    .replace('{email}',        business.email   ?? '')
    .replace('{tagline}',      business.tagline ?? '')
}


/* ================================================================
   RESOLVE NAV
   Handles the logo fallback and template resolution.
   Link/button actions in nav are handled by resolveActions().
================================================================ */

function resolveNav(
  nav:  Record<string, unknown>,
  ctx:  ResolverContext
): void {
  // If no logo defined, synthesise a text logo from business name
  if (!nav.logo) {
    nav.logo = {
      type: 'text',
      text: ctx.business.name,
      href: '/',
    }
  }

  // Resolve {businessName} token in text logos
  const logo = nav.logo as Record<string, unknown>
  if (logo.type === 'text' && typeof logo.text === 'string') {
    logo.text = resolveTemplate(logo.text, ctx)
  }
}


/* ================================================================
   RESOLVE FOOTER
   Injects business data into contact, hours, and brand columns.
   These column types exist specifically to show business data —
   they have no configurable content fields of their own.
================================================================ */

function resolveFooter(
  footer: Record<string, unknown>,
  ctx:    ResolverContext
): void {
  const { business } = ctx
  const columns  = footer.columns  as Record<string, unknown>[]
  const bottomBar = footer.bottomBar as Record<string, unknown>

  for (const col of columns) {
    switch (col.type) {

      case 'brand':
        col._name      = business.name
        col._tagline   = business.tagline
        col._instagram = business.social?.instagram
        col._facebook  = business.social?.facebook
        break

      case 'contact':
        col._phone   = business.phone
        col._email   = business.email
        col._address = business.address
          ? `${business.address.street}, ${business.address.postcode} ${business.address.city}`
          : undefined
        col._mapsUrl = business.location
          ? `https://maps.google.com/?q=${business.location.lat},${business.location.lng}`
          : undefined
        break

      case 'hours':
        col._hours = business.hours
        break
    }
  }

  // Resolve copyright template
  if (typeof bottomBar.copyright === 'string') {
    bottomBar.copyright = resolveTemplate(bottomBar.copyright, ctx)
  }

  // Inject social into bottomBar for showSocial option
  if (bottomBar.showSocial) {
    bottomBar._instagram = business.social?.instagram
    bottomBar._facebook  = business.social?.facebook
  }
}


/* ================================================================
   BUILD MERGED SEO
   Derives the full SEO object for a page from site-level seo
   and page-level seo. Needs the page slug — can't live in schema.
================================================================ */

function buildMergedSeo(
  slug:    string,
  pageSeo: PageSeo,
  ctx:     ResolverContext
): MergedSeo {
  const { business, seo } = ctx

  const fullTitle = resolveTemplate(
    seo.titleTemplate.replace('{pageTitle}', pageSeo.pageTitle),
    ctx
  )

  const canonical = slug === 'home'
    ? seo.canonicalBase
    : `${seo.canonicalBase}/${slug}`

  const breadcrumbs = [
    { name: business.name, url: seo.canonicalBase },
    ...pageSeo.breadcrumbs,
  ]

  return {
    title:       fullTitle,
    description: pageSeo.description ?? seo.defaultDescription,
    canonical,
    breadcrumbs,
    og: {
      title:       fullTitle,
      description: pageSeo.description ?? seo.defaultDescription,
      image:       seo.og.image,
      imageAlt:    seo.og.imageAlt,
      imageWidth:  seo.og.imageWidth,
      imageHeight: seo.og.imageHeight,
    },
  }
}


/* ================================================================
   LOAD CONFIG
   The single entry point. Called once per page at build time.
================================================================ */

export function loadConfig(raw: unknown): ResolvedConfig {

  // ── STEP 1: Pre-validate business and seo for resolver context ──
  // We validate these first so the resolver has typed, safe data.
  // The full parse below validates them again as part of the whole.
  const rawObj   = raw as Record<string, unknown>
  const business = BusinessSchema.parse(rawObj.business)
  const seo      = SeoSchema.parse(rawObj.seo)
  const ctx: ResolverContext = { business, seo }

  // ── STEP 2: Validate full config ────────────────────────────
  const config = SiteConfigSchema.parse(raw)

  // ── STEP 3: Version check ────────────────────────────────────
  if (config.version !== '1.0') {
    throw new Error(
      `site.json version "${config.version}" is not supported. ` +
      `Expected "1.0". Check the migration guide in developer-guide.md.`
    )
  }

  // ── STEP 4: Derive JSON-LD from business ─────────────────────
  // These fields are never written in site.json — always derived.
  const jsonLd = config.seo.jsonLd as Record<string, unknown>
  jsonLd.name         = business.name
  jsonLd.telephone    = business.phone
  jsonLd.url          = business.url
  jsonLd.address      = business.address ? {
    streetAddress:   business.address.street,
    addressLocality: business.address.city,
    postalCode:      business.address.postcode,
    addressCountry:  business.address.country,
  } : undefined
  jsonLd.geo          = business.location ? {
    latitude:  business.location.lat,
    longitude: business.location.lng,
  } : undefined
  jsonLd.openingHours = business.hours?.map(h =>
    `${h.days} ${h.open}-${h.close}`
  )

  // ── STEP 5: Resolve nav ──────────────────────────────────────
  resolveNav(config.nav as Record<string, unknown>, ctx)

  // ── STEP 6: Resolve footer ───────────────────────────────────
  resolveFooter(config.footer as Record<string, unknown>, ctx)

  // ── STEP 7: Walk entire config and resolve all action fields ──
  // This single call handles every action field everywhere —
  // nav links, nav cta, footer links, section columns, item buttons.
  // Adding a new action type: update the switch in resolveActions only.
  resolveActions(config, ctx)

  // ── STEP 8: Build mergedSeo per page ─────────────────────────
  for (const [slug, page] of Object.entries(config.pages)) {
    if (!page) continue
    ;(page as Record<string, unknown>).mergedSeo = buildMergedSeo(
      slug,
      page.seo,
      ctx
    )
  }

  return config as unknown as ResolvedConfig
}