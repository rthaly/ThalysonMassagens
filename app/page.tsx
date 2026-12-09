import type { Metadata } from 'next'
import AgendaSimples from '@/components/agenda-simples'
import { SeoIntro } from '@/components/seo-intro'
import { PUBLIC_FAQ } from '@/lib/site'

export const metadata: Metadata = { alternates: { canonical: '/' } }

const faq = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: PUBLIC_FAQ.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }

export default function Page() {
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faq) }} /><AgendaSimples /><SeoIntro /></>
}
