'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { freeSlots, spNow, type Busy } from '@/lib/slots'
import { FOTOS_HOMENS } from '@/lib/fotos-homens'

type Periodo = 'dia' | 'tarde' | 'noite'
const SAUD: Record<Periodo, string> = { dia: 'Bom dia', tarde: 'Boa tarde', noite: 'Boa noite' }

// Frases de conexão: falam do dia dele, não da venda. Cada uma tem um complemento curto.
const FRASES: Record<Periodo, [string, string][]> = {
  dia: [
    ['A cidade acelera. Você não precisa.', 'Antes do trânsito e da primeira reunião, três respirações lentas.'],
    ['Respira antes de responder o mundo.', 'Ombro solto, cabeça leve. O resto do dia agradece.'],
    ['Hoje, cuida de quem cuida de tudo.', 'Você também entra na sua lista de prioridades.'],
    ['Acordou com o pescoço travado?', 'Gira devagar os ombros para trás, cinco vezes. Já ajuda.'],
    ['Um café, um respiro, um passo de cada vez.', 'Não precisa resolver o dia inteiro agora.'],
  ],
  tarde: [
    ['Metade do dia. Como está o seu ombro?', 'Se ele subiu até a orelha, solta. Ninguém está vendo.'],
    ['Pausa de três respirações. Agora.', 'Inspira em 4, segura em 4, solta em 6.'],
    ['O e-mail espera. Seu corpo, não.', 'Levanta, estica as costas, bebe água.'],
    ['A tarde pesa mais na nuca.', 'Celular na altura dos olhos alivia o pescoço.'],
    ['Cansaço também é sinal.', 'Corpo pedindo pausa não é fraqueza, é aviso.'],
  ],
  noite: [
    ['O dia acabou. Deixa o corpo saber disso.', 'Banho quente, luz baixa, celular longe.'],
    ['Desliga o celular. Liga você.', 'A cabeça só desacelera quando o corpo para.'],
    ['Noite boa começa com o corpo leve.', 'Sono que descansa começa antes de deitar.'],
    ['Você segurou o dia inteiro.', 'Agora pode soltar.'],
    ['Amanhã você resolve. Hoje, descansa.', 'Um homem descansado decide melhor.'],
  ],
}
const HASH = '#massagemsp #massagemmasculina #belavistasp #autocuidadomasculino #relaxarhoje'
const FOTOS: { src: string; cat: string }[] = [
  ...['1', '2', '3', '4', '5'].map((f) => ({ src: `/bem-estar/${f}.jpg`, cat: 'site' })),
  ...FOTOS_HOMENS.map((f) => ({ src: `/homens/${f.id}.jpg`, cat: f.cat })),
]
const CATS: [string, string][] = [['todas', 'Todas'], ['site', 'Do site'], ['retrato', 'Retratos'], ['rotina', 'Rotina'], ['descanso', 'Descanso'], ['corpo', 'Corpo'], ['cidade', 'Cidade']]
const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

function periodoAgora(): Periodo {
  const h = Math.floor(spNow().minutes / 60)
  return h < 12 ? 'dia' : h < 18 ? 'tarde' : 'noite'
}

function quebrar(ctx: CanvasRenderingContext2D, txt: string, larg: number) {
  const out: string[] = []
  let linha = ''
  for (const p of txt.split(' ')) {
    const t = linha ? `${linha} ${p}` : p
    if (ctx.measureText(t).width > larg && linha) { out.push(linha); linha = p } else linha = t
  }
  if (linha) out.push(linha)
  return out
}

function carregar(src: string) {
  return new Promise<HTMLImageElement>((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src })
}

export function Gerador() {
  const cv = useRef<HTMLCanvasElement>(null)
  const vez = useRef(0)
  const [periodo, setPeriodo] = useState<Periodo>(periodoAgora)
  const [formato, setFormato] = useState<'feed' | 'story'>('story')
  const [tema, setTema] = useState<'claro' | 'escuro'>(() => (periodoAgora() === 'noite' ? 'escuro' : 'claro'))
  const [foto, setFoto] = useState<string>('/bem-estar/2.jpg')
  const [cat, setCat] = useState('todas')
  const [idx, setIdx] = useState(() => Number(spNow().date.slice(-2)) % 5)
  const [comHorarios, setComHorarios] = useState(false)
  const [livres, setLivres] = useState<string[] | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [titulo, sub] = FRASES[periodo][idx % FRASES[periodo].length]

  useEffect(() => {
    if (!comHorarios || livres) return
    fetch('/api/disponibilidade').then((r) => r.json()).then((d: { busy: Busy[] }) => {
      setLivres(freeSlots(spNow().date, 60, false, d.busy || []))
    }).catch(() => setLivres([]))
  }, [comHorarios, livres])

  const horariosTxt = comHorarios && livres && livres.length
    ? `Hoje ainda tenho ${livres.slice(0, 3).map((h) => h.replace(':00', 'h')).join(', ').replace(/, ([^,]*)$/, ' e $1')}`
    : ''

  const desenhar = useCallback(async () => {
    const c = cv.current
    if (!c) return
    const minha = ++vez.current
    const W = 1080, H = formato === 'feed' ? 1350 : 1920
    const ctx = c.getContext('2d')!
    const css = getComputedStyle(document.documentElement)
    const serif = css.getPropertyValue('--f-serif').trim() || 'serif'
    const sans = css.getPropertyValue('--f-sans').trim() || 'sans-serif'
    await Promise.all([document.fonts.load(`400 80px ${serif}`), document.fonts.load(`600 24px ${sans}`), document.fonts.load(`400 24px ${sans}`)])
    const img = foto ? await carregar(foto) : null
    if (minha !== vez.current) return
    c.width = W; c.height = H
    const claro = tema === 'claro'
    const bg = claro ? '#F5F2EE' : '#121110', ink = claro ? '#121110' : '#F5F2EE', mut = claro ? '#6b655e' : '#B0A99E'
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
    const story = formato === 'story'
    const topo = story ? 200 : 70
    let y0: number
    if (img) {
      const fh = Math.round(H * (story ? 0.5 : 0.46))
      const s = Math.max(W / img.width, fh / img.height)
      const iw = img.width * s, ih = img.height * s
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, fh); ctx.clip()
      ctx.filter = 'grayscale(0.15) contrast(1.05)'
      ctx.drawImage(img, (W - iw) / 2, (fh - ih) * 0.35, iw, ih)
      ctx.filter = 'none'
      const g = ctx.createLinearGradient(0, 0, 0, 260 + topo); g.addColorStop(0, 'rgba(18,17,16,.55)'); g.addColorStop(1, 'rgba(18,17,16,0)')
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, 260 + topo)
      ctx.restore()
      marca(ctx, 90, topo, '#F5F2EE', serif, sans)
      y0 = fh + 80
    } else {
      marca(ctx, 90, topo, ink, serif, sans)
      y0 = Math.round(H * 0.32)
    }
    // saudação com hora e dia
    const { minutes } = spNow()
    const dia = DIAS_SEMANA[new Date(`${spNow().date}T12:00:00-03:00`).getDay()]
    const hora = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    ctx.fillStyle = ink; ctx.font = `600 24px ${sans}`
    ctx.fillRect(90, y0 - 8, 48, 2)
    ctx.letterSpacing = '7px'
    ctx.fillText(`${SAUD[periodo].toUpperCase()} · ${dia.toUpperCase()} · ${hora}`, 160, y0)
    ctx.letterSpacing = '0px'
    // título
    const tam = story ? 98 : 84
    ctx.font = `400 ${tam}px ${serif}`
    let y = y0 + 40 + tam
    for (const l of quebrar(ctx, titulo, W - 180)) { ctx.fillText(l, 90, y); y += tam * 1.08 }
    ctx.fillStyle = mut; ctx.font = `400 34px ${sans}`
    y += 14
    for (const l of quebrar(ctx, sub, W - 200)) { ctx.fillText(l, 90, y); y += 48 }
    // rodapé
    const rodY = H - (story ? 250 : 90)
    if (horariosTxt) {
      ctx.fillStyle = ink; ctx.font = `500 30px ${sans}`
      ctx.fillText(horariosTxt, 90, rodY - 90)
    }
    ctx.strokeStyle = claro ? 'rgba(18,17,16,.16)' : 'rgba(245,242,238,.16)'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(90, rodY - 50); ctx.lineTo(W - 90, rodY - 50); ctx.stroke()
    ctx.fillStyle = mut; ctx.font = `400 24px ${sans}`
    ctx.fillText('Bela Vista · São Paulo', 90, rodY)
    ctx.fillStyle = ink; ctx.font = `600 28px ${sans}`
    const site = 'relaxarhoje.com.br', sw = ctx.measureText(site).width
    ctx.fillText(site, W - 90 - sw, rodY)
  }, [formato, tema, foto, periodo, titulo, sub, horariosTxt])

  useEffect(() => { desenhar().catch((e) => console.error('gerador', e)) }, [desenhar])

  const legenda = `${SAUD[periodo]}! ${titulo} ${sub}${horariosTxt ? ` ${horariosTxt}, se quiser uma pausa de verdade.` : ''}\n\n${HASH}`

  async function salvar() {
    const c = cv.current
    if (!c) return
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.92))
    if (!blob) return
    const nome = `relaxar-${periodo}-${spNow().date}-${formato}.jpg`
    const arq = new File([blob], nome, { type: 'image/jpeg' })
    if (navigator.canShare?.({ files: [arq] })) {
      try { await navigator.share({ files: [arq], text: legenda }); return } catch { /* cancelou: cai no download */ }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click()
  }

  const Op = <T extends string>({ v, atual, set, children }: { v: T; atual: T; set: (x: T) => void; children: React.ReactNode }) =>
    <button className={`gr-op ${v === atual ? 'on' : ''}`} onClick={() => set(v)}>{children}</button>

  return (
    <section className="gr">
      <style>{`
        .gr{background:#fff;border-radius:18px;padding:16px;margin:14px 0 22px}
        .gr h2{font-family:var(--f-serif,serif);font-weight:400;font-size:24px}
        .gr p.gr-d{font-size:14px;color:#6b655e;margin:4px 0 12px;line-height:1.45}
        .gr canvas{width:100%;height:auto;border-radius:12px;display:block;background:#eee}
        .gr-lin{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
        .gr-op{flex:1;min-width:0;min-height:44px;padding:0 10px;border-radius:999px;border:1.5px solid #121110;background:transparent;font-weight:600;font-size:14px;color:#121110}
        .gr-op.on{background:#121110;color:#F5F2EE}
        .gr-cats{display:flex;gap:6px;overflow-x:auto;margin-top:12px;padding-bottom:4px}.gr-cats .gr-op{flex:0 0 auto}
        .gr-fotos{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:8px;max-height:300px;overflow-y:auto}
        .gr-fotos button{aspect-ratio:1;border-radius:10px;border:2px solid transparent;background:#e9e5df center/cover;font-size:12px;color:#6b655e;min-height:44px}
        .gr-fotos button.on{border-color:#121110}
        .gr-chk{display:flex;align-items:center;gap:10px;min-height:44px;font-size:15px;margin-top:6px}
        .gr-chk input{width:22px;height:22px}
      `}</style>
      <h2>Arte de agora</h2>
      <p className="gr-d">Escolha e toque em salvar. A saudação, o dia e a hora entram sozinhos.</p>
      <canvas ref={cv} />
      <div className="gr-lin">
        <Op v="dia" atual={periodo} set={(x) => { setPeriodo(x); setIdx(0) }}>Bom dia</Op>
        <Op v="tarde" atual={periodo} set={(x) => { setPeriodo(x); setIdx(0) }}>Boa tarde</Op>
        <Op v="noite" atual={periodo} set={(x) => { setPeriodo(x); setIdx(0) }}>Boa noite</Op>
      </div>
      <div className="gr-lin">
        <Op v="story" atual={formato} set={setFormato}>Story</Op>
        <Op v="feed" atual={formato} set={setFormato}>Feed</Op>
        <Op v="claro" atual={tema} set={setTema}>Claro</Op>
        <Op v="escuro" atual={tema} set={setTema}>Escuro</Op>
      </div>
      <div className="gr-cats">{CATS.map(([v, r]) => <button key={v} className={`gr-op ${cat === v ? 'on' : ''}`} onClick={() => setCat(v)}>{r}</button>)}</div>
      <div className="gr-fotos">
        <button className={!foto ? 'on' : ''} onClick={() => setFoto('')} aria-label="Sem foto">sem foto</button>
        {FOTOS.filter((f) => cat === 'todas' || f.cat === cat).map((f, i) => <button key={f.src} className={foto === f.src ? 'on' : ''} style={{ backgroundImage: `url(${f.src})` }} onClick={() => setFoto(f.src)} aria-label={`Foto ${i + 1}`} />)}
      </div>
      <label className="gr-chk"><input type="checkbox" checked={comHorarios} onChange={(e) => setComHorarios(e.target.checked)} />Mostrar os horários livres de hoje</label>
      {comHorarios && livres && !livres.length && <p className="gr-d">Hoje não tem horário livre, então a arte sai sem horários.</p>}
      <div className="gr-lin">
        <button className="gr-op" onClick={() => { setIdx((i) => i + 1); const vis = FOTOS.filter((f) => cat === 'todas' || f.cat === cat); setFoto(vis[Math.floor(Math.random() * vis.length)].src) }}>Outra ideia</button>
        <button className="gr-op on" onClick={salvar}>Salvar arte</button>
      </div>
      <div className="cr-leg">{legenda}</div>
      <button className="cr-btn" onClick={async () => { await navigator.clipboard.writeText(legenda); setCopiado(true); setTimeout(() => setCopiado(false), 1800) }}>{copiado ? 'Copiado ✓' : 'Copiar legenda'}</button>
    </section>
  )
}

function marca(ctx: CanvasRenderingContext2D, x: number, y: number, cor: string, serif: string, sans: string) {
  ctx.save()
  ctx.strokeStyle = cor; ctx.fillStyle = cor; ctx.lineWidth = 4; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.arc(x + 26, y + 11, 9, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(x + 2, y + 40); ctx.quadraticCurveTo(x + 26, y + 24, x + 50, y + 40); ctx.stroke()
  ctx.font = `500 34px ${serif}`; ctx.fillText('Relaxar hoje', x + 70, y + 26)
  ctx.font = `500 15px ${sans}`; ctx.letterSpacing = '6px'; ctx.globalAlpha = 0.75; ctx.fillText('COM THALYSON', x + 70, y + 50)
  ctx.restore()
}
