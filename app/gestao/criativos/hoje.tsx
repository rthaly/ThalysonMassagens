'use client'
import { useEffect, useMemo, useState } from 'react'
import { addDays, spNow } from '@/lib/slots'
import { indiceDoDia } from '@/lib/banco-conteudo'
import { packDoDia } from '@/lib/pack-30-dias'

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const fmt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

/** O post de hoje, pronto em 2 toques: arte do pack de 30 dias + legenda,
 * com botão de copiar e de marcar como postado. O motor é o mesmo ciclo
 * de 30 dias que se renova sozinho: a data de início continua em
 * `criativos:inicio` e o dia 1 do pack é o dia 1 do ciclo. Abaixo de hoje,
 * os próximos 7 dias do pack. */
export function Hoje() {
  const hoje = spNow().date
  const [inicio, setInicio] = useState<string | null>(null)
  const [ciclo, setCiclo] = useState(0)
  const [aberto, setAberto] = useState<string | null>(null)
  const [postados, setPostados] = useState<Record<string, boolean>>({})
  const [copiado, setCopiado] = useState<string | null>(null)

  useEffect(() => {
    let ini = localStorage.getItem('criativos:inicio')
    if (!ini) { ini = hoje; localStorage.setItem('criativos:inicio', ini) }
    setInicio(ini)
    const passados = indiceDoDia(hoje) - indiceDoDia(ini)
    setCiclo(Math.max(0, Math.floor(passados / 30)))
    try { setPostados(JSON.parse(localStorage.getItem('criativos:postados') || '{}')) } catch { /* vazio */ }
    setAberto(hoje)
  }, [hoje])

  const dias30 = useMemo(() => {
    if (!inicio) return []
    const a = addDays(inicio, ciclo * 30)
    return Array.from({ length: 30 }, (_, i) => addDays(a, i))
  }, [inicio, ciclo])

  const proximos = useMemo(() => Array.from({ length: 8 }, (_, i) => addDays(hoje, i)), [hoje])

  function marcar(d: string) {
    const n = { ...postados, [d]: !postados[d] }
    setPostados(n); localStorage.setItem('criativos:postados', JSON.stringify(n))
  }

  async function copiar(d: string, texto: string) {
    await navigator.clipboard.writeText(texto)
    setCopiado(d); setTimeout(() => setCopiado(null), 1800)
  }

  if (!inicio) return null
  const feitos = dias30.filter((d) => postados[d]).length

  return (
    <section>
      <style>{`
        .cal-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0 4px}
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
        .cal-ed{padding:0 10px 10px}.cal-ed img.cal-arte{width:100%;border-radius:12px;display:block}
        .cal-ver small{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6b655e;font-weight:600;margin:14px 0 8px}
        .cal-baixar{display:flex;align-items:center;justify-content:center;min-height:44px;border-radius:999px;background:#121110;color:#F5F2EE;font-weight:600;font-size:15px;text-decoration:none;margin-top:10px}
      `}</style>
      <div className="cal-top">
        <div className="cal-tit"><b>Hoje · {fmt(hoje)}</b><span>Ciclo {ciclo + 1} · {feitos} de 30 postados</span></div>
      </div>
      <div className="cal-bar"><i style={{ width: `${(feitos / 30) * 100}%` }} /></div>
      {proximos.map((d) => {
        const pack = packDoDia(d, inicio)
        const dow = SEMANA[new Date(`${d}T12:00:00-03:00`).getDay()]
        return (
          <div key={d} className={`cal-dia ${d === hoje ? 'cal-hoje' : ''}`}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <button className="cal-lin" onClick={() => setAberto(aberto === d ? null : d)} aria-expanded={aberto === d}>
                <img src={pack.imagem} alt="" loading="lazy" />
                <span className="cal-txt"><small>{dow} {fmt(d)}{d === hoje ? ' · hoje' : ''} · dia {pack.dia} · {pack.pilar}</small><span>{pack.gancho}</span></span>
              </button>
              <button className={`cal-ok ${postados[d] ? 'on' : ''}`} onClick={() => marcar(d)} aria-label={postados[d] ? 'Marcado como postado' : 'Marcar como postado'}>✓</button>
            </div>
            {aberto === d && (
              <div className="cal-ed">
                <div className="cal-ver"><small>Feed · 1080×1350</small>
                  <a href={pack.imagem} target="_blank" rel="noreferrer"><img className="cal-arte" src={pack.imagem} alt={pack.gancho} /></a>
                  <a className="cal-baixar" href={pack.imagem} download={`pack-dia${pack.dia}-feed.jpg`}>Baixar arte feed</a>
                </div>
                <div className="cal-ver"><small>Story · 1080×1920</small>
                  <a href={pack.story} target="_blank" rel="noreferrer"><img className="cal-arte" src={pack.story} alt={pack.gancho} /></a>
                  <a className="cal-baixar" href={pack.story} download={`pack-dia${pack.dia}-story.jpg`}>Baixar arte story</a>
                </div>
                <div className="cr-leg">{pack.legenda}</div>
                <button className="cr-btn" onClick={() => copiar(d, pack.legenda)}>{copiado === d ? 'Copiado ✓' : 'Copiar legenda'}</button>
              </div>
            )}
          </div>
        )
      })}
      <p style={{ fontSize: 13, color: '#6b655e', lineHeight: 1.5, margin: '14px 4px' }}>
        Pack de 30 dias. Quando o ciclo acaba, recomeça do dia 1 com as mesmas artes e legendas.
      </p>
    </section>
  )
}
