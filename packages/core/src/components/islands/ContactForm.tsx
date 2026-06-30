import { useState } from 'react'

interface Props {
  title: string
  actionUrl: string
}

export default function ContactForm({ title, actionUrl }: Props) {
  const [status, setStatus] =
    useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setStatus('sending')

    const data = Object.fromEntries(new FormData(e.currentTarget))

    const res = await fetch(actionUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })

    setStatus(res.ok ? 'done' : 'error')
  }

  return (
    <section
      id="contact"
      style={{
        padding: 'var(--py-section) var(--px-section)',
        maxWidth: 'var(--max-width-prose)',
        margin: '0 auto',
      }}
    >
      {/* 🔥 Local styles for focus/active state */}
      <style>{`
        .contact-input,
        .contact-textarea {
          padding: var(--py-input) var(--px-input);
          border-radius: var(--radius-md);
          border: var(--border-width) solid var(--color-text);
          font-family: var(--font-body);
          font-size: var(--text-body);
          box-shadow: var(--shadow-input);
          outline: none;
          transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }

        .contact-input:focus-visible,
        .contact-textarea:focus-visible {
          border-color: var(--color-primary);
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 25%, transparent);
        }

        .contact-input:hover,
        .contact-textarea:hover {
          border-color: var(--color-primary);
        }
      `}</style>

      <h2
        style={{
          fontFamily: 'var(--font-heading)',
          fontSize: 'var(--text-h2)',
          marginBottom: 'var(--space-lg)',
        }}
      >
        {title}
      </h2>

      {status === 'done' ? (
        <p style={{ color: 'green' }}>
          Viesti lähetetty — otamme sinuun yhteyttä mahdollisimman pian!
        </p>
      ) : (
        <form
          onSubmit={handleSubmit}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-md)',
          }}
        >
          <input name="name" required placeholder="Nimesi" className="contact-input" />

          <input
            name="email"
            type="email"
            required
            placeholder="Sähköpostisi"
            className="contact-input"
          />

          <textarea
            name="message"
            required
            rows={4}
            placeholder="Viestisi"
            className="contact-textarea"
          />

          <button
            type="submit"
            disabled={status === 'sending'}
            style={{
              padding: 'var(--py-btn) var(--px-btn)',
              backgroundColor: 'var(--color-primary)',
              color: '#fff',
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--text-body)',
              fontWeight: 600,
              borderRadius: 'var(--radius-md)',
              border: 'none',
              boxShadow: 'var(--shadow-btn)',
              cursor:
                status === 'sending' ? 'not-allowed' : 'pointer',
              opacity: status === 'sending' ? 0.6 : 1,
            }}
          >
            {status === 'sending' ? 'Lähetetään…' : 'Lähetä viesti'}
          </button>

          {status === 'error' && (
            <p style={{ color: 'red', fontSize: 'var(--text-small)' }}>
              Jotain meni pieleen — ole hyvä ja yritä uudelleen.
            </p>
          )}
        </form>
      )}
    </section>
  )
}