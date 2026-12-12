'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { cancelCalendarEvent, createCalendarEvent, readCalendarAvailability } from '@/app/gestao/actions'
import { CUPONS_ATIVOS, FORMAS_PAGAMENTO, LOCAL_PADRAO, SESSOES_CATALOGO, SITE_URL_PUBLIC } from '@/lib/pricing'
import { dentroDoExpediente, fromMin, ultimoInicio } from '@/lib/slots'
import { AlertasPainel } from './alertas-painel'
import { FilaPainel } from './fila-painel'
import { LembretesPainel } from './lembretes-painel'
import { PERDA_LABEL, PERDA_OPCOES, obsPerda, preservarTagsInteligentes, stripInteligenteTags, withPerda, type PerdaMotivo } from '../lib/gestao-inteligente'

type Status = 'marcado' | 'realizado' | 'faltou' | 'cancelado'

export type GestaoAba = 'resumo' | 'atendimentos' | 'clientes' | 'links' | 'lembretes' | 'fila'
type Atend = {
  id: string
  data_hora: string
  cliente: string
  whatsapp: string
  sessao: string
  valor: number
  sinal: number
  pagamento: string
  status: Status
  cupom: string
  obs: string
}

const STATUS_TXT: Record<Status, string> = {
  marcado: 'Marcado',
  realizado: 'Realizado',
  faltou: 'Faltou',
  cancelado: 'Cancelado',
}

const PAGAMENTO_LABEL: Record<string, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
}

const GCAL_RE = /\[gcal:([a-zA-Z0-9_-]{5,1024})\]/
const extractGcalId = (obs?: string | null) => obs?.match(GCAL_RE)?.[1] ?? null
const stripGcalTag = (obs?: string | null) => (obs ?? '').replace(/\s*\[gcal:[a-zA-Z0-9_-]{5,1024}\]\s*/g, ' ').trim()
const withGcalTag = (obs: string, gcalId: string | null) => {
  const clean = stripGcalTag(obs)
  if (!gcalId) return clean
  return clean ? `${clean}\n[gcal:${gcalId}]` : `[gcal:${gcalId}]`
}

// O que o dono vê na obs: sem a tag do Google e sem as tags inteligentes.
const obsVisivel = (obs?: string | null) => stripInteligenteTags(stripGcalTag(obs))

const money = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
const dia = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const horaSp = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
const soDia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const dataChaveSp = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const mesChave = (iso: string) => dataChaveSp(iso).slice(0, 7)
const digits = (v: string) => v.replace(/\D/g, '')
const zapLink = (tel: string, msg: string) => {
  const d = digits(tel)
  const full = d.length <= 11 ? `55${d}` : d
  return `https://wa.me/${full}?text=${encodeURIComponent(msg)}`
}
const nomeMes = (chave: string) => new Date(`${chave}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

function spTodayKey() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

function duracaoDaSessao(nome: string) {
  return SESSOES_CATALOGO.find((s) => s.nome === nome)?.duracao ?? 60
}

function clientCalendarLink(a: { data_hora: string; sessao: string; valor: number; sinal: number }, duracaoMin = 60, local = LOCAL_PADRAO) {
  const start = new Date(a.data_hora)
  const end = new Date(start.getTime() + duracaoMin * 60_000)
  const fmt = (d: Date) => {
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
    return `${g('year')}${g('month')}${g('day')}T${g('hour')}${g('minute')}00`
  }
  const rest = Math.max(0, a.valor - a.sinal)
  const text = encodeURIComponent(`${a.sessao} - Thalyson`)
  const details = encodeURIComponent(`Atendimento presencial, sem videochamada. Total: ${money(a.valor)}. Sinal pago: ${money(a.sinal)}. Restante após a sessão: ${money(rest)}.`)
  const location = encodeURIComponent(local)
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${fmt(start)}/${fmt(end)}&details=${details}&location=${location}&ctz=America/Sao_Paulo`
}

function buildConfirmMsg(a: { cliente: string; data_hora: string; sessao: string; valor: number; sinal: number }, local = LOCAL_PADRAO) {
  const primeiro = a.cliente.trim().split(' ')[0] || 'tudo bem'
  const rest = Math.max(0, a.valor - a.sinal)
  const dur = duracaoDaSessao(a.sessao)
  const calUrl = clientCalendarLink(a, dur, local)
  return [
    `Oi, ${primeiro}! Horário confirmado com sucesso.`,
    ``,
    `• *Sessão:* ${a.sessao}`,
    `• *Quando:* ${dia(a.data_hora)}`,
    `• *Local:* ${local}`,
    `• *Sinal pago:* ${money(a.sinal)}`,
    `• *Restante após a sessão:* ${money(rest)}`,
    ``,
    `Quando estiver chegando, me avisa por aqui.`,
    `Salvar na sua agenda: ${calUrl}`,
  ].join('\n')
}

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    return false
  }
}

export function GestaoPainel({ calendarConnected = false, aba }: { calendarConnected?: boolean; aba: GestaoAba }) {
  const [lista, setLista] = useState<Atend[] | null>(null)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [busy, setBusy] = useState(false)
  const supabase = useMemo(() => createClient(), [])

  const carregar = useCallback(async () => {
    setErro('')
    const { data, error } = await supabase.from('atendimentos').select('*').order('data_hora', { ascending: false }).limit(1000)
    if (error) {
      setErro('Não foi possível ler os atendimentos. Entre de novo ou tente em alguns minutos.')
      setLista([])
      return
    }
    setLista((data ?? []).map((r) => ({ ...r, valor: Number(r.valor), sinal: Number(r.sinal), obs: r.obs ?? '' })) as Atend[])
  }, [supabase])

  useEffect(() => {
    void carregar()
  }, [carregar])

  // A seção agora vem da barra inferior fixa; limpa o aviso ao trocar de seção.
  useEffect(() => {
    setAviso('')
  }, [aba])

  async function mudarStatus(a: Atend, status: Status) {
    setBusy(true)
    setAviso('')
    const gcalId = extractGcalId(a.obs)
    let gcalMsg = ''
    if (status === 'cancelado' && gcalId && calendarConnected) {
      try {
        await cancelCalendarEvent(gcalId)
        gcalMsg = ' O evento também foi removido do Google Calendar.'
      } catch {
        gcalMsg = ' (Não consegui apagar do Google Calendar automaticamente — confira na aba Agenda.)'
      }
    }
    const nextObs = status === 'cancelado' && gcalId && calendarConnected ? stripGcalTag(a.obs) : a.obs
    const { error } = await supabase.from('atendimentos').update({ status, obs: nextObs }).eq('id', a.id)
    setBusy(false)
    if (error) {
      setAviso('Não foi possível atualizar.')
      return
    }
    setLista((l) => (l ? l.map((x) => (x.id === a.id ? { ...x, status, obs: nextObs } : x)) : l))
    if (gcalMsg) setAviso(`Status atualizado.${gcalMsg}`)
  }

  // Marca faltou/cancelado já com o motivo da perda (tag [perda:x] na obs).
  async function marcarPerda(a: Atend, status: 'faltou' | 'cancelado', motivo: PerdaMotivo) {
    setBusy(true)
    setAviso('')
    const gcalId = extractGcalId(a.obs)
    let gcalMsg = ''
    if (status === 'cancelado' && gcalId && calendarConnected) {
      try {
        await cancelCalendarEvent(gcalId)
        gcalMsg = ' O evento também foi removido do Google Calendar.'
      } catch {
        gcalMsg = ' (Não consegui apagar do Google Calendar automaticamente — confira na aba Agenda.)'
      }
    }
    const semGcal = status === 'cancelado' && gcalId && calendarConnected ? stripGcalTag(a.obs) : a.obs
    const nextObs = withPerda(semGcal, motivo)
    const { error } = await supabase.from('atendimentos').update({ status, obs: nextObs }).eq('id', a.id)
    setBusy(false)
    if (error) {
      setAviso('Não foi possível atualizar.')
      return
    }
    setLista((l) => (l ? l.map((x) => (x.id === a.id ? { ...x, status, obs: nextObs } : x)) : l))
    if (gcalMsg) setAviso(`Status atualizado.${gcalMsg}`)
  }

  async function atualizarObs(a: Atend, novaObsLimpa: string) {
    const gcalId = extractGcalId(a.obs)
    const obsFinal = withGcalTag(preservarTagsInteligentes(a.obs, novaObsLimpa), gcalId)
    setBusy(true)
    const { error } = await supabase.from('atendimentos').update({ obs: obsFinal }).eq('id', a.id)
    setBusy(false)
    if (error) {
      setAviso('Não foi possível salvar a observação.')
      return
    }
    setLista((l) => (l ? l.map((x) => (x.id === a.id ? { ...x, obs: obsFinal } : x)) : l))
    setAviso('Observação atualizada.')
  }

  async function apagar(a: Atend) {
    if (!window.confirm(`Apagar o atendimento de ${a.cliente} em ${dia(a.data_hora)}? Não dá para desfazer.`)) return
    setBusy(true)
    setAviso('')
    const gcalId = extractGcalId(a.obs)
    if (gcalId && calendarConnected) {
      try {
        await cancelCalendarEvent(gcalId)
      } catch {
        /* mantém exclusão do registro mesmo se o evento já tiver sido apagado manualmente */
      }
    }
    const { error } = await supabase.from('atendimentos').delete().eq('id', a.id)
    setBusy(false)
    if (error) {
      setAviso('Não foi possível apagar.')
      return
    }
    setLista((l) => (l ? l.filter((x) => x.id !== a.id) : l))
    setAviso(gcalId && calendarConnected ? 'Atendimento apagado e horário liberado no Google Calendar.' : 'Atendimento apagado.')
  }

  return (
    <>
      {erro && (
        <p className="admin-message" role="alert">
          {erro}
        </p>
      )}
      {aviso && (
        <p className="admin-message" role="status">
          {aviso}
        </p>
      )}
      {lista === null && <p className="admin-lead">Carregando…</p>}
      {lista !== null && aba === 'resumo' && (
        <>
          <Resumo lista={lista} busy={busy} onStatus={mudarStatus} />
          <AlertasPainel lista={lista} />
        </>
      )}
      {lista !== null && aba === 'lembretes' && <LembretesPainel lista={lista} supabase={supabase} onMudou={carregar} setAviso={setAviso} />}
      {lista !== null && aba === 'fila' && <FilaPainel supabase={supabase} setAviso={setAviso} />}
      {lista !== null && aba === 'atendimentos' && (
        <Atendimentos
          lista={lista}
          busy={busy}
          calendarConnected={calendarConnected}
          onStatus={mudarStatus}
          onPerda={marcarPerda}
          onObs={atualizarObs}
          onApagar={apagar}
          onSalvo={carregar}
          supabase={supabase}
          setAviso={setAviso}
        />
      )}
      {lista !== null && aba === 'clientes' && <Clientes lista={lista} supabase={supabase} onMudou={carregar} setAviso={setAviso} />}
      {aba === 'links' && <Links setAviso={setAviso} />}
    </>
  )
}

function Resumo({
  lista,
  busy,
  onStatus,
}: {
  lista: Atend[]
  busy: boolean
  onStatus: (a: Atend, s: Status) => void
}) {
  const hoje = spTodayKey()
  const agora = hoje.slice(0, 7)
  const [y, m] = agora.split('-').map(Number)
  const anterior = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  const doMes = (c: string) => lista.filter((a) => mesChave(a.data_hora) === c)
  const feitas = (c: string) => doMes(c).filter((a) => a.status === 'realizado')
  const atual = feitas(agora)
  const ant = feitas(anterior)
  const soma = (l: Atend[]) => l.reduce((t, a) => t + a.valor, 0)
  const fat = soma(atual)
  const fatAnt = soma(ant)
  const ticket = atual.length ? fat / atual.length : 0
  const aReceber = doMes(agora)
    .filter((a) => a.status === 'marcado')
    .reduce((t, a) => t + Math.max(0, a.valor - a.sinal), 0)
  const sinais = doMes(agora)
    .filter((a) => a.status === 'marcado')
    .reduce((t, a) => t + a.sinal, 0)

  const porSessao = new Map<string, { n: number; v: number }>()
  const porPagamento = new Map<string, { n: number; v: number }>()
  atual.forEach((a) => {
    const x = porSessao.get(a.sessao) ?? { n: 0, v: 0 }
    x.n += 1
    x.v += a.valor
    porSessao.set(a.sessao, x)

    const pg = PAGAMENTO_LABEL[a.pagamento] ?? (a.pagamento || 'Outro')
    const p = porPagamento.get(pg) ?? { n: 0, v: 0 }
    p.n += 1
    p.v += a.valor
    porPagamento.set(pg, p)
  })
  const ranking = [...porSessao.entries()].sort((a, b) => b[1].v - a[1].v)
  const pagamentos = [...porPagamento.entries()].sort((a, b) => b[1].v - a[1].v)

  const faltas = doMes(agora).filter((a) => a.status === 'faltou' || a.status === 'cancelado').length
  const totalEncerrados = atual.length + faltas
  const comparecimento = totalEncerrados > 0 ? Math.round((atual.length / totalEncerrados) * 100) : null
  const variacao = fatAnt > 0 ? Math.round(((fat - fatAnt) / fatAnt) * 100) : null

  const deHoje = lista
    .filter((a) => a.status === 'marcado' && dataChaveSp(a.data_hora) === hoje)
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora))
  const aReceberHoje = deHoje.reduce((t, a) => t + Math.max(0, a.valor - a.sinal), 0)

  const proximos = lista
    .filter((a) => a.status === 'marcado' && new Date(a.data_hora) >= new Date())
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora))
    .slice(0, 6)

  return (
    <>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <div>
            <h2>Agenda de hoje</h2>
            <p>
              {deHoje.length === 0
                ? 'Nenhum atendimento marcado para hoje pela gestão.'
                : `${deHoje.length} atendimento(s) hoje · ${money(aReceberHoje)} restante(s) a receber.`}
            </p>
          </div>
        </div>
        {deHoje.length > 0 && (
          <ul className="busy-list">
            {deHoje.map((a) => (
              <li key={a.id} className="adm-item">
                <div className="adm-item-top">
                  <span>
                    <strong>{horaSp(a.data_hora)}</strong> · {a.cliente}
                  </span>
                  <span>{a.sessao}</span>
                </div>
                <div className="adm-item-sub">
                  Restante: {money(Math.max(0, a.valor - a.sinal))}
                  {!a.whatsapp && <> · <span className="adm-badge cancelado">sem contato</span></>}
                  {obsVisivel(a.obs) && <> · {obsVisivel(a.obs)}</>}
                </div>
                <div className="adm-item-acoes">
                  <button className="admin-primary" disabled={busy} onClick={() => onStatus(a, 'realizado')}>
                    Realizado
                  </button>
                  {a.whatsapp && (
                    <a className="admin-secondary" href={zapLink(a.whatsapp, buildConfirmMsg(a))} target="_blank" rel="noopener noreferrer">
                      Confirmar WhatsApp
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div>
            <h2>Resumo de {nomeMes(agora)}</h2>
            <p>Conta só os atendimentos marcados como "Realizado".</p>
          </div>
        </div>
        <div className="adm-cards">
          <div>
            <span>Faturamento</span>
            <strong>{money(fat)}</strong>
            {variacao !== null && (
              <small>
                {variacao >= 0 ? '+' : ''}
                {variacao}% sobre {nomeMes(anterior)}
              </small>
            )}
          </div>
          <div>
            <span>Sessões feitas</span>
            <strong>{atual.length}</strong>
            <small>
              {ant.length} no mês passado{comparecimento !== null ? ` · ${comparecimento}% presença` : ''}
            </small>
          </div>
          <div>
            <span>Valor médio</span>
            <strong>{money(ticket)}</strong>
            <small>por sessão</small>
          </div>
          <div>
            <span>A receber</span>
            <strong>{money(aReceber)}</strong>
            <small>{money(sinais)} já em sinais</small>
          </div>
        </div>
        <h3 className="adm-h3">Sessões que mais vendem</h3>
        {ranking.length === 0 ? (
          <p>Nenhuma sessão realizada neste mês ainda.</p>
        ) : (
          <ul className="busy-list">
            {ranking.map(([nome, x]) => (
              <li key={nome} className="adm-li">
                <span>{nome}</span>
                <span>
                  {x.n} sessão(ões) · {money(x.v)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {pagamentos.length > 0 && (
          <>
            <h3 className="adm-h3">Formas de pagamento</h3>
            <ul className="busy-list">
              {pagamentos.map(([pg, x]) => (
                <li key={pg} className="adm-li">
                  <span>{pg}</span>
                  <span>
                    {x.n} sessão(ões) · {money(x.v)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <h3 className="adm-h3">Próximos marcados</h3>
        {proximos.length === 0 ? (
          <p>Nenhum atendimento marcado pela gestão.</p>
        ) : (
          <ul className="busy-list">
            {proximos.map((a) => (
              <li key={a.id} className="adm-item">
                <div className="adm-item-top">
                  <span>
                    <strong>{dia(a.data_hora)}</strong> · {a.cliente}
                  </span>
                  <span>{a.sessao}</span>
                </div>
                {!a.whatsapp && (
                  <div className="adm-item-sub">
                    <span className="adm-badge cancelado">sem contato</span>
                  </div>
                )}
                <div className="adm-item-acoes">
                  <button className="admin-primary" disabled={busy} onClick={() => onStatus(a, 'realizado')}>
                    Realizado
                  </button>
                  {a.whatsapp && (
                    <a className="admin-secondary" href={zapLink(a.whatsapp, buildConfirmMsg(a))} target="_blank" rel="noopener noreferrer">
                      Confirmar WhatsApp
                    </a>
                  )}
                  <button className="admin-secondary" disabled={busy} onClick={() => onStatus(a, 'cancelado')}>
                    Cancelou
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {faltas > 0 && <p className="admin-note">{faltas} falta(s) ou cancelamento(s) neste mês.</p>}
        <p className="admin-note">O faturamento começa a contar do dia em que você passa a registrar os atendimentos aqui.</p>
      </section>
    </>
  )
}

function Atendimentos({
  lista,
  busy,
  calendarConnected,
  onStatus,
  onPerda,
  onObs,
  onApagar,
  onSalvo,
  supabase,
  setAviso,
}: {
  lista: Atend[]
  busy: boolean
  calendarConnected: boolean
  onStatus: (a: Atend, s: Status) => void
  onPerda: (a: Atend, s: 'faltou' | 'cancelado', m: PerdaMotivo) => void
  onObs: (a: Atend, obs: string) => void
  onApagar: (a: Atend) => void
  onSalvo: () => void
  supabase: ReturnType<typeof createClient>
  setAviso: (s: string) => void
}) {
  const [f, setF] = useState({
    cliente: '',
    whatsapp: '',
    sessao: SESSOES_CATALOGO[1].nome as string,
    local: LOCAL_PADRAO,
    data: spTodayKey(),
    hora: '19:00',
    duracao: String(SESSOES_CATALOGO[1].duracao),
    valor: String(SESSOES_CATALOGO[1].valor),
    sinal: '40',
    pagamento: 'pix',
    cupom: '',
    obs: '',
    sincronizarAgenda: calendarConnected,
  })
  const [salvando, setSalvando] = useState(false)
  const [conferindo, setConferindo] = useState(false)
  const [dispAviso, setDispAviso] = useState('')
  const [ultimoConfirmado, setUltimoConfirmado] = useState<{
    cliente: string
    whatsapp: string
    data_hora: string
    sessao: string
    valor: number
    sinal: number
    local: string
  } | null>(null)

  const [busca, setBusca] = useState('')
  const [periodo, setPeriodo] = useState<'todos' | 'hoje' | 'proximos' | 'mes'>('todos')
  const [filtro, setFiltro] = useState<'todos' | Status>('todos')
  const [limite, setLimite] = useState(40)
  const [perdaAlvo, setPerdaAlvo] = useState<{ a: Atend; status: 'faltou' | 'cancelado' } | null>(null)
  const [remarcando, setRemarcando] = useState<{ a: Atend; data: string; hora: string } | null>(null)
  const [remarcandoBusy, setRemarcandoBusy] = useState(false)
  // WhatsApp digitado depois para um atendimento "sem contato" (a cliente
  // confirmou no WhatsApp do dono e o número chegou por lá): um campo por
  // atendimento, salvo com o mesmo update do painel.
  const [zapNovo, setZapNovo] = useState<Record<string, string>>({})
  const [zapSalvando, setZapSalvando] = useState<string | null>(null)

  // Registra o WhatsApp de um atendimento "sem contato" e tira a marca:
  // o distintivo some sozinho porque ele deriva de !a.whatsapp. Só aceita
  // número válido com DDD; nunca inventa número.
  async function onZapNovo(a: Atend) {
    const zapClean = digits(zapNovo[a.id] ?? '').slice(0, 11)
    if (zapClean.length < 10 || zapClean.length > 11) {
      setAviso('Coloca um WhatsApp válido com DDD.')
      return
    }
    setZapSalvando(a.id)
    const { error } = await supabase.from('atendimentos').update({ whatsapp: zapClean }).eq('id', a.id)
    setZapSalvando(null)
    if (error) {
      setAviso(error.message || 'Não foi possível salvar o WhatsApp.')
      return
    }
    setZapNovo((m) => {
      const n = { ...m }
      delete n[a.id]
      return n
    })
    setAviso('WhatsApp salvo — sem contato resolvido.')
    onSalvo()
  }

  useEffect(() => {
    setF((prev) => ({ ...prev, sincronizarAgenda: calendarConnected }))
  }, [calendarConnected])

  async function conferirHorario() {
    if (!f.data || !f.hora) {
      setDispAviso('Escolha o dia e a hora primeiro.')
      return
    }
    const start = new Date(`${f.data}T${f.hora}:00-03:00`)
    const dur = Math.max(20, Math.min(180, Number(f.duracao) || 60))
    const end = new Date(start.getTime() + dur * 60_000)
    if (!Number.isFinite(start.getTime())) {
      setDispAviso('Data ou horário inválido.')
      return
    }
    if (!dentroDoExpediente(start, end)) {
      setDispAviso(`Fora do expediente: ${dur} min precisa começar até às ${fromMin(ultimoInicio(dur))} para terminar às 22h.`)
      return
    }
    setConferindo(true)
    setDispAviso('')
    try {
      const dayStart = new Date(`${f.data}T00:00:00-03:00`)
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60_000)
      const busySlots = await readCalendarAvailability(dayStart.toISOString(), dayEnd.toISOString())
      const conflito = busySlots.find(
        (b: { start: string; end: string }) => new Date(b.start).getTime() < end.getTime() && new Date(b.end).getTime() > start.getTime(),
      )
      if (conflito) {
        setDispAviso(`Atenção: já existe compromisso na agenda de ${horaSp(conflito.start)} até ${horaSp(conflito.end)}.`)
      } else {
        setDispAviso(`Horário livre na agenda (${f.hora} às ${horaSp(end.toISOString())}).`)
      }
    } catch {
      setDispAviso('Não consegui consultar o Google Calendar agora.')
    } finally {
      setConferindo(false)
    }
  }

  // Remarcação pelo painel: troca data_hora, cancela o evento antigo e cria
  // o novo no Google Calendar. O horário antigo volta a ficar livre.
  async function remarcarHorario() {
    if (!remarcando) return
    const { a } = remarcando
    const quando = new Date(`${remarcando.data}T${remarcando.hora}:00-03:00`)
    if (!Number.isFinite(quando.getTime())) {
      setAviso('Escolha o dia e a hora.')
      return
    }
    if (quando.getTime() < Date.now() + 12 * 60 * 60_000) {
      setAviso('Remarcação grátis só até 12h antes da sessão.')
      return
    }
    const dur = duracaoDaSessao(a.sessao)
    const fim = new Date(quando.getTime() + dur * 60_000)
    const conflitoPainel = lista.some((x) => {
      if (x.id === a.id || x.status !== 'marcado') return false
      const s = new Date(x.data_hora).getTime()
      const e = s + duracaoDaSessao(x.sessao) * 60_000
      return s < fim.getTime() && e > quando.getTime()
    })
    if (conflitoPainel) {
      setAviso('Já existe um atendimento marcado nesse horário no painel.')
      return
    }
    setRemarcandoBusy(true)
    setAviso('')
    try {
      if (calendarConnected) {
        const dayStart = new Date(`${remarcando.data}T00:00:00-03:00`)
        const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60_000)
        const ocupados = await readCalendarAvailability(dayStart.toISOString(), dayEnd.toISOString())
        const inicioAntigo = new Date(a.data_hora).getTime()
        const conflito = ocupados.find((b: { start: string; end: string }) => {
          const s = new Date(b.start).getTime()
          const e = new Date(b.end).getTime()
          if (s === inicioAntigo) return false // o próprio evento antigo
          return s < fim.getTime() && e > quando.getTime()
        })
        if (conflito) {
          setAviso(`Esse horário não está livre na agenda (${horaSp(conflito.start)} até ${horaSp(conflito.end)}).`)
          return
        }
      }
      let novoGcalId: string | null = null
      if (calendarConnected) {
        try {
          const res = await createCalendarEvent({
            name: a.cliente,
            phone: digits(a.whatsapp) || a.whatsapp,
            session: a.sessao,
            start: quando.toISOString(),
            end: fim.toISOString(),
            location: LOCAL_PADRAO,
            total: a.valor,
            deposit: Math.min(a.sinal, a.valor),
          })
          novoGcalId = res.id
        } catch {
          setAviso('Não consegui criar o novo evento no Google Calendar. Nada foi mudado.')
          return
        }
      }
      const gcalAntigo = extractGcalId(a.obs)
      if (gcalAntigo && calendarConnected) {
        try {
          await cancelCalendarEvent(gcalAntigo)
        } catch {
          /* o evento antigo pode ser apagado à mão na aba Agenda */
        }
      }
      const base = obsVisivel(a.obs)
      const obsFinal = withGcalTag(preservarTagsInteligentes(a.obs, base), novoGcalId)
      const { error } = await supabase.from('atendimentos').update({ data_hora: quando.toISOString(), obs: obsFinal }).eq('id', a.id)
      if (error) {
        if (novoGcalId && calendarConnected) {
          try {
            await cancelCalendarEvent(novoGcalId)
          } catch {
            /* evento novo órfão: aparece na agenda e pode ser apagado à mão */
          }
        }
        setAviso('Não foi possível remarcar.')
        return
      }
      setAviso(`Remarcado para ${dia(quando.toISOString())}. O horário antigo ficou livre — confira a lista de espera na aba Fila.`)
      setRemarcando(null)
      onSalvo()
    } catch {
      setAviso('Não consegui conferir a agenda agora. Tente de novo.')
    } finally {
      setRemarcandoBusy(false)
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setAviso('')
    setDispAviso('')
    const quando = new Date(`${f.data}T${f.hora}:00-03:00`)
    if (!Number.isFinite(quando.getTime())) {
      setAviso('Escolha o dia e a hora.')
      return
    }
    const dur = Math.max(20, Math.min(180, Number(f.duracao) || 60))
    const fim = new Date(quando.getTime() + dur * 60_000)
    if (!dentroDoExpediente(quando, fim)) {
      setAviso(`Não salvei: fora do expediente. Sessão de ${dur} min precisa começar até às ${fromMin(ultimoInicio(dur))} para terminar às 22h.`)
      return
    }
    const valorNum = Number(f.valor) || 0
    const sinalNum = Number(f.sinal) || 0
    const clienteClean = f.cliente.trim().slice(0, 100)
    const zapClean = digits(f.whatsapp).slice(0, 20)

    setSalvando(true)
    let gcalId: string | null = null
    let gcalErro = false
    if (f.sincronizarAgenda && calendarConnected) {
      try {
        const res = await createCalendarEvent({
          name: clienteClean,
          phone: zapClean || f.whatsapp.trim(),
          session: f.sessao,
          start: quando.toISOString(),
          end: fim.toISOString(),
          location: f.local.trim() || LOCAL_PADRAO,
          total: valorNum,
          deposit: Math.min(sinalNum, valorNum),
        })
        gcalId = res.id
      } catch {
        gcalErro = true
      }
    }

    const obsFinal = withGcalTag(f.obs, gcalId)
    const { error } = await supabase.from('atendimentos').insert({
      data_hora: quando.toISOString(),
      cliente: clienteClean,
      whatsapp: zapClean,
      sessao: f.sessao,
      valor: valorNum,
      sinal: sinalNum,
      pagamento: f.pagamento,
      cupom: f.cupom.trim().toUpperCase().slice(0, 40),
      obs: obsFinal,
      status: 'marcado',
    })
    setSalvando(false)

    if (error) {
      setAviso('Não foi possível salvar no painel. Confira os dados.')
      return
    }

    setUltimoConfirmado({
      cliente: clienteClean,
      whatsapp: zapClean,
      data_hora: quando.toISOString(),
      sessao: f.sessao,
      valor: valorNum,
      sinal: sinalNum,
      local: f.local.trim() || LOCAL_PADRAO,
    })

    if (f.sincronizarAgenda && calendarConnected) {
      setAviso(
        gcalErro
          ? 'Atendimento salvo no painel, mas não consegui criar na Agenda do Google (crie manualmente na aba Agenda).'
          : 'Atendimento salvo no painel e bloqueado no Google Calendar!',
      )
    } else {
      setAviso('Atendimento registrado no painel.')
    }

    setF((prev) => ({ ...prev, cliente: '', whatsapp: '', cupom: '', obs: '' }))
    onSalvo()
  }

  const hoje = spTodayKey()
  const mesAtual = hoje.slice(0, 7)
  const q = busca.trim().toLowerCase()
  const qDigits = digits(busca)

  const filtrados = useMemo(() => {
    const agoraMs = Date.now()
    return lista.filter((a) => {
      if (filtro !== 'todos' && a.status !== filtro) return false
      if (periodo === 'hoje' && dataChaveSp(a.data_hora) !== hoje) return false
      if (periodo === 'proximos' && (a.status !== 'marcado' || new Date(a.data_hora).getTime() < agoraMs)) return false
      if (periodo === 'mes' && mesChave(a.data_hora) !== mesAtual) return false
      if (q) {
        const hitText = a.cliente.toLowerCase().includes(q) || a.sessao.toLowerCase().includes(q) || obsVisivel(a.obs).toLowerCase().includes(q)
        const hitZap = qDigits.length > 0 && digits(a.whatsapp).includes(qDigits)
        if (!hitText && !hitZap) return false
      }
      return true
    })
  }, [lista, filtro, periodo, hoje, mesAtual, q, qDigits])

  const mostrar = filtrados.slice(0, limite)

  return (
    <>
      <section className="admin-panel">
        <h2>Registrar atendimento</h2>
        <p>Anote o pedido confirmado. Se o Google Calendar estiver conectado, já bloqueia o horário no site automaticamente.</p>
        <form className="admin-event-form" onSubmit={salvar}>
          <label>
            Nome
            <input required maxLength={100} value={f.cliente} onChange={(e) => setF({ ...f, cliente: e.target.value })} />
          </label>
          <label>
            WhatsApp (com DDD)
            <input required inputMode="tel" maxLength={20} placeholder="11 99999-9999" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} />
          </label>
          <div className="admin-form-row">
            <label>
              Sessão
              <select
                value={f.sessao}
                onChange={(e) => {
                  const s = SESSOES_CATALOGO.find((x) => x.nome === e.target.value)
                  setF({ ...f, sessao: e.target.value, valor: String(s?.valor ?? f.valor), duracao: String(s?.duracao ?? f.duracao) })
                }}
              >
                {SESSOES_CATALOGO.map((s) => (
                  <option key={s.slug}>{s.nome}</option>
                ))}
              </select>
            </label>
            <label>
              Local
              <input required maxLength={200} value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} />
            </label>
            <label>
              Duração (min)
              <input required type="number" min="20" max="180" step="5" value={f.duracao} onChange={(e) => setF({ ...f, duracao: e.target.value })} />
            </label>
          </div>
          <div className="admin-form-row">
            <label>
              Dia
              <input required type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />
            </label>
            <label>
              Hora
              <input required type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} />
            </label>
            <label>
              Pagamento
              <select value={f.pagamento} onChange={(e) => setF({ ...f, pagamento: e.target.value })}>
                {FORMAS_PAGAMENTO.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="admin-form-row">
            <label>
              Valor total (R$)
              <input required type="number" min="0" step="0.01" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />
            </label>
            <label>
              Sinal pago (R$)
              <input required type="number" min="0" step="0.01" value={f.sinal} onChange={(e) => setF({ ...f, sinal: e.target.value })} />
            </label>
            <label>
              Cupom (se usou)
              <input maxLength={40} value={f.cupom} onChange={(e) => setF({ ...f, cupom: e.target.value })} />
            </label>
          </div>
          <label>
            Observações (opcional — só você vê)
            <textarea maxLength={400} placeholder="Preferência de pressão, endereço completo, combinados…" value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} />
          </label>
          {calendarConnected && (
            <label className="adm-check">
              <input type="checkbox" checked={f.sincronizarAgenda} onChange={(e) => setF({ ...f, sincronizarAgenda: e.target.checked })} />
              <span>Criar evento privado no Google Calendar e bloquear no site</span>
            </label>
          )}
          <div className="admin-actions">
            <button className="admin-primary" disabled={salvando}>
              {salvando ? 'Salvando…' : f.sincronizarAgenda && calendarConnected ? 'Salvar e bloquear na agenda' : 'Salvar atendimento'}
            </button>
            {calendarConnected && (
              <button type="button" className="admin-secondary" disabled={conferindo || salvando} onClick={conferirHorario}>
                {conferindo ? 'Conferindo…' : 'Conferir horário livre'}
              </button>
            )}
          </div>
          {dispAviso && (
            <p className="admin-message" role="status">
              {dispAviso}
            </p>
          )}
        </form>

        {ultimoConfirmado && ultimoConfirmado.whatsapp && (
          <div className="adm-highlight">
            <p>
              <strong>Confirmação pronta para {ultimoConfirmado.cliente}</strong> ({dia(ultimoConfirmado.data_hora)})
            </p>
            <div className="admin-actions" style={{ marginTop: 0 }}>
              <a
                className="admin-primary"
                style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                href={zapLink(ultimoConfirmado.whatsapp, buildConfirmMsg(ultimoConfirmado, ultimoConfirmado.local))}
                target="_blank"
                rel="noopener noreferrer"
              >
                Enviar confirmação no WhatsApp
              </a>
              <button type="button" className="admin-secondary" onClick={() => setUltimoConfirmado(null)}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div>
            <h2>Atendimentos</h2>
            <p>
              {filtrados.length} de {lista.length} registro(s).
            </p>
          </div>
        </div>
        <label className="adm-busca">
          Buscar por nome, WhatsApp, sessão ou anotação
          <input
            placeholder="Ex.: Lucas, 99999, Sensitiva…"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value)
              setLimite(40)
            }}
          />
        </label>
        <div className="adm-filtros" role="group" aria-label="Filtrar por período">
          {(
            [
              ['todos', 'Todo período'],
              ['hoje', 'Hoje'],
              ['proximos', 'Próximos'],
              ['mes', 'Este mês'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              aria-pressed={periodo === k}
              className={periodo === k ? 'on' : ''}
              onClick={() => {
                setPeriodo(k)
                setLimite(40)
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="adm-filtros" role="group" aria-label="Filtrar por situação">
          {(['todos', 'marcado', 'realizado', 'faltou', 'cancelado'] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={filtro === k}
              className={filtro === k ? 'on' : ''}
              onClick={() => {
                setFiltro(k)
                setLimite(40)
              }}
            >
              {k === 'todos' ? 'Todos' : STATUS_TXT[k]}
            </button>
          ))}
        </div>
        {mostrar.length === 0 ? (
          <p>Nenhum atendimento encontrado com esses filtros.</p>
        ) : (
          <ul className="busy-list">
            {mostrar.map((a) => {
              const gcalId = extractGcalId(a.obs)
              const obsLimpa = obsVisivel(a.obs)
              const perda = obsPerda(a.obs)
              return (
                <li key={a.id} className="adm-item">
                  <div className="adm-item-top">
                    <span>
                      <strong>{dia(a.data_hora)}</strong> · {a.cliente}
                    </span>
                    <span className={`adm-badge ${a.status}`}>{STATUS_TXT[a.status]}</span>
                  </div>
                  <div className="adm-item-sub">
                    {a.sessao} · {money(a.valor)}
                    {a.sinal > 0 && <> · sinal {money(a.sinal)}</>}
                    {a.pagamento && <> · {PAGAMENTO_LABEL[a.pagamento] ?? a.pagamento}</>}
                    {a.cupom && <> · cupom {a.cupom}</>}
                    {!a.whatsapp && <> · <span className="adm-badge cancelado">sem contato</span></>}
                    {gcalId && <span className="adm-gcal-tag"> · Na agenda Google</span>}
                    {a.status !== 'marcado' && perda && <> · perda: {PERDA_LABEL[perda]}</>}
                  </div>
                  {obsLimpa && <div className="adm-obs">{obsLimpa}</div>}
                  <div className="adm-item-acoes">
                    {a.status === 'marcado' && (
                      <>
                        <button className="admin-primary" disabled={busy} onClick={() => onStatus(a, 'realizado')}>
                          Realizado
                        </button>
                        <button className="admin-secondary" disabled={busy} onClick={() => setPerdaAlvo({ a, status: 'faltou' })}>
                          Faltou
                        </button>
                        <button className="admin-secondary" disabled={busy} onClick={() => setPerdaAlvo({ a, status: 'cancelado' })}>
                          Cancelou
                        </button>
                        <button
                          className="admin-secondary"
                          disabled={busy}
                          onClick={() =>
                            setRemarcando({
                              a,
                              data: dataChaveSp(a.data_hora),
                              hora: horaSp(a.data_hora),
                            })
                          }
                        >
                          Remarcar
                        </button>
                      </>
                    )}
                    {a.status !== 'marcado' && (
                      <button className="admin-secondary" disabled={busy} onClick={() => onStatus(a, 'marcado')}>
                        Voltar para marcado
                      </button>
                    )}
                    {a.whatsapp && a.status === 'marcado' && (
                      <a className="admin-secondary" href={zapLink(a.whatsapp, buildConfirmMsg(a))} target="_blank" rel="noopener noreferrer">
                        Confirmar WhatsApp
                      </a>
                    )}
                    {a.whatsapp && a.status !== 'marcado' && (
                      <a className="admin-secondary" href={zapLink(a.whatsapp, `Oi, ${a.cliente.split(' ')[0]}!`)} target="_blank" rel="noopener noreferrer">
                        WhatsApp
                      </a>
                    )}
                    {!a.whatsapp && (
                      <span className="adm-zap-novo">
                        <input
                          type="tel"
                          inputMode="tel"
                          maxLength={16}
                          placeholder="WhatsApp com DDD"
                          value={zapNovo[a.id] ?? ''}
                          onChange={(e) => setZapNovo((m) => ({ ...m, [a.id]: e.target.value }))}
                          aria-label={`WhatsApp de ${a.cliente}`}
                        />
                        <button
                          className="admin-secondary"
                          disabled={zapSalvando === a.id || !(zapNovo[a.id] ?? '').trim()}
                          onClick={() => void onZapNovo(a)}
                        >
                          Salvar WhatsApp
                        </button>
                      </span>
                    )}
                    <button
                      className="admin-secondary"
                      disabled={busy}
                      onClick={() => {
                        const nova = window.prompt(`Observação para ${a.cliente}:`, obsLimpa)
                        if (nova !== null) void onObs(a, nova)
                      }}
                    >
                      {obsLimpa ? 'Editar obs' : 'Anotar'}
                    </button>
                    <button className="admin-secondary" disabled={busy} onClick={() => onApagar(a)}>
                      Apagar
                    </button>
                  </div>
                  {perdaAlvo?.a.id === a.id && (
                    <div className="adm-item-acoes" role="group" aria-label="Motivo da perda">
                      <span>motivo da perda?</span>
                      {PERDA_OPCOES.map((m) => (
                        <button
                          key={m}
                          type="button"
                          className="admin-secondary"
                          disabled={busy}
                          onClick={() => {
                            if (!perdaAlvo) return
                            const alvo = perdaAlvo
                            setPerdaAlvo(null)
                            void onPerda(alvo.a, alvo.status, m)
                          }}
                        >
                          {PERDA_LABEL[m]}
                        </button>
                      ))}
                      <button type="button" className="admin-secondary" onClick={() => setPerdaAlvo(null)}>
                        Voltar
                      </button>
                    </div>
                  )}
                  {remarcando?.a.id === a.id && (
                    <div className="admin-event-form" style={{ marginTop: 12 }}>
                      <div className="admin-form-row">
                        <label>
                          Novo dia
                          <input
                            type="date"
                            value={remarcando.data}
                            onChange={(e) => {
                              if (!remarcando) return
                              setRemarcando({ ...remarcando, data: e.target.value })
                            }}
                          />
                        </label>
                        <label>
                          Nova hora
                          <input
                            type="time"
                            value={remarcando.hora}
                            onChange={(e) => {
                              if (!remarcando) return
                              setRemarcando({ ...remarcando, hora: e.target.value })
                            }}
                          />
                        </label>
                      </div>
                      <p className="admin-note">remarcação grátis até 12h antes. o horário antigo volta a ficar livre.</p>
                      <div className="admin-actions" style={{ marginTop: 0 }}>
                        <button type="button" className="admin-primary" disabled={remarcandoBusy} onClick={() => void remarcarHorario()}>
                          {remarcandoBusy ? 'Remarcando…' : 'Confirmar remarcação'}
                        </button>
                        <button type="button" className="admin-secondary" disabled={remarcandoBusy} onClick={() => setRemarcando(null)}>
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {filtrados.length > limite && (
          <div className="admin-actions">
            <button type="button" className="admin-secondary" onClick={() => setLimite((l) => l + 40)}>
              Mostrar mais ({filtrados.length - limite} restantes)
            </button>
          </div>
        )}
      </section>
    </>
  )
}

function Clientes({
  lista,
  supabase,
  onMudou,
  setAviso,
}: {
  lista: Atend[]
  supabase: ReturnType<typeof createClient>
  onMudou: () => void
  setAviso: (s: string) => void
}) {
  const [busca, setBusca] = useState('')
  const [segmento, setSegmento] = useState<'todos' | 'sumidos' | 'recorrentes' | 'vips'>('todos')

  const clientes = useMemo(() => {
    const mapa = new Map<
      string,
      {
        chave: string
        nome: string
        whatsapp: string
        feitas: number
        faltas: number
        gasto: number
        ultima: string
        sessoes: Map<string, number>
        total: number
      }
    >()
    lista.forEach((a) => {
      const chave = digits(a.whatsapp) || a.cliente.toLowerCase()
      const c = mapa.get(chave) ?? { chave, nome: a.cliente, whatsapp: a.whatsapp, feitas: 0, faltas: 0, gasto: 0, ultima: '', sessoes: new Map(), total: 0 }
      c.total += 1
      if (a.status === 'realizado') {
        c.feitas += 1
        c.gasto += a.valor
        c.sessoes.set(a.sessao, (c.sessoes.get(a.sessao) ?? 0) + 1)
        if (a.data_hora > c.ultima) c.ultima = a.data_hora
      } else if (a.status === 'faltou') {
        c.faltas += 1
      }
      mapa.set(chave, c)
    })
    return [...mapa.values()].sort((a, b) => b.gasto - a.gasto)
  }, [lista])

  const agoraMs = Date.now()
  const diaMs = 24 * 60 * 60 * 1000
  const quinze = agoraMs - 15 * diaMs
  const trinta = agoraMs - 30 * diaMs

  const filtrados = clientes.filter((c) => {
    if (busca && !c.nome.toLowerCase().includes(busca.toLowerCase()) && !digits(c.whatsapp).includes(digits(busca) || '§')) return false
    const ultMs = c.ultima ? new Date(c.ultima).getTime() : 0
    if (segmento === 'sumidos') return c.feitas > 0 && ultMs > 0 && ultMs < trinta
    if (segmento === 'recorrentes') return c.feitas > 0 && ultMs >= trinta && ultMs < quinze
    if (segmento === 'vips') return c.feitas >= 3
    return true
  })

  const sumidos = clientes.filter((c) => c.feitas > 0 && c.ultima && new Date(c.ultima).getTime() < trinta && c.whatsapp)

  async function apagarCliente(c: { nome: string; whatsapp: string; chave: string }) {
    if (!window.confirm(`Apagar ${c.nome} e todos os atendimentos dele? Use quando o cliente pedir para remover os dados. Não dá para desfazer.`)) return
    const ids = lista.filter((a) => (digits(a.whatsapp) || a.cliente.toLowerCase()) === c.chave).map((a) => a.id)
    const { error } = await supabase.from('atendimentos').delete().in('id', ids)
    if (error) {
      setAviso('Não foi possível apagar o cliente.')
      return
    }
    setAviso(`${c.nome} foi apagado.`)
    onMudou()
  }

  return (
    <>
      {sumidos.length > 0 && (
        <section className="admin-panel">
          <h2>Sumidos há mais de 30 dias ({sumidos.length})</h2>
          <p>Quem já fez sessão e não voltou. O botão abre o WhatsApp com convite pronto (já com link do cupom RELAX25).</p>
          <ul className="busy-list">
            {sumidos.slice(0, 15).map((c) => (
              <li key={c.chave} className="adm-li">
                <span>
                  <strong>{c.nome}</strong> · última em {soDia(c.ultima)}
                </span>
                <a
                  className="admin-primary"
                  style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                  href={zapLink(
                    c.whatsapp,
                    `Oi, ${c.nome.split(' ')[0]}! Faz um tempo desde a sua última sessão. Se bater vontade de relaxar essa semana, tenho horários livres — e pode usar o cupom RELAX25 (R$ 25 off): ${SITE_URL_PUBLIC}/?cupom=RELAX25`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Reativar no WhatsApp
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="admin-panel">
        <h2>Clientes ({clientes.length})</h2>
        <label className="adm-busca">
          Buscar por nome ou WhatsApp
          <input value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <div className="adm-filtros" role="group" aria-label="Filtrar clientes">
          {(
            [
              ['todos', 'Todos'],
              ['vips', 'VIPs (3+)'],
              ['recorrentes', '15–30 dias'],
              ['sumidos', '+30 dias'],
            ] as const
          ).map(([k, lbl]) => (
            <button key={k} type="button" aria-pressed={segmento === k} className={segmento === k ? 'on' : ''} onClick={() => setSegmento(k)}>
              {lbl}
            </button>
          ))}
        </div>
        {filtrados.length === 0 ? (
          <p>Nenhum cliente neste filtro.</p>
        ) : (
          <ul className="busy-list">
            {filtrados.slice(0, 60).map((c) => {
              const fav = [...c.sessoes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
              const ticketCliente = c.feitas > 0 ? c.gasto / c.feitas : 0
              return (
                <li key={c.chave} className="adm-item">
                  <div className="adm-item-top">
                    <span>
                      <strong>{c.nome}</strong>
                    </span>
                    <span>
                      {c.feitas} sessão(ões){c.faltas > 0 ? ` · ${c.faltas} falta(s)` : ''}
                    </span>
                  </div>
                  <div className="adm-item-sub">
                    Gastou {money(c.gasto)}
                    {c.feitas > 1 && <> · média {money(ticketCliente)}</>}
                    {c.ultima && <> · última em {soDia(c.ultima)}</>}
                    {fav && <> · prefere {fav}</>}
                    {!c.whatsapp && <> · <span className="adm-badge cancelado">sem contato</span></>}
                  </div>
                  <div className="adm-item-acoes">
                    {c.whatsapp && (
                      <a className="admin-secondary" href={zapLink(c.whatsapp, `Oi, ${c.nome.split(' ')[0]}!`)} target="_blank" rel="noopener noreferrer">
                        WhatsApp
                      </a>
                    )}
                    <button className="admin-secondary" onClick={() => apagarCliente(c)}>
                      Apagar dados
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}

function Links({ setAviso }: { setAviso: (s: string) => void }) {
  const [sessao, setSessao] = useState('sensitiva')
  const [cupom, setCupom] = useState('')
  const [copiado, setCopiado] = useState('')
  const url = `${SITE_URL_PUBLIC}/?sessao=${sessao}${cupom ? `&cupom=${cupom}` : ''}`
  const nome = SESSOES_CATALOGO.find((s) => s.slug === sessao)?.nome ?? ''
  const textos = [
    ['Story ou anúncio', `${nome}. Vagas esta semana. Escolha o dia e o horário e o pedido chega pronto no meu WhatsApp:\n${url}`],
    ['Mensagem para quem sumiu', `Oi! Separei um horário pra você. É só escolher o dia aqui e me mandar o pedido:\n${url}`],
  ]
  async function copiar1(k: string, t: string) {
    const ok = await copiar(t)
    setCopiado(ok ? k : '')
    setAviso(ok ? '' : 'Não consegui copiar. Segure no texto e copie à mão.')
  }
  return (
    <section className="admin-panel">
      <h2>Links e cupons</h2>
      <p>Escolha a sessão e, se quiser, um cupom. O cliente cai direto na sessão escolhida, com o desconto aplicado.</p>
      <div className="admin-event-form">
        <label>
          Sessão
          <select value={sessao} onChange={(e) => setSessao(e.target.value)}>
            {SESSOES_CATALOGO.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cupom
          <select value={cupom} onChange={(e) => setCupom(e.target.value)}>
            <option value="">Sem cupom</option>
            {CUPONS_ATIVOS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="adm-url" aria-label="Link pronto">
        {url}
      </p>
      <div className="admin-actions">
        <button className="admin-primary" onClick={() => copiar1('link', url)}>
          {copiado === 'link' ? 'Link copiado!' : 'Copiar link'}
        </button>
        <a className="admin-secondary" href={url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
          Abrir para testar
        </a>
      </div>
      <h3 className="adm-h3">Textos prontos com o link</h3>
      {textos.map(([k, t]) => (
        <div key={k} className="adm-texto">
          <p>
            <strong>{k}</strong>
          </p>
          <p style={{ whiteSpace: 'pre-wrap' }}>{t}</p>
          <button className="admin-secondary" onClick={() => copiar1(k, t)}>
            {copiado === k ? 'Copiado!' : 'Copiar texto'}
          </button>
        </div>
      ))}
      <p className="admin-note">Cupom ativo: RELAX25 (R$ 25 de desconto em cada massagem). Para trocar o código ou o valor, peça para eu ajustar.</p>
    </section>
  )
}

