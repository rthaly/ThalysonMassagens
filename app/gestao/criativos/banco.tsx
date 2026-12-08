'use client'
import { useEffect, useMemo, useState } from 'react'
import { freeSlots, spNow, type Busy } from '@/lib/slots'
import { whatsapp } from '@/lib/content'
import { BANCO_IDEIAS, tipoArte, type Ideia, type Objetivo } from '@/lib/banco-conteudo'
import { Gerador } from './gerador'

const OBJETIVOS: [Objetivo | 'todos', string][] = [['todos', 'Todos'], ['atrair', 'Atrair'], ['educar', 'Educar'], ['vender', 'Vender'], ['prova', 'Prova']]
const ROT_TIPO: Record<string, string> = { dia: 'Bom dia', tarde: 'Boa tarde', noite: 'Boa noite', edu: 'Você sabia?', reflexao: 'Pra pensar', dor: 'Dor do dia', pergunta: 'Pergunta de primeira vez', horarios: 'Horários livres', prova: 'Prova', oferta: 'Oferta' }

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button className="cr-btn" onClick={async () => { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1800) }}>
      {ok ? 'Copiado ✓' : 'Copiar legenda'}
    </button>
  )
}

/** Banco de ideias: todos os posts organizados por objetivo, com busca e
 * filtro. Abrir uma ideia mostra o editor com o texto dela. O cartão de
 * horários livres usa a disponibilidade real de hoje. */
export function Banco() {
  const [busca, setBusca] = useState('')
  const [obj, setObj] = useState<Objetivo | 'todos'>('todos')
  const [aberto, setAberto] = useState<string | null>(null)
  const [livres, setLivres] = useState<string[] | null>(null)

  useEffect(() => {
    fetch('/api/disponibilidade').then((r) => r.json()).then((d: { busy: Busy[] }) => {
      setLivres(freeSlots(spNow().date, 60, false, d.busy || []))
    }).catch(() => setLivres([]))
  }, [])

  const cont = useMemo(() => {
    const c: Record<string, number> = { todos: BANCO_IDEIAS.length }
    for (const i of BANCO_IDEIAS) c[i.objetivo] = (c[i.objetivo] ?? 0) + 1
    return c
  }, [])

  const ideias = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return BANCO_IDEIAS.filter((i) => (obj === 'todos' || i.objetivo === obj) && (!q || `${i.titulo} ${i.sub} ${i.legenda}`.toLowerCase().includes(q)))
  }, [busca, obj])

  const slotsTxt = livres && livres.length
    ? livres.slice(0, 4).map((h) => h.replace(':00', 'h')).join(', ').replace(/, ([^,]*)$/, ' e $1')
    : ''
  const legHorarios = livres && livres.length
    ? `Hoje ainda tem horário: ${slotsTxt}. Se você está com o corpo pedindo uma pausa, esse é o sinal.\n\nChama no WhatsApp e garante o seu: https://wa.me/${whatsapp}\n\n#massagemsp #massagemmasculina #belavistasp #autocuidadomasculino #relaxarhoje`
    : ''
  const mostraHorarios = obj === 'todos' || obj === 'vender'

  return (
    <section>
      <style>{`
        .bc-busca{width:100%;margin:4px 0 10px;font:400 16px/1.45 var(--f-sans,system-ui);color:#121110;background:#fff;border:1.5px solid transparent;border-radius:12px;padding:12px}
        .bc-busca:focus{outline:none;border-color:#121110}
        .bc-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
        .bc-chip{min-height:44px;padding:0 14px;border-radius:999px;border:1.5px solid #121110;background:transparent;font-weight:600;font-size:14px;color:#121110}
        .bc-chip.on{background:#121110;color:#F5F2EE}
        .bc-pill{display:inline-block;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#6b655e;border:1.5px solid #c9c2b8;border-radius:999px;padding:4px 10px;margin-right:6px}
        .bc-tag{display:inline-block;font-size:12px;color:#6b655e}
        .bc-tit{font-family:var(--f-serif,serif);font-weight:400;font-size:22px;margin:8px 0 4px}
        .bc-sub{font-size:14px;color:#6b655e;line-height:1.5;margin-bottom:4px}
        .bc-ed{margin-top:12px}.bc-ed .gr{margin:0;padding:6px}
      `}</style>
      <input className="bc-busca" type="search" placeholder="Buscar no banco: dor, preço, primeira vez..." value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar no banco de ideias" />
      <div className="bc-chips">
        {OBJETIVOS.map(([v, r]) => (
          <button key={v} className={`bc-chip ${obj === v ? 'on' : ''}`} onClick={() => setObj(v)}>{r} ({cont[v] ?? 0})</button>
        ))}
      </div>

      {mostraHorarios && livres !== null && (
        <section className="cr-dia">
          <h2>Horários livres hoje</h2>
          {livres.length ? (
            <>
              <h3 className="bc-tit">Hoje ainda tem horário: {slotsTxt}.</h3>
              <p className="bc-sub">Horários reais da agenda de hoje, atualizados agora.</p>
              <div className="cr-leg">{legHorarios}</div>
              <div className="bc-ed">
                {aberto === 'horarios' ? (
                  <Gerador key="horarios" inicial={{ titulo: 'Hoje ainda tem horário.', sub: `Às ${slotsTxt}.`, legenda: legHorarios, tipo: 'dia' }} />
                ) : (
                  <button className="cr-btn" onClick={() => setAberto('horarios')}>Abrir no editor</button>
                )}
              </div>
              <Copiar texto={legHorarios} />
            </>
          ) : (
            <p className="bc-sub">Hoje não tem horário livre, então não há post de horários pra hoje.</p>
          )}
        </section>
      )}

      {ideias.map((i: Ideia) => (
        <section className="cr-dia" key={i.id}>
          <h2>{ROT_TIPO[i.tipo] ?? i.tipo}</h2>
          <span className="bc-pill">{i.objetivo}</span>
          {i.origem === 'pacote15' && <span className="bc-tag">pacote 15 dias</span>}
          <h3 className="bc-tit">{i.titulo}</h3>
          <p className="bc-sub">{i.sub}</p>
          <div className="cr-leg">{i.legenda}</div>
          <div className="bc-ed">
            {aberto === i.id ? (
              <Gerador key={i.id} inicial={{ titulo: i.titulo, sub: i.sub, legenda: i.legenda, tipo: tipoArte(i) }} />
            ) : (
              <button className="cr-btn" onClick={() => setAberto(i.id)}>Abrir no editor</button>
            )}
          </div>
          <Copiar texto={i.legenda} />
        </section>
      ))}
      {!ideias.length && <p style={{ fontSize: 14, color: '#6b655e', lineHeight: 1.5 }}>Nada no banco com essa busca. Tenta outra palavra.</p>}
    </section>
  )
}
