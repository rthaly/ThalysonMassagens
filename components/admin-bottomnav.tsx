'use client'

import type { MouseEvent, ReactNode } from 'react'

export type AdminNavItem = 'painel' | 'atendimentos' | 'lembretes' | 'fila' | 'clientes' | 'links' | 'agenda' | 'criativos'

const NAV_ITENS: AdminNavItem[] = ['painel', 'atendimentos', 'lembretes', 'fila', 'clientes', 'links', 'agenda', 'criativos']

const NAV_ROTULOS: Record<AdminNavItem, string> = {
  painel: 'Painel',
  atendimentos: 'Atendimentos',
  lembretes: 'Lembretes',
  fila: 'Fila',
  clientes: 'Clientes',
  links: 'Links',
  agenda: 'Agenda',
  criativos: 'Criativos',
}

// Links usados quando a barra está numa rota sem o estado interno da /gestao
// (ex.: /gestao/criativos). A /gestao lê ?aba= / ?area= na abertura e já cai na seção certa.
const NAV_HREFS: Record<AdminNavItem, string> = {
  painel: '/gestao',
  atendimentos: '/gestao?aba=atendimentos',
  lembretes: '/gestao?aba=lembretes',
  fila: '/gestao?aba=fila',
  clientes: '/gestao?aba=clientes',
  links: '/gestao?aba=links',
  agenda: '/gestao?area=agenda',
  criativos: '/gestao/criativos',
}

function iconeNav(nome: AdminNavItem) {
  const paths: Record<AdminNavItem, ReactNode> = {
    painel: (<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>),
    atendimentos: (<><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 9.5h6M9 13.5h6M9 17.5h4" /></>),
    lembretes: (<><path d="M18 9.5a6 6 0 1 0-12 0c0 5.5-2.5 6.5-2.5 6.5h17S18 15 18 9.5" /><path d="M10.2 19.5a2 2 0 0 0 3.6 0" /></>),
    fila: (<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>),
    clientes: (<><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1.5-3.5 4.2-5 7.5-5s6 1.5 7.5 5" /></>),
    links: (<><path d="M10 14a4.5 4.5 0 0 0 6.4.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7" /><path d="M14 10a4.5 4.5 0 0 0-6.4-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7" /></>),
    agenda: (<><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
    criativos: (<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M4 18.5l5-5 3 3 3.5-3.5L20 17.5" /></>),
  }
  return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[nome]}</svg>)
}

// Traz o item tocado para o centro da pílula quando ela rola no mobile.
function centralizar(e: MouseEvent<HTMLElement>) {
  e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
}

export function AdminBottomNav({ ativo, onSelecionar }: { ativo: AdminNavItem; onSelecionar?: (item: AdminNavItem) => void }) {
  return (
    <nav className="admin-bottomnav" aria-label="Seções da gestão">
      {NAV_ITENS.map((item) => (
        onSelecionar ? (
          <button key={item} type="button" aria-current={ativo === item ? 'page' : undefined} className={ativo === item ? 'on' : ''} onClick={(e) => { centralizar(e); onSelecionar(item) }}>{iconeNav(item)}{NAV_ROTULOS[item]}</button>
        ) : (
          <a key={item} href={NAV_HREFS[item]} aria-current={ativo === item ? 'page' : undefined} className={ativo === item ? 'on' : ''} onClick={centralizar}>{iconeNav(item)}{NAV_ROTULOS[item]}</a>
        )
      ))}
    </nav>
  )
}
