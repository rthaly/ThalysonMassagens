import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/gestao'
  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      // '/\\evil.com' também vira host externo no parser de URL — só
      // caminho interno simples vale.
      const safeNext = /^\/(?![/\\])/.test(next) ? next : '/gestao'
      return NextResponse.redirect(new URL(safeNext, origin))
    }
  }
  return NextResponse.redirect(new URL('/gestao/entrar?erro=confirmacao', origin))
}
