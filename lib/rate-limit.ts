// lib/rate-limit.ts
//
// Limite simples em memória por chave (normalmente rota + IP), mesmo modelo
// de app/api/chat/route.ts. Cada instância serverless tem o seu mapa, então
// isto NÃO é um limite global perfeito — é a trava que impede força bruta e
// spam a partir de um mesmo IP sem depender de serviço externo. Auditoria
// 2026-12-16: /api/remarcar (chutar o whatsapp de um atendimento) e
// /api/checkout (gerar Pix em massa) não tinham limite nenhum.

const hits = new Map<string, number[]>()

/** true quando a chave já estourou `limit` chamadas dentro da janela. */
export function rateLimited(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= limit) {
    hits.set(key, recent)
    return true
  }
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 5000) hits.clear()
  return false
}

/** Primeiro IP do x-forwarded-for (a Vercel preenche), ou 'local'. */
export function ipDaRequisicao(request: Request): string {
  return (request.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim() || 'local'
}
