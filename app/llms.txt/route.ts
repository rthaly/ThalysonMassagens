import { PUBLIC_FAQ, PUBLIC_SERVICES, SITE_NAME, SITE_URL } from '@/lib/site'
import { LOCAIS } from '@/lib/locais'
import { sessions } from '@/lib/content'

// Resumo em texto para IAs (ChatGPT, Gemini, Perplexity). Gerado dos mesmos dados do site; só nomes públicos.
export const dynamic = 'force-static'

export function GET() {
  const linhas = [
    `# ${SITE_NAME}`,
    '',
    '> Massagem individual na Bela Vista, São Paulo, perto do Metrô Anhangabaú. Atendimento direto com Thalyson, um cliente por horário. Também atende no endereço do cliente em São Paulo. Somente maiores de 18 anos.',
    '',
    '## Sessões (preço e duração)',
    ...sessions.map((s, i) => `- [${PUBLIC_SERVICES[i].name}](${SITE_URL}/sessoes/${s.slug}): R$ ${PUBLIC_SERVICES[i].price}, ${PUBLIC_SERVICES[i].minutes} minutos. ${PUBLIC_SERVICES[i].description}`),
    '',
    '## Perguntas frequentes',
    ...PUBLIC_FAQ.flatMap(({ q, a }) => [`- ${q} ${a}`]),
    '',
    '## Onde atende',
    ...LOCAIS.map((l) => `- [${l.h1}](${SITE_URL}/massagem/${l.slug})`),
    '',
    '## Reserva',
    `- Horários livres e reserva: ${SITE_URL}`,
    '- Instagram: https://www.instagram.com/relaxecomthalyson',
    '',
  ]
  return new Response(linhas.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } })
}
