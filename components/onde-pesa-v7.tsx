'use client'

import { useState } from 'react'
import styles from './agenda-simples.module.css'
import v7 from './secoes-v7.module.css'

// "Onde pesa mais?" (v7): escolhe onde tá travado e indica a sessão.
// Toda área indica a Massagem Relaxante (40–60 min, R$ 180); o motivo muda
// por área (textos da prévia v7). "Agendar pra isso" seleciona a Relaxante
// na agenda; a alternativa indica a Sensitiva.
const AREAS = ['Pescoço', 'Ombros', 'Costas', 'Lombar', 'Pernas'] as const

const AREA_WHY: Record<(typeof AREAS)[number], string> = {
  Pescoço: 'Pescoço travado pede pressão firme e pistola nos nós mais duros.',
  Ombros: 'Ombros duros de tanto peso pedem pressão firme e pistola nos nós.',
  Costas: 'É a mais procurada pra tirar a tensão de costas, pescoço e ombros.',
  Lombar: 'Lombar travada pede pressão firme nos pontos mais duros.',
  Pernas: 'Depois de treino ou do dia inteiro em pé: pressão firme no corpo todo, com atenção nas pernas.',
}

export function OndePesaV7({ onEscolherSessao }: { onEscolherSessao: (slug: string) => void }) {
  const [area, setArea] = useState<(typeof AREAS)[number] | ''>('')
  return (
    <section className={v7.area} id="onde-pesa">
      <div className={styles.wrap}>
        <h2>Onde pesa mais?</h2>
        <p>Escolhe onde tá travado que eu te digo a sessão indicada.</p>
        <div className={v7.areaPills} role="group" aria-label="Onde pesa mais?">
          {AREAS.map((a) => (
            <button
              key={a}
              type="button"
              className={`${v7.areaPill} ${area === a ? v7.sel : ''}`}
              aria-pressed={area === a}
              onClick={() => setArea(a)}
            >
              {a}
            </button>
          ))}
        </div>
        {area && (
          <div className={v7.areaResult}>
            <p>Pra {area}, a indicada é</p>
            <p className={v7.areaName}>Massagem Relaxante</p>
            <p className={v7.areaMeta}>40–60 min · R$ 180 por sessão</p>
            <p>{AREA_WHY[area]}</p>
            <button type="button" className={v7.areaBook} onClick={() => onEscolherSessao('classica')}>
              Agendar pra isso
            </button>
            <button type="button" className={v7.areaAlt} onClick={() => onEscolherSessao('sensitiva')}>
              A cabeça também não desliga? Olha a Sensitiva.
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
