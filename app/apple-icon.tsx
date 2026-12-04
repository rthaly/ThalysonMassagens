import { ImageResponse } from 'next/og'

// Ícone do atalho no iPhone: "R" claro sobre chumbo, igual ao favicon (public/icon.svg).
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#161412', color: '#F6F3EE', fontSize: 124, fontFamily: 'serif', paddingBottom: 8 }}>
        R
      </div>
    ),
    size,
  )
}
