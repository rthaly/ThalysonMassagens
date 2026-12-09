// app/api/checkout/route.ts
//
// POST /api/checkout — cria o pagamento Pix do SINAL de um agendamento.
//
// O servidor calcula TUDO: sessão, total, desconto, sinal e resto. Nenhum
// valor vindo do cliente é confiável. O slot é revalidado na agenda real
// (readPublicBusy + freeSlots) antes de criar o pagamento — se ocupado,
// 409 e nenhum Pix é gerado.
//
// Regras (não mudam):
//   - sessões: classica R$ 180 (60 min), sensitiva R$ 250 (80 min),
//     completa R$ 390 (80 min), aparo_solo R$ 130 (45 min)
//   - cupom RELAX25 = −R$ 25 nas 4 sessões, válido até 30/12/2026
//   - sinal = min(40, total com desconto); resto = total − sinal
//   - horários 09h–22h, de hora em hora; agenda com até 14 dias de
//     antecedência (mesma janela de lib/slots.ts)

import { NextResponse } from 'next/server'
import { CUPONS_ATIVOS, SESSOES_CATALOGO, SITE_URL_PUBLIC } from '@/lib/pricing'
import { addDays, freeSlots, isValidDate, spNow } from '@/lib/slots'
import { readPublicBusy } from '@/lib/calendar'
import { digits } from '@/lib/gestao-inteligente'
import {
  MercadoPagoError,
  criarPagamentoPix,
  emailSinteticoPix,
  mercadoPagoConfigurado,
} from '@/lib/mercadopago'

export const dynamic = 'force-dynamic'

const CUPOM_DESCONTO = 25
const CUPOM_VALIDADE = '2026-12-30' // último dia em que RELAX25 vale
const SINAL_MAXIMO = 40
const QR_VALIDADE_MINUTOS = 30
const HORA_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/

type SessaoCatalogo = (typeof SESSOES_CATALOGO)[number]

// Mesmo modelo de app/api/remarcar/route.ts (normZap): o painel grava o
// whatsapp só com dígitos e sem o 55; o cliente pode vir com 55.
function normZap(v: string): string {
  const d = digits(v)
  return d.startsWith('55') && d.length > 11 ? d.slice(2) : d
}

// isValidDate de lib/slots.ts aceita datas inexistentes (ex.: 2026-02-30,
// que o Date do JS rola para 02/03). Aqui a checagem é estrita.
function dataValida(data: string): boolean {
  if (!DATA_RE.test(data) || !isValidDate(data)) return false
  const [ano, mes, dia] = data.split('-').map(Number)
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

function erro(mensagem: string, status: number): NextResponse {
  return NextResponse.json({ erro: mensagem }, { status })
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown
  try {
    body = (await request.json()) as unknown
  } catch {
    return erro('informe a sessão, a data, a hora, o nome e o whatsapp', 400)
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return erro('informe a sessão, a data, a hora, o nome e o whatsapp', 400)
  }
  const b = body as Record<string, unknown>

  // 1. Sessão — só o slug do catálogo vale; preço e duração vêm de lá.
  const sessao = typeof b.sessao === 'string' ? b.sessao : ''
  const item: SessaoCatalogo | undefined = SESSOES_CATALOGO.find((s) => s.slug === sessao)
  if (!item) return erro('sessão inválida', 400)

  // 2. Data — hoje ou depois (no relógio de São Paulo), até 14 dias.
  const data = typeof b.data === 'string' ? b.data : ''
  if (!dataValida(data)) return erro('data inválida', 400)
  const hoje = spNow().date
  if (data < hoje) return erro('escolha uma data de hoje em diante', 400)
  if (data > addDays(hoje, 13)) return erro('agendamos com até 14 dias de antecedência', 400)

  // 3. Hora — 09:00 às 21:00, de hora em hora (os slots são horários).
  //    O fim da sessão (hora + duração) nunca passa das 22h — quem garante
  //    isso é o freeSlots no passo 6; aqui só entra o formato e a faixa.
  const hora = typeof b.hora === 'string' ? b.hora : ''
  if (!HORA_RE.test(hora)) return erro('hora inválida', 400)
  const [horaH, horaM] = hora.split(':').map(Number)
  if (horaH < 9 || horaH > 21 || horaM !== 0) {
    return erro('os horários são de hora em hora, das 9h às 21h', 400)
  }

  // 4. Nome e WhatsApp.
  const nome = typeof b.nome === 'string' ? b.nome.trim().slice(0, 100) : ''
  if (nome.length < 2) return erro('informe o seu nome', 400)
  const zap = typeof b.whatsapp === 'string' ? normZap(b.whatsapp) : ''
  if (zap.length < 10 || zap.length > 11) return erro('informe um whatsapp válido com DDD', 400)

  // 5. Cupom — opcional; inválido ou fora da validade é erro, não silêncio
  //    (o cliente digitou esperando desconto — não dá para ignorar).
  const cupomBruto = typeof b.cupom === 'string' ? b.cupom.trim().toUpperCase() : ''
  let cupom = ''
  let desconto = 0
  if (cupomBruto !== '') {
    const cupons = CUPONS_ATIVOS as readonly string[]
    if (!cupons.includes(cupomBruto)) return erro('cupom inválido', 400)
    if (hoje > CUPOM_VALIDADE) return erro('esse cupom expirou', 400)
    cupom = cupomBruto
    desconto = CUPOM_DESCONTO
  }

  // 6. Valores — calculados no servidor, nunca lidos do cliente.
  const total = item.valor - desconto
  const sinal = Math.min(SINAL_MAXIMO, total)
  const resto = total - sinal

  // 7. Sem token, checkout indisponível — antes de tocar na agenda.
  if (!mercadoPagoConfigurado()) {
    return erro('checkout indisponível no momento, tenta de novo em instantes', 503)
  }

  // 8. Revalida o slot na agenda real. Se o Google não responder, não dá
  //    para garantir que o horário está livre — 503 em vez de cobrar um
  //    sinal por um horário que pode estar ocupado.
  const inicioDia = new Date(`${data}T00:00:00-03:00`)
  const fimDia = new Date(inicioDia.getTime() + 24 * 60 * 60_000)
  const busy = await readPublicBusy(inicioDia, fimDia)
  if (busy === null) {
    return erro('não consegui conferir a agenda agora, tenta de novo em instantes', 503)
  }
  const livres = freeSlots(data, item.duracao, false, busy)
  if (!livres.includes(hora)) {
    return erro('esse horário não está mais livre', 409)
  }

  // 9. Cria o pagamento Pix do SINAL. Os dados da reserva vão no metadata
  //    (tudo string) e no external_reference — é daí que o webhook lê
  //    quando o pagamento for aprovado; nada fica só no navegador.
  const dataBR = `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`
  const descricao = `Sinal — ${item.nome} — ${dataBR} ${hora}`
  const externalReference = `relaxarhoje-${item.slug}-${data.replace(/-/g, '')}-${hora.replace(':', '')}`
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || SITE_URL_PUBLIC).replace(/\/$/, '')
  const notificationUrl =
    process.env.MP_NOTIFICATION_URL?.trim() || `${baseUrl}/api/webhook/mercadopago`
  const expiraEm = new Date(Date.now() + QR_VALIDADE_MINUTOS * 60_000)

  try {
    const pagamento = await criarPagamentoPix({
      valorSinal: sinal,
      descricao,
      externalReference,
      metadata: {
        sessao: item.slug,
        data,
        hora,
        nome,
        whatsapp: zap,
        cupom,
        total: String(total),
        sinal: String(sinal),
        duracaoMin: String(item.duracao),
      },
      notificationUrl,
      payerEmail: emailSinteticoPix(zap),
      payerFirstName: nome.split(/\s+/)[0] ?? nome,
      expiraEm,
    })

    return NextResponse.json({
      paymentId: pagamento.paymentId,
      qrCodeBase64: pagamento.qrCodeBase64,
      copiaECola: pagamento.copiaECola,
      valorSinal: sinal,
      total,
      resto,
      expiraEm: pagamento.expiraEm ?? expiraEm.toISOString(),
    })
  } catch (err) {
    if (err instanceof MercadoPagoError) {
      const status = err.status >= 400 && err.status < 600 ? err.status : 502
      return erro(err.message, status)
    }
    console.error('checkout: erro inesperado:', err instanceof Error ? err.message : 'unknown error')
    return erro('não foi possível gerar o Pix agora, tenta de novo em instantes', 502)
  }
}
