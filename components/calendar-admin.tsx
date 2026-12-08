'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { GestaoPainel, type GestaoAba } from '@/components/gestao-painel'
import { calendarStatus, cancelCalendarEvent, createCalendarEvent, listUpcomingEvents, readCalendarAvailability, startCalendarAuthorization } from '@/app/gestao/actions'

const money = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export function AdminAccess() {
  const [email, setEmail] = useState('relaxecomthalyson@gmail.com')
  const [password, setPassword] = useState('')
  const [isSignUp, setIsSignUp] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  const supabase = createClient()
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    if (email.trim().toLowerCase() !== 'relaxecomthalyson@gmail.com') { setMessage('Este acesso está reservado ao responsável pelo atendimento.'); return }
    setBusy(true)
    let result
    try {
      result = isSignUp
      ? await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback` } })
      : await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    } catch {
      setBusy(false); setMessage('O servidor de login não respondeu. Tente de novo em alguns minutos.'); return
    }
    setBusy(false)
    if (result.error) {
      const err = result.error as { status?: number; code?: string; name?: string }
      if (err.status === 429) setMessage('Muitas tentativas. Aguarde alguns minutos e tente de novo.')
      else if (!err.status || err.status >= 500 || err.name === 'AuthRetryableFetchError') setMessage('O servidor de login não respondeu. Tente de novo em alguns minutos.')
      else if (err.code === 'email_not_confirmed') setMessage('Seu e-mail ainda não foi confirmado. Abra o e-mail de confirmação e toque no link.')
      else if (isSignUp && err.code === 'user_already_exists') setMessage('Esse acesso já existe. Volte e entre com a sua senha, ou use "Esqueci a senha".')
      else setMessage(isSignUp ? 'Não foi possível criar o acesso. Confira os dados e tente novamente.' : 'E-mail ou senha incorretos. Se não lembrar a senha, use "Esqueci a senha".')
      return
    }
    if (isSignUp && !result.data.session) { setMessage('Confira o e-mail e confirme o endereço antes de entrar.'); return }
    router.replace('/gestao')
    router.refresh()
  }
  async function forgot() {
    setMessage(''); setBusy(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail('relaxecomthalyson@gmail.com', { redirectTo: `${window.location.origin}/auth/callback?next=/gestao/nova-senha` })
      setMessage(error ? (error.status === 429 ? 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' : 'Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos.') : 'Enviei um link para relaxecomthalyson@gmail.com. Abra o e-mail e toque no link para criar uma senha nova.')
    } catch { setMessage('O servidor de login não respondeu. Tente de novo em alguns minutos.') }
    finally { setBusy(false) }
  }
  return <form className="admin-auth-card" onSubmit={submit}>
    <p className="admin-eyebrow">ÁREA PRIVADA</p><h1>{isSignUp ? 'Criar acesso do responsável' : 'Entrar na gestão'}</h1><p>Esta área é exclusiva de Thalyson e protegida por autenticação.</p>
    <label htmlFor="admin-email">E-mail</label><input id="admin-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
    <label htmlFor="admin-password">Senha</label><input id="admin-password" type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
    {message && <p className="admin-message" role="status">{message}</p>}
    <button className="admin-primary" disabled={busy}>{busy ? 'Aguarde…' : isSignUp ? 'Criar acesso' : 'Entrar'}</button>
    {!isSignUp && <button type="button" className="admin-secondary" disabled={busy} onClick={forgot}>Esqueci a senha</button>}
    <button type="button" className="admin-secondary" onClick={() => { setIsSignUp(!isSignUp); setMessage('') }}>{isSignUp ? 'Já tenho acesso' : 'Primeiro acesso? Criar conta'}</button>
  </form>
}

function iconeNav(nome: 'painel' | 'atendimentos' | 'lembretes' | 'fila' | 'clientes' | 'links' | 'agenda' | 'criativos') {
  const paths: Record<typeof nome, React.ReactNode> = {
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
function centralizar(e: React.MouseEvent<HTMLElement>) {
  e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
}

export function CalendarAdmin({ email }: { email: string }) {
  const [connected, setConnected] = useState(false)
  const [checked, setChecked] = useState(false)
  const [ownerId, setOwnerId] = useState('')
  const [publicLinked, setPublicLinked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [busyIntervals, setBusyIntervals] = useState<Array<{ start: string; end: string }>>([])
  const [status, setStatus] = useState('')
  const [area, setArea] = useState<'painel' | 'agenda'>('painel')
  const [aba, setAba] = useState<GestaoAba>('resumo')
  const [upcoming, setUpcoming] = useState<Array<{ id: string; summary: string; start: string; end: string }> | null>(null)
  const [form, setForm] = useState({ name: '', phone: '', session: 'Massagem Clássica', date: '', time: '10:00', duration: '60', location: 'Suíte Bela Vista, São Paulo', total: '220', deposit: '40' })
  useEffect(() => { calendarStatus().then((result) => { setConnected(result.connected); setOwnerId(result.ownerId); setPublicLinked(result.publicLinked); setChecked(true) }).catch(() => { setStatus('Não foi possível conferir a autorização agora.'); setChecked(true) }) }, [])
  async function authorize() {
    setBusy(true); setStatus('')
    try { const { url } = await startCalendarAuthorization(); if (window.self !== window.top) window.open(url, '_blank', 'noopener,noreferrer'); else window.location.href = url }
    catch { setStatus('Não foi possível iniciar a conexão. Confira a sessão e tente novamente.') }
    finally { setBusy(false) }
  }
  async function refreshAvailability() {
    setBusy(true); setStatus('')
    try {
      const start = new Date(); const end = new Date(start); end.setDate(end.getDate() + 7)
      const result = await readCalendarAvailability(start.toISOString(), end.toISOString())
      setBusyIntervals(result)
      setStatus(`Agenda consultada. ${result.length} período(s) ocupado(s) nos próximos 7 dias.`)
    } catch { setStatus('Falha ao consultar a agenda. Verifique a autorização do Google e tente novamente.') }
    finally { setBusy(false) }
  }
  async function submitEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setStatus('')
    const start = new Date(`${form.date}T${form.time}:00-03:00`)
    const end = new Date(start.getTime() + Number(form.duration) * 60_000)
    try {
      await createCalendarEvent({ name: form.name, phone: form.phone, session: form.session, start: start.toISOString(), end: end.toISOString(), location: form.location, total: Number(form.total), deposit: Number(form.deposit) })
      setStatus('Evento criado no Google Calendar.')
      await refreshAvailability()
    } catch { setStatus('Não foi possível criar o evento. Confira os dados, a conexão e a disponibilidade.') }
    finally { setBusy(false) }
  }
  async function loadUpcoming() {
    setBusy(true); setStatus('')
    try { setUpcoming(await listUpcomingEvents()) }
    catch { setStatus('Não foi possível ler os próximos atendimentos. Confira a autorização do Google.') }
    finally { setBusy(false) }
  }
  async function cancelEvent(item: { id: string; summary: string; start: string }) {
    const when = new Date(item.start).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
    if (!window.confirm(`Cancelar "${item.summary}" em ${when}?\n\nO evento sai da sua agenda do Google e o horário volta a aparecer livre no site em até 2 minutos. Não dá para desfazer.`)) return
    setBusy(true); setStatus('')
    try {
      await cancelCalendarEvent(item.id)
      setUpcoming((list) => (list ? list.filter((x) => x.id !== item.id) : list))
      setStatus(`Cancelado. O horário de ${when} volta a aparecer livre no site em até 2 minutos. Lembre de avisar o cliente e combinar a devolução do sinal no WhatsApp.`)
    } catch { setStatus('Não foi possível cancelar. Tente de novo ou apague o evento direto no app Google Agenda.') }
    finally { setBusy(false) }
  }
  async function signOut() { await createClient().auth.signOut(); window.location.assign('/gestao/entrar') }
  return <main className="admin-page"><header className="admin-header"><a href="/" className="admin-brand">Relaxar hoje <span>· gestão</span></a><div><span>{email}</span><button className="admin-secondary" onClick={signOut}>Sair</button></div></header>
    <div className="admin-content"><p className="admin-eyebrow">ÁREA PRIVADA</p><h1>Gestão do atendimento</h1>
      {area === 'painel' && <GestaoPainel calendarConnected={connected} aba={aba} />}
      {area === 'agenda' && <><p className="admin-lead">Conecte a agenda Google para conferir horários e cancelar atendimentos. Dados e tokens ficam somente no servidor.</p>
      <section className="admin-panel"><div className="admin-panel-head"><div><h2>Google Calendar</h2><p>{checked ? connected ? 'Conectado à agenda principal.' : 'Conexão ainda não autorizada.' : 'Verificando autorização…'}</p></div><span className={connected ? 'admin-status connected' : 'admin-status'}>{connected ? 'Conectado' : 'Pendente'}</span></div><div className="admin-actions">{!connected && <button className="admin-primary" onClick={authorize} disabled={busy}>Autorizar Google Calendar</button>}{connected && <button className="admin-primary" onClick={refreshAvailability} disabled={busy}>Consultar próximos 7 dias</button>}</div>{busyIntervals.length > 0 && <ul className="busy-list">{busyIntervals.map((interval) => <li key={interval.start}><span>{new Date(interval.start).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}</span><span>até {new Date(interval.end).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}</span></li>)}</ul>}</section>
      {connected && <section className="admin-panel"><div className="admin-panel-head"><div><h2>Horários reais no site</h2><p>{publicLinked ? 'Ligado. O site mostra como ocupados os horários que já estão na sua agenda (só início e fim, nenhum detalhe).' : 'Falta um passo: na Vercel, em Settings → Environment Variables, crie AGENDA_OWNER_USER_ID com o valor abaixo e faça um novo deploy.'}</p></div><span className={publicLinked ? 'admin-status connected' : 'admin-status'}>{publicLinked ? 'Ativo' : 'Pendente'}</span></div>{!publicLinked && ownerId && <p><code style={{ userSelect: 'all', wordBreak: 'break-all' }}>{ownerId}</code></p>}</section>}
      {connected && <section className="admin-panel"><div className="admin-panel-head"><div><h2>Próximos atendimentos</h2><p>Cliente desmarcou? Cancele aqui e o horário volta a aparecer livre no site. Também funciona apagar o evento direto no app Google Agenda.</p></div></div><div className="admin-actions"><button className="admin-primary" onClick={loadUpcoming} disabled={busy}>{upcoming ? 'Atualizar lista' : 'Ver próximos 30 dias'}</button></div>{upcoming && upcoming.length === 0 && <p>Nenhum atendimento marcado nos próximos 30 dias.</p>}{upcoming && upcoming.length > 0 && <ul className="busy-list">{upcoming.map((item) => <li key={item.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><span style={{ minWidth: 0 }}><strong>{new Date(item.start).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</strong> · {item.summary}</span><button className="admin-secondary" style={{ minHeight: 44 }} onClick={() => cancelEvent(item)} disabled={busy}>Cancelar e liberar horário</button></li>)}</ul>}</section>}
      {connected && <section className="admin-panel"><h2>Registrar pedido confirmado</h2><p>Cria um evento privado na agenda principal. Confirme primeiro a disponibilidade da faixa de horário.</p><form className="admin-event-form" onSubmit={submitEvent}><label>Nome<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label><label>WhatsApp<input required maxLength={32} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/></label><label>Sessão<input required maxLength={100} value={form.session} onChange={(e) => setForm({ ...form, session: e.target.value })}/></label><label>Local<input required maxLength={300} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })}/></label><div className="admin-form-row"><label>Data<input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}/></label><label>Horário<input required type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })}/></label><label>Duração (min)<input required type="number" min="20" max="180" step="5" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })}/></label></div><div className="admin-form-row"><label>Total (R$)<input required type="number" min="0" step="0.01" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })}/></label><label>Sinal (R$)<input required type="number" min="0" step="0.01" value={form.deposit} onChange={(e) => setForm({ ...form, deposit: e.target.value })}/></label></div><button className="admin-primary" disabled={busy}>Criar evento no Google</button></form></section>}
      {status && <p className="admin-message" role="status">{status}</p>}</>}
      <p className="admin-note">A autorização permite consultar horários ocupados e criar eventos. Os detalhes da agenda não são enviados ao navegador público.</p>
    </div>
    <nav className="admin-bottomnav" aria-label="Seções da gestão">
      <button type="button" aria-current={area === 'painel' && aba === 'resumo' ? 'page' : undefined} className={area === 'painel' && aba === 'resumo' ? 'on' : ''} onClick={(e) => { centralizar(e); setArea('painel'); setAba('resumo') }}>{iconeNav('painel')}Painel</button>
      <button type="button" aria-current={area === 'painel' && aba === 'atendimentos' ? 'page' : undefined} className={area === 'painel' && aba === 'atendimentos' ? 'on' : ''} onClick={(e) => { centralizar(e); setArea('painel'); setAba('atendimentos') }}>{iconeNav('atendimentos')}Atendimentos</button>
      <button type="button" aria-current={area === 'painel' && aba === 'lembretes' ? 'page' : undefined} className={area === 'painel' && aba === 'lembretes' ? 'on' : ''} onClick={(e) => { centralizar(e); setArea('painel'); setAba('lembretes') }}>{iconeNav('lembretes')}Lembretes</button>
      <button type="button" aria-current={area === 'painel' && aba === 'fila' ? 'page' : undefined} className={area === 'painel' && aba === 'fila' ? 'on' : ''} onClick={(e) => { centralizar(e); setArea('painel'); setAba('fila') }}>{iconeNav('fila')}Fila</button>
      <button type="button" aria-current={area === 'painel' && aba === 'clientes' ? 'page' : undefined} className={area === 'painel' && aba === 'clientes' ? 'on' : ''} onClick={(e) => { centralizar(e); setArea('painel'); setAba('clientes') }}>{iconeNav('clientes')}Clientes</button>
      <button type="button" aria-current={area === 'painel' && aba === 'links' ? 'page' : undefined} className={area === 'painel' && aba === 'links' ? 'on' : ''} onClick={(e) => { centralizar(e); setArea('painel'); setAba('links') }}>{iconeNav('links')}Links</button>
      <button type="button" aria-current={area === 'agenda' ? 'page' : undefined} className={area === 'agenda' ? 'on' : ''} onClick={(e) => { centralizar(e); setArea('agenda') }}>{iconeNav('agenda')}Agenda</button>
      <a href="/gestao/criativos" onClick={centralizar}>{iconeNav('criativos')}Criativos</a>
    </nav></main>
}

// Tela "nova senha": aberta pelo link do e-mail de "Esqueci a senha"
export function NewPassword() {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage('')
    if (password.length < 8) { setMessage('A senha precisa ter pelo menos 8 caracteres.'); return }
    if (password !== again) { setMessage('As duas senhas não são iguais.'); return }
    setBusy(true)
    const { error } = await createClient().auth.updateUser({ password })
    setBusy(false)
    if (error) { setMessage('Não foi possível salvar a senha. Peça um novo link em "Esqueci a senha".'); return }
    router.replace('/gestao'); router.refresh()
  }
  return <form className="admin-auth-card" onSubmit={submit}>
    <p className="admin-eyebrow">ÁREA PRIVADA</p><h1>Criar senha nova</h1><p>Escolha uma senha com pelo menos 8 caracteres.</p>
    <label htmlFor="np1">Senha nova</label><input id="np1" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
    <label htmlFor="np2">Repita a senha</label><input id="np2" type="password" autoComplete="new-password" minLength={8} required value={again} onChange={(e) => setAgain(e.target.value)} />
    {message && <p className="admin-message" role="status">{message}</p>}
    <button className="admin-primary" disabled={busy}>{busy ? 'Aguarde…' : 'Salvar senha e entrar'}</button>
  </form>
}

