'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { cancelCalendarEvent, createCalendarEvent, readCalendarAvailability } from '@/app/gestao/actions'
import { CUPONS_ATIVOS, FORMAS_PAGAMENTO, LOCAL_PADRAO, SESSOES_CATALOGO, SITE_URL_PUBLIC } from '@/lib/pricing'
import { AlertasPainel } from './alertas-painel'
import { FilaPainel } from './fila-painel'
import { LembretesPainel } from './lembretes-painel'
import { PERDA_LABEL, PERDA_OPCOES, obsPerda, preservarTagsInteligentes, stripInteligenteTags, withPerda, type PerdaMotivo } from '../lib/gestao-inteligente'

type Status = 'marcado' | 'realizado' | 'faltou' | 'cancelado'

export type GestaoAba = 'resumo' | 'atendimentos' | 'clientes' | 'links' | 'lembretes' | 'fila'

type Atend = {
  id: string
  data_hora: string
  cliente: string
  whatsapp: string
  sessao: string
  valor: number
  sinal: number
  pagamento: string
  status: Status
  cupom: string
  obs: string
}
