/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      { source: '/sessoes/sensitiva-lingam', destination: '/sessoes/massagem-sensitiva', permanent: true },
      { source: '/sessoes/sensacoes-barba-lingam', destination: '/sessoes/massagem-sensitiva', permanent: true },
      { source: '/sessoes/sessao-sensacoes', destination: '/sessoes/massagem-sensitiva', permanent: true },
      { source: '/sessoes/sessao-completa', destination: '/sessoes/massagem-mix', permanent: true },
      { source: '/sessoes/corpo-a-corpo-lingam', destination: '/sessoes/massagem-mix', permanent: true },
      { source: '/sessoes/apenas-aparo', destination: '/sessoes/aparo-masculino', permanent: true },
    ]
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }, {
      // Áudios das sessões: o navegador guarda por 1 dia e não baixa de novo a cada toque
      source: '/voz/:path*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
    }]
  },
}

export default nextConfig
