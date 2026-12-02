export const SITE_URL_PUBLIC = 'https://relaxarhoje.com.br'

export const SESSOES_CATALOGO = [
  { nome: 'Massagem Clássica', slug: 'classica', valor: 180, duracao: 60 },
  { nome: 'Sensitiva + Lingam', slug: 'sensitiva', valor: 220, duracao: 60 },
  { nome: 'Sensações com a Barba + Lingam', slug: 'fusion', valor: 290, duracao: 75 },
  { nome: 'Corpo a Corpo + Lingam', slug: 'completa', valor: 390, duracao: 90 },
  { nome: 'Apenas Aparo de Pelos', slug: 'aparo_solo', valor: 130, duracao: 45 },
] as const

export const CUPONS_ATIVOS = ['RELAX25'] as const

export const FORMAS_PAGAMENTO = [
  { id: 'pix', label: 'Pix' },
  { id: 'cartao', label: 'Cartão' },
  { id: 'dinheiro', label: 'Dinheiro' },
] as const

export const LOCAL_PADRAO = 'Suíte Bela Vista, São Paulo'
