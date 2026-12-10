import styles from './agenda-simples.module.css'
import v7 from './secoes-v7.module.css'

// "Planos" (v7): mensal + pacotes 2/4/6 + vale-presente, modelo RASSAMA.
// Preços e validades decididos pelo dono em 2026-12-09. Base: Relaxante R$ 180.
// Compra pelo WhatsApp — sem checkout novo, sem mexer em preço de sessão.
const WA = 'https://wa.me/5517991360413?text='

const PLANOS = [
  {
    nome: 'Plano Mensal',
    preco: 'R$ 153',
    periodo: 'por mês',
    linhas: ['1 Massagem Relaxante por mês', '40–60 min', 'Não acumula'],
    cta: 'Quero o Mensal',
    msg: 'Oi%2C%20Thalyson!%20Quero%20o%20Plano%20Mensal%20do%20Relaxe%20%281%20Relaxante%20por%20m%C3%AAs%2C%20R%24%20153%29.',
  },
  {
    nome: 'Pacote 2',
    preco: 'R$ 306',
    periodo: '2 sessões',
    linhas: ['2 Massagens Relaxantes', 'R$ 153 cada', 'Vale por 2 meses'],
    cta: 'Quero o Pacote 2',
    msg: 'Oi%2C%20Thalyson!%20Quero%20o%20Pacote%202%20do%20Relaxe%20%282%20Relaxantes%2C%20R%24%20306%29.',
  },
  {
    nome: 'Pacote 4',
    preco: 'R$ 576',
    periodo: '4 sessões',
    linhas: ['4 Massagens Relaxantes', 'R$ 144 cada', 'Vale por 4 meses'],
    cta: 'Quero o Pacote 4',
    msg: 'Oi%2C%20Thalyson!%20Quero%20o%20Pacote%204%20do%20Relaxe%20%284%20Relaxantes%2C%20R%24%20576%29.',
  },
  {
    nome: 'Pacote 6',
    preco: 'R$ 810',
    periodo: '6 sessões',
    linhas: ['6 Massagens Relaxantes', 'R$ 135 cada', 'Vale por 6 meses'],
    cta: 'Quero o Pacote 6',
    msg: 'Oi%2C%20Thalyson!%20Quero%20o%20Pacote%206%20do%20Relaxe%20%286%20Relaxantes%2C%20R%24%20810%29.',
  },
  {
    nome: 'Vale-presente',
    preco: 'a partir de R$ 130',
    periodo: 'qualquer sessão',
    linhas: ['Você escolhe a sessão', 'Vale digital, sem papel', 'Combinado no WhatsApp'],
    cta: 'Quero presentear',
    msg: 'Oi%2C%20Thalyson!%20Quero%20um%20vale-presente%20do%20Relaxe.',
  },
]

export function PlanosV7() {
  return (
    <section className={v7.plans} id="planos">
      <div className={styles.wrap}>
        <p className={styles.kicker}>Planos e pacotes</p>
        <h2>Vem sempre? Sai mais barato.</h2>
        <p className={v7.plansSub}>Para quem relaxa todo mês — sem mensalidade escondida, sem fidelidade.</p>
        <div className={v7.plansGrid}>
          {PLANOS.map((p) => (
            <article key={p.nome} className={v7.plan}>
              <h3>{p.nome}</h3>
              <p className={v7.planPrice}>
                {p.preco} <span>{p.periodo}</span>
              </p>
              <ul className={v7.planLines}>
                {p.linhas.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <a className={styles.btn} href={WA + p.msg} target="_blank" rel="noopener">
                {p.cta}
              </a>
            </article>
          ))}
        </div>
        <p className={v7.plansNote}>
          Os planos valem para a Massagem Relaxante (40–60 min, R$ 180 avulsa). O vale-presente vale para
          qualquer sessão.
        </p>
      </div>
    </section>
  )
}
