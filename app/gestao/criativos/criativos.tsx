'use client'
import { useState } from 'react'
import { CATALOGO, RECADO } from '@/lib/criativos'
import { Gerador } from './gerador'
import { Hoje } from './hoje'
import { Banco } from './banco'
import { AdminBottomNav } from '@/components/admin-bottomnav'

const IMG = (n: string) => `/criativos/${n}.jpg`

function Copiar({ texto, rotulo = 'Copiar legenda' }: { texto: string; rotulo?: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button className="cr-btn" onClick={async () => { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1800) }}>
      {ok ? 'Copiado ✓' : rotulo}
    </button>
  )
}

function Peca({ nome, rotulo, alto }: { nome: string; rotulo: string; alto?: boolean }) {
  return (
    <figure className={`cr-peca ${alto ? 'alto' : ''}`}>
      <a href={IMG(nome)} target="_blank" rel="noreferrer"><img src={IMG(nome)} alt={rotulo} loading="lazy" /></a>
      <figcaption><span>{rotulo}</span><a className="cr-link" href={IMG(nome)} download={`${nome}.jpg`}>Baixar</a></figcaption>
    </figure>
  )
}

export function Criativos() {
  const [aba, setAba] = useState<'hoje' | 'banco' | 'livre' | 'whats'>('hoje')
  return (
    <>
    <main className="cr">
      <style>{`
        .cr{max-width:880px;margin:0 auto;padding:20px 16px calc(140px + env(safe-area-inset-bottom));background:#F5F2EE;color:#121110;min-height:100vh;font-family:var(--f-sans,system-ui)}
        .cr header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px}
        .cr h1{font-family:var(--f-serif,serif);font-weight:400;font-size:30px;line-height:1.1}
        .cr header a{color:#6b655e;font-size:14px}
        .cr-abas{display:flex;gap:6px;overflow-x:auto;position:sticky;top:0;background:#F5F2EE;padding:10px 0;z-index:2}
        .cr-abas button{flex:1 0 auto;padding:0 14px;min-height:44px;border-radius:999px;border:1.5px solid #121110;background:transparent;font-weight:600;font-size:15px}
        .cr-abas button.on{background:#121110;color:#F5F2EE}
        .cr-dica{font-size:14px;color:#6b655e;margin:10px 0 18px;line-height:1.5}
        .cr-dia{background:#fff;border-radius:18px;padding:16px;margin-bottom:16px;box-shadow:0 1px 0 rgba(18,17,16,.06)}
        .cr-dia h2{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#6b655e;font-weight:600}
        .cr-dia h3{font-family:var(--f-serif,serif);font-weight:400;font-size:22px;margin:4px 0 12px}
        .cr-pecas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        .cr-peca{margin:0}.cr-peca img{width:100%;border-radius:10px;display:block;aspect-ratio:4/5;object-fit:cover;background:#ddd}
        .cr-peca.alto img{aspect-ratio:9/16}
        .cr-peca figcaption{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#6b655e;margin-top:6px}
        .cr-link{font-weight:600;color:#121110;padding:8px 0 8px 12px}
        .cr-leg{white-space:pre-wrap;font-size:14px;line-height:1.5;background:#F5F2EE;border-radius:12px;padding:12px;margin-top:12px}
        .cr-btn{margin-top:10px;width:100%;min-height:44px;border-radius:999px;border:0;background:#121110;color:#F5F2EE;font-weight:600;font-size:15px}
        .cr-sec{font-family:var(--f-serif,serif);font-weight:400;font-size:24px;margin:26px 0 10px}
        .cr-quad img{aspect-ratio:1/1}.cr-larga img{aspect-ratio:16/9}
        .cr-det summary{font-family:var(--f-serif,serif);font-weight:400;font-size:22px;cursor:pointer;min-height:44px}
        @media(min-width:700px){.cr-pecas.tres{grid-template-columns:repeat(3,minmax(0,1fr))}}
      `}</style>
      <header><h1>Criativos</h1><a href="/gestao">‹ Agenda</a></header>
      <div className="cr-abas">
        <button className={aba === 'hoje' ? 'on' : ''} onClick={() => setAba('hoje')}>Hoje</button>
        <button className={aba === 'banco' ? 'on' : ''} onClick={() => setAba('banco')}>Banco de ideias</button>
        <button className={aba === 'livre' ? 'on' : ''} onClick={() => setAba('livre')}>Editor</button>
        <button className={aba === 'whats' ? 'on' : ''} onClick={() => setAba('whats')}>WhatsApp</button>
      </div>

      {aba === 'hoje' ? (
        <>
          <p className="cr-dica">O post de hoje já vem pronto. Confere a arte, copia a legenda e marca como postado.</p>
          <Hoje />
        </>
      ) : aba === 'banco' ? (
        <>
          <p className="cr-dica">Todos os posts organizados por objetivo. Busca, filtra, abre no editor ou só copia a legenda.</p>
          <Banco />
        </>
      ) : aba === 'livre' ? (
        <Gerador />
      ) : (
        <>
          <p className="cr-dica">Capa, perfil e catálogo do WhatsApp Business num lugar só. Toque para abrir.</p>
          <details className="cr-det">
            <summary>Capa, foto de perfil e catálogo</summary>
            <h2 className="cr-sec">Capa</h2>
            <div className="cr-pecas cr-larga" style={{ gridTemplateColumns: '1fr' }}><Peca nome="capa-whatsapp" rotulo="Capa do perfil comercial" /></div>
            <h2 className="cr-sec">Foto de perfil</h2>
            <div className="cr-pecas tres cr-quad">
              <Peca nome="perfil-logo-escuro" rotulo="Logo escuro" />
              <Peca nome="perfil-logo-claro" rotulo="Logo claro" />
              <Peca nome="perfil-foto" rotulo="Sua foto" />
            </div>
            <section className="cr-dia" style={{ marginTop: 16 }}>
              <h2>Recado do perfil</h2>
              <div className="cr-leg">{RECADO}</div>
              <Copiar texto={RECADO} rotulo="Copiar recado" />
            </section>
            <h2 className="cr-sec">Catálogo</h2>
            {CATALOGO.map((c) => (
              <section className="cr-dia" key={c.slug}>
                <div className="cr-pecas cr-quad" style={{ gridTemplateColumns: '1fr' }}><Peca nome={`catalogo-${c.slug}`} rotulo="Imagem do item" /></div>
                <div className="cr-leg">{c.texto}</div>
                <Copiar texto={c.texto} rotulo="Copiar texto do item" />
              </section>
            ))}
          </details>
        </>
      )}
    </main>
    <AdminBottomNav ativo="criativos" />
    </>
  )
}
