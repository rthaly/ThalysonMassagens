'use client'
import { useEffect, useMemo, useState } from 'react'
import { addDays, spNow } from '@/lib/slots'
import { ROTULO, indiceDoDia, postDoDia } from '@/lib/banco-conteudo'
import { Gerador, fotoDoDia, lerEdicao } from './gerador'

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const fmt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

/** Calendário de 30 dias que se renova sozinho: quando um ciclo acaba, começa o próximo com conteúdo novo. */
export function Calendario() {
  const hoje = spNow().date
  const [inicio, setInicio] = useState<string | null>(null)
  const [ciclo, setCiclo] = useState(0)
  const [aberto, setAberto] = useState<string | null>(null)
  const [postados, setPostados] = useState<Record<string, boolean>>({})

  useEffect(() => {
    let ini = localStorage.getItem('criativos:inicio')
    if (!ini) { ini = hoje; localStorage.setItem('criativos:inicio', ini) }
    setInicio(ini)
    const passados = indiceDoDia(hoje) - indiceDoDia(ini)
    setCiclo(Math.max(0, Math.floor(passados / 30)))
    try { setPostados(JSON.parse(localStorage.getItem('criativos:postados') || '{}')) } catch { /* vazio */ }
    setAberto(hoje)
  }, [hoje])

  const dias = useMemo(() => {
    if (!inicio) return []
    const a = addDays(inicio, ciclo * 30)
    return Array.from({ length: 30 }, (_, i) => addDays(a, i))
  }, [inicio, ciclo])

  function marcar(d: string) {
    const n = { ...postados, [d]: !postados[d] }
    setPostados(n); localStorage.setItem('criativos:postados', JSON.stringify(n))
  }

  if (!inicio) return null
  const feitos = dias.filter((d) => postados[d]).length

  return (
    <section>
      <style>{`
        .cal-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0 4px}
        .cal-top button{min-height:44px;min-width:44px;border-radius:999px;border:1.5px solid #121110;background:transparent;font-weight:600;padding:0 14px;color:#121110}
        .cal-top button:disabled{opacity:.3}
        .cal-tit{text-align:center}.cal-tit b{display:block;font-family:var(--f-serif,serif);font-weight:400;font-size:22px}.cal-tit span{font-size:13px;color:#6b655e}
        .cal-bar{height:4px;border-radius:4px;background:#e4dfd8;margin:10px 0 14px;overflow:hidden}.cal-bar i{display:block;height:100%;background:#121110}
        .cal-dia{background:#fff;border-radius:16px;margin-bottom:10px;overflow:hidden}
        .cal-lin{display:flex;gap:12px;align-items:center;padding:10px;width:100%;border:0;background:transparent;text-align:left;min-height:64px;color:#121110}
        .cal-lin img{width:52px;height:52px;border-radius:10px;object-fit:cover;flex:0 0 52px;background:#e9e5df}
        .cal-txt{flex:1;min-width:0}.cal-txt small{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6b655e;font-weight:600}
        .cal-txt span{display:block;font-size:15px;line-height:1.3;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .cal-hoje{outline:2px solid #121110}
        .cal-ok{flex:0 0 auto;min-width:44px;min-height:44px;border-radius:999px;border:1.5px solid #c9c2b8;background:transparent;font-size:18px;color:#121110}
        .cal-ok.on{background:#121110;border-color:#121110;color:#F5F2EE}
        .cal-ed{padding:0 10px 10px}.cal-ed .gr{margin:0;padding:6px}
      `}</style>
      <div className="cal-top">
        <button onClick={() => { setCiclo((c) => c - 1); setAberto(null) }} disabled={ciclo === 0} aria-label="Ciclo anterior">‹</button>
        <div className="cal-tit"><b>Ciclo {ciclo + 1}</b><span>{fmt(dias[0])} a {fmt(dias[29])} · {feitos} de 30 postados</span></div>
        <button onClick={() => { setCiclo((c) => c + 1); setAberto(null) }} aria-label="Próximos 30 dias">›</button>
      </div>
      <div className="cal-bar"><i style={{ width: `${(feitos / 30) * 100}%` }} /></div>
      {dias.map((d) => {
        const p = postDoDia(d)
        const ed = typeof window !== 'undefined' ? lerEdicao(d) : {}
        const foto = ed.foto ?? fotoDoDia(indiceDoDia(d))
        const dow = SEMANA[new Date(`${d}T12:00:00-03:00`).getDay()]
        return (
          <div key={d} className={`cal-dia ${d === hoje ? 'cal-hoje' : ''}`}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <button className="cal-lin" onClick={() => setAberto(aberto === d ? null : d)} aria-expanded={aberto === d}>
                {foto ? <img src={foto} alt="" loading="lazy" /> : <img alt="" />}
                <span className="cal-txt"><small>{dow} {fmt(d)}{d === hoje ? ' · hoje' : ''} · {ROTULO[p.tipo]}</small><span>{ed.titulo ?? p.titulo}</span></span>
              </button>
              <button className={`cal-ok ${postados[d] ? 'on' : ''}`} onClick={() => marcar(d)} aria-label={postados[d] ? 'Marcado como postado' : 'Marcar como postado'}>✓</button>
            </div>
            {aberto === d && <div className="cal-ed"><Gerador key={d} post={p} foto={foto} /></div>}
          </div>
        )
      })}
      <p style={{ fontSize: 13, color: '#6b655e', lineHeight: 1.5, margin: '14px 4px' }}>
        Quando os 30 dias acabam, o próximo ciclo abre sozinho com frases novas. As frases só voltam depois de passar pelo banco inteiro, e aí voltam com outro complemento e outra foto.
      </p>
    </section>
  )
}
