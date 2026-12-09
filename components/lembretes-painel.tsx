'use client'

import { useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cancelCalendarEvent } from '@/app/gestao/actions'
import {
  SINAL_VALOR,
  buildEnderecoMsg,
  buildLembrete1Msg,
  diaCurto,
  lembrete1Devido,
  lembrete2Devido,
  money,
  nomePublico,
  obsHasSinalOk,
  sinalAtrasado,
  sinalPendente,
  sinalPrazo,
  withLemb1,
  withLemb2,
  withSinalOk,
  zapLink,
  type AtendimentoRecord,
} from '../lib/gestao-inteligente'

const ENDERECO_KEY = 'relaxar-endereco'

// Mesmo padrão de components/gestao-painel.tsx — a lib não exporta extrator de gcal.
const GCAL_RE = /\[gcal:([a-zA-Z0-9_-]{5,1024})\]/
const extractGcalId = (obs?: string | null) => obs?.match(GCAL_RE)?.[1] ?? null

export function LembretesPainel({
  lista,
  supabase,
  onMudou,
  setAviso,
}: {
  lista: AtendimentoRecord[]
  supabase: SupabaseClient
  onMudou: () => void
  setAviso: (s: string) => void
}) {
  // Endereço vazio por padrão — nunca inventado. Lido e salvo no localStorage.
  const [endereco, setEndereco] = useState(() =>
    typeof window === 'undefined' ? '' : (window.localStorage.getItem(ENDERECO_KEY) ?? ''),
  )
  const [busyId, setBusyId] = useState<string | null>(null)

  const lemb1 = useMemo(() => lista.filter((a) => lembrete1Devido(a)), [lista])
  const lemb2 = useMemo(() => lista.filter((a) => lembrete2Devido(a)), [lista])
  const pendentes = useMemo(() => lista.filter((a) => sinalPendente(a)), [lista])
  const confirmados = useMemo(() => lista.filter((a) => a.status === 'marcado' && obsHasSinalOk(a.obs)).length, [lista])

  async function gravarObs(a: AtendimentoRecord, obs: string) {
    const { error } = await supabase.from('atendimentos').update({ obs }).eq('id', a.id)
    if (error) {
      setAviso(error.message || 'Não foi possível salvar.')
      return false
    }
    return true
  }

  async function enviarLembrete1(a: AtendimentoRecord) {
    // Sem WhatsApp não há para onde enviar — e a tag [lemb1:ok] NÃO pode
    // ser gravada (ela diria que o lembrete foi enviado).
    if (!a.whatsapp) return
    window.open(zapLink(a.whatsapp, buildLembrete1Msg(a)), '_blank')
    setBusyId(a.id)
    const ok = await gravarObs(a, withLemb1(a.obs))
    setBusyId(null)
    if (ok) onMudou()
  }

  async function enviarEndereco(a: AtendimentoRecord) {
    if (!endereco.trim()) return
    // Sem WhatsApp não há para onde enviar — e a tag [lemb2:ok] NÃO pode
    // ser gravada (ela diria que o endereço foi enviado).
    if (!a.whatsapp) return
    window.open(zapLink(a.whatsapp, buildEnderecoMsg(a, endereco)), '_blank')
    setBusyId(a.id)
    const ok = await gravarObs(a, withLemb2(a.obs))
    setBusyId(null)
    if (ok) onMudou()
  }

  async function confirmarSinal(a: AtendimentoRecord) {
    setBusyId(a.id)
    const ok = await gravarObs(a, withSinalOk(a.obs))
    setBusyId(null)
    if (!ok) return
    setAviso('sinal confirmado')
    onMudou()
  }

  async function liberarHorario(a: AtendimentoRecord) {
    if (!window.confirm('liberar o horário? o atendimento será cancelado e o horário volta a ficar livre.')) return
    setBusyId(a.id)
    const gcalId = extractGcalId(a.obs)
    let gcalFalhou = false
    if (gcalId) {
      try {
        await cancelCalendarEvent(gcalId)
      } catch {
        gcalFalhou = true
      }
    }
    const { error } = await supabase.from('atendimentos').update({ status: 'cancelado' }).eq('id', a.id)
    setBusyId(null)
    if (error) {
      setAviso(error.message || 'Não foi possível cancelar.')
      return
    }
    setAviso(
      gcalFalhou
        ? 'horário liberado no painel, mas não consegui apagar do Google Calendar — confira na aba Agenda.'
        : 'horário liberado.',
    )
    onMudou()
  }

  return (
    <>
      <section className="admin-panel">
        <h2>Lembretes para enviar</h2>
        {lemb1.length === 0 && lemb2.length === 0 ? (
          <p>nada para enviar agora</p>
        ) : (
          <>
            {lemb1.length > 0 && (
              <>
                <h3 className="adm-h3">confirmação de 1 dia</h3>
                <ul className="busy-list">
                  {lemb1.map((a) => (
                    <li key={a.id} className="adm-item">
                      <div className="adm-item-top">
                        <span>
                          <strong>{diaCurto(a.data_hora)}</strong> · {a.cliente}
                        </span>
                        <span>{nomePublico(a.sessao)}</span>
                      </div>
                      <div className="adm-item-sub">
                        {money(a.valor)}
                        {a.sinal > 0 && !obsHasSinalOk(a.obs) && <> · falta o sinal de {money(SINAL_VALOR)}</>}
                        {!a.whatsapp && <> · <span className="adm-badge cancelado">sem contato</span></>}
                      </div>
                      <div className="adm-item-acoes">
                        <button type="button" className="admin-primary" disabled={busyId === a.id || !a.whatsapp} onClick={() => void enviarLembrete1(a)}>
                          Enviar confirmação
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {lemb2.length > 0 && (
              <>
                <h3 className="adm-h3">endereço 1h antes</h3>
                <label className="adm-busca">
                  endereço completo
                  <input
                    value={endereco}
                    placeholder="rua, número, complemento, bairro"
                    onChange={(e) => {
                      setEndereco(e.target.value)
                      try {
                        window.localStorage.setItem(ENDERECO_KEY, e.target.value)
                      } catch {
                        /* endereço fica só na tela se o navegador bloquear o storage */
                      }
                    }}
                  />
                </label>
                <ul className="busy-list">
                  {lemb2.map((a) => (
                    <li key={a.id} className="adm-item">
                      <div className="adm-item-top">
                        <span>
                          <strong>{diaCurto(a.data_hora)}</strong> · {a.cliente}
                        </span>
                        <span>{nomePublico(a.sessao)}</span>
                      </div>
                      <div className="adm-item-sub">
                        {money(a.valor)} · sinal confirmado
                        {!a.whatsapp && <> · <span className="adm-badge cancelado">sem contato</span></>}
                      </div>
                      <div className="adm-item-acoes">
                        <button
                          type="button"
                          className="admin-primary"
                          disabled={!endereco.trim() || busyId === a.id || !a.whatsapp}
                          onClick={() => void enviarEndereco(a)}
                        >
                          Enviar endereço
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>

      <section className="admin-panel">
        <h2>Sinal R$ {SINAL_VALOR}</h2>
        <p>
          {confirmados} sinais confirmados / {pendentes.length} pendentes
        </p>
        {pendentes.length === 0 ? (
          <p>nenhum sinal pendente</p>
        ) : (
          <ul className="busy-list">
            {pendentes.map((a) => {
              const atrasado = sinalAtrasado(a)
              return (
                <li key={a.id} className="adm-item">
                  <div className="adm-item-top">
                    <span>
                      <strong>{diaCurto(a.data_hora)}</strong> · {a.cliente}
                    </span>
                    <span>{nomePublico(a.sessao)}</span>
                  </div>
                  <div className="adm-item-sub">
                    prazo do sinal: {diaCurto(sinalPrazo(a).toISOString())}
                    {atrasado && (
                      <>
                        {' '}
                        <span className="adm-badge cancelado">prazo vencido</span>
                      </>
                    )}
                  </div>
                  <div className="adm-item-acoes">
                    <button type="button" className="admin-primary" disabled={busyId === a.id} onClick={() => void confirmarSinal(a)}>
                      Confirmar sinal
                    </button>
                    {atrasado && (
                      <button type="button" className="admin-secondary" disabled={busyId === a.id} onClick={() => void liberarHorario(a)}>
                        Liberar horário
                      </button>
                    )}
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
