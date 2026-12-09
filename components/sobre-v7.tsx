import styles from './agenda-simples.module.css'
import v7 from './secoes-v7.module.css'

// "Quem vai te atender" (v7): texto transcrito do site antigo (§2.6 de
// dados-site-antigo.md) — nada inventado. Foto retrato em public/.
export function SobreV7() {
  return (
    <section className={v7.about} id="sobre">
      <div className={styles.wrap}>
        <div className={v7.aboutGrid}>
          <figure className={v7.aboutPhoto}>
            <img
              src="/thalyson-retrato.webp"
              alt="Thalyson, terapeuta corporal"
              width={1153}
              height={1441}
              loading="lazy"
            />
          </figure>
          <div className={v7.aboutText}>
            <p className={styles.kicker}>Quem vai te atender</p>
            <h2>Thalyson, na Bela Vista (SP)</h2>
            <p className={v7.aboutSub}>Atendimento direto comigo, sem intermediários</p>
            <p>
              Tenho 30 anos, sou do interior de SP e cheguei em São Paulo há menos de 1 ano. Ainda estou me
              instalando e conhecendo a cidade, então meu atendimento é bem direto e sem luxo de clínica: uma suíte
              residencial simples e reservada na Bela Vista para você desligar da correria.
            </p>
            <p className={v7.aboutCred}>Terapeuta corporal · certificado do curso do Thiago Nishida · 1 ano de prática</p>
            <ul className={v7.aboutBullets}>
              <li>Suíte simples e reservada, com maca de madeira e horário só seu.</li>
              <li>Conversa rápida antes de começar para alinhar pressão, música e incenso</li>
            </ul>
            <dl className={v7.aboutData}>
              <div>
                <dt>Horários</dt>
                <dd>Todos os dias, das 09:00 às 22:00</dd>
              </div>
              <div>
                <dt>Local</dt>
                <dd>Bela Vista (perto do Metrô Anhangabaú) ou no seu endereço</dd>
              </div>
              <div>
                <dt>Pagamento</dt>
                <dd>Pix, cartão por aproximação no celular ou dinheiro</dd>
              </div>
              <div>
                <dt>Cancelamento</dt>
                <dd>Grátis avisando até 12h antes</dd>
              </div>
            </dl>
            <div className={v7.aboutCta}>
              <a className={styles.btn} href="#agenda">
                Ver horários livres
              </a>
              <a className={styles.textlink} href="https://wa.me/5517991360413" target="_blank" rel="noopener">
                Falar no WhatsApp
              </a>
            </div>
          </div>
        </div>
        <div className={v7.space}>
          <p className={styles.kicker}>O espaço</p>
          <h3>A sala onde acontece</h3>
          <p className={v7.spaceSub}>Maca de madeira, lençol descartável e horário só seu.</p>
          <div className={v7.spaceGrid}>
            <figure>
              <img
                src="/espaco-sala.webp"
                alt="Sala de atendimento: maca de madeira com lençol descartável, parede branca, planta e piso de taco"
                width={945}
                height={630}
                loading="lazy"
              />
            </figure>
            <figure>
              <img
                src="/espaco-maca.webp"
                alt="Maca com lençol descartável, planta e prateleira com óleos"
                width={945}
                height={630}
                loading="lazy"
              />
            </figure>
          </div>
        </div>
      </div>
    </section>
  )
}
