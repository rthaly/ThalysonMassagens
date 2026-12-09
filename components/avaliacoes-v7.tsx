import { reviews, reviewUrl } from '@/lib/content'
import styles from './agenda-simples.module.css'
import v7 from './secoes-v7.module.css'

// "Quem já passou por aqui" (v7): as 11 avaliações reais de lib/content.ts
// (transcritas do site antigo, §2.3 de dados-site-antigo.md) — nada inventado.
// A nota média é calculada dos dados: 10×5 + 1×4 = 54/11 = 4,9.
function stars(n: number) {
  return '★'.repeat(n) + '☆'.repeat(5 - n)
}

export function AvaliacoesV7() {
  const media = (reviews.reduce((acc, r) => acc + r.stars, 0) / reviews.length).toFixed(1).replace('.', ',')
  return (
    <section className={v7.reviews} id="avaliacoes">
      <div className={styles.wrap}>
        <p className={styles.kicker}>Experiências reais · Bela Vista</p>
        <h2>Quem já passou por aqui</h2>
        <p className={v7.reviewsSub}>Comentários enviados via WhatsApp de quem já relaxou comigo.</p>
        <p className={v7.reviewsScore}>
          <span className={v7.stars}>★★★★★</span> <strong>{media} de 5</strong> · {reviews.length} avaliações
        </p>
        <div className={v7.reviewsGrid}>
          {reviews.map((r) => (
            <figure key={`${r.name}-${r.when}`} className={v7.review}>
              <p className={v7.reviewStars}>{stars(r.stars)}</p>
              <blockquote>“{r.text}”</blockquote>
              <figcaption>
                <strong>{r.name}</strong> · {r.session} · {r.when}
              </figcaption>
            </figure>
          ))}
        </div>
        <div className={v7.reviewsActions}>
          <a className={styles.btn} href={reviewUrl} target="_blank" rel="noopener">
            Avaliar no Google
          </a>
        </div>
      </div>
    </section>
  )
}
