import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PUBLIC_SERVICES } from '@/lib/site'

export const runtime = 'nodejs'
export const alt = 'Relaxar hoje com Thalyson: massagem individual na Bela Vista, São Paulo'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// Arte que aparece quando o link é compartilhado (WhatsApp, Instagram, Google). Só nomes públicos.
export default async function Image() {
  const photo = await readFile(join(process.cwd(), 'public', 'thalyson-retrato.webp'))
  const src = `data:image/webp;base64,${photo.toString('base64')}`
  const min = Math.min(...PUBLIC_SERVICES.filter((s) => s.name.startsWith('Massagem')).map((s) => s.price))
  const ink = '#161412'
  const mute = '#57524A'
  const bg = '#F6F3EE'
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: bg, color: ink }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 56px 64px 72px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 26, color: mute, fontFamily: 'sans-serif' }}>
            <div style={{ width: 12, height: 12, borderRadius: 6, background: '#2F6B4F' }} />
            Bela Vista · perto do Metrô Anhangabaú
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 76, lineHeight: 1.02, letterSpacing: -2, fontFamily: 'serif' }}>Tire o peso do corpo.</div>
            <div style={{ fontSize: 76, lineHeight: 1.02, letterSpacing: -2, fontFamily: 'serif' }}>Desligue a cabeça.</div>
            <div style={{ fontSize: 30, color: mute, marginTop: 26, fontFamily: 'sans-serif' }}>Massagem individual com Thalyson, em São Paulo</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontFamily: 'sans-serif' }}>
            <div style={{ display: 'flex', padding: '18px 32px', borderRadius: 99, background: ink, color: bg, fontSize: 28 }}>Ver horários livres</div>
            <div style={{ display: 'flex', fontSize: 28, color: mute }}>{`a partir de R$ ${min}`}</div>
          </div>
        </div>
        <div style={{ width: 430, height: '100%', display: 'flex', padding: 28 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} width={374} height={574} alt="" style={{ width: 374, height: 574, objectFit: 'cover', objectPosition: '50% 38%', borderRadius: 32 }} />
        </div>
      </div>
    ),
    size,
  )
}
