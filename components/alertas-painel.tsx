'use client'

import {
  PERDA_LABEL,
  PERDA_OPCOES,
  funilStats,
  money,
  semanaStats,
  spDateKey,
  type AtendimentoRecord,
} from '../lib/gestao-inteligente'

function variacaoTexto(v: number | null) {
  if (v === null) return 'sem base na semana anterior'
  return `${v >= 0 ? '+' : ''}${v}% sobre a semana anterior`
}

export function AlertasPainel({ lista }: { lista: AtendimentoRecord[] }) {
  const semana = semanaStats(lista)
  const mesChave = spDateKey(new Date()).slice(0, 7)
  const funil = funilStats(lista, mesChave)
  const nomeMes = new Date(`${mesChave}-01T12:00:00-03:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <div>
          <h2>Alertas inteligentes</h2>
          <p>Semana atual contra a anterior, e o funil do mês.</p>
        </div>
      </div>

      <h3 className="adm-h3">Esta semana</h3>
      <div className="adm-cards">
        <div>
          <span>Receita</span>
          <strong>{money(semana.atual.receita)}</strong>
          <small>{variacaoTexto(semana.variacaoReceita)}</small>
        </div>
        <div>
          <span>Sessões feitas</span>
          <strong>{semana.atual.feitos}</strong>
          <small>{variacaoTexto(semana.variacaoFeitos)}</small>
        </div>
        <div>
          <span>Receita na semana anterior</span>
          <strong>{money(semana.anterior.receita)}</strong>
          <small>{semana.anterior.feitos} sessões feitas</small>
        </div>
      </div>

      {semana.queda && (
        <div className="adm-highlight" role="alert" style={{ borderColor: 'var(--warn)' }}>
          <p>atenção: essa semana caiu em relação à anterior — vale revisar os follow-ups e a lista de espera</p>
        </div>
      )}

      <h3 className="adm-h3">Funil do mês · {nomeMes}</h3>
      <div className="adm-cards">
        <div>
          <span>Marcados</span>
          <strong>{funil.marcados}</strong>
          <small>aguardando atendimento</small>
        </div>
        <div>
          <span>Realizados</span>
          <strong>{funil.realizados}</strong>
          <small>conversão de {funil.taxa !== null ? `${funil.taxa}%` : 'sem dados'}</small>
        </div>
      </div>

      <h3 className="adm-h3">Motivos de perda</h3>
      <ul className="busy-list">
        {PERDA_OPCOES.map((m) => (
          <li key={m} className="adm-li">
            <span>{PERDA_LABEL[m]}</span>
            <span>{funil.perdas[m]}</span>
          </li>
        ))}
      </ul>
      <p className="admin-note" style={{ marginTop: 12 }}>
        sem motivo registrado: {funil.semMotivo} — marque o motivo ao cancelar ou dar falta
      </p>
    </section>
  )
}
