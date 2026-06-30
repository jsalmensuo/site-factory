/** @jsxImportSource react */
/**
 * MobileNav.tsx
 * packages/core/src/components/islands/MobileNav.tsx
 *
 * Mobile navigation drawer. React island — runs client-side only.
 * Receives fully resolved links and cta from Header.astro.
 * Uses the radix-ui umbrella package (already installed in core).
 *
 * Props match Nav from schema — no business.* reading here.
 */

import { useState } from 'react'
import { Dialog }   from 'radix-ui'
import type { Link, Button } from '../../lib/schema'

interface Props {
  links: Link[]
  cta?:  Button
}

export default function MobileNav({ links, cta }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>

      {/* ── TRIGGER — hamburger icon ── */}
      <Dialog.Trigger asChild>
        <button
          aria-label="Open navigation menu"
          style={{
            display:        'flex',
            flexDirection:  'column',
            justifyContent: 'center',
            gap:            '5px',
            background:     'none',
            border:         'none',
            cursor:         'pointer',
            padding:        'var(--space-xs)',
          }}
        >
          <span style={{ display: 'block', width: '24px', height: '2px', backgroundColor: 'var(--color-text)' }} />
          <span style={{ display: 'block', width: '24px', height: '2px', backgroundColor: 'var(--color-text)' }} />
          <span style={{ display: 'block', width: '24px', height: '2px', backgroundColor: 'var(--color-text)' }} />
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>

        {/* ── OVERLAY ── */}
        <Dialog.Overlay
          style={{
            position:        'fixed',
            inset:           0,
            backgroundColor: 'rgba(0,0,0,0.4)',
            zIndex:          200,
          }}
        />

        {/* ── DRAWER ── */}
        <Dialog.Content
          aria-describedby={undefined}
          style={{
            position:        'fixed',
            top:             0,
            right:           0,
            bottom:          0,
            width:           'min(320px, 85vw)',
            backgroundColor: 'var(--color-bg)',
            padding:         'var(--space-2xl) var(--px-section)',
            display:         'flex',
            flexDirection:   'column',
            gap:             'var(--space-lg)',
            zIndex:          201,
            boxShadow:       '-4px 0 24px rgba(0,0,0,0.15)',
          }}
        >

          {/* Visually hidden title for screen readers — required by Radix */}
          <Dialog.Title style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>
            Navigation menu
          </Dialog.Title>

          {/* ── CLOSE BUTTON ── */}
          <Dialog.Close asChild>
            <button
              aria-label="Close navigation menu"
              style={{
                position:   'absolute',
                top:        'var(--space-md)',
                right:      'var(--space-md)',
                background: 'none',
                border:     'none',
                cursor:     'pointer',
                fontSize:   '1.5rem',
                color:      'var(--color-text)',
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          </Dialog.Close>

          {/* ── NAV LINKS ── */}
          <nav
            aria-label="Mobile navigation"
            style={{
              display:       'flex',
              flexDirection: 'column',
              gap:           'var(--space-md)',
            }}
          >
            {links.map(link => (
              <a
                key={link.href ?? link.label}
                href={link.href ?? '#'}
                onClick={() => setOpen(false)}
                style={{
                  fontFamily:     'var(--font-body)',
                  fontSize:       'var(--text-h3)',
                  color:          'var(--color-text)',
                  textDecoration: 'none',
                  fontWeight:     500,
                  paddingBottom:  'var(--space-sm)',
                  borderBottom:   'var(--border-width) solid color-mix(in srgb, var(--color-text) 12%, transparent)',
                  opacity:        0.85,
                }}
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* ── CTA BUTTON ── */}
          {cta && (
            <a
              href={cta.href ?? '#'}
              onClick={() => setOpen(false)}
              style={{
                display:         'inline-block',
                padding:         'var(--py-btn) var(--px-btn)',
                backgroundColor: cta.type === 'outline' || cta.type === 'ghost'
                  ? 'transparent'
                  : 'var(--color-primary)',
                color:           cta.type === 'outline' || cta.type === 'ghost'
                  ? 'var(--color-primary)'
                  : 'var(--color-bg)',
                border:          cta.type === 'ghost'
                  ? 'none'
                  : 'var(--border-width) solid var(--color-primary)',
                fontFamily:      'var(--font-body)',
                fontSize:        'var(--text-body)',
                fontWeight:      600,
                textDecoration:  'none',
                borderRadius:    'var(--radius-md)',
                textAlign:       'center',
              }}
            >
              {cta.label}
            </a>
          )}

        </Dialog.Content>
      </Dialog.Portal>

    </Dialog.Root>
  )
}