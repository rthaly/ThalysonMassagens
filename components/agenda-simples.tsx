'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CUPONS_ATIVOS, SESSOES_CATALOGO } from '@/lib/pricing'
import { PUBLIC_FAQ, PUBLIC_SERVICES } from '@/lib/site'
import { addDays, freeSlots, spNow, type Busy } from '@/lib/slots'
import { reviews as REVIEWS_V7, sessions as SESSOES_DETALHE, whatsapp } from '@/lib/content'
import { AvaliacoesV7 } from './avaliacoes-v7'
import { OndePesaV7 } from './onde-pesa-v7'
import { SobreV7 } from './sobre-v7'
import { PlanosV7 } from './planos-v7'
import styles from './agenda-simples.module.css'
import v7 from './secoes-v7.module.css'

// ---------------------------------------------------------------------------
// Fonte dos dados (não duplicar valores neste arquivo):
// - preço e duração p/ cálculo: SESSOES_CATALOGO (lib/pricing.ts)
// - nome público, rótulo de duração e descrição: PUBLIC_SERVICES (lib/site.ts)
//   O catálogo interno usa "Mix Tântrico" e "Apenas Aparo de Pelos" — esses
//   nomes NUNCA aparecem na tela; o público vem de PUBLIC_SERVICES.
// - SESSOES_CATALOGO[i] corresponde a PUBLIC_SERVICES[i] (mesma ordem, 4 itens).
// - A ordem de exibição é por preço (Aparo → Relaxante → Sensitiva → Mix).
//   O checkout usa o slug, nunca a posição — a ordem não afeta nada.
// ---------------------------------------------------------------------------

type SessaoExibicao = {
  slug: string
  nome: string
  curto: string
  descricao: string
  minutos: string
  preco: number
  duracao: number
  tag: string
  dark: boolean
}

const NOMES_CURTOS = ['Massagem Relaxante', 'Massagem Sensitiva', 'Massagem Mix', 'Aparo na máquina']
const ORDEM_EXIBICAO = [3, 0, 1, 2] // por preço: 130, 180, 250, 390

const SESSOES: SessaoExibicao[] = ORDEM_EXIBICAO.map((i) => ({
  slug: SESSOES_CATALOGO[i].slug,
  nome: PUBLIC_SERVICES[i].name,
  curto: NOMES_CURTOS[i],
  descricao: PUBLIC_SERVICES[i].description,
  minutos: PUBLIC_SERVICES[i].minutes,
  preco: SESSOES_CATALOGO[i].valor,
  duracao: SESSOES_CATALOGO[i].duracao,
  tag: i === 0 ? 'A mais procurada' : '',
  dark: i === 0,
}))

// Passo a passo "Ver o que acontece" (v7): lib/content.ts já tem os passos
// de cada sessão (transcritos do site antigo). O catálogo usa pkgId.
const DETALHE_POR_SLUG = new Map(SESSOES_DETALHE.map((s) => [s.pkgId, s]))

// FAQ visível ("Primeira vez?"), na ordem da prévia v5. A 5ª pergunta de
// PUBLIC_FAQ (remarcar) já está coberta no rodapé do "Como funciona".
const FAQ_ORDEM = [
  'É minha primeira vez, tudo bem?',
  'Como faço para reservar?',
  'Onde fica o atendimento?',
  'Preciso levar alguma coisa?',
]
const FAQ_V5 = FAQ_ORDEM.map((q) => PUBLIC_FAQ.find((f) => f.q === q)).filter(
  (f): f is { q: string; a: string } => Boolean(f),
)

// 5ª pergunta visível da prévia v7 ("Quais são os horários...") — não está
// em PUBLIC_FAQ (não entra no JSON-LD), só na lista visível da home.
const FAQ_V7 = [
  ...FAQ_V5.slice(0, 3),
  { q: 'Quais são os horários de atendimento?', a: 'Das 09h às 22h, todos os dias.' },
  ...FAQ_V5.slice(3),
]

const SINAL = 40
const CUPOM_CODIGO = 'RELAX25'
const CUPOM_DESCONTO = 25 // R$ — única fonte: C.COUPONS.RELAX25 em components/legacy-experience.tsx
const CUPOM_VALIDO_ATE = '2026-12-30' // último dia válido (inclusive)
const DIAS_A_FRENTE = 14
const POLL_INTERVAL_MS = 5000
const POLL_MAX_TENTATIVAS = 60
const AGEND_POLL_MAX_TENTATIVAS = 6

type Dia = { iso: string; curto: string; num: number; longo: string; hoje: boolean }

function proximosDias(): Dia[] {
  const hoje = spNow().date
  const wdCurto = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short' })
  const wdLongo = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' })
  const out: Dia[] = []
  for (let i = 0; i < DIAS_A_FRENTE; i++) {
    const iso = addDays(hoje, i)
    const d = new Date(`${iso}T12:00:00-03:00`)
    out.push({
      iso,
      curto: wdCurto.format(d).replace('.', ''),
      num: Number(iso.slice(8, 10)),
      longo: wdLongo.format(d),
      hoje: i === 0,
    })
  }
  return out
}

type CheckoutResp = {
  paymentId: string
  qrCodeBase64: string
  copiaECola: string
  valorSinal: number
  total: number
  resto: number
}

type CheckoutStatus = { status?: string; pago?: boolean; aprovado?: boolean }

type AgendamentoStatus = { agendado?: boolean; atendimentoId?: string | null; gcalEventId?: string | null }

function pagamentoAprovado(j: CheckoutStatus): boolean {
  return j.status === 'approved' || j.status === 'paid' || j.pago === true || j.aprovado === true
}

const brl = (v: number) => `R$ ${v}`

export default function AgendaSimples() {
  const dias = useMemo(() => proximosDias(), [])
  const [sessaoSlug, setSessaoSlug] = useState('')
  const [diaIso, setDiaIso] = useState('')
  const [hora, setHora] = useState('')
  const [nome, setNome] = useState('')
  const [zap, setZap] = useState('')
  const [maior18, setMaior18] = useState(false)
  const [cupomInput, setCupomInput] = useState('')
  const [cupomAplicado, setCupomAplicado] = useState(false)
  const [cupomMsg, setCupomMsg] = useState({ texto: '', ok: false })
  const [busy, setBusy] = useState<Busy[] | null>(null)
  const [agendaLive, setAgendaLive] = useState(true)
  const [checkout, setCheckout] = useState<CheckoutResp | null>(null)
  const [checkoutErro, setCheckoutErro] = useState('')
  const [gerandoPix, setGerandoPix] = useState(false)
  const [pago, setPago] = useState(false)
  const [agendado, setAgendado] = useState<boolean | null>(null)
  const [pollMsg, setPollMsg] = useState('')
  const [copiado, setCopiado] = useState('')

  const stepDayRef = useRef<HTMLDivElement>(null)
  const stepTimeRef = useRef<HTMLDivElement>(null)
  const checkoutRef = useRef<HTMLDivElement>(null)
  const verifyRef = useRef<HTMLDivElement>(null)
  const tentativasRef = useRef(0)
  const agendTentativasRef = useRef(0)

  const sessao = SESSOES.find((s) => s.slug === sessaoSlug)
  const dia = dias.find((d) => d.iso === diaIso)

  const horasLivres = useMemo(() => {
    if (!dia || !sessao) return []
    return freeSlots(dia.iso, sessao.duracao, false, busy ?? [])
  }, [dia, sessao, busy])

  const desconto = cupomAplicado ? CUPOM_DESCONTO : 0
  const total = sessao ? Math.max(sessao.preco - desconto, 0) : 0
  const sinal = Math.min(SINAL, total)
  const resto = total - sinal

  const zapDigitos = zap.replace(/\D/g, '')
  const nomeErro = nome.trim().length > 0 && nome.trim().length < 3
  const pronto =
    Boolean(sessao && dia && hora) &&
    nome.trim().length >= 3 &&
    zapDigitos.length >= 10 &&
    zapDigitos.length <= 11 &&
    maior18

  const passo = hora ? 4 : dia ? 3 : sessao ? 2 : 1

  // Widget "Próximo horário livre" no hero (v7): mesma fonte da agenda —
  // /api/disponibilidade + freeSlots, duração da Relaxante (60 min, a mais
  // procurada). Nunca dado de demonstração: sem busy, não mostra nada.
  const nextSlot = useMemo(() => {
    if (!busy) return null
    for (const d of dias) {
      const livres = freeSlots(d.iso, SESSOES_CATALOGO[0].duracao, false, busy)
      if (livres.length > 0) {
        const rotulo = d.hoje ? 'hoje' : d.iso === addDays(dias[0].iso, 1) ? 'amanhã' : `${d.curto} ${d.num}`
        return { iso: d.iso, hora: livres[0], rotulo: `${rotulo}, ${livres[0]}` }
      }
    }
    return null
  }, [busy, dias])

  const notaMedia = (REVIEWS_V7.reduce((acc, r) => acc + r.stars, 0) / REVIEWS_V7.length)
    .toFixed(1)
    .replace('.', ',')

  // Agenda ao vivo: mesmo padrão do /remarcar — GET /api/disponibilidade,
  // freeSlots() em cima do busy. Se live:false (ou a chamada falhar), mostra
  // tudo livre e avisa discretamente; nunca trava a agenda por causa disso.
  useEffect(() => {
    let vivo = true
    const carregar = () => {
      fetch('/api/disponibilidade', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: unknown) => {
          if (!vivo || !j || typeof j !== 'object') return
          const o = j as { live?: unknown; busy?: unknown }
          setAgendaLive(o.live === true)
          setBusy(
            Array.isArray(o.busy)
              ? (o.busy as Busy[]).filter((b) => typeof b?.start === 'string' && typeof b?.end === 'string')
              : [],
          )
        })
        .catch(() => {
          if (vivo) {
            setAgendaLive(false)
            setBusy([])
          }
        })
    }
    carregar()
    const id = setInterval(carregar, 120000)
    return () => {
      vivo = false
      clearInterval(id)
    }
  }, [])

  // Mudou a escolha depois do Pix gerado: o Pix era do horário antigo.
  // Descarta e gera outro — o pagamento ainda não caiu, então nada se perde.
  const primeiroRender = useRef(true)
  useEffect(() => {
    if (primeiroRender.current) {
      primeiroRender.current = false
      return
    }
    if (!pago) {
      setCheckout(null)
      setCheckoutErro('')
      setPollMsg('')
    }
  }, [sessaoSlug, diaIso, hora, cupomAplicado, pago])

  const copiar = useCallback(async (texto: string, qual: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(qual)
      setTimeout(() => setCopiado(''), 2500)
    } catch {
      setCopiado('')
    }
  }, [])

  function aplicarCupom() {
    const v = cupomInput.trim().toUpperCase()
    if (v === '') {
      setCupomAplicado(false)
      setCupomMsg({ texto: '', ok: false })
      return
    }
    if (!(CUPONS_ATIVOS as readonly string[]).includes(v)) {
      setCupomAplicado(false)
      setCupomMsg({ texto: 'Cupom inválido. Tenta RELAX25.', ok: false })
      return
    }
    if (spNow().date > CUPOM_VALIDO_ATE) {
      setCupomAplicado(false)
      setCupomMsg({ texto: 'Esse cupom venceu em 30/12/2026.', ok: false })
      return
    }
    setCupomAplicado(true)
    setCupomMsg({ texto: 'Cupom aplicado: R$ 25 off.', ok: true })
  }

  function escolherSessao(slug: string) {
    if (slug === sessaoSlug) return
    setSessaoSlug(slug)
    setDiaIso('')
    setHora('')
    stepDayRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function escolherDia(iso: string) {
    if (iso === diaIso) return
    setDiaIso(iso)
    setHora('')
    stepTimeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Widget do hero: vai para o dia do próximo horário livre.
  function irProximoHorario() {
    if (!nextSlot) return
    if (nextSlot.iso === diaIso) {
      stepTimeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    escolherDia(nextSlot.iso)
  }

  async function gerarPix() {
    if (!sessao || !dia || !hora || !pronto) return
    setGerandoPix(true)
    setCheckoutErro('')
    try {
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessao: sessao.slug,
          data: dia.iso,
          hora,
          nome: nome.trim(),
          whatsapp: zapDigitos,
          ...(cupomAplicado ? { cupom: CUPOM_CODIGO } : {}),
        }),
      })
      const j = (await r.json()) as CheckoutResp & { erro?: string }
      if (!r.ok) {
        setCheckoutErro(j.erro ?? 'não consegui gerar o Pix agora.')
        return
      }
      setCheckout(j)
      tentativasRef.current = 0
      setPollMsg('')
      checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch {
      setCheckoutErro('não consegui gerar o Pix agora. tenta de novo ou me chama no WhatsApp.')
    } finally {
      setGerandoPix(false)
    }
  }

  const checarPagamento = useCallback(async () => {
    if (!checkout || pago) return
    tentativasRef.current += 1
    if (tentativasRef.current > POLL_MAX_TENTATIVAS) {
      setPollMsg('ainda não confirmei o pagamento — se já pagou, me chama no WhatsApp que eu confirmo teu horário.')
      return
    }
    try {
      const r = await fetch(`/api/checkout/${encodeURIComponent(checkout.paymentId)}`, { cache: 'no-store' })
      if (!r.ok) return
      const j = (await r.json()) as CheckoutStatus
      if (pagamentoAprovado(j)) setPago(true)
    } catch {
      // tenta de novo no próximo ciclo
    }
  }, [checkout, pago])

  useEffect(() => {
    if (!checkout || pago) return
    const id = setInterval(() => {
      void checarPagamento()
    }, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [checkout, pago, checarPagamento])

  // Depois do Pix aprovado, o atendimento ainda não existe: quem cria é
  // o webhook, de forma assíncrona. A página só afirma "horário é teu"
  // quando esta rota confirma que o atendimento já foi criado — até lá,
  // agendado === null (confirmando) e a mensagem de WhatsApp fica
  // indisponível. Se em ~30 s nada aparecer, agendado === false e o
  // cliente recebe o caminho do WhatsApp em vez de ficar sem resposta.
  const checarAgendamento = useCallback(async () => {
    if (!checkout || agendado !== null) return
    agendTentativasRef.current += 1
    const esgotou = agendTentativasRef.current >= AGEND_POLL_MAX_TENTATIVAS
    try {
      const r = await fetch(`/api/checkout/${encodeURIComponent(checkout.paymentId)}/agendamento`, {
        cache: 'no-store',
      })
      if (!r.ok) {
        if (esgotou) setAgendado(false)
        return
      }
      const j = (await r.json()) as AgendamentoStatus
      if (j.agendado === true) {
        setAgendado(true)
        return
      }
      if (esgotou) setAgendado(false)
    } catch {
      if (esgotou) setAgendado(false)
    }
  }, [checkout, agendado])

  useEffect(() => {
    if (!pago || !checkout || agendado !== null) return
    agendTentativasRef.current = 0
    void checarAgendamento()
    const id = setInterval(() => {
      void checarAgendamento()
    }, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [pago, checkout, agendado, checarAgendamento])

  useEffect(() => {
    if (pago) verifyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [pago])

  const qrSrc =
    checkout && (checkout.qrCodeBase64.startsWith('data:') ? checkout.qrCodeBase64 : `data:image/png;base64,${checkout.qrCodeBase64}`)

  const mensagemWa =
    pago && sessao && dia && checkout
      ? `Oi, Thalyson! Sou ${nome.trim()} e confirmei meu agendamento:\n• Sessão: ${sessao.nome} (${sessao.minutos} min)\n• Quando: ${dia.longo} às ${hora}\n• Total: ${brl(checkout.total)} (sinal de ${brl(checkout.valorSinal)} no Pix — pago)\n${cupomAplicado ? '• Cupom RELAX25 aplicado.\n' : ''}Me confirma o horário?`
      : ''
  const waHref = `https://wa.me/${whatsapp}?text=${encodeURIComponent(mensagemWa)}`
  const waAjudaHref = `https://wa.me/${whatsapp}?text=${encodeURIComponent('Oi, Thalyson! Tentei agendar pelo site e não consegui gerar o Pix.')}`

  return (
    <div className={styles.page}>
      {/* HERO EDITORIAL (v5) — creme, retrato vertical com bloco âmbar atrás */}
      <section className={styles.hero} id="topo">
        <header className={styles.siteHeader}>
          <div className={styles.headerWrap}>
            <a className={styles.brand} href="#topo">
              Relaxe com Thalyson
            </a>
            <a className={styles.btn} href="#agenda">
              Agendar
            </a>
          </div>
        </header>
        <div className={styles.heroWrap}>
          <div className={styles.heroText}>
            <p className={styles.kicker}>Terapeuta corporal · Bela Vista, São Paulo</p>
            <h1>
              Tire o peso
              <br />
              do corpo.
              <br />
              Desligue
              <br />
              a cabeça.
            </h1>
            <p className={styles.heroSub}>
              Atendo com hora marcada, só uma pessoa por horário, na Bela Vista, perto do Metrô Anhangabaú — ou no seu
              endereço em SP.
            </p>
            <div className={styles.ctaRow}>
              <a className={styles.btn} href="#agenda">
                Agende em 1 minuto
              </a>
              <a className={styles.textlink} href="#agenda">
                Ver sessões e valores
              </a>
            </div>
            <p className={styles.ctaNote}>09h às 22h, todos os dias</p>
            {nextSlot ? (
              <div className={v7.nextSlot}>
                <p>
                  Próximo horário livre <strong>{nextSlot.rotulo}</strong>
                </p>
                <button type="button" className={v7.nextSlotBtn} onClick={irProximoHorario}>
                  Ver horários
                </button>
              </div>
            ) : busy === null ? (
              <p className={v7.nextSlotLoading}>Conferindo o próximo horário livre...</p>
            ) : null}
            <p className={v7.heroReviews}>
              <a href="#avaliacoes">
                ★★★★★ {notaMedia} · {REVIEWS_V7.length} avaliações — ver o que dizem
              </a>
            </p>
          </div>
          <figure className={styles.portrait}>
            <img
              src="/hero-massagem.webp"
              alt="Thalyson fazendo massagem nas costas de um cliente na maca de madeira, em sala com parede branca"
              width={998}
              height={1331}
              fetchPriority="high"
            />
            <figcaption className={styles.caption}>Thalyson, terapeuta corporal — Bela Vista, São Paulo</figcaption>
          </figure>
        </div>
      </section>

      {/* LINHA DA DOR */}
      <section className={styles.pain}>
        <div className={styles.wrap}>
          <h2>
            O dia todo pesa.
            <br />
            <span className={styles.dim}>Aqui desliga.</span>
          </h2>
        </div>
      </section>

      {/* POR QUE O RELAXE? — 4 cards, 1 escuro + 3 claros */}
      <section className={styles.why}>
        <div className={styles.wrap}>
          <div className={styles.whyHead}>
            <div>
              <h2>Por que o Relaxe?</h2>
              <p>O que importa é como você é atendido do começo ao fim.</p>
            </div>
            <a className={styles.btn} href="#agenda">
              Agende em 1 minuto
            </a>
          </div>
          <div className={styles.whyGrid}>
            <div className={`${styles.whyCard} ${styles.dark}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5" />
              </svg>
              <h3>Só você no horário</h3>
              <p>Atendimento individual, uma experiência sensorial no seu ritmo, sem mais ninguém no espaço.</p>
              <a className={styles.miniBtn} href="#agenda">
                Agendar
              </a>
            </div>
            <div className={styles.whyCard}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h9M19 7h1M4 17h3M13 17h7" />
                <circle cx="16" cy="7" r="2.2" />
                <circle cx="10" cy="17" r="2.2" />
              </svg>
              <h3>A gente alinha antes</h3>
              <p>Antes de começar, a gente alinha pressão, música e o que você prefere.</p>
              <a className={styles.miniBtn} href="#agenda">
                Agendar
              </a>
            </div>
            <div className={styles.whyCard}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <h3>Perto do Metrô Anhangabaú</h3>
              <p>Na Bela Vista, 09h às 22h, todos os dias; ou no seu endereço em SP.</p>
              <a className={styles.miniBtn} href="#agenda">
                Agendar
              </a>
            </div>
            <div className={styles.whyCard}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="7" width="18" height="10" rx="2" />
                <circle cx="12" cy="12" r="2.5" />
                <path d="M6.5 10.5h.01M17.5 13.5h.01" />
              </svg>
              <h3>Sinal de R$ 40 no Pix</h3>
              <p>Descontado do total. Remarque grátis até 12h antes.</p>
              <a className={styles.miniBtn} href="#agenda">
                Agendar
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* AVALIAÇÕES (v7) — as 11 reais */}
      <AvaliacoesV7 />

      {/* ONDE PESA MAIS? (v7) */}
      <OndePesaV7 onEscolherSessao={escolherSessao} />

      {/* AGENDA */}
      <section className={styles.agenda} id="agenda">
        <div className={styles.wrap}>
          <div className={styles.agendaHead}>
            <h2>Marca o teu horário</h2>
            <p>Você vê o valor antes de marcar. Escolhe a sessão, o dia e o horário.</p>
          </div>

          <div className={styles.progress} aria-label="Progresso do agendamento">
            {(['Sessão', 'Dia', 'Horário', 'Confirmar'] as const).map((rotulo, i) => {
              const n = i + 1
              return (
                <div key={rotulo} className={`${styles.pstep} ${passo === n ? styles.active : ''} ${passo > n ? styles.done : ''}`}>
                  <span className={styles.dot}>{passo > n ? '✓' : n}</span>
                  <span className={styles.lbl}>{rotulo}</span>
                  {n < 4 && <span className={styles.bar} />}
                </div>
              )
            })}
          </div>

          {/* Passo 1: sessão — largura total, fileira de 4 cards de preço */}
          <div className={styles.stepBlock}>
            <div className={styles.stepHead}>
              <span className={styles.num}>01</span>
              <h3>Escolhe a sessão</h3>
              <span className={styles.picked}>
                {sessao && (
                  <>
                    {sessao.nome}{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setSessaoSlug('')
                        setDiaIso('')
                        setHora('')
                      }}
                    >
                      Trocar
                    </button>
                  </>
                )}
              </span>
            </div>
            <div className={styles.svcs} role="group" aria-label="Sessões">
              {SESSOES.map((s) => {
                const detalhe = DETALHE_POR_SLUG.get(s.slug)
                return (
                  <div key={s.slug} className={v7.svcCard}>
                    <button
                      type="button"
                      className={`${styles.svc} ${s.dark ? styles.dark : ''} ${sessaoSlug === s.slug ? styles.sel : ''}`}
                      aria-pressed={sessaoSlug === s.slug}
                      onClick={() => escolherSessao(s.slug)}
                    >
                      {s.tag && <span className={styles.svcTag}>{s.tag}</span>}
                      <span className={styles.svcName}>{s.curto}</span>
                      <span className={styles.svcPrice}>
                        <span className={styles.cur}>R$</span> {s.preco}
                      </span>
                      <span className={styles.svcMeta}>por sessão, {s.minutos.replace(' a ', '–')} min</span>
                      <span className={styles.svcDesc}>{s.descricao}</span>
                      <span className={styles.svcCta}>{sessaoSlug === s.slug ? 'Escolhida ✓' : 'Agendar'}</span>
                    </button>
                    {detalhe && (
                      <details className={v7.svcSteps}>
                        <summary>Ver o que acontece</summary>
                        <ol>
                          {detalhe.steps.map((passo) => (
                            <li key={passo}>{passo}</li>
                          ))}
                        </ol>
                        {detalhe.note && <p className={v7.svcObs}>{detalhe.note}</p>}
                      </details>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className={styles.booking}>
            <div>
              {/* Passo 2: dia */}
              <div ref={stepDayRef} className={`${styles.stepBlock} ${!sessao ? styles.locked : ''}`}>
                <div className={styles.stepHead}>
                  <span className={styles.num}>02</span>
                  <h3>Escolhe o dia</h3>
                  <span className={styles.picked}>
                    {dia && (
                      <>
                        {dia.longo}{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setDiaIso('')
                            setHora('')
                          }}
                        >
                          Trocar
                        </button>
                      </>
                    )}
                  </span>
                </div>
                <div className={styles.days} role="group" aria-label="Dias disponíveis">
                  {dias.map((d) => (
                    <button
                      key={d.iso}
                      type="button"
                      className={`${styles.day} ${diaIso === d.iso ? styles.sel : ''}`}
                      aria-pressed={diaIso === d.iso}
                      onClick={() => escolherDia(d.iso)}
                    >
                      <span className={styles.dayWd}>{d.curto}</span>
                      <span className={styles.dayNum}>{d.num}</span>
                      <span className={styles.dayToday}>{d.hoje ? 'Hoje' : ''}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Passo 3: horário */}
              <div ref={stepTimeRef} className={`${styles.stepBlock} ${!dia ? styles.locked : ''}`}>
                <div className={styles.stepHead}>
                  <span className={styles.num}>03</span>
                  <h3>Escolhe o horário</h3>
                  <span className={styles.picked}>
                    {hora && (
                      <>
                        {hora}{' '}
                        <button type="button" onClick={() => setHora('')}>
                          Trocar
                        </button>
                      </>
                    )}
                  </span>
                </div>
                {busy === null ? (
                  <p className={styles.slotsNote}>carregando horários...</p>
                ) : horasLivres.length === 0 ? (
                  <p className={styles.slotsNote}>nenhum horário livre nesse dia. escolhe outro dia.</p>
                ) : (
                  <div className={styles.slots} role="group" aria-label="Horários livres">
                    {horasLivres.map((h) => (
                      <button
                        key={h}
                        type="button"
                        className={`${styles.slot} ${hora === h ? styles.sel : ''}`}
                        aria-pressed={hora === h}
                        onClick={() => setHora(h)}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                )}
                <p className={styles.slotsNote}>Atendimento das 09h às 22h, todos os dias.</p>
                {!agendaLive && busy !== null && (
                  <p className={styles.liveNote}>
                    A agenda ao vivo não respondeu agora — os horários acima podem já estar ocupados. Confirmo tudo com
                    você no WhatsApp.
                  </p>
                )}
              </div>
            </div>

            {/* Resumo */}
            <aside className={styles.summary} aria-label="Resumo do agendamento">
              <h3>Teu agendamento</h3>
              {!sessao ? (
                <p className={styles.sumEmpty}>Escolhe a sessão, o dia e o horário que o resumo aparece aqui.</p>
              ) : (
                <>
                  <div className={styles.sumRow}>
                    <span className={styles.k}>Sessão</span>
                    <span className={styles.v}>{sessao.nome}</span>
                  </div>
                  <div className={styles.sumRow}>
                    <span className={styles.k}>Duração</span>
                    <span className={styles.v}>{sessao.minutos} min</span>
                  </div>
                  {dia && (
                    <div className={styles.sumRow}>
                      <span className={styles.k}>Dia</span>
                      <span className={styles.v}>{dia.longo}</span>
                    </div>
                  )}
                  {hora && (
                    <div className={styles.sumRow}>
                      <span className={styles.k}>Horário</span>
                      <span className={styles.v}>{hora}</span>
                    </div>
                  )}
                  <div className={styles.sumRow}>
                    <span className={styles.k}>Sinal no Pix</span>
                    <span className={styles.v}>{brl(sinal)}</span>
                  </div>
                  <div className={styles.sumRow}>
                    <span className={styles.k}>Restante no dia</span>
                    <span className={styles.v}>{brl(resto)}</span>
                  </div>
                  <div className={`${styles.sumRow} ${styles.total}`}>
                    <span className={styles.k}>Total</span>
                    <span className={styles.v}>
                      {cupomAplicado && <span className={styles.strike}>{brl(sessao.preco)}</span>}
                      {brl(total)}
                    </span>
                  </div>
                </>
              )}
              <div className={styles.coupon}>
                <input
                  id="cupom"
                  type="text"
                  placeholder="Cupom (ex.: RELAX25)"
                  aria-label="Cupom de desconto"
                  autoComplete="off"
                  value={cupomInput}
                  disabled={checkout !== null}
                  onChange={(e) => setCupomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') aplicarCupom()
                  }}
                />
                <button type="button" onClick={aplicarCupom} disabled={checkout !== null}>
                  Aplicar
                </button>
              </div>
              <p className={`${styles.couponMsg} ${cupomMsg.texto ? (cupomMsg.ok ? styles.ok : styles.err) : ''}`}>
                {cupomMsg.texto}
              </p>
              <label className={styles.fieldLabel} htmlFor="nome">
                Seu nome
              </label>
              <input
                id="nome"
                type="text"
                autoComplete="name"
                placeholder="Como te chamo?"
                value={nome}
                disabled={checkout !== null}
                onChange={(e) => setNome(e.target.value)}
                className={styles.fieldInput}
              />
              <p className={v7.fieldMsg} role="alert">
                {nomeErro ? 'Digite pelo menos 3 letras.' : ''}
              </p>
              <label className={styles.fieldLabel} htmlFor="zap">
                Seu WhatsApp com DDD
              </label>
              <input
                id="zap"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="(11) 99999-9999"
                value={zap}
                disabled={checkout !== null}
                onChange={(e) => setZap(e.target.value)}
                className={styles.fieldInput}
              />
              <label className={v7.check} htmlFor="maior18">
                <input
                  id="maior18"
                  type="checkbox"
                  checked={maior18}
                  disabled={checkout !== null}
                  onChange={(e) => setMaior18(e.target.checked)}
                />
                <span>Confirmo que tenho 18 anos ou mais</span>
              </label>
              <details className={v7.cancel}>
                <summary>Política de cancelamento</summary>
                <p>Avisando até 12 horas antes, devolvo o sinal no Pix ou troco o dia sem custo.</p>
                <p>
                  Com menos antecedência ou falta sem aviso: o sinal pode ser retido para cobrir o horário reservado,
                  ou convertido em crédito, a critério do prestador.
                </p>
                <p>
                  Se a contratação for feita à distância, você pode se arrepender em até 7 dias da contratação e
                  receber de volta o sinal, desde que a sessão ainda não tenha sido realizada. Para sessões agendadas
                  dentro desse prazo, o direito vale até o momento da sessão.
                </p>
                <p>
                  Se não puder atender, o sinal é devolvido integralmente ou a sessão é remarcada, conforme sua
                  escolha.
                </p>
                <p>
                  Para pedir: responda a conversa do WhatsApp ou escreva para relaxecomthalyson@gmail.com. O
                  reembolso é feito pelo mesmo meio de pagamento em até 7 dias úteis.
                </p>
                <p>Estas regras valem sem prejuízo dos direitos do consumidor previstos em lei.</p>
              </details>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnBlock}`}
                disabled={!pronto || gerandoPix || checkout !== null}
                onClick={() => void gerarPix()}
              >
                {gerandoPix ? 'Gerando o Pix...' : checkout ? 'Pix gerado abaixo' : 'Confirmar agendamento'}
              </button>
              <p className={styles.sumNote}>
                Você paga o sinal de {brl(SINAL)} no Pix, descontado do total. O restante é no dia, depois da sessão.
              </p>
              {checkoutErro && (
                <p className={styles.errorBox} role="alert">
                  {checkoutErro}{' '}
                  <a href={waAjudaHref} target="_blank" rel="noreferrer">
                    Chamar no WhatsApp
                  </a>
                </p>
              )}
            </aside>
          </div>

          {/* Checkout — QR Pix do sinal */}
          {checkout && !pago && (
            <div className={styles.checkout} ref={checkoutRef} role="status">
              <h3>Paga o sinal no Pix</h3>
              <p className={styles.checkoutSub}>
                Escaneia o QR ou copia o código. Assim que o pagamento cair, a confirmação aparece aqui mesmo — não
                precisa sair da página.
              </p>
              {qrSrc && (
                <div className={styles.qrBox}>
                  <img src={qrSrc} alt={`QR Code Pix do sinal de ${brl(checkout.valorSinal)}`} width={240} height={240} />
                </div>
              )}
              <div className={styles.pixBox}>
                <p className={styles.pixLabel}>Pix copia e cola</p>
                <p className={styles.pixCode}>{checkout.copiaECola}</p>
                <button type="button" className={styles.copyBtn} onClick={() => void copiar(checkout.copiaECola, 'pix')}>
                  {copiado === 'pix' ? 'Copiado!' : 'Copiar código Pix'}
                </button>
              </div>
              <div className={styles.sumRow}>
                <span className={styles.k}>Sinal no Pix</span>
                <span className={styles.v}>{brl(checkout.valorSinal)}</span>
              </div>
              <div className={styles.sumRow}>
                <span className={styles.k}>Total</span>
                <span className={styles.v}>{brl(checkout.total)}</span>
              </div>
              <div className={styles.sumRow}>
                <span className={styles.k}>Restante no dia</span>
                <span className={styles.v}>{brl(checkout.resto)}</span>
              </div>
              <p className={styles.statusLine}>
                {pollMsg || 'Aguardando o pagamento...'}
              </p>
              <button type="button" className={styles.btn} onClick={() => void checarPagamento()}>
                Já paguei — verificar agora
              </button>
            </div>
          )}

          {/* Verificação — o horário só é "teu" quando o atendimento
              existe (agendado === true). Pagamento aprovado sozinho não
              trava nada: o webhook cria o atendimento de forma assíncrona. */}
          {pago && checkout && sessao && dia && agendado === null && (
            <div className={styles.verify} ref={verifyRef}>
              <h3>Sinal confirmado — tô travando teu horário...</h3>
              <p className={styles.vsub}>
                O pagamento caiu. Só um instante que eu tô confirmando teu horário na agenda — a mensagem pro
                WhatsApp aparece aqui assim que travar.
              </p>
            </div>
          )}

          {pago && checkout && sessao && dia && agendado === true && (
            <div className={styles.verify} ref={verifyRef}>
              <h3>Sinal confirmado. Horário é teu.</h3>
              <p className={styles.vsub}>Copia a mensagem e me manda no WhatsApp pra eu travar teu horário.</p>
              <div className={styles.waBox}>
                <p className={styles.waLabel}>Mensagem pro WhatsApp</p>
                <p className={styles.waText}>{mensagemWa}</p>
                <div className={styles.waActions}>
                  <button type="button" className={styles.copyBtn} onClick={() => void copiar(mensagemWa, 'wa')}>
                    {copiado === 'wa' ? 'Copiada!' : 'Copiar mensagem'}
                  </button>
                  <a className={styles.waOpen} href={waHref} target="_blank" rel="noreferrer">
                    Abrir no WhatsApp
                  </a>
                </div>
              </div>
              <div className={styles.vsteps}>
                <div className={styles.vstep}>
                  <p className={styles.vn}>1</p>
                  <h4>Sinal confirmado</h4>
                  <p>
                    {brl(checkout.valorSinal)} no Pix, descontado do total. Teu horário fica travado pra você.
                  </p>
                </div>
                <div className={styles.vstep}>
                  <p className={styles.vn}>2</p>
                  <h4>Endereço 1h antes</h4>
                  <p>No dia da sessão, após o comprovante do sinal.</p>
                </div>
                <div className={styles.vstep}>
                  <p className={styles.vn}>3</p>
                  <h4>Documento com foto</h4>
                  <p>Na chegada, pra confirmar tua identidade. O prédio tem recepção.</p>
                </div>
              </div>
              <span className={styles.age}>18+</span>
              <p className={styles.remarca}>Avisando até 12 horas antes, devolvo o sinal no Pix ou troco o dia sem custo.</p>
            </div>
          )}

          {pago && checkout && sessao && dia && agendado === false && (
            <div className={styles.verify} ref={verifyRef}>
              <h3>Pagamento confirmado. Tô travando teu horário e te confirmo no WhatsApp em instantes.</h3>
              <p className={styles.vsub}>
                O sinal caiu, mas a confirmação do horário demorou mais que o normal. Me manda a mensagem abaixo que
                eu confirmo pra você.
              </p>
              <div className={styles.waBox}>
                <p className={styles.waLabel}>Mensagem pro WhatsApp</p>
                <p className={styles.waText}>{mensagemWa}</p>
                <div className={styles.waActions}>
                  <button type="button" className={styles.copyBtn} onClick={() => void copiar(mensagemWa, 'wa')}>
                    {copiado === 'wa' ? 'Copiada!' : 'Copiar mensagem'}
                  </button>
                  <a className={styles.waOpen} href={waHref} target="_blank" rel="noreferrer">
                    Abrir no WhatsApp
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* COMO FUNCIONA (v7) — 5 fases, no lugar do "Depois de confirmar" */}
      <section className={styles.after}>
        <div className={styles.wrap}>
          <h2>Como funciona</h2>
          <div className={`${styles.afterGrid} ${v7.howGrid}`}>
            <div className={styles.afterStep}>
              <p className={styles.vn}>1</p>
              <h3>Escolhe a sessão</h3>
              <p>Relaxante, Sensitiva, Mix ou Aparo. Você vê o valor antes de marcar.</p>
            </div>
            <div className={styles.afterStep}>
              <p className={styles.vn}>2</p>
              <h3>Escolhe dia e hora</h3>
              <p>Das 09h às 22h, todos os dias. Só aparecem os horários livres.</p>
            </div>
            <div className={styles.afterStep}>
              <p className={styles.vn}>3</p>
              <h3>Sinal de R$ 40 no Pix</h3>
              <p>Descontado do total. Teu horário só fica travado depois do sinal.</p>
            </div>
            <div className={styles.afterStep}>
              <p className={styles.vn}>4</p>
              <h3>Endereço 1h antes</h3>
              <p>No dia da sessão, após o comprovante do sinal. Traga um documento com foto.</p>
            </div>
            <div className={styles.afterStep}>
              <p className={styles.vn}>5</p>
              <h3>Desliga</h3>
              <p>Só você no horário, no seu ritmo. O dia todo pesa. Aqui desliga.</p>
            </div>
          </div>
          <div className={styles.afterNote}>
            <p>Avisando até 12 horas antes, devolvo o sinal no Pix ou troco o dia sem custo.</p>
            <span className={styles.age}>18+</span>
          </div>
        </div>
      </section>

      {/* SOBRE (v7) — quem vai te atender */}
      <SobreV7 />

      {/* PLANOS (v7) — mensal + pacotes 2/4/6 + vale-presente */}
      <PlanosV7 />

      {/* PRIMEIRA VEZ? — FAQ visível */}
      <section className={styles.faq}>
        <div className={styles.wrap}>
          <h2>Primeira vez?</h2>
          {FAQ_V7.map((f) => (
            <div key={f.q} className={styles.faqItem}>
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className={styles.siteFooter}>
        <div className={styles.footerWrap}>
          <div>
            <h2>Relaxe com Thalyson</h2>
            <p>Terapeuta corporal · Bela Vista, perto do Metrô Anhangabaú</p>
            <p>Também atendo no seu endereço em SP.</p>
            <p>09h às 22h, todos os dias</p>
            <p>Atendimento exclusivo para maiores de 18 anos</p>
          </div>
          <div className={styles.fRight}>
            <a className={`${styles.btn} ${styles.btnLight}`} href="#agenda">
              Agende em 1 minuto
            </a>
            <a className={styles.fPhone} href="tel:+5517991360413">
              (17) 99136-0413
            </a>
            <p>Avenida 9 de Julho, São Paulo, SP 01313-000</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
