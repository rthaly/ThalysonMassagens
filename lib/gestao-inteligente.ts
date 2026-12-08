// Melhorias inteligentes da gestão — tipos, tags de observação, mensagens e estatísticas.
// Regras seguidas aqui:
// - Texto voltado ao cliente: minúsculo e informal, sempre "você" (nunca "tu"), sem
//   travessão, sem os termos proibidos ("tântrica, sensual, prazer, lingam, nuru,
//   orgasmo"). No lugar de "tântrica", "experiência sensorial".
// - Nomes públicos das sessões (lib/site.ts), nunca os nomes internos do catálogo.
// - Sinal R$ 40, remarcação grátis até 12h antes, endereço completo só 1h antes no
//   dia da sessão e só com o sinal confirmado, horário 09:00–22:00, fuso America/Sao_Paulo.
// - Tags de observação seguem o padrão já usado no painel ([gcal:xxx]): nada de
//   migração de banco para sinal, lembretes e motivo de perda.

export const SINAL_VALOR = 40
// Prazo para confirmar o sinal: até 24h antes da sessão. Depois disso o horário pode
// ser liberado.
export const PRAZO_SINAL_HORAS = 24
// Remarcação gratuita até 12h antes da sessão.
export const PRAZO_REMARCAR_HORAS = 12

export type PerdaMotivo = 'sem-vaga' | 'preco' | 'sem-resposta' | 'outro'

export const PERDA_LABEL: Record<PerdaMotivo, string> = {
  'sem-vaga': 'Sem vaga',
  preco: 'Preço',
  'sem-resposta': 'Sem resposta',
  outro: 'Outro',
}

export const PERDA_OPCOES: PerdaMotivo[] = ['sem-vaga', 'preco', 'sem-resposta', 'outro']

// Registro de atendimento — mesmo formato do tipo Atend de components/gestao-painel.tsx.
export type AtendimentoRecord = {
  id: string
  data_hora: string
  cliente: string
  whatsapp: string
  sessao: string
  valor: number
  sinal: number
  pagamento: string
  status: 'marcado' | 'realizado' | 'faltou' | 'cancelado'
  cupom: string
  obs: string
}

// Nome público de cada sessão (o que o cliente lê). O catálogo interno
// (lib/pricing.ts) usa "Mix Tântrico" — aqui o cliente lê "Massagem Mix".
export const NOME_PUBLICO: Record<string, string> = {
  'Massagem Clássica': 'Massagem Terapêutica Relaxante',
  Sensitiva: 'Massagem Sensitiva',
  'Mix Tântrico': 'Massagem Mix',
  'Apenas Aparo de Pelos': 'Aparo Masculino na Máquina',
}

export const nomePublico = (sessao: string) => NOME_PUBLICO[sessao] ?? sessao

// ---------- tags de observação ----------

const TAG_SINAL = /\[sinal:ok\]/
const TAG_LEMB1 = /\[lemb1:ok\]/
const TAG_LEMB2 = /\[lemb2:ok\]/
const TAG_PERDA = /\[perda:(sem-vaga|preco|sem-resposta|outro)\]/

// Cada with* troca só a tag do seu tipo e preserva as outras.
function trocarTag(obs: string, re: RegExp, tag: string) {
  const limpa = (obs ?? '').replace(re, '').replace(/\n{2,}/g, '\n').trim()
  return limpa ? `${limpa}\n${tag}` : tag
}

export const obsHasSinalOk = (obs?: string | null) => TAG_SINAL.test(obs ?? '')
export const withSinalOk = (obs: string) => trocarTag(obs, TAG_SINAL, '[sinal:ok]')
export const withoutSinalOk = (obs: string) => (obs ?? '').replace(TAG_SINAL, '').replace(/\n{2,}/g, '\n').trim()

export const obsHasLemb1 = (obs?: string | null) => TAG_LEMB1.test(obs ?? '')
export const withLemb1 = (obs: string) => trocarTag(obs, TAG_LEMB1, '[lemb1:ok]')
export const obsHasLemb2 = (obs?: string | null) => TAG_LEMB2.test(obs ?? '')
export const withLemb2 = (obs: string) => trocarTag(obs, TAG_LEMB2, '[lemb2:ok]')

export const obsPerda = (obs?: string | null): PerdaMotivo | null => {
  const m = (obs ?? '').match(TAG_PERDA)
  return m ? (m[1] as PerdaMotivo) : null
}
export const withPerda = (obs: string, motivo: PerdaMotivo) => trocarTag(obs, TAG_PERDA, `[perda:${motivo}]`)

// Devolve o texto novo com as tags inteligentes que já estavam na obs antiga.
// Usado quando o dono edita a observação ou remarca: as tags não se perdem.
export function preservarTagsInteligentes(obsAntiga: string, novoTexto: string): string {
  const tags: string[] = []
  if (obsHasSinalOk(obsAntiga)) tags.push('[sinal:ok]')
  if (obsHasLemb1(obsAntiga)) tags.push('[lemb1:ok]')
  if (obsHasLemb2(obsAntiga)) tags.push('[lemb2:ok]')
  const perda = obsPerda(obsAntiga)
  if (perda) tags.push(`[perda:${perda}]`)
  const base = novoTexto.trim()
  if (tags.length === 0) return base
  return base ? `${base}\n${tags.join('\n')}` : tags.join('\n')
}

// Remove só as tags inteligentes (mantém [gcal:xxx] e o texto livre).
export const stripInteligenteTags = (obs?: string | null) =>
  (obs ?? '').replace(TAG_SINAL, '').replace(TAG_LEMB1, '').replace(TAG_LEMB2, '').replace(TAG_PERDA, '').replace(/\n{2,}/g, '\n').trim()

// ---------- datas (America/Sao_Paulo) ----------

const pad = (n: number) => String(n).padStart(2, '0')

export function spParts(d: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return { ano: g('year'), mes: g('month'), dia: g('day'), hora: Number(g('hour')), minuto: Number(g('minute')) }
}

export const spDateKey = (d: Date) => {
  const p = spParts(d)
  return `${p.ano}-${p.mes}-${p.dia}`
}

export const spHojeKey = () => spDateKey(new Date())

export function spAmanhaKey() {
  const d = new Date(Date.now() + 24 * 60 * 60_000)
  return spDateKey(d)
}

export const diaCurto = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export const horaSp = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })

export const dataSp = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

export const money = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

export const digits = (v: string) => (v ?? '').replace(/\D/g, '')

export const zapLink = (tel: string, msg: string) => {
  const d = digits(tel)
  const full = d.length <= 11 ? `55${d}` : d
  return `https://wa.me/${full}?text=${encodeURIComponent(msg)}`
}

export const primeiroNome = (nome: string) => (nome ?? '').trim().split(' ')[0] || 'tudo bem'

// ---------- sinal ----------

export const sinalPendente = (a: AtendimentoRecord) =>
  a.status === 'marcado' && a.sinal > 0 && !obsHasSinalOk(a.obs)

export const sinalPrazo = (a: AtendimentoRecord) =>
  new Date(new Date(a.data_hora).getTime() - PRAZO_SINAL_HORAS * 60 * 60_000)

export const sinalAtrasado = (a: AtendimentoRecord, agora = new Date()) =>
  sinalPendente(a) && agora.getTime() > sinalPrazo(a).getTime()

// ---------- lembretes ----------

// Lembrete de 1 dia: sessão marcada para amanhã (data de SP) e ainda não enviado.
export const lembrete1Devido = (a: AtendimentoRecord, agora = new Date()) =>
  a.status === 'marcado' && spDateKey(new Date(a.data_hora)) === spAmanhaKey() && !obsHasLemb1(a.obs) && agora.getTime() < new Date(a.data_hora).getTime()

// Lembrete do endereço (1h antes): sessão hoje, começa nas próximas 2 horas, sinal
// confirmado e ainda não enviado. A janela de 2h existe porque o painel é conferido
// à mão — o texto diz a hora exata da sessão.
export const lembrete2Devido = (a: AtendimentoRecord, agora = new Date()) => {
  if (a.status !== 'marcado' || !obsHasSinalOk(a.obs) || obsHasLemb2(a.obs)) return false
  const inicio = new Date(a.data_hora).getTime()
  const faltaMs = inicio - agora.getTime()
  return spDateKey(new Date(a.data_hora)) === spHojeKey() && faltaMs > 0 && faltaMs <= 2 * 60 * 60_000
}

// ---------- mensagens (cliente) ----------

export function buildLembrete1Msg(a: AtendimentoRecord) {
  const faltaSinal = a.sinal > 0 && !obsHasSinalOk(a.obs)
  const linhas = [
    `oi, ${primeiroNome(a.cliente)}! só confirmando nosso horário de amanhã, ${diaCurto(a.data_hora)}, ${nomePublico(a.sessao)}.`,
  ]
  if (faltaSinal) linhas.push(`falta só o sinal de ${money(SINAL_VALOR)} no pix pra travar o horário.`)
  else linhas.push(`o sinal de ${money(a.sinal)} tá confirmado.`)
  linhas.push(`qualquer coisa me chama aqui.`)
  return linhas.join('\n')
}

export function buildEnderecoMsg(a: AtendimentoRecord, endereco: string) {
  return [
    `oi, ${primeiroNome(a.cliente)}! seu horário é hoje às ${horaSp(a.data_hora)}, ${nomePublico(a.sessao)}.`,
    ``,
    `o endereço é ${endereco.trim()}.`,
    ``,
    `quando estiver chegando, me avisa por aqui.`,
  ].join('\n')
}

export function buildFollowupMsg(nome: string, sessaoPublica: string, horarios: { dia: string; hora: string }[]) {
  const linhas = [
    `oi, ${primeiroNome(nome)}! vi que você deu uma olhada nas sessões e não respondeu. sem pressa.`,
  ]
  if (horarios.length > 0) {
    const lista = horarios.map((h) => `${h.dia} às ${h.hora}`).join(' e ')
    linhas.push(`se quiser, tenho ${lista} livres essa semana. quer que eu deixe um deles no seu nome?`)
  } else {
    linhas.push(`se quiser, me diz um dia e uma hora que eu vejo o que tenho livre pra você.`)
  }
  return linhas.join('\n')
}

export function buildEsperaMsg(nome: string, sessaoPublica: string, dia: string, hora: string) {
  return [
    `oi, ${primeiroNome(nome)}! abriu um horário de ${sessaoPublica}, ${dia} às ${hora}.`,
    `quer que eu deixe ele no seu nome? o sinal é ${money(SINAL_VALOR)} no pix.`,
  ].join('\n')
}

// ---------- semana e funil (melhoria 6) ----------

// Chave da semana (segunda-feira) em America/Sao_Paulo.
export function semanaKey(iso: string) {
  const d = new Date(iso)
  const p = spParts(d)
  const base = new Date(`${p.ano}-${p.mes}-${p.dia}T12:00:00-03:00`)
  const diaSemana = (base.getUTCDay() + 6) % 7 // segunda = 0
  base.setUTCDate(base.getUTCDate() - diaSemana)
  return base.toISOString().slice(0, 10)
}

export type SemanaResumo = { receita: number; feitos: number }

export function semanaStats(lista: AtendimentoRecord[], agora = new Date()) {
  const esta = semanaKey(agora.toISOString())
  const passada = semanaKey(new Date(agora.getTime() - 7 * 24 * 60 * 60_000).toISOString())
  const soma = (chave: string): SemanaResumo =>
    lista
      .filter((a) => a.status === 'realizado' && semanaKey(a.data_hora) === chave)
      .reduce((t, a) => ({ receita: t.receita + a.valor, feitos: t.feitos + 1 }), { receita: 0, feitos: 0 })
  const atual = soma(esta)
  const anterior = soma(passada)
  const variacao = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null)
  return {
    atual,
    anterior,
    variacaoReceita: variacao(atual.receita, anterior.receita),
    variacaoFeitos: variacao(atual.feitos, anterior.feitos),
    queda: (anterior.receita > 0 && atual.receita < anterior.receita) || (anterior.feitos > 0 && atual.feitos < anterior.feitos),
  }
}

export function funilStats(lista: AtendimentoRecord[], mesChave: string) {
  const doMes = lista.filter((a) => a.data_hora.slice(0, 7) === mesChave)
  const marcados = doMes.filter((a) => a.status === 'marcado').length
  const realizados = doMes.filter((a) => a.status === 'realizado').length
  const encerrados = realizados + doMes.filter((a) => a.status === 'faltou' || a.status === 'cancelado').length
  const perdas: Record<PerdaMotivo, number> = { 'sem-vaga': 0, preco: 0, 'sem-resposta': 0, outro: 0 }
  let semMotivo = 0
  doMes
    .filter((a) => a.status === 'faltou' || a.status === 'cancelado')
    .forEach((a) => {
      const m = obsPerda(a.obs)
      if (m) perdas[m] += 1
      else semMotivo += 1
    })
  return {
    marcados,
    realizados,
    taxa: encerrados > 0 ? Math.round((realizados / encerrados) * 100) : null,
    perdas,
    semMotivo,
  }
}
