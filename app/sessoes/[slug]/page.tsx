import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SessionDetail, SiteShell } from '@/components/site'
import { sessions } from '@/lib/content'
import { PUBLIC_BY_SLUG, SITE_URL } from '@/lib/site'

export function generateStaticParams() { return sessions.map((session) => ({ slug: session.slug })) }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const session = sessions.find((item) => item.slug === slug)
  const pub = PUBLIC_BY_SLUG[slug]
  return session && pub ? { alternates: { canonical: `/sessoes/${slug}` }, title: pub.name, description: `${pub.name} na Bela Vista, SP: ${session.durationLabel} minutos, R$ ${session.price}. Atendimento individual com Thalyson, perto do Metrô Anhangabaú.` } : {}
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!sessions.some((session) => session.slug === slug)) notFound()
  const session = sessions.find((item) => item.slug === slug)!
  const pub = PUBLIC_BY_SLUG[slug]
  const service = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: pub.name,
    description: pub.description,
    serviceType: 'Massagem',
    url: `${SITE_URL}/sessoes/${slug}`,
    areaServed: { '@type': 'City', name: 'São Paulo' },
    provider: { '@id': `${SITE_URL}/#negocio` },
    offers: { '@type': 'Offer', price: session.price, priceCurrency: 'BRL', url: `${SITE_URL}/?sessao=${slug}` },
  }
  return <SiteShell><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(service) }}/><SessionDetail slug={slug}/></SiteShell>
}
