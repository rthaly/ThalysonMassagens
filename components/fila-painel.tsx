'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readCalendarAvailability } from '../app/gestao/actions'
import { buildEsperaMsg, buildFollowupMsg, dataSp, nomePublico, spAmanhaKey, spHojeKey, zapLink } from '../lib/gestao-inteligente'
import { adicionarFila, listarFila, marcarEnviado, removerFila, resolverFila } from '../lib/fila-gestao'
import type { FilaItem } from '../lib/fila-gestao'
import { SESSOES_CATALOGO } from '../lib/pricing'
import { addDays, freeSlots } from '../lib/slots'
import type { Busy } from '../lib/slots'

const DIAS_BUSCA = 3
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/

function duracaoDaSessao(nome: string) {
  return SESSOES_CATALOGO.find((s) => s.nome === nome)?.duracao ?? 60
}

// "qua., 09/12" — rótulo curto de um dia (chave YYYY-MM-DD) para a mensagem.
function rotuloDia(chave: string) {
  return new Date(`${chave}T12:00:00-03:00`).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  })
}

// Intervalos ocupados do Google Calendar de hoje até a última data buscada.
// A consulta aceita no máximo 15 dias, então a janela é travada em hoje+14.
async function ocupadosAte(ultimaChave: string): Promise<Busy[]> {
  const hoje = spHojeKey()
  const teto = addDays(hoje, 14)
  const fimChave = ultimaChave > addDays(hoje, DIAS_BUSCA - 1) ? (ultimaChave > teto ? teto : ultimaChave) : addDays(hoje, DIAS_BUSCA - 1)
  const inicio = new Date(`${hoje}T00:00:00-03:00`).toISOString()
  const fim = new Date(`${addDays(fimChave, 1)}T00:00:00-03:00`).toISOString()
  return readCalendarAvailability(inicio, fim)
}

// Horários livres (dia + hora) a partir de uma data, por até DIAS_BUSCA dias.
function slotsLivres(inicioChave: string, duracao: number, busy: Busy[], maximo: number) {
  const achados: { dia: string; hora: string }[] = []
  for (let i = 0; i < DIAS_BUSCA && achados.length < maximo; i++) {
    const data = addDays(inicioChave, i)
    for (const hora of freeSlots(data, duracao, false, busy)) {
      achados.push({ dia: rotuloDia(data), hora })
      if (achados.length >= maximo) break
    }
  }
  return achados
}

export function FilaPainel({ supabase, setAviso }: { supabase: SupabaseClient; setAviso: (s: string) => void }) {
  const [itens, setItens] = useState<FilaItem[] | null>(null)
  const [tabelaAusente, setTabelaAusente] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [agindo, setAgindo] = useState<string | null>(null)
  const [salvandoEspera, setSalvandoEspera] = useState(false)
  const [salvandoFollow, setSalvandoFollow] = useState(false)
  const [fEspera, setFEspera] = useState({ nome: '', whatsapp: '', sessao: SESSOES_CATALOGO[1].nome as string, data: '', hora: '' })
  const [fFollow, setFFollow] = useState({ nome: '', whatsapp: '', sessao: SESSOES_CATALOGO[1].nome as string })

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const res = await listarFila(supabase)
      setTabelaAusente(res.tabelaAusente)
      setItens([...res.itens].sort((a, b) => a.criado_em.localeCompare(b.criado_em)))
    } catch {
      setAviso('Não foi possível carregar a fila. Tente de novo.')
      setItens([])
    } finally {
      setCarregando(false)
    }
  }, [supabase, setAviso])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function salvarEspera(e: FormEvent) {
    e.preventDefault()
    setAviso('')
    const nome = fEspera.nome.trim().slice(0, 100)
    const whatsapp = fEspera.whatsapp.trim()
    if (!nome || !whatsapp) {
      setAviso('Preencha o nome e o WhatsApp.')
      return
    }
    setSalvandoEspera(true)
    try {
      const res = await adicionarFila(supabase, {
        tipo: 'espera',
        nome,
        whatsapp,
        sessao: fEspera.sessao,
        data_desejada: fEspera.data || undefined,
        hora_desejada: fEspera.hora || undefined,
      })
      if (!res.ok) {
        setAviso(res.erro ?? 'Não foi possível salvar na lista de espera.')
        return
      }
      setFEspera({ nome: '', whatsapp: '', sessao: SESSOES_CATALOGO[1].nome as string, data: '', hora: '' })
      setAviso('Adicionado na lista de espera.')
      await carregar()
    } catch {
      setAviso('Não foi possível salvar na lista de espera.')
    } finally {
      setSalvandoEspera(false)
    }
  }

  async function salvarFollow(e: FormEvent) {
    e.preventDefault()
    setAviso('')
    const nome = fFollow.nome.trim().slice(0, 100)
    const whatsapp = fFollow.whatsapp.trim()
    if (!nome || !whatsapp) {
      setAviso('Preencha o nome e o WhatsApp.')
      return
    }
    setSalvandoFollow(true)
    try {
      const res = await adicionarFila(supabase, {
        tipo: 'followup',
        nome,
        whatsapp,
        sessao: fFollow.sessao,
      })
      if (!res.ok) {
        setAviso(res.erro ?? 'Não foi possível salvar o follow-up.')
        return
      }
      setFFollow({ nome: '', whatsapp: '', sessao: SESSOES_CATALOGO[1].nome as string })
      setAviso('Follow-up adicionado.')
      await carregar()
    } catch {
      setAviso('Não foi possível salvar o follow-up.')
    } finally {
      setSalvandoFollow(false)
    }
  }

  async function chamarEspera(item: FilaItem) {
    setAgindo(item.id)
    setAviso('')
    try {
      const desejada = item.data_desejada && DATA_RE.test(item.data_desejada) ? item.data_desejada : spAmanhaKey()
      const busy = await ocupadosAte(addDays(desejada, DIAS_BUSCA - 1))
      const achados = slotsLivres(desejada, duracaoDaSessao(item.sessao), busy, 1)
      if (achados.length === 0) {
        setAviso('sem horário livre nos próximos 3 dias')
        return
      }
      const slot = achados[0]
      const janela = window.open(zapLink(item.whatsapp, buildEsperaMsg(item.nome, nomePublico(item.sessao), slot.dia, slot.hora)), '_blank')
      if (!janela) {
        setAviso('O navegador bloqueou a abertura do WhatsApp. Libere os pop-ups e tente de novo.')
        return
      }
      await marcarEnviado(supabase, item.id)
      await carregar()
    } catch {
      setAviso('Não consegui consultar a agenda agora. Tente de novo.')
    } finally {
      setAgindo(null)
    }
  }

  async function enviarFollowup(item: FilaItem) {
    if (item.enviado) return
    setAgindo(item.id)
    setAviso('')
    try {
      const busy = await ocupadosAte(addDays(spHojeKey(), DIAS_BUSCA - 1))
      const horarios = slotsLivres(spHojeKey(), duracaoDaSessao(item.sessao), busy, 2)
      const janela = window.open(zapLink(item.whatsapp, buildFollowupMsg(item.nome, nomePublico(item.sessao), horarios)), '_blank')
      if (!janela) {
        setAviso('O navegador bloqueou a abertura do WhatsApp. Libere os pop-ups e tente de novo.')
        return
      }
      await marcarEnviado(supabase, item.id)
      await carregar()
    } catch {
      setAviso('Não consegui consultar a agenda agora. Tente de novo.')
    } finally {
      setAgindo(null)
    }
  }

  async function resolver(item: FilaItem) {
    setAgindo(item.id)
    try {
      await resolverFila(supabase, item.id)
      await carregar()
    } catch {
      setAviso('Não foi possível marcar como resolvido.')
    } finally {
      setAgindo(null)
    }
  }

  async function remover(item: FilaItem) {
    if (!window.confirm(`Remover ${item.nome} da fila? Não dá para desfazer.`)) return
    setAgindo(item.id)
    try {
      await removerFila(supabase, item.id)
      await carregar()
    } catch {
      setAviso('Não foi possível remover.')
    } finally {
      setAgindo(null)
    }
  }

  const espera = (itens ?? []).filter((i) => i.tipo === 'espera' && !i.resolvido)
  const followups = (itens ?? []).filter((i) => i.tipo === 'followup' && !i.resolvido)

  return (
    <>
      {tabelaAusente && (
        <section className="admin-panel">
          <p className="admin-message" role="alert">
            a tabela da fila ainda não existe — rode o arquivo supabase/fila-gestao.sql no Supabase Dashboard &gt; SQL Editor (1 minuto) e clique em tentar de novo
          </p>
          <div className="admin-actions">
            <button type="button" className="admin-primary" disabled={carregando} onClick={() => void carregar()}>
              {carregando ? 'Carregando…' : 'Tentar de novo'}
            </button>
          </div>
        </section>
      )}

      <section className="admin-panel">
        <h2>Lista de espera</h2>
        <p>Quem ficou sem horário. Quando abrir uma vaga, chame na ordem da fila.</p>
        <form className="admin-event-form" onSubmit={salvarEspera}>
          <label>
            Nome
            <input required maxLength={100} value={fEspera.nome} onChange={(e) => setFEspera({ ...fEspera, nome: e.target.value })} />
          </label>
          <label>
            WhatsApp (com DDD)
            <input required inputMode="tel" maxLength={20} placeholder="11 99999-9999" value={fEspera.whatsapp} onChange={(e) => setFEspera({ ...fEspera, whatsapp: e.target.value })} />
          </label>
          <div className="admin-form-row">
            <label>
              Sessão
              <select value={fEspera.sessao} onChange={(e) => setFEspera({ ...fEspera, sessao: e.target.value })}>
                {SESSOES_CATALOGO.map((s) => (
                  <option key={s.slug}>{s.nome}</option>
                ))}
              </select>
            </label>
            <label>
              Data desejada (opcional)
              <input type="date" value={fEspera.data} onChange={(e) => setFEspera({ ...fEspera, data: e.target.value })} />
            </label>
            <label>
              Hora desejada (opcional)
              <input type="time" value={fEspera.hora} onChange={(e) => setFEspera({ ...fEspera, hora: e.target.value })} />
            </label>
          </div>
          <div className="admin-actions">
            <button className="admin-primary" disabled={salvandoEspera}>
              {salvandoEspera ? 'Salvando…' : 'Adicionar na lista de espera'}
            </button>
          </div>
        </form>

        <h3 className="adm-h3">Na fila ({espera.length})</h3>
        {itens === null && <p className="admin-lead">Carregando…</p>}
        {itens !== null && espera.length === 0 && <p>Ninguém na lista de espera.</p>}
        {espera.length > 0 && (
          <ul className="busy-list">
            {espera.map((item, idx) => (
              <li key={item.id} className="adm-item">
                <div className="adm-item-top">
                  <span>
                    <strong>#{idx + 1}</strong> · {item.nome}
                  </span>
                  <span>{nomePublico(item.sessao)}</span>
                </div>
                <div className="adm-item-sub">
                  {item.data_desejada && DATA_RE.test(item.data_desejada)
                    ? `queria ${rotuloDia(item.data_desejada)}${item.hora_desejada ? ` às ${item.hora_desejada}` : ''}`
                    : 'sem dia preferido'}
                  {` · desde ${dataSp(item.criado_em)}`}
                  {item.obs && <> · {item.obs}</>}
                </div>
                <div className="adm-item-acoes">
                  <button className="admin-primary" disabled={agindo === item.id} onClick={() => void chamarEspera(item)}>
                    Chamar
                  </button>
                  <button className="admin-secondary" disabled={agindo === item.id} onClick={() => void resolver(item)}>
                    Resolvido
                  </button>
                  <button className="admin-secondary" disabled={agindo === item.id} onClick={() => void remover(item)}>
                    Remover
                  </button>
                  {item.enviado && <span className="adm-badge">chamado</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-panel">
        <h2>Follow-up de quem parou no cardápio</h2>
        <p>Quem viu as sessões e não respondeu. No máximo 1 follow-up por contato — depois de enviado, o botão trava.</p>
        <form className="admin-event-form" onSubmit={salvarFollow}>
          <label>
            Nome
            <input required maxLength={100} value={fFollow.nome} onChange={(e) => setFFollow({ ...fFollow, nome: e.target.value })} />
          </label>
          <label>
            WhatsApp (com DDD)
            <input required inputMode="tel" maxLength={20} placeholder="11 99999-9999" value={fFollow.whatsapp} onChange={(e) => setFFollow({ ...fFollow, whatsapp: e.target.value })} />
          </label>
          <div className="admin-form-row">
            <label>
              Sessão
              <select value={fFollow.sessao} onChange={(e) => setFFollow({ ...fFollow, sessao: e.target.value })}>
                {SESSOES_CATALOGO.map((s) => (
                  <option key={s.slug}>{s.nome}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="admin-actions">
            <button className="admin-primary" disabled={salvandoFollow}>
              {salvandoFollow ? 'Salvando…' : 'Adicionar follow-up'}
            </button>
          </div>
        </form>

        <h3 className="adm-h3">Pendentes ({followups.length})</h3>
        {itens === null && <p className="admin-lead">Carregando…</p>}
        {itens !== null && followups.length === 0 && <p>Nenhum follow-up pendente.</p>}
        {followups.length > 0 && (
          <ul className="busy-list">
            {followups.map((item) => (
              <li key={item.id} className="adm-item">
                <div className="adm-item-top">
                  <span>
                    <strong>{item.nome}</strong>
                  </span>
                  <span>{nomePublico(item.sessao)}</span>
                </div>
                <div className="adm-item-sub">
                  {`desde ${dataSp(item.criado_em)}`}
                  {item.obs && <> · {item.obs}</>}
                </div>
                <div className="adm-item-acoes">
                  <button className="admin-primary" disabled={item.enviado || agindo === item.id} onClick={() => void enviarFollowup(item)}>
                    Enviar follow-up
                  </button>
                  <button className="admin-secondary" disabled={agindo === item.id} onClick={() => void resolver(item)}>
                    Resolvido
                  </button>
                  <button className="admin-secondary" disabled={agindo === item.id} onClick={() => void remover(item)}>
                    Remover
                  </button>
                  {item.enviado && <span className="adm-badge">follow-up enviado</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
