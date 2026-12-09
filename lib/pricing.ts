export const SITE_URL_PUBLIC = 'https://relaxarhoje.com.br'

export const SESSOES_CATALOGO = [
  { nome: 'Massagem Clássica', slug: 'classica', valor: 180, duracao: 60 },
  { nome: 'Sensitiva', slug: 'sensitiva', valor: 250, duracao: 80 },
  { nome: 'Massagem Mix', slug: 'completa', valor: 390, duracao: 80 },
  { nome: 'Aparo Masculino na Máquina', slug: 'aparo_solo', valor: 130, duracao: 45 },
] as const

export const CUPONS_ATIVOS = ['RELAX25'] as const

// ---------------------------------------------------------------------------
// Planos RASSAMA — fonte única de verdade dos preços (servidor e site).
// Mensal −10% (1 sessão/mês, não acumula); pacotes P2 −10% / P4 −15% /
// P6 −20%, válidos 2/4/6 meses. A compra fecha no checkout Pix do site
// (pagamento único do total do plano, igual ao sinal) — nunca no WhatsApp.
// O mensal NÃO é assinatura recorrente: o Mercado Pago do projeto só tem
// Pix avulso, então o mensal é pago mês a mês, uma compra por mês, sem
// cobrança automática. Cartão também não existe no projeto (só Pix).
// ---------------------------------------------------------------------------
export type PlanoId = 'monthly' | 'pack2' | 'pack4' | 'pack6'

export const PLANOS: Record<PlanoId, { nome: string; sessoes: number; meses: number; desconto: number }> = {
  monthly: { nome: 'Plano Mensal', sessoes: 1, meses: 1, desconto: 10 },
  pack2: { nome: 'Pacote 2', sessoes: 2, meses: 2, desconto: 10 },
  pack4: { nome: 'Pacote 4', sessoes: 4, meses: 4, desconto: 15 },
  pack6: { nome: 'Pacote 6', sessoes: 6, meses: 6, desconto: 20 },
}

export const PRECO_MENSAL: Record<string, number> = { classica: 162, sensitiva: 225, completa: 351 }

export const PRECO_PACOTE: Record<'pack2' | 'pack4' | 'pack6', Record<string, number>> = {
  pack2: { classica: 324, sensitiva: 450, completa: 702 },
  pack4: { classica: 612, sensitiva: 850, completa: 1326 },
  pack6: { classica: 864, sensitiva: 1200, completa: 1872 },
}

/** Preço total do plano para a sessão (null quando a combinação não existe). */
export function precoPlano(plano: PlanoId, slug: string): number | null {
  if (plano === 'monthly') {
    const v = PRECO_MENSAL[slug]
    return typeof v === 'number' ? v : null
  }
  const tabela = PRECO_PACOTE[plano]
  const v = tabela ? tabela[slug] : undefined
  return typeof v === 'number' ? v : null
}

export function isPlanoId(v: string): v is PlanoId {
  return v === 'monthly' || v === 'pack2' || v === 'pack4' || v === 'pack6'
}

export const FORMAS_PAGAMENTO = [
  { id: 'pix', label: 'Pix' },
  { id: 'cartao', label: 'Cartão' },
  { id: 'dinheiro', label: 'Dinheiro' },
] as const

export const LOCAL_PADRAO = 'Suíte Bela Vista, São Paulo'
