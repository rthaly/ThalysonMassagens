import { ImageResponse } from 'next/og'
import { PUBLIC_SERVICES } from '@/lib/site'

export const alt = 'Relaxar hoje com Thalyson: massagem na Bela Vista, São Paulo'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Imagem que aparece quando o link é compartilhado (WhatsApp, Instagram, Google). Só nomes públicos.
export default function Image() {
  const min = Math.min(...PUBLIC_SERVICES.filter((s) => s.name.startsWith('Massagem')).map((s) => s.price))
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 80px', background: '#F9F8F6', color: '#161412', fontFamily: 'serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 30, fontFamily: 'sans-serif' }}>
          <div style={{ width: 64, height: 64, borderRadius: 32, background: '#161412', color: '#F9F8F6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 38, fontFamily: 'serif' }}>T</div>
          Relaxar hoje com Thalyson
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 84, lineHeight: 1.04, letterSpacing: -2 }}>Massagem na Bela Vista, São Paulo</div>
          <div style={{ fontSize: 34, color: '#57524A', marginTop: 24, fontFamily: 'sans-serif' }}>Atendimento individual, perto do Metrô Anhangabaú</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 30, fontFamily: 'sans-serif' }}>
          <div style={{ display: 'flex', padding: '18px 34px', borderRadius: 99, background: '#161412', color: '#F9F8F6' }}>Veja os horários livres</div>
          <div style={{ display: 'flex', color: '#57524A' }}>{`Massagem a partir de R$ ${min}`}</div>
        </div>
      </div>
    ),
    size,
  )
}
