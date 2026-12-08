'use client'

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { SESSOES_CATALOGO } from '@/lib/pricing'
import { freeSlots } from '@/lib/slots'
import { NOME_PUBLICO, diaCurto, digits, spDateKey, zapLink } from '@/lib/gestao-inteligente'
import { whatsapp } from '@/lib/content'

type Dados = {
  nome: string
  sessaoPublica: string
  data_hora: string
  valor: number
  sinal: number
}

type Busy = { start: string; end: string }

function proximosDias(n = 14) {
  const out: string[] = []
  for (let i = 0; i < n; i++) out.push(spDateKey(new Date(Date.now() + i * 24 * 60 * 60_000)))
  return out
}

function rotuloDia(chave: string) {
  const d = new Date(`${chave}T12:00:00-03:00`)
  const dia = d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit' })
  return dia.replace('.', '')
}

function RemarcarConteudo() {
  const params = useSearchParams()
  const id = params.get('id') ?? ''
  const [zap, setZap] = useState('')
  const [dados, setDados] = useState<Dados | null>(null)
  const [sessaoInterna, setSessaoInterna] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [busy, setBusy] = useState<Busy[] | null>(null)
  const [diaSel, setDiaSel] = useState('')
  const [horaSel, setHoraSel] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [novoHorario, setNovoHorario] = useState('')

  const dias = useMemo(() => proximosDias(14), [])
  const duracao = useMemo(() => {
    const item = SESSOES_CATALOGO.find((s) => s.nome === sessaoInterna)
    return item ? item.duracao : 60
  }, [sessaoInterna])

  const horasLivres = useMemo(() => {
    if (!diaSel || busy === null) return []
    return freeSlots(diaSel, duracao, false, busy)
  }, [diaSel, busy, duracao])

  useEffect(() => {
    if (!dados) return
    let vivo = true
    fetch('/api/disponibilidade')
      .then((r) => r.json())
      .then((j: { busy?: Busy[] }) => {
        if (vivo) setBusy(Array.isArray(j.busy) ? j.busy : [])
      })
      .catch(() => {
        if (vivo) setBusy([])
      })
    return () => {
      vivo = false
    }
  }, [dados])

  async function buscar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!id) {
      setErro('esse link não tem o código do agendamento. me chama no whatsapp que eu remarco pra você.')
      return
    }
    if (digits(zap).length < 10) {
      setErro('coloca seu whatsapp com ddd, por favor.')
      return
    }
    setCarregando(true)
    try {
      const r = await fetch(`/api/remarcar?id=${encodeURIComponent(id)}&whatsapp=${encodeURIComponent(zap)}`)
      const j = (await r.json()) as Dados & { erro?: string }
      if (!r.ok) {
        setErro(j.erro ?? 'não encontrei esse agendamento.')
        return
      }
      setDados(j)
      // O GET devolve só o nome público; a duração vem do catálogo pelo nome
      // interno, então inverto o mapa de nomes públicos aqui no cliente.
      const invertido = Object.entries(NOME_PUBLICO).find(([, pub]) => pub === j.sessaoPublica)
      setSessaoInterna(invertido ? invertido[0] : '')
    } catch {
      setErro('não consegui abrir seu agendamento agora, tenta de novo em instantes.')
    } finally {
      setCarregando(false)
    }
  }

  async function confirmar() {
    if (!dados || !diaSel || !horaSel) return
    setErro('')
    setConfirmando(true)
    try {
      const nova = new Date(`${diaSel}T${horaSel}:00-03:00`)
      const r = await fetch('/api/remarcar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, whatsapp: zap, nova_data_hora: nova.toISOString() }),
      })
      const j = (await r.json()) as { ok?: boolean; nova_data_hora?: string; erro?: string }
      if (!r.ok || !j.ok) {
        setErro(j.erro ?? 'não foi possível remarcar.')
        return
      }
      setNovoHorario(j.nova_data_hora ?? nova.toISOString())
    } catch {
      setErro('não consegui confirmar agora, tenta de novo em instantes.')
    } finally {
      setConfirmando(false)
    }
  }

  const linkAjuda = zapLink(whatsapp, 'oi! tentei remarcar pelo site e não consegui')

  return (
    <main className="section-wrap detail-page">
      <div className="detail-card">
        <p className="eyebrow">remarcar horário</p>
        <h1>trocar o dia da sua sessão</h1>
        <p className="detail-description">
          remarcação grátis até 12h antes. o sinal de R$ 40 continua valendo e o endereço chega no seu whatsapp 1h antes.
        </p>

        {novoHorario && dados ? (
          <div className="adm-highlight" role="status" style={{ marginTop: 24 }}>
            <p>
              tudo certo, seu novo horário é {diaCurto(novoHorario)}. o sinal de R$ 40 continua valendo e o endereço chega no whatsapp 1h antes.
            </p>
          </div>
        ) : !dados ? (
          <form onSubmit={buscar} className="booking-card" style={{ marginTop: 24 }}>
            <label className="field-label" htmlFor="zap">
              seu whatsapp com ddd
            </label>
            <input
              id="zap"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="seu whatsapp com ddd"
              value={zap}
              onChange={(e) => setZap(e.target.value)}
            />
            <button className="button booking-next" type="submit" disabled={carregando}>
              {carregando ? 'procurando...' : 'ver meu horário'}
            </button>
            {erro && (
              <p className="privacy-note" role="alert" style={{ color: 'var(--warn)', fontSize: 13 }}>
                {erro}{' '}
                <a className="text-link" href={linkAjuda} target="_blank" rel="noreferrer">
                  chamar no whatsapp
                </a>
              </p>
            )}
          </form>
        ) : (
          <div style={{ marginTop: 24 }}>
            <p>
              oi, {dados.nome}. seu horário atual: {dados.sessaoPublica}, {diaCurto(dados.data_hora)}.
            </p>
            <h2 className="detail-sub">escolhe o novo dia</h2>
            <div className="choice-row" role="group" aria-label="novo dia">
              {dias.map((d) => (
                <button
                  key={d}
                  type="button"
                  className="button button-quiet"
                  aria-pressed={diaSel === d}
                  onClick={() => {
                    setDiaSel(d)
                    setHoraSel('')
                  }}
                  style={
                    diaSel === d
                      ? { background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' }
                      : undefined
                  }
                >
                  {rotuloDia(d)}
                </button>
              ))}
            </div>
            {diaSel && (
              <>
                <h2 className="detail-sub">horários livres em {rotuloDia(diaSel)}</h2>
                {busy === null ? (
                  <p>carregando horários...</p>
                ) : horasLivres.length === 0 ? (
                  <p>nenhum horário livre nesse dia. escolhe outro dia.</p>
                ) : (
                  <div className="choice-row" role="group" aria-label="novo horário">
                    {horasLivres.map((h) => (
                      <button
                        key={h}
                        type="button"
                        className="button button-quiet"
                        aria-pressed={horaSel === h}
                        onClick={() => setHoraSel(h)}
                        style={
                          horaSel === h
                            ? { background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' }
                            : undefined
                        }
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {diaSel && horaSel && (
              <button className="button booking-next" type="button" onClick={confirmar} disabled={confirmando}>
                {confirmando ? 'confirmando...' : `confirmar ${rotuloDia(diaSel)} às ${horaSel}`}
              </button>
            )}
            {erro && (
              <p role="alert" style={{ color: 'var(--warn)', fontSize: 13, marginTop: 16 }}>
                {erro}{' '}
                <a className="text-link" href={linkAjuda} target="_blank" rel="noreferrer">
                  chamar no whatsapp
                </a>
              </p>
            )}
          </div>
        )}
      </div>
    </main>
  )
}

export default function RemarcarPage() {
  return (
    <Suspense fallback={<main className="section-wrap detail-page"><div className="detail-card"><p>carregando...</p></div></main>}>
      <RemarcarConteudo />
    </Suspense>
  )
}
