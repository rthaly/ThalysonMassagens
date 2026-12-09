'use client'

import {
  useState, useEffect, useMemo, useRef, useCallback, useContext, createContext, useId, memo, forwardRef, cloneElement, isValidElement,
  type ReactNode, type ReactElement, type CSSProperties,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type LabelHTMLAttributes, type HTMLAttributes,
} from 'react';
import { track } from '@vercel/analytics';
import { sessions, reviews as REVIEWS_PT } from '@/lib/content';
import { PLANOS, PRECO_MENSAL, PRECO_PACOTE, SESSOES_CATALOGO, precoPlano, type PlanoId } from '@/lib/pricing';
import { AssistantChat, type ChatBooking } from '@/components/assistant-chat';
import { LiquidLens } from '@/components/liquid-lens';

// ---------------------------------------------------------------------------
// Cartão via Mercado Pago (Checkout Transparente, Core Methods).
// ---------------------------------------------------------------------------
//
// O cartão é tokenizado no NAVEGADOR com o MercadoPago.js oficial
// (script https://sdk.mercadopago.com/js/v2 + chave PÚBLICA
// NEXT_PUBLIC_MP_PUBLIC_KEY). Número, validade e CVV vivem em iframes
// do MP (Secure Fields) — nunca entram no nosso DOM, no nosso estado
// ou em qualquer fetch nosso. O que vai para /api/checkout é só o token
// (uso único), a bandeira, o emissor, as parcelas, o CPF e o nome do
// titular. Sem a chave pública, a aba Cartão NEM APARECE — só o Pix
// (nunca um botão morto ou aviso de indisponível: o que vai para o ar
// tem o cartão funcionando ou a opção nem existe). Com a chave
// cadastrada no Vercel (NEXT_PUBLIC_MP_PUBLIC_KEY, Production) e o
// redeploy feito, a aba aparece sozinha, sem mudar código.
//
// Sem dependência npm: o script oficial é carregado sob demanda, uma
// única vez, quando o cliente escolhe Cartão no passo 4.

const MP_SDK_URL = 'https://sdk.mercadopago.com/js/v2'
const MP_PUBLIC_KEY = process.env.NEXT_PUBLIC_MP_PUBLIC_KEY?.trim() ?? ''

type MpField = {
  mount: (id: string) => MpField
  unmount: () => void
  update: (opts: { placeholder?: string }) => void
  on: (event: 'binChange', cb: (data: { bin: string }) => void) => void
}

type MpPaymentMethod = {
  id: string
  name: string
  payment_type_id: string
  settings?: { card_number?: unknown; security_code?: unknown }[]
  additional_info_needed?: string[]
  issuer?: { id: number; name: string }
}

type MpPayerCost = {
  installments: number
  installment_amount: number
  total_amount: number
  recommended_message: string
  installment_rate?: number
}

type MpInstance = {
  fields: {
    create: (
      kind: 'cardNumber' | 'expirationDate' | 'securityCode',
      opts: { placeholder?: string; style?: Record<string, string> },
    ) => MpField
    createCardToken: (data: {
      cardholderName: string
      identificationType: string
      identificationNumber: string
    }) => Promise<{ id: string }>
  }
  getPaymentMethods: (opts: { bin: string }) => Promise<{ results: MpPaymentMethod[] }>
  getIssuers: (opts: { paymentMethodId: string; bin?: string }) => Promise<{ id: number; name: string }[]>
  getInstallments: (opts: {
    amount: number
    bin: string
    paymentTypeId?: string
  }) => Promise<{ payment_method_id: string; payment_type_id: string; payer_costs: MpPayerCost[] }[]>
}

declare global {
  interface Window {
    MercadoPago?: new (publicKey: string, opts?: { locale?: string }) => MpInstance
  }
}

let mpScriptPromise: Promise<void> | null = null
function carregarMpJs(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('sem janela'))
  if (window.MercadoPago) return Promise.resolve()
  if (mpScriptPromise) return mpScriptPromise
  mpScriptPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = MP_SDK_URL
    s.async = true
    s.onload = () => (window.MercadoPago ? resolve() : reject(new Error('SDK do Mercado Pago não carregou')))
    s.onerror = () => reject(new Error('falha ao carregar o SDK do Mercado Pago'))
    document.head.appendChild(s)
  })
  return mpScriptPromise
}

// Formata o CPF enquanto digita: 000.000.000-00 (só máscara — o servidor
// valida os dígitos verificadores antes de mandar ao MP).
function formatarCpf(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 11)
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

const SITE_NAME = 'Relaxar hoje com Thalyson';
const LEGAL = {
  RAZAO: 'Thalyson Rodrigo dos Santos',
  CNPJ: '62.922.530/0001-44',
  ENDERECO: 'Avenida 9 de Julho, Bela Vista, São Paulo - SP',
  EMAIL: 'relaxecomthalyson@gmail.com',
  ENCARREGADO: 'Thalyson Rodrigo dos Santos',
  ATUALIZADO: '18/11/2026',
  CANCEL_FREE_HOURS: 12,
};

const C = {
  PHONE: '5517991360413',
  PIX_KEY: 'relaxecomthalyson@gmail.com',
  PIX_LABEL: 'E-mail',
  PAY_LINK: 'https://link.mercadopago.com.br/thalysonm', // link de pagamento do Mercado Pago (a pessoa digita o valor)
  INSTAGRAM: 'https://www.instagram.com/relaxecomthalyson',
  PORTFOLIO: 'https://thalysondesigner.vercel.app/',
  REVIEW_LINK: 'https://g.page/r/Cd1aEwEt0R1QEAE/review',
  AVATAR: '/thalyson-retrato.webp',
  // Um único cupom ativo: R$ 25 de desconto fixo (valor >= 1 = reais), para os preços ficarem redondos
  COUPONS: { RELAX25: 25 } as Record<string, number>,
  PUBLIC_COUPONS: [
    { code: 'RELAX25', pct: 0 },
  ],
  SIGNAL: 40,
  FIRST: 0,
  PIX_DISC: 0, // sem desconto por forma de pagamento: preço único e redondo
  OPEN: 9 * 60,
  LAST_END: 22 * 60,
  STEP: 60,
  LEAD_S: 30,
  LEAD_H: 60,
  DAYS: 14,
};
// Preços dos planos vêm de lib/pricing.ts (fonte única; o servidor cobra os
// mesmos valores). Mensal −10% (não acumula); pacotes P2 −10% / P4 −15% /
// P6 −20%. A compra fecha no checkout do site (Pix ou cartão) — nunca no
// WhatsApp. O mensal é pago mês a mês, sem cobrança automática (não é
// assinatura recorrente).
const MONTHLY_PRICE = PRECO_MENSAL;

type Lang = 'pt' | 'en' | 'es';
type Theme = 'dark' | 'light';
type Phase = 'loading' | 'welcome' | 'site';
type Offer = 'single' | 'monthly' | 'pack2' | 'pack4' | 'pack6';
type DocId = 'privacy' | 'terms' | 'refund' | 'cookies';
type PkgTheme = 'sage' | 'amber' | 'crimson' | 'midnight' | 'slate';
type PkgText = { title: string; subtitle: string; desc: string; flow: string[] };
type Ref<E> = { current: E | null };

const LOCALE: Record<Lang, string> = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };
const LANG_NAME: Record<Lang, string> = { pt: 'Português', en: 'English', es: 'Español' };

const T: Record<Lang, Record<string, string>> = {
  pt: {
    slide1: 'Mãos firmes onde dói.',
    slide2: 'Desligue a cabeça.',
    slide3: 'Solte o corpo inteiro.',
    slide4: 'Uma hora só sua.',
    slide5: 'Calor, calma e cuidado.',
    slidesAlt: 'Homens relaxando durante a massagem',
    bookS: 'Leva um minuto. Você paga no Pix ou no cartão aqui no site e confirma no WhatsApp depois.',
    bookH: 'Agende seu horário',
    ar4D: 'Avulsa: sinal de R$ 40 no Pix ou no cartão para segurar o horário; o resto depois da sessão. Plano: total no Pix ou no cartão aqui no site.',
    ar4T: 'Pagamento',
    ar3D: 'Venha de banho tomado. Incenso e música você escolhe na reserva.',
    ar3T: 'Banho tomado',
    ar2D: 'O prédio tem recepção. Traga um documento com foto.',
    ar2T: 'Recepção',
    ar1D: 'Suíte reservada na Bela Vista, perto do Metrô Anhangabaú. Mando a localização exata quando confirmar. Também vou até o seu endereço.',
    ar1T: 'Onde',
    ssFor_completa: 'Para quem gosta de participar e trocar toque.',
    ssFor_sensitiva: 'Para desligar a cabeça e só sentir.',
    ssFor_classica: 'Para soltar costas, ombros e pernas travados.',
    ssTag_completa: 'Você também interage',
    ssTag_sensitiva: 'Você só recebe',
    ssTag_classica: 'Sem toque íntimo',
    ssAparoBtn: 'Agendar aparo',
    ssAparo: 'Só quer aparar os pelos? Aparo na máquina, R$ 130.',
    ssPick: 'Quero essa',
    ssS: 'Três sessões, do mais leve ao com mais contato. Todas começam pela massagem terapêutica.',
    ssH: 'Escolha pelo que você quer sentir',
    heroRev: 'avaliações',
    heroHours: 'Todo dia, 9h às 22h',
    heroCompare: 'Comparar sessões',
    heroLine: 'Sessões a partir de {a}. Você reserva com sinal de {s} no Pix ou no cartão e paga o resto depois.',
    restH1: 'Na 1ª sessão: {v}',
    sFormat: 'Formato',
    stepOf: 'Passo {a} de {b}',
    noCouponPlan: 'Planos já têm desconto, por isso o cupom não vale aqui.',
    payFirst: 'na 1ª sessão',
    payAfter: 'depois da sessão',
    payLater: 'Nada é cobrado no site. Depois de enviar, você faz o Pix do sinal de {s} para segurar o horário. O restante, {r}, você paga {w}.',
    prePick: 'Horário separado: {d}. Agora escolha a sessão.',
    withCoupon: '{v} com RELAX25',
    couponOn: 'Cupom {c} aplicado',
    couponUse: 'Usar cupom RELAX25 (−R$ 25)',
    perSess: '{v} por sessão',
    loadMsg: 'Preparando seu horário reservado', badge: 'Bela Vista, perto do Metrô Anhangabaú',
    wSub: 'Atendimento individual em São Paulo. Você escolhe a sessão, marca o horário em 1 minuto e confirma direto comigo no WhatsApp.',
    
    enter: 'Ver sessões e horários', needAgeEnter: 'Confirme que tem 18 anos ou mais',
    h1: 'Tire o peso do corpo. Desligue a cabeça.',
    sub: 'Massagem individual comigo, na minha suíte ou no seu endereço. Você vê o que acontece em cada sessão e o preço antes de marcar.',
    cta: 'Ver horários livres', reviews: 'Avaliações no Google', nextFree: 'Próximo horário livre', today: 'hoje', tomorrow: 'amanhã', fromM: 'Sessões a partir de',
    
    
    
    
    
    
    
    s1: 'Escolha a sessão', s2: 'Como você quer fazer', s3: 'Dia, horário e seu nome', s4: 'Revise e confirme',
    gerarPix: 'Gerar Pix do sinal', pagarPix: 'Pagar {v} no Pix', confirmWa: 'Confirmar no WhatsApp',
    pixH: 'Paga o sinal no Pix', pixP: 'Escaneia o QR ou copia o código. Assim que o pagamento cair, a confirmação aparece aqui mesmo — não precisa sair da página.', pixPlanH: 'Paga o plano no Pix', pixPlanP: 'Escaneia o QR ou copia o código. Assim que o pagamento cair, a confirmação aparece aqui mesmo — e a primeira sessão já fica marcada.', pixCheck: 'Já paguei — verificar agora', pixWait: 'Aguardando o pagamento...', pixCopy: 'Copiar código Pix', pixCopied2: 'Código Pix copiado!', pixErr: 'Não consegui gerar o Pix agora. Tenta de novo ou me chama no WhatsApp.', paidPix: 'pago no Pix',
    donePixH: 'Sinal confirmado', donePixP: 'Teu horário fica travado pra você. Confirma no WhatsApp que eu já deixo tudo certo.', donePlanH: 'Plano confirmado', donePlanP: 'Tua primeira sessão do plano já tá marcada. Confirma no WhatsApp que eu já deixo tudo certo.',
    waZap: 'Seu WhatsApp com DDD (opcional)', waZapPh: '(11) 99999-9999', waZapErr: 'Coloca um WhatsApp válido com DDD.',
    plH: 'Planos e pacotes', plS: 'Vem sempre? Sai mais barato. Plano mensal por sessão e pacotes de 2, 4 ou 6 sessões — tudo pago no site via Pix ou cartão.', plMensal: 'Plano mensal', plPerMonth: '/mês', plOnePerMonth: '1 sessão por mês', plNoAcc: 'Não acumula', plWantMonthly: 'Quero o Mensal', plPack: 'Pacote {n}', plValid: 'Vale por {m} meses', plWantPack: 'Quero o Pacote {n}', plNote: 'Mensal não acumula e é pago mês a mês no site, sem cobrança automática. Pacotes valem 2, 4 ou 6 meses a partir do pagamento. Avulsa: Relaxante R$ 180, Sensitiva R$ 250, Mix R$ 390.', plGift: 'Vale-presente', plGiftD: 'A partir de R$ 130, para qualquer sessão. Combinado no WhatsApp.',
    min: 'min', flowH: 'O que acontece', firstBadge: 'RELAX25: R$ 25 off', firstShort: 'com cupom', pixHint: 'no Pix',
    oSingle: 'Só esta sessão', oSingleD: 'Paga uma vez, sem compromisso. Aceita o cupom RELAX25.',
    oMonthly: 'Plano mensal', oMonthlyD: '1 sessão por mês, 10% off. Você marca a 1ª agora e paga mês a mês no site.',
    save: 'Economia de', was: 'De', listen: 'Ouvir descrição', pause: 'Pausar', resume: 'Continuar', stopA: 'Parar',
    noTts: 'Seu navegador não tem suporte para áudio.',
    skip: 'Ir para o conteúdo', legalNav: 'Documentos legais',
    packNote: 'O plano é pago no Pix ou no cartão aqui no site e não soma com cupom. Você marca a 1ª sessão agora; as próximas sessões do pacote você agenda depois, pelo site.',
    payMethod: 'Como você quer pagar?', payPix: 'Pix', payCard: 'Cartão',
    cardNumber: 'Número do cartão', cardExpiry: 'Validade', cardCvv: 'CVV',
    cardName: 'Nome no cartão', cardNamePh: 'Como está no cartão', cardCpf: 'CPF do titular', cardCpfPh: '000.000.000-00',
    cardCredit: 'Crédito', cardDebit: 'Débito',
    cardInstallments: 'Parcelas', cardDebitNote: 'No débito, o pagamento é à vista.',
    cardInstNote: 'Parcelas e juros são os do Mercado Pago para este cartão — o valor que aparece aqui é o exato.',
    cardSecure: 'Os dados do cartão vão direto ao Mercado Pago e não passam pelo site.',
    cardLoadErr: 'Não consegui carregar o pagamento com cartão. Tenta de novo ou paga no Pix.',
    cardBrandErr: 'Não reconheci este cartão. Confere o número ou tenta outro cartão.',
    cardTokenErr: 'Não consegui validar o cartão. Confere os dados ou tenta outro cartão.',
    cardErr: 'Não consegui cobrar no cartão agora. Tenta de novo ou paga no Pix.',
    cardRejected: 'O cartão foi recusado. Confere os dados, tenta outro cartão — ou paga no Pix.',
    cardCpfErr: 'Coloca o CPF do titular (11 dígitos).',
    cardNameErr: 'Coloca o nome que está no cartão.',
    cardInstErr: 'Escolhe as parcelas para pagar no cartão.',
    cardPayBtn: 'Pagar {v} no cartão', cardPayBtnInst: 'Pagar {n}x de {v} no cartão',
    cardH: 'Paga no cartão', cardPlanH: 'Paga o plano no cartão',
    cardCheck: 'Verificar pagamento', paidCard: 'pago no cartão',
    cardAuthH: 'Confirma no app do banco',
    cardAuthP: 'O banco pediu uma confirmação. Conclui a verificação no quadro abaixo — assim que confirmar, esta tela atualiza sozinha.',
    signalCard: 'Sinal da reserva (cartão agora)',
    recSlotH: 'Horário recomendado livre agora', recSlotBtn: 'Usar este horário',
    name: 'Como você quer ser chamado?', namePh: 'Seu nome ou apelido', nameErr: 'Digite pelo menos 3 letras.',
    place: 'Onde vai ser?', studio: 'Na minha suíte (Bela Vista)', home: 'No seu endereço (SP)',
    homeInfo: 'Vou até o seu endereço levando os cremes. Esteja de banho tomado na hora combinada. O deslocamento é calculado depois e confirmado no WhatsApp antes de fechar.',
    studioInfo: 'Suíte simples e reservada na Bela Vista, perto do Metrô Anhangabaú. Venha de banho tomado. O prédio tem recepção: traga um documento com foto. Mando a localização exata quando confirmar.',
    cep: 'CEP', street: 'Rua ou Avenida', number: 'Nº', comp: 'Apto / Bloco', bairro: 'Bairro', addrErr: 'Preencha rua, número e bairro.', cepFail: 'CEP não encontrado. Preencha manualmente.',
    date: 'Dia', time: 'Horário de início', session: 'Duração:', peak: 'Trânsito', noSlots: 'Agenda cheia neste dia. Escolha outra data acima.',
    demo: 'Horários sujeitos a confirmação rápida no WhatsApp.', dateErr: 'Escolha um dia.', timeErr: 'Escolha um horário.', from: 'Das', to: 'às', unavailable: 'ocupado',
    cont: 'Ver resumo', fill: 'Preencha os campos destacados acima', change: 'Alterar dados', sPack: 'Sessão', sWhen: 'Quando', sLoc: 'Local', sLocStudio: 'Suíte Bela Vista (próximo ao Metrô Anhangabaú)',
    lPack: 'Sessão escolhida', lMonthly: 'Plano mensal (1x por mês)', lSubtotal: 'Subtotal sem descontos', lPlanDisc: 'Desconto do plano', lCoupon: 'Cupom aplicado',
    saved: 'Total economizado', total: 'Total', signal: 'Sinal da reserva (Pix agora)', rest: 'Restante após a sessão',
    prefsH: 'Clima da sessão (opcional)', prefIncenseS: 'Incenso aceso', prefMusicS: 'Música ambiente', seeReviews: 'Ver avaliações', aboutN: 'Thalyson, na Bela Vista (SP)',
    prefIncense: 'Gosto de incenso aceso',
    prefMusic: 'Quero música ambiente tocando',
    extras: 'Adicionar +30 min ou um pedido', couponQ: 'Tem um cupom?', couponPh: 'Digite o código', apply: 'Aplicar', couponOk: 'Cupom aplicado!', couponBad: 'Cupom inválido.', couponRemove: 'Remover',
    reqQ: 'Tem algum pedido específico? (+ R$ 140)', learn: 'Saiba mais',
    reqConsent: 'Autorizo enviar este pedido apenas para avaliação no WhatsApp. Não fica salvo no site.',
    reqPh: 'Escreva o que gostaria de incluir', reqNote: 'Avalio antes de confirmar; se não der para fazer, não cobro nada a mais.',
    pay: 'Como prefere pagar?', sinalH: 'Agora: sinal de {v}', restP: 'No Pix, no cartão por aproximação no meu celular ou em dinheiro, como preferir.', wizStep: 'Passo {a} de {b}', wizBack: 'Voltar', wizNext: 'Continuar', wizPkg: 'Continuar com esta sessão', sinalP: 'Segura o horário só para você e já sai do total.', restH: 'Depois da sessão: {v}', pix: 'Pix', card: 'Cartão até 12x', cash: 'Dinheiro', cardNote: 'Cartão por aproximação direto no meu celular, é só encostar.',
    healthStudio: 'Declaro que estou com a saúde em dia (sem febre, sintomas gripais ou irritações na pele) e que irei já de banho tomado.',
    healthHome: 'Declaro que estou com a saúde em dia (sem febre, sintomas gripais ou irritações na pele) e que já estarei de banho tomado quando você chegar.',
    optIn: 'Pode me avisar no WhatsApp quando abrir horário livre ou promoção.',
    ageA: 'Confirmo ter 18 anos ou mais e concordo com a', privacy: 'Política de Privacidade', terms: 'Termos', and: 'e', refund: 'Regras de Cancelamento',
    sigA: 'Para travar esse horário só para você, faça o Pix do sinal de', sigB: 'Esse valor já é abatido e você paga o restante de', sigC: 'só depois da sessão.', copyPix: 'Copiar chave Pix (e-mail)', pixCopied: 'Chave Pix copiada!', payLink: 'Pagar {v} no Mercado Pago', payHint: 'Na página do Mercado Pago, digite {v} e conclua. Depois me mande o comprovante no WhatsApp.',
    send: 'Mandar pedido no WhatsApp', needPay: 'Escolha como vai pagar o restante', needHealth: 'Confirme saúde em dia e banho tomado', needAge: 'Confirme que tem 18 anos ou mais',
    doneH: 'Resumo pronto', doneP: 'Agora é só enviar a mensagem que abriu no seu WhatsApp junto com o comprovante do sinal de R$ 40 para eu travar seu horário.',
    doneSig: 'Chave Pix (e-mail):', resend: 'Abrir WhatsApp novamente', addCal: 'Salvar na agenda', restart: 'Fazer outro agendamento',
    chatQ: 'Ficou com alguma dúvida antes de marcar?', chatBtn: 'Falar no WhatsApp', chatMsg: 'Oi Thalyson! Vi seu site e queria tirar uma dúvida sobre a massagem.',
    revH: 'Quem já passou por aqui', revS: 'Comentários enviados via WhatsApp de quem já relaxou comigo.', revMore: 'Ver mais avaliações ({n})', revLess: 'Mostrar menos', revBtn: 'Avaliar no Google',
    aboutH: 'Quem vai te atender', aboutR: 'Atendimento direto comigo, sem intermediários',
    about1: 'Tenho 30 anos, sou do interior de SP e cheguei em São Paulo há menos de 1 ano. Ainda estou me instalando e conhecendo a cidade, então meu atendimento é bem direto e sem luxo de clínica: uma suíte residencial simples e reservada na Bela Vista para você desligar da correria.',
    about2: 'Suíte simples e reservada, com maca de madeira e horário só seu.', seeProfile: 'Ver detalhes do espaço',
    faqH: 'Dúvidas diretas', faqS: 'Toque em uma pergunta ou escreva a sua. O assistente responde na hora, com os avisos do dia.', faqOwn: 'Escrever minha dúvida',
    
    q2: 'E se eu precisar remarcar?',
    q3: 'Meus dados ficam salvos?',
    
    q5: 'Nunca fui em massagem assim, fico meio travado. Tudo bem?',
    footPrivacy: 'Privacidade', footTerms: 'Termos', footRefund: 'Cancelamento', footCookies: 'Cookies', adults: 'Atendimento exclusivo para maiores de 18 anos.',
    builtBy: 'Site desenvolvido por',
    close: 'Fechar', theme: 'Mudar cor da tela', lang: 'Idioma', srLight: 'Mudar para tema claro', srDark: 'Mudar para tema escuro', legalNote: '',
    profile: 'Sobre o atendimento', openProfile: 'Ver perfil de Thalyson', gd: 'Boa madrugada', gm: 'Bom dia', ga: 'Boa tarde', gn: 'Boa noite',
    pBul1: 'Conversa rápida antes de começar para alinhar pressão, música e incenso',
    pBul2: 'O prédio tem recepção: traga um documento com foto para se identificar',
    pBul3: 'Suíte residencial reservada na Bela Vista ou no seu endereço em SP (esteja já de banho tomado)',
    pHours: 'Horários', pHoursV: 'Todos os dias, das {a} às {b}', pPay: 'Pagamento', pPayV: 'Pix, cartão por aproximação no celular ou dinheiro',
    pWhere: 'Local', pWhereV: 'Bela Vista (perto do Metrô Anhangabaú) ou no seu endereço', pCancel: 'Cancelamento', pCancelV: 'Grátis avisando até 12h antes',
    pForget: 'Apagar meus dados deste aparelho', forgot: 'Pronto, dados apagados.',
    recommended: 'Mais escolhida', smartSub: 'Que bom te ver de volta. Escolha o dia e o horário.', lastSlots: 'Últimos horários livres hoje', upTo: 'pode ir até', howH: 'Antes de vir', howS: 'O que você precisa saber, sem surpresa.', how1T: 'Escolha a sessão', how1D: 'Veja duração, valor e os horários livres.', how2T: 'Mande o pedido', how2D: 'O resumo vai pronto para o meu WhatsApp.', how3T: 'Confirme com o sinal', how3D: 'O sinal de R$ 40 segura o horário e sai do total. O restante você paga depois da sessão.', howNote: 'Venha de banho tomado. Incenso e música ficam por sua escolha, na hora do pedido.', endH: 'Vamos marcar?', endP: 'Leva um minuto. O pedido vai pronto para o meu WhatsApp.', q6: 'Atende no meu endereço?', sessS: 'Toque para escolher. O passo a passo de cada uma está na seção de sessões, logo acima.', 
    quizH: 'Não sabe qual escolher?', quizS: '2 toques e eu te indico a sessão certa para hoje.', quizStart: 'Descobrir minha sessão',
    quizQ1: 'O que você mais precisa hoje?', quizA1a: 'Soltar costas e ombros travados', quizA1b: 'Desligar a cabeça e relaxar o corpo todo', quizA1c: 'Algo mais intenso e com mais contato', quizA1d: 'Só aparar os pelos',
    quizQ2: 'Já fez uma sessão assim antes?', quizA2a: 'É minha primeira vez', quizA2b: 'Já fiz outras vezes',
    quizQ3: 'Pensa em vir com frequência?', quizA3a: 'Só hoje, por enquanto', quizA3b: 'Quero fazer disso uma rotina',
    quizRes: 'Minha indicação para você', quizGo: 'Reservar esta sessão', quizRedo: 'Refazer', quizStep: 'Pergunta {a} de {b}',
    
    
    
    
    
    quizPlan: 'No plano mensal você paga {v} por mês.', quizFirst: 'Use o cupom RELAX25 e pague R$ 25 a menos.',
    draftH: 'Continuar sua reserva?', draftP: '{s} • {d}', draftBtn: 'Continuar', draftNo: 'Começar do zero',
    nudgeH: 'Ficou alguma dúvida?', nudgeP: 'Me chama no WhatsApp que eu respondo rápido. Sua sessão já vai escrita na mensagem.', nudgeBtn: 'Tirar dúvida no WhatsApp', nudgeClose: 'Agora não',
    nudgeMsg: 'Oi Thalyson! Estava vendo a sessão {s} no site e fiquei com uma dúvida:',
    liveCal: 'Horários conferidos agora na minha agenda.',
  },
  en: {
    slide1: 'Firm hands where it hurts.',
    slide2: 'Switch your head off.',
    slide3: 'Let your whole body go.',
    slide4: 'An hour just for you.',
    slide5: 'Warmth, calm and care.',
    slidesAlt: 'Men relaxing during a massage',
    bookS: 'Takes a minute. You pay by Pix or card on the site and confirm on WhatsApp after.',
    bookH: 'Book your time',
    ar4D: 'Single: R$ 40 Pix or card deposit to hold your time; the rest after the session. Plan: full total by Pix or card on the site.',
    ar4T: 'Payment',
    ar3D: 'Arrive freshly showered. You choose incense and music when booking.',
    ar3T: 'Showered',
    ar2D: 'The building has a front desk. Bring a photo ID.',
    ar2T: 'Front desk',
    ar1D: 'A private suite in Bela Vista, near Anhangabaú Metro. I send the exact location once confirmed. I also go to your place.',
    ar1T: 'Where',
    ssFor_completa: 'For those who like to take part and share touch.',
    ssFor_sensitiva: 'To switch off and just feel.',
    ssFor_classica: 'To loosen a tight back, shoulders and legs.',
    ssTag_completa: 'You interact too',
    ssTag_sensitiva: 'You just receive',
    ssTag_classica: 'No intimate touch',
    ssAparoBtn: 'Book a trim',
    ssAparo: 'Just a hair trim? Machine trim, R$ 130.',
    ssPick: 'I want this one',
    ssS: 'Three sessions, from the lightest to the most contact. All start with therapeutic massage.',
    ssH: 'Pick by what you want to feel',
    heroRev: 'reviews',
    heroHours: 'Daily, 9am to 10pm',
    heroCompare: 'Compare sessions',
    heroLine: 'Sessions from {a}. Hold your time with a {s} Pix or card deposit and pay the rest after.',
    restH1: 'At the 1st session: {v}',
    sFormat: 'Format',
    stepOf: 'Step {a} of {b}',
    noCouponPlan: 'Plans are already discounted, so the coupon does not apply.',
    payFirst: 'at the 1st session',
    payAfter: 'after the session',
    payLater: 'Nothing is charged on the site. After sending, pay the {s} deposit by Pix to hold the time. The rest, {r}, is paid {w}.',
    prePick: 'Time held: {d}. Now pick your session.',
    withCoupon: '{v} with RELAX25',
    couponOn: 'Coupon {c} applied',
    couponUse: 'Use coupon RELAX25 (−R$ 25)',
    perSess: '{v} per session',
    loadMsg: 'Preparing your private slot', badge: 'Bela Vista, near Anhangabaú Metro',
    wSub: 'One-on-one men’s massage in São Paulo. Pick your session, book in 1 minute and confirm directly with me on WhatsApp.',
    
    enter: 'See sessions and times', needAgeEnter: 'Confirm you are 18 or older',
    h1: 'Drop the tension. Clear your head.',
    sub: 'One-on-one massage with me, at my suite or at your place. You see what happens in each session and the price before booking.',
    cta: 'See open times', reviews: 'Google Reviews', nextFree: 'Next open slot', today: 'today', tomorrow: 'tomorrow', fromM: 'Sessions from',
    
    
    
    
    
    
    
    s1: 'Choose your session', s2: 'How you want it', s3: 'Day, time and your name', s4: 'Review and confirm',
    min: 'min', flowH: 'What happens', firstBadge: 'RELAX25: R$ 25 off', firstShort: 'with coupon', pixHint: 'on Pix',
    oSingle: 'Just this session', oSingleD: 'Pay once, no commitment. The RELAX25 coupon works.',
    oMonthly: 'Monthly plan', oMonthlyD: '1 session a month, 10% off. Book the 1st now and pay month by month on the site.',
    save: 'You save', was: 'Was', listen: 'Listen to description', pause: 'Pause', resume: 'Resume', stopA: 'Stop',
    voiceLow: 'Adapted voice mode for this device', noTts: 'Your browser does not support audio narration.',
    skip: 'Skip to content', legalNav: 'Legal documents',
    packNote: 'The plan is paid by Pix or card on the site and does not stack with coupons. Book the 1st session now; the remaining pack sessions you schedule later, on the site.',
    payMethod: 'How do you want to pay?', payPix: 'Pix', payCard: 'Card',
    cardNumber: 'Card number', cardExpiry: 'Expiry', cardCvv: 'CVV',
    cardName: 'Name on card', cardNamePh: 'As on the card', cardCpf: 'Cardholder CPF', cardCpfPh: '000.000.000-00',
    cardCredit: 'Credit', cardDebit: 'Debit',
    cardInstallments: 'Installments', cardDebitNote: 'Debit is charged in full.',
    cardInstNote: 'Installments and interest are the ones from Mercado Pago for this card — the amount shown here is the exact one.',
    cardSecure: 'Card data goes straight to Mercado Pago and never touches this site.',
    cardLoadErr: 'Could not load card payment. Try again or pay by Pix.',
    cardBrandErr: 'Could not recognize this card. Check the number or try another card.',
    cardTokenErr: 'Could not validate the card. Check the data or try another card.',
    cardErr: 'Could not charge the card now. Try again or pay by Pix.',
    cardRejected: 'The card was declined. Check the data, try another card — or pay by Pix.',
    cardCpfErr: 'Enter the cardholder CPF (11 digits).',
    cardNameErr: 'Enter the name as on the card.',
    cardInstErr: 'Choose the installments to pay by card.',
    cardPayBtn: 'Pay {v} by card', cardPayBtnInst: 'Pay {n}x of {v} by card',
    cardH: 'Pay by card', cardPlanH: 'Pay the plan by card',
    cardCheck: 'Check payment', paidCard: 'paid by card',
    cardAuthH: 'Confirm in your bank app',
    cardAuthP: 'The bank asked for confirmation. Complete the verification in the frame below — this screen updates on its own once confirmed.',
    signalCard: 'Booking deposit (card now)',
    recSlotH: 'Next open recommended slot', recSlotBtn: 'Use this time',
    name: 'What should I call you?', namePh: 'Your first name or nickname', nameErr: 'Enter at least 3 letters.',
    place: 'Where will it be?', studio: 'At my suite (Bela Vista)', home: 'At your address (SP)',
    homeInfo: 'I come to your address bringing the creams. Be freshly showered by the scheduled time. The travel cost is calculated later and confirmed on WhatsApp before closing.',
    studioInfo: 'A simple, private suite in Bela Vista, near Anhangabaú Metro. Arrive freshly showered. The building has a front desk: bring a photo ID. I send the exact location once confirmed.',
    cep: 'ZIP code', street: 'Street or Avenue', number: 'No.', comp: 'Apt / Unit', bairro: 'Neighborhood', addrErr: 'Fill in street, number and neighborhood.', cepFail: 'ZIP code not found. Fill in manually.',
    date: 'Day', time: 'Start time', session: 'Duration:', peak: 'Traffic', noSlots: 'Fully booked on this day. Pick another date above.',
    demo: 'Times subject to quick confirmation on WhatsApp.', dateErr: 'Choose a day.', timeErr: 'Choose a time.', from: 'From', to: 'to', unavailable: 'booked',
    cont: 'See summary', fill: 'Fill in the highlighted fields above', change: 'Edit details', sPack: 'Session', sWhen: 'Date & time', sLoc: 'Location', sLocStudio: 'Bela Vista Suite (near Anhangabaú Metro)',
    lPack: 'Chosen session', lMonthly: 'Monthly plan (1x a month)', lSubtotal: 'Subtotal before discounts', lPlanDisc: 'Plan discount', lCoupon: 'Coupon applied',
    saved: 'Total saved', total: 'Final total', signal: 'Booking deposit (Pix now)', rest: 'Balance after session',
    prefsH: 'Session atmosphere (optional)', prefIncenseS: 'Incense on', prefMusicS: 'Background music', seeReviews: 'See reviews', aboutN: 'Thalyson, in Bela Vista (SP)',
    prefIncense: 'I like incense burning',
    prefMusic: 'I want background music playing',
    extras: 'Add +30 min or a request', couponQ: 'Have a coupon?', couponPh: 'Type the code', apply: 'Apply', couponOk: 'Coupon applied!', couponBad: 'Invalid coupon.', couponRemove: 'Remove',
    reqQ: 'Any specific request? (+ R$ 140)', learn: 'Learn more',
    reqConsent: 'I consent to sending this request for evaluation on WhatsApp only. Not saved on the site.',
    reqPh: 'Write what you would like to include', reqNote: 'Evaluated before confirming; if not feasible, nothing extra is charged.',
    pay: 'How would you like to pay?', sinalH: 'Now: {v} deposit', restP: 'By Pix, card by tap on my phone, or cash, whatever you prefer.', wizStep: 'Step {a} of {b}', wizBack: 'Back', wizNext: 'Continue', wizPkg: 'Continue with this session', sinalP: 'It holds the time just for you and comes off the total.', restH: 'After the session: {v}', pix: 'Pix', card: 'Card up to 12x', cash: 'Cash', cardNote: 'Card by tap, right on my phone.',
    healthStudio: 'I declare I am in good health (no fever, flu symptoms or skin irritations) and will arrive freshly showered.',
    healthHome: 'I declare I am in good health (no fever, flu symptoms or skin irritations) and will already be freshly showered when you arrive.',
    optIn: 'Notify me on WhatsApp when open slots or promos come up.',
    ageA: 'I confirm I am 18 or older and agree to the', privacy: 'Privacy Policy', terms: 'Terms', and: 'and', refund: 'Cancellation Rules',
    sigA: 'To lock this time exclusively for you, send the Pix deposit of', sigB: 'This amount is deducted and you pay the remaining', sigC: 'only after the session.', copyPix: 'Copy Pix key (email)', pixCopied: 'Pix key copied!', payLink: 'Pay {v} on Mercado Pago', payHint: 'On the Mercado Pago page, enter {v} and finish. Then send me the receipt on WhatsApp.',
    send: 'Send request on WhatsApp', needPay: 'Choose how you will pay the rest', needHealth: 'Confirm good health & freshly showered', needAge: 'Confirm you are 18 or older',
    doneH: 'Summary ready', doneP: 'Just send the message that opened in WhatsApp along with your R$ 40 deposit receipt so I can lock your slot.',
    doneSig: 'Pix Key (email):', resend: 'Open WhatsApp again', addCal: 'Save to calendar', restart: 'Make another booking',
    chatQ: 'Have a question before booking?', chatBtn: 'Chat on WhatsApp', chatMsg: 'Hi Thalyson! I saw your site and have a quick question about the massage.',
    revH: 'Client feedback', revS: 'Notes sent on WhatsApp by people who came for a session.', revMore: 'See more reviews ({n})', revLess: 'Show less', revBtn: 'Review on Google',
    aboutH: 'Who will see you', aboutR: 'Direct service with me, no middlemen',
    about1: 'I’m 30, from upstate SP, and moved to São Paulo less than a year ago. I’m still settling in and getting to know the city, so my service is straightforward without fake clinic luxury—a simple, private suite in Bela Vista for you to unplug.',
    about2: 'A simple, private suite with a wooden table and a time slot just for you.', seeProfile: 'See space details',
    faqH: 'Straight answers', faqS: 'Tap a question or write your own. The assistant answers right away, with today\'s notices.', faqOwn: 'Write my question',
    
    q2: 'What if I need to reschedule?',
    q3: 'Is my data saved?',
    
    q5: 'First time doing a massage like this and feeling shy. Is that okay?',
    footPrivacy: 'Privacy', footTerms: 'Terms', footRefund: 'Cancellation', footCookies: 'Cookies', adults: 'Service strictly for adults 18 and older.',
    builtBy: 'Website built by',
    close: 'Close', theme: 'Switch screen theme', lang: 'Language', srLight: 'Switch to light theme', srDark: 'Switch to dark theme', legalNote: 'Legal documents are provided in Portuguese, which is the binding version.',
    profile: 'About the session', openProfile: 'Open Thalyson’s profile', gd: 'Good night', gm: 'Good morning', ga: 'Good afternoon', gn: 'Good evening',
    pBul1: 'Quick chat before starting to align pressure, music and incense',
    pBul2: 'The building has a front desk: bring a photo ID',
    pBul3: 'Private residential suite in Bela Vista or at your SP address (please be freshly showered)',
    pHours: 'Hours', pHoursV: 'Every day, from {a} to {b}', pPay: 'Payment', pPayV: 'Pix, card by tap on my phone, or cash',
    pWhere: 'Location', pWhereV: 'Bela Vista (near Anhangabaú Metro) or at your address', pCancel: 'Cancellation', pCancelV: 'Free up to 12h in advance',
    pForget: 'Clear my data from this device', forgot: 'Done, data cleared.',
    recommended: 'Most booked', smartSub: 'Good to see you back. Pick your day and time.', lastSlots: 'Last open slots today', upTo: 'may run until', howH: 'Before you come', howS: 'What you need to know, no surprises.', how1T: 'Pick a session', how1D: 'See length, price and free times.', how2T: 'Send the request', how2D: 'The summary arrives ready on my WhatsApp.', how3T: 'Confirm with the deposit', how3D: 'The R$ 40 deposit holds the time and comes off the total. You pay the rest after the session.', howNote: 'Arrive freshly showered. Incense and music are your choice when you book.', endH: 'Ready to book?', endP: 'It takes a minute. The request arrives ready on my WhatsApp.', q6: 'Do you come to my address?', sessS: 'Tap to choose. Each session is explained step by step in the sessions section above.', 
    quizH: 'Not sure which one?', quizS: '2 taps and I\'ll suggest the right session for today.', quizStart: 'Find my session',
    quizQ1: 'What do you need most today?', quizA1a: 'Loosen a stiff back and shoulders', quizA1b: 'Switch off and relax the whole body', quizA1c: 'Something more intense, with more contact', quizA1d: 'Just a trim',
    quizQ2: 'Have you done a session like this before?', quizA2a: 'It’s my first time', quizA2b: 'I’ve done it before',
    quizQ3: 'Planning to come regularly?', quizA3a: 'Just today, for now', quizA3b: 'I want to make it a routine',
    quizRes: 'My pick for you', quizGo: 'Book this session', quizRedo: 'Start over', quizStep: 'Question {a} of {b}',
    
    
    
    
    
    quizPlan: 'On the monthly plan you pay {v} a month.', quizFirst: 'Use the RELAX25 coupon and pay R$ 25 less.',
    draftH: 'Continue your booking?', draftP: '{s} • {d}', draftBtn: 'Continue', draftNo: 'Start fresh',
    nudgeH: 'Any questions?', nudgeP: 'Message me on WhatsApp and I’ll reply fast. Your session is already in the message.', nudgeBtn: 'Ask on WhatsApp', nudgeClose: 'Not now',
    nudgeMsg: 'Hi Thalyson! I was looking at the {s} session on your site and have a question:',
    liveCal: 'Times checked live on my calendar.',
  },
  es: {
    slide1: 'Manos firmes donde duele.',
    slide2: 'Apaga la cabeza.',
    slide3: 'Suelta todo el cuerpo.',
    slide4: 'Una hora solo tuya.',
    slide5: 'Calor, calma y cuidado.',
    slidesAlt: 'Hombres relajándose durante el masaje',
    bookS: 'Toma un minuto. Pagas por Pix o con tarjeta en el sitio y confirmas por WhatsApp después.',
    bookH: 'Reserva tu horario',
    ar4D: 'Individual: seña de R$ 40 por Pix o con tarjeta para reservar la hora; el resto después de la sesión. Plan: total por Pix o con tarjeta en el sitio.',
    ar4T: 'Pago',
    ar3D: 'Ven recién duchado. Incienso y música los eliges al reservar.',
    ar3T: 'Duchado',
    ar2D: 'El edificio tiene recepción. Trae un documento con foto.',
    ar2T: 'Recepción',
    ar1D: 'Suite reservada en Bela Vista, cerca del Metro Anhangabaú. Envío la ubicación exacta al confirmar. También voy a tu dirección.',
    ar1T: 'Dónde',
    ssFor_completa: 'Para quien disfruta participar e intercambiar caricias.',
    ssFor_sensitiva: 'Para apagar la cabeza y solo sentir.',
    ssFor_classica: 'Para soltar espalda, hombros y piernas tensos.',
    ssTag_completa: 'Tú también interactúas',
    ssTag_sensitiva: 'Tú solo recibes',
    ssTag_classica: 'Sin toque íntimo',
    ssAparoBtn: 'Reservar recorte',
    ssAparo: '¿Solo recortar el vello? Recorte con máquina, R$ 130.',
    ssPick: 'Quiero esta',
    ssS: 'Tres sesiones, de la más suave a la de más contacto. Todas empiezan con masaje terapéutico.',
    ssH: 'Elige por lo que quieres sentir',
    heroRev: 'reseñas',
    heroHours: 'Todos los días, 9h a 22h',
    heroCompare: 'Comparar sesiones',
    heroLine: 'Sesiones desde {a}. Reservas con una seña de {s} por Pix o con tarjeta y pagas el resto después.',
    restH1: 'En la 1ª sesión: {v}',
    sFormat: 'Formato',
    stepOf: 'Paso {a} de {b}',
    noCouponPlan: 'Los planes ya tienen descuento, por eso el cupón no aplica.',
    payFirst: 'en la 1ª sesión',
    payAfter: 'después de la sesión',
    payLater: 'No se cobra nada en el sitio. Después de enviar, haces el Pix de la seña de {s} para reservar la hora. El resto, {r}, lo pagas {w}.',
    prePick: 'Hora reservada: {d}. Ahora elige la sesión.',
    withCoupon: '{v} con RELAX25',
    couponOn: 'Cupón {c} aplicado',
    couponUse: 'Usar cupón RELAX25 (−R$ 25)',
    perSess: '{v} por sesión',
    loadMsg: 'Preparando tu horario reservado', badge: 'Bela Vista, cerca del Metro Anhangabaú',
    wSub: 'Atención individual en São Paulo. Eliges la sesión, agendas en 1 minuto y confirmas directo conmigo por WhatsApp.',
    
    enter: 'Ver sesiones y horarios', needAgeEnter: 'Confirma que tienes 18 años o más',
    h1: 'Suelta el peso del cuerpo. Apaga la cabeza.',
    sub: 'Masaje individual conmigo, en mi suite o en tu dirección. Ves qué pasa en cada sesión y el precio antes de reservar.',
    cta: 'Ver horarios libres', reviews: 'Ver reseñas en Google', nextFree: 'Próximo horario libre', today: 'hoy', tomorrow: 'mañana', fromM: 'Sesiones desde',
    
    
    
    
    
    
    
    s1: 'Elige la sesión', s2: 'Cómo lo quieres', s3: 'Día, hora y tu nombre', s4: 'Revisa y confirma',
    min: 'min', flowH: 'Qué pasa', firstBadge: 'RELAX25: R$ 25 off', firstShort: 'con cupón', pixHint: 'en Pix',
    oSingle: 'Solo esta sesión', oSingleD: 'Pagas una vez, sin compromiso. Acepta el cupón RELAX25.',
    oMonthly: 'Plan mensual', oMonthlyD: '1 sesión por mes, 10% dto. Reservas la 1ª ahora y pagas mes a mes en el sitio.',
    save: 'Ahorro de', was: 'Antes', listen: 'Oír descripción', pause: 'Pausar', resume: 'Continuar', stopA: 'Detener',
    voiceLow: 'Audio adaptado para este dispositivo', noTts: 'Tu navegador no soporta narración en audio.',
    skip: 'Ir al contenido', legalNav: 'Documentos legales',
    packNote: 'El plan se paga por Pix o con tarjeta en el sitio y no se suma al cupón. Reservas la 1ª sesión ahora; las demás sesiones del paquete las agendas después, en el sitio.',
    payMethod: '¿Cómo quieres pagar?', payPix: 'Pix', payCard: 'Tarjeta',
    cardNumber: 'Número de tarjeta', cardExpiry: 'Vencimiento', cardCvv: 'CVV',
    cardName: 'Nombre en la tarjeta', cardNamePh: 'Como figura en la tarjeta', cardCpf: 'CPF del titular', cardCpfPh: '000.000.000-00',
    cardCredit: 'Crédito', cardDebit: 'Débito',
    cardInstallments: 'Cuotas', cardDebitNote: 'En débito, el pago es en una sola cuota.',
    cardInstNote: 'Las cuotas y los intereses son los de Mercado Pago para esta tarjeta: lo que ves aquí es el monto exacto.',
    cardSecure: 'Los datos de la tarjeta van directo a Mercado Pago y no pasan por el sitio.',
    cardLoadErr: 'No pude cargar el pago con tarjeta. Intenta de nuevo o paga por Pix.',
    cardBrandErr: 'No reconocí esta tarjeta. Revisa el número o prueba otra tarjeta.',
    cardTokenErr: 'No pude validar la tarjeta. Revisa los datos o prueba otra tarjeta.',
    cardErr: 'No pude cobrar con la tarjeta ahora. Intenta de nuevo o paga por Pix.',
    cardRejected: 'La tarjeta fue rechazada. Revisa los datos, prueba otra tarjeta, o paga por Pix.',
    cardCpfErr: 'Ingresa el CPF del titular (11 dígitos).',
    cardNameErr: 'Ingresa el nombre como figura en la tarjeta.',
    cardInstErr: 'Elige las cuotas para pagar con tarjeta.',
    cardPayBtn: 'Pagar {v} con tarjeta', cardPayBtnInst: 'Pagar {n}x de {v} con tarjeta',
    cardH: 'Paga con tarjeta', cardPlanH: 'Paga el plan con tarjeta',
    cardCheck: 'Verificar pago', paidCard: 'pagado con tarjeta',
    cardAuthH: 'Confirma en la app del banco',
    cardAuthP: 'El banco pidió una confirmación. Completa la verificación en el cuadro de abajo: esta pantalla se actualiza sola cuando confirmes.',
    signalCard: 'Señal de reserva (tarjeta ahora)',
    recSlotH: 'Horario recomendado libre ahora', recSlotBtn: 'Usar este horario',
    name: '¿Cómo quieres que te llame?', namePh: 'Tu nombre o apodo', nameErr: 'Escribe al menos 3 letras.',
    place: '¿Dónde será?', studio: 'En mi suite (Bela Vista)', home: 'En tu dirección (SP)',
    homeInfo: 'Voy hasta tu dirección llevando las cremas. Ten la ducha hecha a la hora acordada. El traslado se calcula después y se confirma por WhatsApp antes de cerrar.',
    studioInfo: 'Suite simple y reservada en Bela Vista, cerca del Metro Anhangabaú. Ven recién duchado. El edificio tiene recepción: trae un documento con foto. Envío la ubicación exacta al confirmar.',
    cep: 'CEP', street: 'Calle o Avenida', number: 'Nº', comp: 'Depto / Bloque', bairro: 'Barrio', addrErr: 'Completa calle, número y barrio.', cepFail: 'CEP no encontrado. Completa manualmente.',
    date: 'Día', time: 'Hora de inicio', session: 'Duración:', peak: 'Tráfico', noSlots: 'Agenda llena este día. Elige otra fecha arriba.',
    demo: 'Horarios sujetos a confirmación rápida en WhatsApp.', dateErr: 'Elige un día.', timeErr: 'Elige un horario.', from: 'De', to: 'a', unavailable: 'ocupado',
    cont: 'Ver resumen', fill: 'Completa los campos marcados arriba', change: 'Cambiar datos', sPack: 'Sesión', sWhen: 'Fecha y horario', sLoc: 'Lugar', sLocStudio: 'Suite Bela Vista (cerca del Metro Anhangabaú)',
    lPack: 'Sesión elegida', lMonthly: 'Plan mensual (1x al mes)', lSubtotal: 'Subtotal sin descuentos', lPlanDisc: 'Descuento del plan', lCoupon: 'Cupón aplicado',
    saved: 'Total ahorrado', total: 'Total', signal: 'Señal de reserva (Pix ahora)', rest: 'Restante después de la sesión',
    prefsH: 'Ambiente de la sesión (opcional)', prefIncenseS: 'Incienso encendido', prefMusicS: 'Música ambiente', seeReviews: 'Ver reseñas', aboutN: 'Thalyson, en Bela Vista (SP)',
    prefIncense: 'Me gusta con incienso encendido',
    prefMusic: 'Quiero música ambiental sonando',
    extras: 'Añadir +30 min o un pedido', couponQ: '¿Tienes un cupón?', couponPh: 'Escribe el código', apply: 'Aplicar', couponOk: '¡Cupón aplicado!', couponBad: 'Cupón inválido.', couponRemove: 'Quitar',
    reqQ: '¿Algún pedido específico? (+ R$ 140)', learn: 'Más info',
    reqConsent: 'Autorizo enviar este pedido solo para evaluación en WhatsApp. No queda guardado en el sitio.',
    reqPh: 'Escribe qué te gustaría incluir', reqNote: 'Evalúo antes de confirmar; si no es posible hacerlo, no cobro nada extra.',
    pay: '¿Cómo prefieres pagar?', sinalH: 'Ahora: seña de {v}', restP: 'Por Pix, tarjeta por aproximación en mi celular o efectivo, como prefieras.', wizStep: 'Paso {a} de {b}', wizBack: 'Volver', wizNext: 'Continuar', wizPkg: 'Continuar con esta sesión', sinalP: 'Asegura el horario solo para ti y se descuenta del total.', restH: 'Después de la sesión: {v}', pix: 'Pix', card: 'Tarjeta hasta 12x', cash: 'Efectivo', cardNote: 'Tarjeta por aproximación directo en mi celular.',
    healthStudio: 'Declaro que estoy bien de salud (sin fiebre, síntomas gripales ni irritaciones en la piel) y que iré ya duchado.',
    healthHome: 'Declaro que estoy bien de salud (sin fiebre, síntomas gripales ni irritaciones en la piel) y que ya estaré duchado cuando llegues.',
    optIn: 'Avísame por WhatsApp cuando se libere un horario o promoción.',
    ageA: 'Confirmo tener 18 años o más y acepto la', privacy: 'Política de Privacidad', terms: 'Términos', and: 'y', refund: 'Reglas de Cancelación',
    sigA: 'Para bloquear este horario solo para ti, haz el Pix de señal de', sigB: 'Ese valor ya se descuenta y pagas el resto de', sigC: 'solo después de la sesión.', copyPix: 'Copiar clave Pix (e-mail)', pixCopied: '¡Clave Pix copiada!', payLink: 'Pagar {v} en Mercado Pago', payHint: 'En la página de Mercado Pago, escribe {v} y finaliza. Luego mándame el comprobante por WhatsApp.',
    send: 'Mandar pedido por WhatsApp', needPay: 'Elige cómo pagarás el resto', needHealth: 'Confirma salud al día y estar duchado', needAge: 'Confirma que tienes 18 años o más',
    doneH: 'Resumen listo', doneP: 'Ahora solo envía el mensaje que se abrió en tu WhatsApp junto con el comprobante de los R$ 40 para bloquear tu horario.',
    doneSig: 'Clave Pix (e-mail):', resend: 'Abrir WhatsApp nuevamente', addCal: 'Guardar en agenda', restart: 'Hacer otra reserva',
    chatQ: '¿Te quedó alguna duda antes de reservar?', chatBtn: 'Hablar por WhatsApp', chatMsg: '¡Hola Thalyson! Vi tu sitio y quería hacerte una consulta sobre el masaje.',
    revH: 'Quienes ya pasaron por aquí', revS: 'Comentarios enviados por WhatsApp de quienes ya vinieron a una sesión.', revMore: 'Ver más reseñas ({n})', revLess: 'Mostrar menos', revBtn: 'Reseñar en Google',
    aboutH: 'Quién te atiende', aboutR: 'Atención directa conmigo, sin intermediarios',
    about1: 'Tengo 30 años, soy del interior de SP y llegué a São Paulo hace menos de 1 año. Todavía me estoy instalando y conociendo la ciudad, así que mi atención es directa y sin lujo falso de clínica: una suite residencial simple y reservada en Bela Vista para desconectar.',
    about2: 'Suite simple y reservada, con camilla de madera y horario solo para ti.', seeProfile: 'Ver detalles del espacio',
    faqH: 'Dudas directas', faqS: 'Toca una pregunta o escribe la tuya. El asistente responde al instante, con los avisos del día.', faqOwn: 'Escribir mi duda',
    
    q2: '¿Y si necesito reprogramar?',
    q3: '¿Mis datos quedan guardados?',
    
    q5: 'Nunca fui a un masaje así y me da algo de vergüenza. ¿Está bien?',
    footPrivacy: 'Privacidad', footTerms: 'Términos', footRefund: 'Cancelación', footCookies: 'Cookies', adults: 'Servicio exclusivo para mayores de 18 años.',
    builtBy: 'Sitio desarrollado por',
    close: 'Cerrar', theme: 'Cambiar color de pantalla', lang: 'Idioma', srLight: 'Cambiar a tema claro', srDark: 'Cambiar a tema oscuro', legalNote: 'Los documentos legales están en portugués, que es la versión vinculante.',
    profile: 'Sobre la atención', openProfile: 'Ver perfil de Thalyson', gd: 'Buenas noches', gm: 'Buenos días', ga: 'Buenas tardes', gn: 'Buenas noches',
    pBul1: 'Charla rápida antes de empezar para alinear presión, música e incienso',
    pBul2: 'El edificio tiene recepción: trae un documento con foto',
    pBul3: 'Suite residencial reservada en Bela Vista o en tu dirección en SP (estate ya duchado)',
    pHours: 'Horarios', pHoursV: 'Todos los días, de {a} a {b}', pPay: 'Pago', pPayV: 'Pix, tarjeta por aproximación en el celular o efectivo',
    pWhere: 'Lugar', pWhereV: 'Bela Vista (cerca del Metro Anhangabaú) o en tu dirección', pCancel: 'Cancelación', pCancelV: 'Gratis avisando hasta 12h antes',
    pForget: 'Borrar mis datos de este dispositivo', forgot: 'Listo, datos borrados.',
    recommended: 'Más elegida', smartSub: 'Qué bueno verte de nuevo. Elige el día y el horario.', lastSlots: 'Últimos horarios libres hoy', upTo: 'puede llegar hasta', howH: 'Antes de venir', howS: 'Lo que necesitas saber, sin sorpresas.', how1T: 'Elige la sesión', how1D: 'Mira duración, precio y horarios libres.', how2T: 'Envía el pedido', how2D: 'El resumen llega listo a mi WhatsApp.', how3T: 'Confirma con la señal', how3D: 'La seña de R$ 40 asegura el horario y se descuenta del total. El resto lo pagas después de la sesión.', howNote: 'Ven ya duchado. El incienso y la música los eliges al pedir.', endH: '¿Reservamos?', endP: 'Toma un minuto. El pedido llega listo a mi WhatsApp.', q6: '¿Atiendes en mi dirección?', sessS: 'Toca para elegir. El paso a paso de cada una está en la sección de sesiones, más arriba.', 
    quizH: '¿No sabes cuál elegir?', quizS: '2 toques y te indico la sesión adecuada para hoy.', quizStart: 'Descubrir mi sesión',
    quizQ1: '¿Qué necesitas más hoy?', quizA1a: 'Soltar espalda y hombros trabados', quizA1b: 'Apagar la cabeza y relajar todo el cuerpo', quizA1c: 'Algo más intenso y con más contacto', quizA1d: 'Solo recortar el vello',
    quizQ2: '¿Ya hiciste una sesión así?', quizA2a: 'Es mi primera vez', quizA2b: 'Ya lo hice antes',
    quizQ3: '¿Piensas venir con frecuencia?', quizA3a: 'Solo hoy, por ahora', quizA3b: 'Quiero hacerlo rutina',
    quizRes: 'Mi recomendación para ti', quizGo: 'Reservar esta sesión', quizRedo: 'Rehacer', quizStep: 'Pregunta {a} de {b}',
    
    
    
    
    
    quizPlan: 'Con el plan mensual pagas {v} al mes.', quizFirst: 'Usa el cupón RELAX25 y paga R$ 25 menos.',
    draftH: '¿Continuar tu reserva?', draftP: '{s} • {d}', draftBtn: 'Continuar', draftNo: 'Empezar de cero',
    nudgeH: '¿Te quedó alguna duda?', nudgeP: 'Escríbeme por WhatsApp y respondo rápido. Tu sesión ya va en el mensaje.', nudgeBtn: 'Preguntar por WhatsApp', nudgeClose: 'Ahora no',
    nudgeMsg: '¡Hola Thalyson! Estaba viendo la sesión {s} en tu sitio y tengo una duda:',
    liveCal: 'Horarios verificados ahora en mi agenda.',
  },
};

// O português vem de lib/content.ts (fonte única). Inglês e espanhol ficam aqui.
const PT = (id: string): PkgText => { const x = sessions.find((i) => i.pkgId === id)!; return { title: x.name, subtitle: x.summary, desc: x.note, flow: x.steps }; };
const PACKAGES: { id: string; price: number; min: number; max: number; combo: number; theme: PkgTheme; L: Record<Lang, PkgText> }[] = [
  { id: 'classica', price: 180, min: 40, max: 60, combo: 90, theme: 'sage', L: {
    pt: PT('classica'),
    en: {
      title: 'Classic Massage',
      subtitle: 'Therapeutic full-body massage. No intimate touch.',
      desc: 'You stay comfortable, always covered except the area being massaged.',
      flow: ['You tell me where you feel tight', 'Whole body with firm pressure: feet, legs, glutes, back, neck, arms and hands', 'Massage gun on the toughest knots'],
    },
    es: {
      title: 'Masaje Clásico',
      subtitle: 'Masaje terapéutico de todo el cuerpo. Sin toques íntimos.',
      desc: 'Te quedas cómodo, siempre cubierto salvo la zona que se está masajeando.',
      flow: ['Me dices dónde estás más tenso', 'Todo el cuerpo con presión firme: pies, piernas, glúteos, espalda, cuello, brazos y manos', 'Pistola masajeadora en los nudos más duros'],
    },
  } },
  { id: 'sensitiva', price: 250, min: 60, max: 80, combo: 85, theme: 'amber', L: {
    pt: PT('sensitiva'),
    en: {
      title: 'Sensitive',
      subtitle: 'Therapeutic massage with light touch all over the body, to switch off your mind. You just receive.',
      desc: 'You lie down and receive, nothing else to do.',
      flow: ['Therapeutic massage on the whole body', 'Feather-light touch and my beard across your body', 'Deep relaxation to close the session, always at your pace and within your limits'],
    },
    es: {
      title: 'Sensitiva',
      subtitle: 'Masaje terapéutico con toques suaves por todo el cuerpo, para apagar la cabeza. Tú solo recibes.',
      desc: 'Te acuestas y recibes, sin hacer nada.',
      flow: ['Masaje terapéutico en todo el cuerpo', 'Toques suaves como plumas y mi barba por tu cuerpo', 'Relajación profunda para cerrar la sesión, siempre a tu ritmo y dentro de tus límites'],
    },
  } },
  { id: 'completa', price: 390, min: 60, max: 80, combo: 60, theme: 'midnight', L: {
    pt: PT('completa'),
    en: {
      title: 'Mix Massage',
      subtitle: 'Everything in the Sensitive plus more contact and shared sensations, in a sensory experience.',
      desc: 'We agree on the pace and limits before we start.',
      flow: ['Therapeutic massage on the whole body to release pain and anxiety', 'Light touch all over that gives goosebumps, and my beard on a few spots', 'More contact and shared sensations, at the pace agreed beforehand', 'Interaction: if you want, you take part in the exchange too', 'Deep relaxation to close the session, always at your pace and within your limits'],
    },
    es: {
      title: 'Masaje Mix',
      subtitle: 'Todo lo de la Sensitiva y además más contacto y sensaciones compartidas, en una experiencia sensorial.',
      desc: 'El ritmo y los límites los acordamos antes.',
      flow: ['Masaje terapéutico en todo el cuerpo para soltar dolores y ansiedad', 'Toques suaves por todo el cuerpo que erizan la piel, y mi barba en algunos puntos', 'Más contacto y sensaciones compartidas, con el ritmo acordado antes', 'Interacción: si quieres, también participas en el intercambio', 'Relajación profunda para cerrar la sesión, siempre a tu ritmo y dentro de tus límites'],
    },
  } },
  { id: 'aparo_solo', price: 130, min: 40, max: 60, combo: 0, theme: 'slate', L: {
    pt: PT('aparo_solo'),
    en: {
      title: 'Body Trimming Only',
      subtitle: 'Trim with a clipper in up to 3 areas, no blade.',
      desc: '',
      flow: ['You pick the areas and the guard length', 'Clipper with sanitized guards', 'Clean finish'],
    },
    es: {
      title: 'Solo Recorte de Vello',
      subtitle: 'Recorte a máquina en hasta 3 zonas, sin cuchilla.',
      desc: '',
      flow: ['Eliges las zonas y la altura del peine', 'Máquina con peines higienizados', 'Acabado limpio'],
    },
  } },
];

type ReviewItem = { initials: string; name: string; tag: string; when: string; stars: number; text: string };


// Avaliações da home e de /avaliacoes: as mesmas de lib/content.ts (texto moderado).
const REV_EN: Record<string, [string, string]> = {
  'M. B.': ['I had a massage with you and really enjoyed it. We will book again soon!', '1 week ago'],
  'Gui': ['I relaxed way too much. It was great and I liked meeting you. Got home very relaxed.', '2 weeks ago'],
  'Matheus': ['The massage is wonderful.', '2 months ago'],
  'Éder': ['Loved the massage.', '2 months ago'],
  'Marcos P.': ['I liked it a lot. An interesting exchange.', '2 months ago'],
  'Rafael M.': ['It had been a while since I switched off like that. He started on the tension in my back and I left feeling light.', '3 days ago'],
  'Lucas T.': ['I only booked the classic because my lower back was locked up from training. Firm hands, just right.', '1 week ago'],
  'Bruno S.': ['Direct contact, no fuss, and really good hands. Calm, welcoming service.', '2 weeks ago'],
  'Diego G.': ['I asked him to put out the incense and he did it right away. The beard on my neck and back gave me goosebumps.', '2 weeks ago'],
  'Felipe A.': ['I was a bit tense since it was my first time, but Thalyson makes everything feel natural. Private and unhurried.', '3 weeks ago'],
  'Matheus C.': ['I sit at a desk all day and my neck was stiff. His hands are firm, just right.', '1 month ago'],
};
const REV_ES: Record<string, [string, string]> = {
  'M. B.': ['Me hice el masaje contigo y me gustó mucho. ¡Reservamos pronto!', 'hace 1 semana'],
  'Gui': ['Me relajé hasta demás. Fue genial y me gustó conocerte. Llegué a casa muy relajado.', 'hace 2 semanas'],
  'Matheus': ['El masaje es maravilloso.', 'hace 2 meses'],
  'Éder': ['Me encantó el masaje.', 'hace 2 meses'],
  'Marcos P.': ['Me gustó mucho. Un intercambio interesante.', 'hace 2 meses'],
  'Rafael M.': ['Hacía tiempo que no me desconectaba así. Empezó quitando la tensión de la espalda y salí liviano.', 'hace 3 días'],
  'Lucas T.': ['Tomé solo la clásica porque tenía la zona lumbar trabada por el entrenamiento. Mano firme, en su justa medida.', 'hace 1 semana'],
  'Bruno S.': ['Contacto directo, sin vueltas, y muy buenas manos. Atención tranquila y acogedora.', 'hace 2 semanas'],
  'Diego G.': ['Le pedí que apagara el incienso y lo quitó al momento. La barba por el cuello y la espalda me erizó entero.', 'hace 2 semanas'],
  'Felipe A.': ['Fui algo tenso por ser la primera vez, pero Thalyson hace que todo sea natural. Reservado y sin prisa.', 'hace 3 semanas'],
  'Matheus C.': ['Trabajo sentado todo el día y tenía el cuello rígido. Su mano es firme en su justa medida.', 'hace 1 mes'],
};
const pkgTitle = (sessionName: string, l: Lang) => {
  const id = sessions.find((x) => x.name === sessionName)?.pkgId;
  if (sessionName === 'Sessão') return l === 'en' ? 'Session' : l === 'es' ? 'Sesión' : 'Sessão';
  return (PACKAGES.find((p) => p.id === id)?.L[l].title) || sessionName;
};
const HOME_REVIEWS: Record<Lang, ReviewItem[]> = {
  pt: REVIEWS_PT.map((r) => ({ initials: r.initials, name: r.name, tag: r.session, when: r.when, stars: r.stars, text: r.text })),
  en: REVIEWS_PT.map((r) => ({ initials: r.initials, name: r.name, tag: pkgTitle(r.session, 'en'), when: REV_EN[r.name]?.[1] || r.when, stars: r.stars, text: REV_EN[r.name]?.[0] || r.text })),
  es: REVIEWS_PT.map((r) => ({ initials: r.initials, name: r.name, tag: pkgTitle(r.session, 'es'), when: REV_ES[r.name]?.[1] || r.when, stars: r.stars, text: REV_ES[r.name]?.[0] || r.text })),
};

export const REVIEWS: Record<Lang, ReviewItem[]> = HOME_REVIEWS;

const dr = (p: { min: number; max: number }, l?: Lang) => (p.max > p.min ? `${p.min} ${l === 'en' ? 'to' : 'a'} ${p.max}` : `${p.min}`);
const MASSAGES = PACKAGES.filter((p) => p.combo > 0);
// Planos RASSAMA por sessão (decisão do dono, 2026-12-09): mensal −10% (não acumula),
// pacotes P2 −10% / P4 −15% / P6 −20%, válidos 2/4/6 meses. Pagos no site via Pix.
const PLANOS_MENSAIS = (['classica', 'sensitiva', 'completa'] as const).map((id) => ({
  id, mensal: PRECO_MENSAL[id], avulsa: SESSOES_CATALOGO.find((x) => x.slug === id)?.valor ?? 0,
}));
const PACOTES: { n: number; desc: number; meses: number; precos: Record<string, number> }[] = (['pack2', 'pack4', 'pack6'] as const).map((pid) => ({
  n: PLANOS[pid].sessoes, desc: PLANOS[pid].desconto / 100, meses: PLANOS[pid].meses, precos: PRECO_PACOTE[pid],
}));
const PAY_PT: Record<string, string> = { pix: 'PIX', card: 'CARTÃO', cash: 'DINHEIRO' };
const THEME_RGB: Record<PkgTheme, { dark: string; light: string }> = {
  sage: { dark: '94, 184, 140', light: '30, 83, 63' },
  amber: { dark: '235, 157, 75', light: '143, 90, 26' },
  crimson: { dark: '224, 102, 92', light: '140, 59, 50' },
  midnight: { dark: '171, 142, 204', light: '61, 43, 76' },
  slate: { dark: '148, 163, 184', light: '75, 85, 99' },
};

const P = ({ children }: { children: ReactNode }) => <p className="mb-3">{children}</p>;
const H = ({ children }: { children: ReactNode }) => <h3 className="font-semibold mt-5 mb-2 c-ink">{children}</h3>;
const DOCS: Record<DocId, { title: string; body: ReactNode }> = {
  privacy: { title: 'Política de Privacidade', body: (<>
    <P>Última atualização: {LEGAL.ATUALIZADO}. Esta política segue a Lei Geral de Proteção de Dados (Lei 13.709/2018, LGPD).</P>
    <H>1. Controlador</H><P>{LEGAL.RAZAO}, CNPJ {LEGAL.CNPJ}, {LEGAL.ENDERECO}. Contato: {LEGAL.EMAIL}. Encarregado (DPO): {LEGAL.ENCARREGADO}, {LEGAL.EMAIL}.</P>
    <H>2. Dados que coletamos e por quê</H><P>Nome (como quer ser chamado), WhatsApp com DDD, data, horário e pacote: para preparar e executar o agendamento (art. 7º, V, execução de contrato). Endereço (rua, número, complemento, bairro e CEP): somente se escolher atendimento no seu endereço, para o deslocamento. Não pedimos CPF, e-mail nem data de nascimento no formulário.</P>
    <H>3. Dado sensível (vida sexual)</H><P>Um pedido específico enviado pelo WhatsApp pode revelar dado sobre vida sexual, considerado sensível (art. 5º, II). Só tratamos para avaliar o pedido, e ele não é salvo neste site nem registrado em banco de dados. Você pode pedir a exclusão da conversa a qualquer momento.</P>
    <H>4. Com quem os dados são compartilhados</H><P>WhatsApp (Meta Platforms), para onde sua solicitação é enviada por você. O assistente de dúvidas do site funciona com regras do próprio site e consulta só os horários livres da agenda (nunca nomes de clientes). O que você digita nele não é enviado a nenhuma empresa de IA e não fica salvo. Mesmo assim, não escreva telefone, endereço nem dados de saúde no chat. ViaCEP, que recebe o CEP digitado para preencher o endereço. Google Fonts, que entrega as fontes do site. Não vendemos dados.</P>
    <H>5. Armazenamento no seu aparelho</H><P>Veja a seção Cookies e armazenamento local.</P>
    <H>6. Retenção</H><P>Conversas de WhatsApp e registros de agendamento são mantidos pelo tempo necessário para a sessão, para o acerto financeiro e para cumprir obrigações legais, e depois eliminados. Dados fiscais seguem os prazos da lei.</P>
    <H>7. Seus direitos (art. 18)</H><P>Confirmação do tratamento, acesso, correção, anonimização ou eliminação, portabilidade, informação sobre compartilhamento, revogação do consentimento e oposição. Peça pelo e-mail do encarregado; respondemos em prazo razoável. Você também pode reclamar à ANPD (gov.br/anpd).</P>
    <H>8. Menores</H><P>O serviço é exclusivo para maiores de 18 anos. Não coletamos dados de menores intencionalmente.</P>
    <H>9. Segurança</H><P>Usamos conexão HTTPS e limitamos os dados ao necessário. Nenhum sistema é totalmente invulnerável; em caso de incidente relevante, comunicaremos você e a ANPD conforme a lei.</P></>) },
  terms: { title: 'Termos de Serviço', body: (<>
    <P>Última atualização: {LEGAL.ATUALIZADO}. Ao usar este site você declara que leu e concorda com estes termos.</P>
    <H>1. Prestador</H><P>{LEGAL.RAZAO}, CNPJ {LEGAL.CNPJ}, {LEGAL.ENDERECO}, {LEGAL.EMAIL}.</P>
    <H>2. Serviço</H><P>Massagem e serviços de estética masculina, exclusivos para maiores de 18 anos, conforme o pacote escolhido. As descrições são informativas; massagem não substitui tratamento médico e não promete resultado de saúde.</P>
    <H>3. Solicitação e confirmação</H><P>O horário só está garantido após o pagamento aprovado no site (sinal de R$ 40 na avulsa, ou o total do plano). A disponibilidade mostrada é a agenda real. Depois do pagamento aprovado, a confirmação final é no WhatsApp, com todos os detalhes da reserva.</P>
    <H>4. Preços e planos</H><P>Os valores são exibidos em reais. O sinal confirma a reserva e é abatido do total; o restante é pago após a sessão. O plano mensal (1 sessão por mês, 10% de desconto) e os pacotes de 2, 4 ou 6 sessões (10%, 15% e 20% de desconto, validade de 2, 4 e 6 meses) não acumulam com cupom; são pagos no site via Pix ou cartão, com o total de uma vez. O mensal é pago mês a mês, sem cobrança automática. As sessões seguintes do pacote são agendadas pelo site conforme disponibilidade. O deslocamento para atendimento no seu endereço é calculado depois e confirmado no WhatsApp antes de fechar. Parcelamento no cartão pode ter taxas, informadas antes do pagamento.</P>
    <H>5. Conduta e higiene</H><P>Exige-se respeito mútuo e higiene pessoal (estar já de banho tomado no horário combinado, tanto na suíte quanto em domicílio). O terapeuta pode encerrar a sessão, sem devolução do valor dos serviços já prestados, em caso de desrespeito, assédio, sintomas infecciosos/gripais evidentes, uso de drogas, embriaguez ou risco à segurança. Informe previamente condições de saúde e alergias.</P>
    <H>6. Lei aplicável</H><P>Lei brasileira, incluindo o Código de Defesa do Consumidor. Foro do domicílio do consumidor.</P></>) },
  refund: { title: 'Política de Cancelamento e Reembolso', body: (<>
    <P>Última atualização: {LEGAL.ATUALIZADO}. Estas regras valem sem prejuízo dos direitos do consumidor previstos em lei.</P>
    <H>1. Cancelamento pelo cliente</H><P>Com pelo menos {LEGAL.CANCEL_FREE_HOURS} horas de antecedência: devolução integral do sinal pelo mesmo meio de pagamento ou remarcação sem custo. No plano, vale o mesmo prazo para a sessão agendada, sobre o valor total pago. Com menos antecedência ou falta sem aviso: o sinal pode ser retido para cobrir o horário reservado, ou convertido em crédito, a critério do prestador.</P>
    <H>2. Arrependimento (art. 49 do CDC)</H><P>Se a contratação for feita à distância, você pode se arrepender em até 7 dias da contratação e receber de volta o valor pago, desde que a sessão ainda não tenha sido realizada. Para sessões agendadas dentro desse prazo, o direito vale até o momento da sessão.</P>
    <H>3. Cancelamento pelo prestador</H><P>Se não puder atender, o valor pago é devolvido integralmente ou a sessão é remarcada, conforme sua escolha.</P>
    <H>4. Como pedir</H><P>Responda a conversa do WhatsApp ou escreva para {LEGAL.EMAIL}. O reembolso é feito pelo mesmo meio de pagamento em até 7 dias úteis.</P>
    <H>5. Pedido específico</H><P>Se o pedido for considerado inviável, a taxa correspondente não é cobrada.</P></>) },
  cookies: { title: 'Cookies e armazenamento local', body: (<>
    <P>Este site não usa cookies de publicidade nem rastreadores de marketing (como Google Analytics ou Meta Pixel). Usamos o Vercel Web Analytics, que conta visitas e etapas da reserva de forma anônima e agregada, sem cookies e sem identificar você.</P>
    <H>Estritamente necessário</H><P>Guardamos no navegador (localStorage) apenas suas preferências de tema e idioma, a confirmação de maioridade, a lembrança de que você já agendou antes e, por até 3 dias, a sessão, o dia e o horário que você estava escolhendo, para poder continuar depois. Não identificam você. Nome e endereço não são guardados. Você pode apagar tudo em “Apagar meus dados deste aparelho”, no perfil.</P>
    <P>Se no futuro ativarmos qualquer ferramenta de análise ou marketing, ela só carregará depois do seu consentimento.</P></>) },
};

const cn = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(' ');
const money = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const vibrate = (p: number | number[] = 20) => { try { navigator.vibrate?.(p); } catch { /* */ } };
const store = {
  get: (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* */ } },
};
const clean = (t: string) => t.replace(/[*_~`\r\n]+/g, ' ').trim();
const maskCEP = (v: string) => v.replace(/\D/g, '').replace(/^(\d{5})(\d)/, '$1-$2').slice(0, 9);
const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const sameDay = (a: Date | null, b: Date) => !!a && dateKey(a) === dateKey(b);
const copyText = async (t: string) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
const waLink = (text: string) => `https://api.whatsapp.com/send?phone=${C.PHONE}&text=${encodeURIComponent(text)}`;
const spNow = () => {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const g = (k: string) => Number(parts.find((p) => p.type === k)?.value ?? 0);
    return new Date(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
  } catch { return new Date(); }
};

type Slot = { t: string; ok: boolean };
type Busy = Array<[number, number]>;
const TRAVEL_BUFFER = 30;
function buildSlots(date: Date, dur: number, isHome: boolean, now: Date, busy: Busy = []): Slot[] {
  const lead = isHome ? C.LEAD_H : C.LEAD_S;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = sameDay(date, now);
  const spMidnight = new Date(`${dateKey(date)}T00:00:00-03:00`).getTime();
  const buf = isHome ? TRAVEL_BUFFER : 0;
  const out: Slot[] = [];
  for (let m = C.OPEN; m + dur <= C.LAST_END; m += C.STEP) {
    const a = spMidnight + (m - buf) * 60000;
    const b = spMidnight + (m + dur + buf) * 60000;
    const clash = busy.some(([s, e]) => s < b && e > a);
    out.push({ t: fromMin(m), ok: !(today && m < nowMin + lead) && !clash });
  }
  return out;
}

const SLUG_TO_PKG: Record<string, string> = {
  'massagem-classica': 'classica', 'massagem-sensitiva': 'sensitiva', 'sessao-sensacoes': 'sensitiva', 'sessao-completa': 'completa', 'massagem-mix': 'completa', 'mix': 'completa', 'aparo-masculino': 'aparo_solo', 'apenas-aparo': 'aparo_solo',
  classica: 'classica', sensitiva: 'sensitiva', fusion: 'sensitiva', completa: 'completa', aparo: 'aparo_solo', aparo_solo: 'aparo_solo',
};
type Draft = { packageId: string; offer: Offer; date: string; time: string; locType: 'studio' | 'home'; at: number };
const DRAFT_KEY = 'thaly_draft';
const DRAFT_TTL = 3 * 24 * 60 * 60 * 1000;
const safeTrack = (name: string, props?: Record<string, string | number | boolean>) => { try { track(name, props); } catch { /* */ } };

type NarrState = 'idle' | 'playing' | 'paused';
// Prioridade: voz masculina em pt-BR (Daniel, Antonio, Felipe, Ricardo...). A voz "Google português do Brasil" é feminina.
const MALE_RE = /(daniel|ant[oô]nio|ricardo|felipe|jorge|diego|thiago|raul|carlos|david|donato|paulo|rafael|luciano|marcos|nelson|miguel|alvaro|enrique|pablo|\bmale\b|masculin|homem|hombre)/i;
const FEMALE_RE = /(maria|francisca|luciana|fernanda|joana|camila|vit[oó]ria|paulina|m[oó]nica|helena|laura|samantha|zira|susan|elvira|paloma|dalia|jenny|aria|sonia|natasha|hazel|libby|emma|victoria|female|feminin|mulher|mujer|woman|google portugu[eê]s|google espa|google us english|google uk english)/i;
type VoiceKind = 'male' | 'neutral' | 'female' | 'none';

function pickVoice(voices: SpeechSynthesisVoice[], lang: Lang): { voice: SpeechSynthesisVoice | null; kind: VoiceKind } {
  const loc = LOCALE[lang].toLowerCase();
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  const exact = voices.filter((v) => norm(v) === loc);
  const sameLang = voices.filter((v) => norm(v).startsWith(lang));
  const isMale = (v: SpeechSynthesisVoice) => MALE_RE.test(v.name) && !FEMALE_RE.test(v.name);
  const isFemale = (v: SpeechSynthesisVoice) => FEMALE_RE.test(v.name);
  const m1 = exact.find(isMale); if (m1) return { voice: m1, kind: 'male' };
  const m2 = sameLang.find(isMale); if (m2) return { voice: m2, kind: 'male' };
  const n1 = exact.find((v) => !isFemale(v)); if (n1) return { voice: n1, kind: 'neutral' };
  const f1 = exact[0] || sameLang[0]; if (f1) return { voice: f1, kind: isFemale(f1) ? 'female' : 'neutral' };
  return { voice: null, kind: 'none' };
}

// Toca public/voz/<idioma>/<sessão>.mp3 (voz masculina neural, gerada uma vez com scripts/gerar-voz.mjs).
// Se o arquivo não existir, cai na voz do navegador, priorizando voz masculina.
const AUDIO_OK = /(audio|mpeg|octet-stream)/i;

function useNarrator(lang: Lang) {
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [hasFile, setHasFile] = useState(false);
  const [state, setState] = useState<NarrState>('idle');
  const [activeId, setActiveId] = useState<string | null>(null);
  const chunks = useRef<string[]>([]);
  const idx = useRef(0);
  const token = useRef(0);
  const mode = useRef<'file' | 'tts'>('tts');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const files = useRef<Record<string, string | null>>({});
  const choice = useMemo(() => pickVoice(voices, lang), [voices, lang]);
  const choiceRef = useRef(choice);
  choiceRef.current = choice;
  const langRef = useRef(lang);
  langRef.current = lang;
  const supported = ttsSupported || hasFile;

  useEffect(() => {
    if (!ttsSupported) return undefined;
    const synth = window.speechSynthesis;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, [ttsSupported]);

  useEffect(() => {
    let alive = true;
    setHasFile(false);
    fetch(`/voz/${lang}/classica.mp3`, { method: 'HEAD' }).then((r) => { if (alive && r.ok && AUDIO_OK.test(r.headers.get('content-type') || '')) setHasFile(true); }).catch(() => { /* sem arquivo */ });
    return () => { alive = false; };
  }, [lang]);

  const killAudio = useCallback(() => {
    const a = audioRef.current;
    if (a) { a.onended = null; a.onerror = null; a.pause(); audioRef.current = null; }
  }, []);

  useEffect(() => () => { token.current += 1; killAudio(); if (ttsSupported) window.speechSynthesis.cancel(); }, [ttsSupported, killAudio]);

  const step = useCallback(function run(tk: number) {
    if (tk !== token.current) return;
    const i = idx.current;
    if (i >= chunks.current.length) { setState('idle'); setActiveId(null); return; }
    const u = new SpeechSynthesisUtterance(chunks.current[i]);
    const { voice, kind } = choiceRef.current;
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = LOCALE[langRef.current];
    // Ritmo e tom naturais: voz masculina quase sem ajuste; só abaixa o tom se a única voz for feminina.
    u.rate = kind === 'male' ? 1 : kind === 'neutral' ? 0.98 : 0.95;
    u.pitch = kind === 'male' ? 0.95 : kind === 'neutral' ? 0.9 : 0.8;
    u.onend = () => { if (tk !== token.current) return; idx.current = i + 1; run(tk); };
    u.onerror = (e) => {
      if (tk !== token.current) return;
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      setState('idle'); setActiveId(null);
    };
    window.speechSynthesis.speak(u);
  }, []);

  const stop = useCallback(() => {
    token.current += 1;
    killAudio();
    if (ttsSupported) window.speechSynthesis.cancel();
    setState('idle'); setActiveId(null);
  }, [ttsSupported, killAudio]);

  const findFile = useCallback(async (id: string) => {
    const key = `${langRef.current}/${id}`;
    if (key in files.current) return files.current[key];
    for (const url of [`/voz/${key}.mp3`]) {
      try {
        const r = await fetch(url, { method: 'HEAD' });
        if (r.ok && AUDIO_OK.test(r.headers.get('content-type') || '')) { files.current[key] = url; return url; }
      } catch { /* tenta o próximo */ }
    }
    files.current[key] = null;
    return null;
  }, []);

  const startTts = useCallback((tk: number, text: string) => {
    if (!ttsSupported) { setState('idle'); setActiveId(null); return; }
    mode.current = 'tts';
    window.speechSynthesis.cancel();
    chunks.current = (text.match(/[^.!?]+[.!?]*/g) || [text]).map((x) => x.trim()).filter(Boolean);
    idx.current = 0;
    setTimeout(() => step(tk), 80);
  }, [ttsSupported, step]);

  const play = useCallback(async (id: string, text: string) => {
    const tk = ++token.current;
    killAudio();
    if (ttsSupported) window.speechSynthesis.cancel();
    setActiveId(id); setState('playing');
    const url = await findFile(id);
    if (tk !== token.current) return;
    if (url) {
      mode.current = 'file';
      const a = new Audio(url);
      audioRef.current = a;
      a.onended = () => { if (tk !== token.current) return; setState('idle'); setActiveId(null); };
      a.onerror = () => { if (tk !== token.current) return; killAudio(); startTts(tk, text); };
      a.play().catch(() => { if (tk === token.current) { killAudio(); startTts(tk, text); } });
      return;
    }
    startTts(tk, text);
  }, [ttsSupported, findFile, killAudio, startTts]);

  const pause = useCallback(() => {
    if (mode.current === 'file' && audioRef.current) audioRef.current.pause();
    else { token.current += 1; if (ttsSupported) window.speechSynthesis.cancel(); }
    setState('paused');
  }, [ttsSupported]);

  const resume = useCallback(() => {
    if (mode.current === 'file' && audioRef.current) { audioRef.current.play().catch(() => stop()); setState('playing'); return; }
    const tk = ++token.current;
    setState('playing');
    setTimeout(() => step(tk), 80);
  }, [step, stop]);

  const toggle = useCallback((id: string, text: string) => {
    if (activeId === id && state === 'playing') pause();
    else if (activeId === id && state === 'paused') resume();
    else play(id, text);
  }, [activeId, state, pause, resume, play]);

  const male = hasFile ? true : choice.kind === 'male' || choice.kind === 'neutral';
  return { supported, state, activeId, male, toggle, stop };
}


const ICONS = {
  instagram: 'M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z M17.5 6.5h.01 M2 8a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6V8z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  lock: 'M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zm-7 6a2 2 0 1 1 0-4 2 2 0 0 1 0 4z M7 11V7a5 5 0 0 1 10 0v4',
  check: 'M20 6L9 17l-5-5',
  map: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
  clock: 'M12 6v6l4 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  cal: 'M3 6h18v15H3z M3 10h18 M8 3v4 M16 3v4',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.2A8 8 0 1 1 21 12z',
  gift: 'M20 12v10H4V12 M2 7h20v5H2z M12 22V7 M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z',
  close: 'M18 6L6 18 M6 6l12 12',
  plus: 'M12 5v14 M5 12h14',
  sparkle: 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
  play: 'M5 3l14 9-14 9V3z',
  pause: 'M6 4h4v16H6z M14 4h4v16h-4z',
  stop: 'M6 6h12v12H6z',
  card: 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M2 10h20',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  feather: 'M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z M16 8L2 22 M17.5 15H9',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  droplet: 'M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z',
  idcard: 'M3 5h18v14H3z M7 15h4 M14 9h4 M14 13h4 M9 10a2 2 0 1 0-4 0 2 2 0 0 0 4 0',
  tag: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z M7 7h.01',
};
type IconName = keyof typeof ICONS;
const Icon = memo(({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden="true"><path d={ICONS[name]} /></svg>
));

// Fotos reais do Thalyson e do espaço. Trocam a cada 5 s com esmaecer; com "reduzir animação" fica só a primeira.
const SLIDES = ['/hero-massagem.webp', '/thalyson-retrato.webp', '/espaco-sala.webp', '/espaco-maca.webp'];
function HeroSlides({ alt, caps }: { alt: string; caps: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % SLIDES.length), 5000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="slides" role="img" aria-label={alt}>
      {SLIDES.map((src, k) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt="" aria-hidden="true" loading={k === 0 ? 'eager' : 'lazy'} fetchPriority={k === 0 ? 'high' : 'low'} className={k === i ? 'on' : ''} />
      ))}
      <div className="slides-tint" aria-hidden="true" />
      <div className="slides-cap" aria-hidden="true">
        <span className="slides-brand">Relaxar hoje</span>
        <p className="serif">{caps[i]}</p>
        <span className="slides-dots">{SLIDES.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</span>
      </div>
    </div>
  );
}

function Avatar({ className, alt, style }: { className: string; alt: string; style?: CSSProperties }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} className={`${className} serif inline-flex items-center justify-center`} style={{ background: 'var(--acc)', color: 'var(--onacc)' }}>T</span>;
  return <img src={C.AVATAR} alt={alt} onError={() => setFailed(true)} style={style} className={`${className} object-cover`} />;
}

function useSeen<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0, rootMargin: '0px 0px 12% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, seen };
}
function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const { ref, seen } = useSeen<HTMLDivElement>();
  return <div ref={ref} className={`rv ${seen ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}
function Title({ children, as = 'h2', className = '', style, id }: { children: string; as?: 'h1' | 'h2'; className?: string; style?: CSSProperties; id?: string }) {
  const { ref, seen } = useSeen<HTMLHeadingElement>();
  const Tag = as;
  return (
    <Tag ref={ref} id={id} className={`ttl serif ${seen ? 'in' : ''} ${className}`} style={style}>
      {children.split(' ').map((w, i) => (<span key={i} className="w"><span style={{ transitionDelay: `${i * 60}ms` }}>{w}&nbsp;</span></span>))}
    </Tag>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean };
function Button({ asChild, className, children, type, ...rest }: BtnProps) {
  if (asChild && isValidElement(children)) {
    const child = children as ReactElement<Record<string, unknown>>;
    return cloneElement(child, {
      ...(rest as Record<string, unknown>),
      className: cn(className, typeof child.props.className === 'string' ? child.props.className : undefined),
    });
  }
  return <button type={type ?? 'button'} className={className} {...rest}>{children}</button>;
}

const Card = ({ className, ...rest }: HTMLAttributes<HTMLDivElement>) => <div className={cn('card-ui', className)} {...rest} />;
const Label = ({ className, ...rest }: LabelHTMLAttributes<HTMLLabelElement>) => <label className={className} {...rest} />;
const Badge = ({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) => <span className={cn('badge-ui', className)} {...rest} />;
const Separator = () => <div role="separator" className="sep-ui" />;
const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...rest }, ref) => (
  <input ref={ref} className={cn('inp-ui', className)} {...rest} />
));
Input.displayName = 'Input';

function Checkbox({ id, checked, onCheckedChange, className }: { id?: string; checked: boolean; onCheckedChange: (c: boolean) => void; className?: string }) {
  return (
    <button type="button" role="checkbox" id={id} aria-checked={checked} onClick={() => onCheckedChange(!checked)} className={cn('chk-ui', className)}>
      {checked && <Icon name="check" size={16} />}
    </button>
  );
}

const RadioCtx = createContext<{ name: string; value: string; onChange: (v: string) => void }>({ name: '', value: '', onChange: () => undefined });
function RadioGroup({ value, onValueChange, className, children, ...aria }: { value: string; onValueChange: (v: string) => void; className?: string; children: ReactNode; 'aria-label'?: string; 'aria-labelledby'?: string }) {
  const name = useId();
  return (
    <RadioCtx.Provider value={{ name, value, onChange: onValueChange }}>
      <div role="radiogroup" className={className} {...aria}>{children}</div>
    </RadioCtx.Provider>
  );
}
function RadioGroupItem({ value, disabled, ...aria }: { value: string; disabled?: boolean; 'aria-label'?: string }) {
  const c = useContext(RadioCtx);
  return <input type="radio" className="sr-only" name={c.name} value={value} checked={c.value === value} disabled={disabled} onChange={() => c.onChange(value)} {...aria} />;
}

function Modal({ title, onClose, closeLabel, children }: { title: string; onClose: () => void; closeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const el = ref.current;
    el?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { closeRef.current(); return; }
      if (e.key !== 'Tab' || !el) return;
      const f = el.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow; prevFocus?.focus(); };
  }, []);
  return (
    <div className="fixed inset-0 flex items-end sm:items-center justify-center sm:p-4" style={{ background: 'rgba(8,6,12,.74)', zIndex: 150 }} onClick={() => closeRef.current()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={(e) => e.stopPropagation()} className="card-ui modal-card w-full flex flex-col rise">
        <div className="flex justify-between items-center gap-4 p-5 bd-line" style={{ borderBottom: '1px solid var(--line)' }}>
          <h2 id="modal-title" className="serif text-xl">{title}</h2>
          <Button onClick={() => closeRef.current()} aria-label={closeLabel} className="btn-ui btn-g btn-round"><Icon name="close" size={18} /></Button>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

const Row = ({ label, value, tone }: { label: string; value: ReactNode; tone?: 'ok' }) => (
  <div className={cn('flex justify-between items-baseline gap-3 text-[15.5px]', tone && 'c-ok font-bold')}>
    <span className={cn('min-w-0 flex-1', !tone && 'c-mute')}>{label}</span>
    <span className="font-semibold text-right row-v">{value}</span>
  </div>
);

const LinkBtn = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Button onClick={onClick} className="lnk-ui">{children}</Button>
);

const StepHead = ({ n, title, done }: { n: number; title: string; done: boolean }) => (
  <div className="flex items-center gap-3 mb-6" data-step={n}>
    {done && <span className="stepn ok" aria-hidden="true"><Icon name="check" size={16} /></span>}
    <Title as="h2" className="text-[24px] md:text-[30px]">{title}</Title>
  </div>
);

const SocialButtons = ({ reviewsLabel, grid = false }: { reviewsLabel: string; grid?: boolean }) => (
  <div className={grid ? 'g-2' : 'flex flex-wrap gap-3'}>
    <Button asChild className="btn-ui btn-g btn-md">
      <a href={C.INSTAGRAM} target="_blank" rel="noopener noreferrer"><Icon name="instagram" size={18} /> Instagram</a>
    </Button>
    <Button asChild className="btn-ui btn-g btn-md">
      <a href={C.REVIEW_LINK} target="_blank" rel="noopener noreferrer"><Icon name="star" size={18} /> {reviewsLabel}</a>
    </Button>
  </div>
);

const CSS = `
.app{--bg:#F5F2EE;--surf:#FFFFFF;--surf2:#EFECE6;--ink:#161412;--mute:#57524A;--line:rgba(22,20,18,.15);--acc:#161412;--onacc:#FFFFFF;--rg:rgba(22,20,18,.24);--ok:#145A3E;--warn:#8A4B08;--err:#B81D3A}
.app[data-theme=dark]{--bg:#121110;--surf:#1C1A19;--surf2:#282523;--ink:#F5F2EE;--mute:#B0A99E;--line:rgba(245,242,238,.15);--acc:#F5F2EE;--onacc:#121110;--rg:rgba(245,242,238,.3);--ok:#5EC49B;--warn:#F0AA5E;--err:#FF8A9B}
.app{background:var(--bg);color:var(--ink);font-family:var(--f-sans),'Poppins',system-ui,sans-serif;font-size:16px;line-height:1.6;min-height:100vh;min-height:100dvh;overflow-x:clip;transition:background .3s,color .3s;overflow-wrap:break-word;word-break:normal;hyphens:manual;text-wrap:pretty;-webkit-text-size-adjust:100%}
.app h1,.app h2,.app h3{text-wrap:balance;word-break:normal;hyphens:manual}
.app .text-sm{font-size:15.5px}.app .text-xs{font-size:13.5px}
.app button,.app input,.app label{font-family:inherit}
.serif{font-family:var(--f-serif),'Fraunces',Georgia,serif;font-optical-sizing:auto}
.num{font-variant-numeric:tabular-nums;white-space:nowrap;flex-shrink:0}
.numw{font-variant-numeric:tabular-nums;min-width:0;overflow-wrap:anywhere}
.cap1::first-letter{text-transform:uppercase}
.c-mute{color:var(--mute)}.c-ink{color:var(--ink)}.c-ok{color:var(--ok)}.c-warn{color:var(--warn)}
.bg-s2{background:var(--surf2)}.bd-line{border-color:var(--line)}
.err{font-size:14px;color:var(--err);margin-top:8px;font-weight:600}
.skip{position:absolute;left:-9999px;top:8px;z-index:300;background:var(--acc);color:var(--onacc);padding:12px 20px;border-radius:999px;font-weight:700}
.skip:focus{position:fixed;left:12px}

.card-ui{background:var(--surf);color:var(--ink);border:1px solid var(--line);border-radius:24px;box-shadow:0 8px 30px rgba(0,0,0,.04)}
.app[data-theme=dark] .card-ui{box-shadow:none}
.card-flat{border:1px solid var(--line);background:var(--surf2)}
.modal-card{max-width:32rem;max-height:90vh;max-height:90dvh;border-radius:28px 28px 0 0}
@media(min-width:640px){.modal-card{border-radius:28px}}

.glass-stage{position:relative;border-radius:32px;padding:24px;background:radial-gradient(120% 100% at 10% 0%,rgba(22,20,18,.06),transparent 60%),radial-gradient(100% 100% at 90% 100%,rgba(20,90,62,.07),transparent 60%),var(--surf2);border:1px solid var(--line)}
.app[data-theme=dark] .glass-stage{background:radial-gradient(120% 100% at 10% 0%,rgba(245,242,238,.07),transparent 60%),radial-gradient(100% 100% at 90% 100%,rgba(94,196,155,.08),transparent 60%),#171615}
.app{--gl-hi:rgba(255,255,255,.85);--gl-lo:rgba(22,20,18,.10);--gl-sh:rgba(22,20,18,.28)}
.app[data-theme=dark]{--gl-hi:rgba(255,255,255,.22);--gl-lo:rgba(0,0,0,.35);--gl-sh:rgba(0,0,0,.6)}
.glass-ui{position:relative;isolation:isolate;background:linear-gradient(165deg,color-mix(in srgb,var(--surf) 62%,transparent),color-mix(in srgb,var(--surf) 40%,transparent));backdrop-filter:blur(18px) saturate(170%) brightness(1.05);-webkit-backdrop-filter:blur(18px) saturate(170%) brightness(1.05);border:1px solid color-mix(in srgb,var(--ink) 12%,transparent);border-radius:22px;box-shadow:inset 0 1px 0 var(--gl-hi),inset 0 -1px 0 var(--gl-lo),0 1px 2px var(--gl-lo),0 20px 40px -20px var(--gl-sh)}
.glass-ui::before{content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:radial-gradient(110% 80% at 8% 0%,rgba(255,255,255,.16),transparent 55%)}
.glass-photo{background:rgba(18,17,16,.6);backdrop-filter:blur(16px) saturate(160%);-webkit-backdrop-filter:blur(16px) saturate(160%);border:1px solid rgba(255,255,255,.2);border-radius:18px;color:#F5F2EE;box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 10px 24px -12px rgba(0,0,0,.6)}
.hero-photo{position:absolute;left:-8px;right:-8px;top:-24px;height:460px;background:url(/hero-massagem.webp) 50% 25%/cover no-repeat;filter:blur(34px) saturate(1.5);opacity:.2;pointer-events:none;-webkit-mask-image:linear-gradient(#000 35%,transparent);mask-image:linear-gradient(#000 35%,transparent)}
.app[data-theme=dark] .hero-photo{opacity:.28}
.glass-glow{position:absolute;inset:40px -4px -8px;z-index:-1;pointer-events:none;filter:blur(26px);background:radial-gradient(55% 45% at 15% 25%,color-mix(in srgb,var(--warn) 30%,transparent),transparent 70%),radial-gradient(50% 45% at 88% 78%,color-mix(in srgb,var(--ok) 26%,transparent),transparent 70%)}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.glass-ui{background:var(--surf)}.glass-photo{background:rgba(18,17,16,.85)}}
@media (prefers-contrast:more){.glass-ui{border-color:var(--ink)}.glass-photo{border-color:#F5F2EE}}
.glass-rev{position:relative;border-radius:26px;padding:22px;background:linear-gradient(145deg,rgba(255,255,255,.78),rgba(255,255,255,.46));backdrop-filter:blur(22px) saturate(160%);-webkit-backdrop-filter:blur(22px) saturate(160%);border:1px solid rgba(255,255,255,.85);box-shadow:0 16px 36px -12px rgba(22,20,18,.12),inset 0 1px 0 rgba(255,255,255,.95);transition:transform .25s ease,box-shadow .25s ease}
.app[data-theme=dark] .glass-rev{background:linear-gradient(145deg,rgba(44,41,39,.72),rgba(26,24,23,.52));border:1px solid rgba(245,242,238,.14);box-shadow:0 18px 40px -12px rgba(0,0,0,.55),inset 0 1px 0 rgba(245,242,238,.16)}
@media(hover:hover){.glass-rev:hover{transform:translateY(-3px)}}
.glass-avatar{width:40px;height:40px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;letter-spacing:.03em;background:rgba(22,20,18,.08);color:var(--ink);border:1px solid var(--line);flex-shrink:0}
.app[data-theme=dark] .glass-avatar{background:rgba(245,242,238,.1)}

.btn-ui{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:56px;padding:12px 24px;border-radius:999px;font-weight:700;font-size:16px;line-height:1.2;text-align:center;cursor:pointer;white-space:normal;text-wrap:balance;transition:transform .15s,opacity .2s,background .2s}
.btn-ui:active{transform:scale(.98)}
.btn-ui:disabled{cursor:not-allowed}
.btn-p{background:var(--acc);color:var(--onacc);box-shadow:0 4px 12px var(--rg)}
.btn-p:hover:not(:disabled){opacity:.92}
.btn-p:disabled{background:var(--surf2);color:var(--mute);box-shadow:none}
.btn-g{border:1px solid var(--line);color:var(--ink);background:transparent}
.btn-g:hover:not(:disabled){background:var(--surf2)}
.btn-g:disabled{opacity:.5}
.btn-sm{min-height:52px;font-size:16px}
.btn-md{min-height:52px}
.btn-lg{min-height:60px;font-size:17px;padding:12px 32px}
.btn-ui{max-width:100%}
@media (max-width:480px){.btn-lg{padding:12px 24px}}
.btn-xl{min-height:60px;font-size:17px}
.btn-ui:disabled{opacity:.55}
.btn-ui:focus-visible{outline:2px solid var(--acc);outline-offset:3px}
.btn-round{min-height:46px;min-width:46px;width:46px;padding:0;border:none}
.btn-icon{min-height:44px;min-width:44px;width:44px;padding:0;border:none}
.btn-ghost{background:transparent;border:none;min-height:auto;padding:4px;justify-content:flex-start;border-radius:14px;font-weight:500}

.coupon-pill{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:6px 14px;border-radius:999px;border:1.5px dashed var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent);color:var(--ok);font-size:14px;font-weight:800;cursor:pointer;transition:transform .15s,background .2s}
.coupon-pill:hover{background:color-mix(in srgb,var(--ok) 20%,transparent)}
.coupon-pill:active{transform:scale(.97)}

.lnk-ui{display:inline;background:none;border:0;padding:0;font:inherit;font-weight:700;color:var(--ink);text-decoration:underline;text-underline-offset:4px;cursor:pointer;text-align:left;overflow-wrap:break-word}
.lnk-block{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:44px;padding:0 8px;text-align:center}
.lnk-mute{color:var(--mute);font-weight:600;font-size:14px}
.lnk-left{justify-content:flex-start;padding:0}
.lnk-full{display:flex;width:100%}

.inp-ui{display:block;width:100%;min-height:56px;padding:0 18px;border-radius:16px;background:var(--surf);border:1.5px solid var(--line);color:var(--ink);font-size:17px;transition:border-color .2s,box-shadow .2s}
.inp-ui::placeholder{color:var(--mute)}
.inp-ui:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px var(--rg)}
.inp-ui:disabled{opacity:.5}
.inp-ui[aria-invalid=true]{border-color:var(--err)}

.lbl-ui{display:block;font-size:14.5px;font-weight:700;color:var(--mute);margin-bottom:10px;line-height:1.35}
.lbl-flat{margin-bottom:0}
.lbl-chk{cursor:pointer;font-size:14.5px;line-height:1.6}
.chk-ui{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex-shrink:0;margin-top:2px;padding:0;border:2px solid var(--mute);border-radius:6px;background:var(--surf);color:var(--onacc);cursor:pointer;transition:background .15s,border-color .15s}
.chk-ui[aria-checked=true]{background:var(--acc);border-color:var(--acc)}
.chk-mid{margin-top:0}
.chk-ui{position:relative}.chk-ui::after{content:'';position:absolute;inset:-12px}
.chk-ui:focus-visible,.btn-ui:focus-visible,.coupon-pill:focus-visible,.lnk-ui:focus-visible,.app a:focus-visible,.app button:focus-visible{outline:2px solid var(--acc);outline-offset:3px}

.chip-ui{position:relative;display:flex;align-items:center;justify-content:center;min-height:54px;padding:8px 12px;border:1.5px solid var(--line);border-radius:18px;background:var(--surf);color:var(--ink);text-align:center;cursor:pointer;transition:background .2s,color .2s,border-color .2s;font-weight:700;font-size:16px;line-height:1.2;text-wrap:balance}
.chip-ui.col{flex-direction:column}
.chip-ui.on{background:var(--acc);color:var(--onacc);border-color:var(--acc)}
.chip-ui.off{opacity:.42;text-decoration:line-through;cursor:not-allowed}
.chip-ui:has(input:focus-visible),.opt-ui:has(input:focus-visible){outline:2px solid var(--acc);outline-offset:3px}
.opt-ui{display:block;border-radius:22px;padding:20px;background:var(--surf);cursor:pointer;border:1.5px solid var(--line);transition:border-color .2s,background .2s}
.opt-ui.on{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc);background:var(--surf2)}
.pkg-ui{overflow:hidden;border-radius:22px;border:1.5px solid var(--line);background:var(--surf);transition:border-color .2s,background .2s}
.pkg-head{display:block;cursor:pointer;padding:20px}
.pkg-head:has(input:focus-visible){outline:2px solid var(--acc);outline-offset:-3px}

.badge-ui{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:800;line-height:1.2;text-align:center}
.badge-rec{display:inline-flex;align-items:center;gap:6px;background:color-mix(in srgb,var(--ok) 16%,transparent);color:var(--ok);font-size:11.5px;font-weight:800;padding:4px 10px;border-radius:99px;text-transform:uppercase;letter-spacing:.04em}
.sep-ui{height:1px;background:var(--line);width:100%}

.seg{display:inline-flex;border:1.5px solid var(--line);border-radius:999px;padding:3px;background:var(--surf)}
.seg button{min-height:44px;min-width:44px;padding:0 8px;border-radius:999px;font-size:13px;font-weight:700;color:var(--mute)}
.seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.brand{display:none}
@media(min-width:430px){.brand{display:inline}}
.g-2,.g-3{display:grid;grid-template-columns:1fr;gap:12px}
@media(min-width:420px){.g-2{grid-template-columns:1fr 1fr}.g-3{grid-template-columns:repeat(3,1fr)}}

.glow{position:absolute;top:-6%;right:0;max-width:100%;width:min(95vw,640px);aspect-ratio:1;border-radius:50%;pointer-events:none;background:radial-gradient(circle,color-mix(in srgb,var(--acc) 14%,transparent),transparent 66%)}
.dot{width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 0 var(--ok);animation:pulse 2.6s ease-out 3}
.stepn{width:34px;height:34px;flex-shrink:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:15px;border:1.5px solid var(--line);color:var(--mute);transition:all .3s}
.stepn.ok{background:var(--acc);color:var(--onacc);border-color:var(--acc)}
.hero-photo-card{aspect-ratio:1/1;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px var(--line)}.hero-photo-card img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 40%}
.av-frame{width:120px;height:120px;padding:4px;border-radius:50%;background:linear-gradient(140deg,rgba(255,255,255,.9),rgba(255,255,255,.35));box-shadow:0 0 0 1px var(--line,rgba(22,20,18,.1)),0 12px 32px rgba(22,20,18,.14)}.av-frame img{object-position:50% 30%}
.core{position:absolute;inset:0;margin:auto;width:96px;height:96px;border-radius:50%;overflow:hidden;animation:breathe 6s ease-in-out infinite}
.ring{position:absolute;inset:0;border-radius:50%;border:1.5px solid var(--acc);opacity:0;animation:ring 3.6s ease-out infinite}
.rise{animation:rise .9s cubic-bezier(.2,.7,.2,1) both}
.loadbar{transform-origin:left;animation:bar 2.4s cubic-bezier(.5,0,.2,1) both}
.rv{opacity:0;transform:translateY(12px);transition:opacity .5s cubic-bezier(.2,.7,.2,1),transform .5s cubic-bezier(.2,.7,.2,1)}
.rv.in{opacity:1;transform:none}
.ttl{font-weight:300;line-height:1.1;letter-spacing:-0.02em;padding-bottom:.1em}
.ttl .w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.15em;margin-bottom:-.15em}
.ttl .w>span{display:inline-block;transform:translateY(108%);opacity:0;transition:transform 1s cubic-bezier(.2,.7,.2,1),opacity .8s ease}
.ttl.in .w>span{transform:none;opacity:1}
.bar{position:fixed;left:0;right:0;bottom:0;z-index:60;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(14px);border-top:1px solid var(--line)}
.faq-btn{width:100%;min-height:60px;display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer;font-weight:700;text-align:left;background:transparent;border:0;color:var(--ink);font-size:inherit}
.faq-icon{font-size:24px;color:var(--acc);transition:transform .2s;flex-shrink:0;line-height:1}
.faq-icon.open{transform:rotate(45deg)}
.hide-sb::-webkit-scrollbar{display:none}.hide-sb{scrollbar-width:none}
@keyframes breathe{0%,100%{transform:scale(.96)}50%{transform:scale(1.04)}}
@keyframes ring{0%{transform:scale(.55);opacity:.6}100%{transform:scale(1.7);opacity:0}}
@keyframes rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes drift{0%,100%{transform:translate(0,0)}50%{transform:translate(-4%,5%)}}
@keyframes pulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--ok) 55%,transparent)}100%{box-shadow:0 0 0 12px transparent}}
@media (max-width:640px){.ttl{font-size:clamp(36px,10vw,50px)!important}}
.lnk-ui:not(.lnk-block){padding:10px 2px;margin:-10px -2px}
.ask-list{display:grid;gap:8px}
.ask-ui{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:52px;padding:12px 16px;text-align:left;font:inherit;font-size:15px;line-height:1.35;color:inherit;background:transparent;border:1px solid var(--line);border-radius:16px;cursor:pointer;transition:border-color .2s,background-color .2s}
.ask-ui:hover{border-color:var(--acc)}
.ask-ui:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.ask-own{margin-top:6px;justify-self:start}
.draft-card{display:grid;gap:14px;min-width:0}
.draft-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;min-width:0}
.draft-actions .btn-ui{min-width:0;white-space:normal;text-align:center;line-height:1.2;padding-left:10px;padding-right:10px}
@media (min-width:640px){.draft-card{grid-template-columns:minmax(0,1fr) auto;align-items:center}.draft-actions{grid-template-columns:auto auto}}
.how-list{list-style:none;margin:0 0 14px;padding:0;counter-reset:st;display:grid;gap:12px}
.how-list li{counter-increment:st;position:relative;padding:3px 0 0 42px;font-size:15px;line-height:1.5;min-height:30px}
.how-list li::before{content:counter(st);position:absolute;left:0;top:0;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:600 13px/1 var(--f-sans),'Poppins',sans-serif;background:var(--surf2);color:var(--ink);border:1px solid var(--line)}
.how-step{position:relative;overflow:hidden;transition:transform .25s ease,box-shadow .25s ease}
.how-step:hover{transform:translateY(-2px)}
.how-n{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;margin-bottom:14px;font:600 16px/1 var(--f-serif),'Fraunces',serif;background:var(--acc);color:var(--onacc)}
.how-step::after{content:'';position:absolute;left:0;right:0;bottom:0;height:3px;background:linear-gradient(90deg,var(--acc),transparent);transform:scaleX(0);transform-origin:left;transition:transform .9s cubic-bezier(.2,.7,.2,1) .4s}
.rv.in .how-step::after{transform:scaleX(1)}
.pkg-ui{transition:border-color .2s,background .2s,transform .25s ease}
.pkg-ui:hover{transform:translateY(-2px)}
.btn-ui:active,.chip-ui:active{transform:scale(.98)}
.hero-pill{overflow:hidden}
.hero-pill::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.2) 50%,transparent 70%);transform:translateX(-120%);animation:sheen 2.4s ease .9s 1 both}
@keyframes sheen{to{transform:translateX(120%)}}
@keyframes fadeOnly{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.glow,.dot,.core,.ring,.loadbar,.hero-pill::after{animation:none!important}.rise{animation:fadeOnly .6s both!important}.rv,.ttl .w>span{transform:none!important;transition:opacity .7s ease!important}.how-step::after{transform:scaleX(1);transition:none}.pkg-ui:hover,.how-step:hover{transform:none}*{scroll-behavior:auto!important}}
/* ===== Liquid Glass (estilo Apple): material, aro de luz, brilho que segue o dedo ===== */
.app{--lg-a:rgba(255,255,255,.64);--lg-b:rgba(255,255,255,.30);--lg-hi:rgba(255,255,255,.95);--lg-lo:rgba(22,20,18,.10);--lg-glow:rgba(255,255,255,.55);--lg-sh:rgba(22,20,18,.24);--lg-rim1:rgba(255,255,255,.95);--lg-rim2:rgba(255,255,255,.55);--lg-spec:rgba(255,255,255,.6)}
.app[data-theme=dark]{--lg-a:rgba(255,255,255,.14);--lg-b:rgba(255,255,255,.045);--lg-hi:rgba(255,255,255,.4);--lg-lo:rgba(0,0,0,.45);--lg-glow:rgba(255,255,255,.10);--lg-sh:rgba(0,0,0,.65);--lg-rim1:rgba(255,255,255,.62);--lg-rim2:rgba(255,255,255,.22);--lg-spec:rgba(255,255,255,.24)}
.app{position:relative;isolation:isolate}
.app::before{content:'';position:fixed;inset:0;z-index:-1;pointer-events:none;transform:translateZ(0);background-image:radial-gradient(60% 38% at 8% 0%,color-mix(in srgb,var(--warn) 14%,transparent),transparent 70%),radial-gradient(55% 40% at 100% 55%,color-mix(in srgb,var(--ok) 12%,transparent),transparent 70%),radial-gradient(50% 35% at 0% 100%,color-mix(in srgb,var(--ink) 7%,transparent),transparent 70%)}
.glass-ui,.btn-g,.btn-icon,.btn-round,.bar{background:linear-gradient(135deg,var(--lg-a),var(--lg-b));backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:inset 1px 1px 0 var(--lg-hi),inset -1px -1px 0 var(--lg-lo),inset 0 0 16px -6px var(--lg-glow),0 12px 28px -14px var(--lg-sh),0 2px 5px -2px var(--lg-lo)}
.btn-g,.btn-icon,.btn-round{position:relative;isolation:isolate;border-color:transparent}
.btn-g:hover:not(:disabled){background:linear-gradient(135deg,var(--lg-a),var(--lg-b));filter:brightness(1.04)}
.glass-ui,.btn-g,.btn-icon,.btn-round,.bar{--mx:18%;--my:0%}
.glass-ui::before,.btn-g::before,.btn-icon::before,.btn-round::before,.bar::before{content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:radial-gradient(150px 110px at var(--mx) var(--my),var(--lg-spec),transparent 70%)}
.glass-ui::after,.btn-g::after,.btn-icon::after,.btn-round::after,.bar::after{content:'';position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;background:linear-gradient(135deg,var(--lg-rim1),transparent 36%,transparent 64%,var(--lg-rim2));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}
.btn-p{position:relative;background:linear-gradient(180deg,color-mix(in srgb,var(--acc) 86%,#fff),var(--acc));box-shadow:inset 0 1px 0 rgba(255,255,255,.3),inset 0 -10px 18px -10px rgba(0,0,0,.35),0 10px 22px -10px var(--rg)}
.btn-p:disabled{background:var(--surf2);box-shadow:none}
.chip-ui{background:linear-gradient(135deg,var(--lg-a),var(--lg-b));box-shadow:inset 1px 1px 0 var(--lg-hi),inset -1px -1px 0 var(--lg-lo),0 6px 14px -10px var(--lg-sh)}
.chip-ui.on{background:linear-gradient(180deg,color-mix(in srgb,var(--acc) 86%,#fff),var(--acc));box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 8px 18px -10px var(--rg)}
.bar{left:12px;right:12px;margin-inline:auto;max-width:720px;bottom:calc(10px + env(safe-area-inset-bottom));padding:10px 10px 10px 20px;border:0;border-radius:30px}
.btn-ui:active,.chip-ui:active{transform:scale(.97);transition-duration:.12s}
.bar .flex-1{flex:0 0 auto;max-width:42%}.bar .flex-1 p.truncate{white-space:normal;overflow:visible;text-overflow:clip;line-height:1.15}.bar .btn-ui{flex:1 1 0;min-width:0;min-height:52px;padding:8px 16px;font-size:15px}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.glass-ui,.btn-g,.btn-icon,.btn-round,.bar{background:var(--surf)}}
@media (prefers-contrast:more){.glass-ui::after,.btn-g::after,.btn-icon::after,.btn-round::after,.bar::after{display:none}.btn-g,.bar,.btn-icon,.btn-round{border:1px solid var(--ink)}}
.bar,.hero-pill,.hero-facts{backdrop-filter:blur(14px) saturate(180%);-webkit-backdrop-filter:blur(14px) saturate(180%)}
.glass-rev{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
/* Refração real nas bordas (só Chrome e Edge; o filtro #lg-refract é criado por LiquidLens) */
.lg-refract .bar,.lg-refract .hero-facts,.lg-refract .aic-launch{backdrop-filter:url(#lg-refract) blur(3px) saturate(185%) brightness(1.06);-webkit-backdrop-filter:url(#lg-refract) blur(3px) saturate(185%) brightness(1.06)}
/* ===== Padrão único de botões: principal (preenchido) e secundário (vidro). Tamanhos: md 52 px, lg 60 px ===== */
.btn-ui{padding:12px 24px;font-size:16px;font-weight:600;letter-spacing:0}
.btn-sm,.btn-md,.btn-ui:not(.btn-lg):not(.btn-xl):not(.btn-icon):not(.btn-round):not(.btn-ghost){min-height:52px;font-size:16px;padding:12px 24px}
.btn-lg,.btn-xl{min-height:60px;font-size:17px;padding:12px 28px}
.btn-p{color:var(--onacc)}.btn-g{color:var(--ink)}
/* ===== Harmonia: um raio para cartões (24), um para itens menores (18) ===== */
.glass-ui,.pkg-ui,.opt-ui,.pay-step,.hero-facts,.quiz-inline,.rec-slot,.how-note,.end-card,.glass-rev{border-radius:24px}
.chip-ui,.ask-ui,.inp-ui{border-radius:18px}
/* A barra de preço fica por cima de texto: preenchimento mais forte para o rótulo e o preço sempre se lerem */
.bar{background:linear-gradient(135deg,color-mix(in srgb,var(--surf) 84%,transparent),color-mix(in srgb,var(--surf) 70%,transparent))}
.hero-facts{background:linear-gradient(135deg,color-mix(in srgb,var(--surf) 78%,transparent),color-mix(in srgb,var(--surf) 60%,transparent))}
/* ===== Topo: saudação e hierarquia ===== */
.greet{margin:0 0 4px;font-size:clamp(22px,5.5vw,30px);line-height:1.2;color:var(--ink);font-weight:400}
.greet-sub{display:flex;align-items:center;gap:8px;margin:0 0 22px;font-size:14px;color:var(--mute)}
.nudge-ico{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:50%;background:var(--acc);color:var(--onacc)}
/* ===== Layout das seções (leitura da esquerda para a direita, botões alinhados) ===== */
.btn-row{display:grid;gap:12px;align-items:stretch;justify-items:stretch}
.btn-row>.btn-ui{width:100%}
@media(min-width:640px){.btn-row{grid-template-columns:repeat(auto-fit,minmax(200px,1fr));max-width:540px}.btn-row>.btn-ui{white-space:nowrap}.btn-row>.btn-ui:first-child:nth-last-child(n+3){grid-column:1/-1}}
.btn-col{display:grid;gap:12px;max-width:520px}.btn-col>.btn-ui{width:100%}
.hero-facts{display:grid;grid-template-columns:1fr;gap:12px;margin:0;padding:14px 18px;border-radius:22px;max-width:480px}
.hero-facts>div{min-width:0}
.hero-facts>div+div{padding-top:12px;border-top:1px solid var(--line)}
@media(min-width:440px){.hero-facts{grid-template-columns:repeat(2,minmax(0,1fr));gap:0}.hero-facts>div{padding-right:12px}.hero-facts>div+div{padding:0 0 0 16px;border-top:0;border-left:1px solid var(--line)}}
.hero-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:28px}
.hero-side{display:none}.hero-photo-m{width:76px;height:76px;padding:3px;border-radius:50%;margin-bottom:18px;background:rgba(255,255,255,.7);box-shadow:0 0 0 1px var(--line),0 8px 24px rgba(22,20,18,.12)}.hero-photo-m img{object-position:50% 30%}@media(min-width:960px){.hero-photo-m{display:none}}
@media(min-width:960px){.hero-grid{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:44px;align-items:center}.hero-side{display:block}}
.pkg-grid{display:grid;grid-template-columns:1fr;gap:12px}
@media(min-width:860px){.pkg-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}}
.wiz-shell{display:grid;grid-template-columns:1fr;gap:28px}
.wiz-aside{display:none}
@media(min-width:960px){.wiz-shell.with-aside{grid-template-columns:minmax(0,1.25fr) minmax(0,.75fr);align-items:start;gap:32px}.wiz-aside{display:block;position:sticky;top:88px}}
.hero-facts dt{font-size:13px;line-height:1.3;color:var(--mute)}
.hero-facts dd{margin:4px 0 0;display:flex;flex-wrap:wrap;align-items:center;column-gap:8px;font:500 20px/1.2 var(--f-serif),'Fraunces',Georgia,serif;color:var(--ink);white-space:normal}
.hero-facts .dot{flex:none}
.hero-facts-sub{display:block;width:100%;margin-top:4px;font:600 12px/1.2 var(--f-sans),'Poppins',sans-serif;color:var(--ok)}
.how-line{list-style:none;margin:0;padding:0;display:grid}
.how-line>li{position:relative;padding-bottom:28px}
.how-line>li:last-child{padding-bottom:0}
.how-line>li:not(:last-child)::before{content:'';position:absolute;left:17px;top:42px;bottom:6px;width:1.5px;background:var(--line)}
.how-row{display:grid;grid-template-columns:36px minmax(0,1fr);gap:16px;align-items:start}
.how-line .how-n{width:36px;height:36px;margin:0}
@media(min-width:768px){.how-line{grid-template-columns:repeat(3,minmax(0,1fr));gap:32px}.how-line>li{padding:0}.how-line>li::before{display:none}.how-row{grid-template-columns:1fr;gap:14px}}
.how-note{display:flex;align-items:flex-start;gap:12px;margin-top:28px;padding:14px 16px;border-radius:18px;font-size:15px;line-height:1.5}
.how-note svg{margin-top:2px;color:var(--ok)}
.quiz-inline{display:grid;gap:12px;padding:16px 18px;border-radius:22px;margin-bottom:20px}
.quiz-inline .btn-ui{width:100%}
@media(min-width:640px){.quiz-inline{grid-template-columns:minmax(0,1fr) auto;align-items:center}.quiz-inline .btn-ui{width:auto}}
.rec-slot{display:grid;gap:12px;padding:16px;border-radius:20px}
.rec-slot .btn-ui{width:100%}
@media(min-width:480px){.rec-slot{grid-template-columns:minmax(0,1fr) auto;align-items:center}.rec-slot .btn-ui{width:auto}}
.rev-grid{display:grid;gap:14px}
@media(min-width:768px){.rev-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.rev-card{display:flex;flex-direction:column;gap:14px;margin:0}
.rev-card blockquote{margin:0;flex:1}
.rev-stars{display:flex;gap:3px;color:var(--warn)}
.rev-by{display:flex;align-items:center;gap:12px;padding-top:14px;border-top:1px solid var(--line)}
.about{display:grid;gap:24px}
.about-photo{border-radius:24px;overflow:hidden;aspect-ratio:1/1;width:100%;max-width:340px;box-shadow:0 0 0 1px var(--line)}
.about-photo img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 50%}
@media(min-width:768px){.about{gap:40px;grid-template-columns:minmax(0,320px) minmax(0,1fr);align-items:center}.about-photo{max-width:none}}
.about-facts{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.about-facts li{display:grid;grid-template-columns:18px minmax(0,1fr);gap:12px;align-items:start;font-size:15px;line-height:1.5}
.about-facts svg{margin-top:2px;color:var(--mute)}
.pre-pick{display:flex;align-items:center;gap:10px;padding:12px 16px;border-radius:16px;margin-bottom:16px;font-weight:600;font-size:15px;background:color-mix(in srgb,var(--ok) 12%,transparent);border:1px solid color-mix(in srgb,var(--ok) 35%,transparent)}
.pay-note{padding:16px 18px;border-radius:20px;margin:0}
.pkg-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;margin-top:12px}.hero-line{font-size:15px;line-height:1.5;color:var(--mute);margin:0}
.g-2 .chip-ui.on{background:color-mix(in srgb,var(--ok) 13%,var(--surf));color:var(--ink);border-color:color-mix(in srgb,var(--ok) 55%,transparent);box-shadow:none;font-weight:700}
.wiz-nav{grid-template-columns:minmax(0,1fr) minmax(0,1.6fr)}
.wiz-nav .btn-ui{white-space:nowrap}
.hero-photo-mob{width:100%;aspect-ratio:4/3;max-height:320px;border-radius:24px;overflow:hidden;margin-bottom:22px;box-shadow:0 0 0 1px var(--line),0 18px 40px -24px rgba(22,20,18,.35)}.hero-photo-mob img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 38%}@media(min-width:960px){.hero-photo-mob{display:none}}
.hero-chips{list-style:none;padding:0;margin:0 0 22px;display:flex;flex-wrap:wrap;gap:8px}.hero-chips li{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;border:1px solid var(--line);font-size:14px;font-weight:600;background:color-mix(in srgb,var(--surf) 70%,transparent)}
.hero-next{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--mute);margin:0}
.show-grid{display:grid;gap:16px}@media(min-width:860px){.show-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.show-card{height:100%;display:flex;flex-direction:column;gap:12px;padding:24px;border-radius:24px;border-top:3px solid var(--c);overflow:hidden}.show-img{display:block;width:calc(100% + 48px);max-width:none;margin:-24px -24px 4px;aspect-ratio:3/2;object-fit:cover}.slides{position:relative;width:100%;height:100%}.slides{overflow:hidden;background:#161412}.slides img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.2s ease;filter:grayscale(.45) sepia(.22) contrast(1.06) brightness(.86)}.slides-tint{position:absolute;inset:0;background:linear-gradient(180deg,rgba(22,20,18,.05) 30%,rgba(22,20,18,.78) 100%),rgba(47,107,79,.10);mix-blend-mode:multiply;pointer-events:none}.slides-cap{position:absolute;left:0;right:0;bottom:0;padding:18px 20px 16px;color:#F6F3EE;display:flex;flex-direction:column;gap:6px}.slides-cap p{font-size:26px;line-height:1.1;margin:0;letter-spacing:-.01em}.slides-brand{font-size:12px;font-weight:600;opacity:.85}.slides-dots{display:flex;gap:5px;margin-top:4px}.slides-dots i{width:16px;height:3px;border-radius:2px;background:rgba(246,243,238,.35)}.slides-dots i.on{background:#F6F3EE}.show-img{filter:grayscale(.45) sepia(.22) contrast(1.06) brightness(.9)}.slides img.on{opacity:1}@media (prefers-reduced-motion:reduce){.slides img{transition:none}}
.show-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.show-ico{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;color:var(--c);background:color-mix(in srgb,var(--c) 14%,transparent)}
.show-tag{font-size:12px;font-weight:700;padding:5px 10px;border-radius:999px;color:var(--c);background:color-mix(in srgb,var(--c) 12%,transparent)}
.show-for{font-weight:600;font-size:15px;line-height:1.45;margin:0}
.show-flow{list-style:none;margin:0;padding:0;display:grid;gap:8px;flex:1;align-content:start}.show-flow li{display:grid;grid-template-columns:16px minmax(0,1fr);gap:8px;font-size:14px;line-height:1.45;color:var(--mute)}.show-flow svg{margin-top:3px;color:var(--c)}
.show-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;padding-top:14px;border-top:1px solid var(--line)}
.arrive-grid{list-style:none;margin:0;padding:0;display:grid;gap:12px}@media(min-width:768px){.arrive-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.arrive-item{display:grid;grid-template-columns:44px minmax(0,1fr);gap:14px;align-items:start;padding:18px;border-radius:20px}
.arrive-ico{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:color-mix(in srgb,var(--ok) 12%,transparent);color:var(--ok)}
.book-head{margin-bottom:28px}
.hero-rev{display:inline-flex;align-items:center;gap:6px;min-height:44px;margin-top:10px;font-size:15px}
.ask-ui{min-height:56px}
.ask-own{border-style:dashed}
.end-card{padding:28px 22px;border-radius:28px}
.pay-step{padding:20px;border-radius:22px}
.wiz-top{display:grid;gap:8px}
.wiz-bar{height:4px;border-radius:99px;background:var(--line);overflow:hidden}
.wiz-bar span{display:block;height:100%;border-radius:inherit;background:var(--acc);transition:width .35s ease}
.wiz-nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:24px}
@media(min-width:640px){.wiz-nav{max-width:520px}}
.wiz-nav .btn-ui{width:100%}
.pay-h{font:500 21px/1.25 var(--f-serif),'Fraunces',Georgia,serif;margin:0 0 4px}
.mp-field{display:block;width:100%;min-height:56px;border-radius:18px;background:var(--surf);border:1.5px solid var(--line);overflow:hidden}
.mp-field iframe{width:100%;height:56px;border:0;display:block}
.mp-field:focus-within{border-color:var(--acc);box-shadow:0 0 0 3px var(--rg)}
.mp-3ds{width:100%;height:480px;border:0;border-radius:18px;background:var(--surf)}
@media(max-width:640px){.mp-3ds{height:440px}}
.row-v{min-width:0;max-width:64%;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
@media(min-width:640px){.end-card{padding:40px}}
`;

interface Booking {
  name: string; whatsapp: string; locType: 'studio' | 'home'; cep: string; street: string; number: string; comp: string; bairro: string;
  date: Date | null; time: string; packageId: string;
  incense: boolean; music: boolean;
}

export default function App() {
  // Idioma e tema começam iguais no servidor e no navegador (pt e escuro) e são lidos depois que a página
  // monta. Ler o localStorage já no início deixava o HTML do servidor escuro e o React não corrigia.
  const [lang, setLang] = useState<Lang>('pt');
  const [theme, setTheme] = useState<Theme>('light');
  const [discreet, setDiscreet] = useState(false);
  const [prefsReady, setPrefsReady] = useState(false);
  useEffect(() => {
    const l = store.get('thaly_lang');
    if (l === 'en' || l === 'es') setLang(l);
    // O site abre no modo claro. Só quem trocou de tema depois disso (chave nova) mantém a escolha.
    const st = store.get('thaly_theme2');
    const th: Theme = st === 'dark' ? 'dark' : 'light';
    setTheme(th);
    setPrefsReady(true);
  }, []);
  const t = (k: string) => T[lang][k] ?? T.pt[k] ?? k;

  const [phase, setPhase] = useState<Phase>('loading');
  const [profileOpen, setProfileOpen] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [ask, setAsk] = useState<{ q: string; k: number } | null>(null);
  // Liquid Glass: o brilho do vidro acompanha o dedo ou o mouse (sem movimento se a pessoa pediu menos animação)
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('.glass-ui,.btn-g,.btn-icon,.btn-round,.bar,.aic-launch') as HTMLElement | null;
      if (!el) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
        el.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
      });
    };
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerdown', move, { passive: true });
    return () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerdown', move); cancelAnimationFrame(raf); };
  }, []);
  const [offer, setOffer] = useState<Offer>('single');
  const [reviewed, setReviewed] = useState(false);
  // Reserva em telas: 1 sessão, 2 formato, 3 onde e quando, 4 conferir e enviar
  const [view, setView] = useState<1 | 2 | 3 | 4>(1);
  const [done, setDone] = useState(false);
  const [sentLink, setSentLink] = useState('');
  const [isReturning, setIsReturning] = useState(() => store.get('thaly_returning_final') === 'yes');
  const [touched, setTouched] = useState(false);
  const [toast, setToast] = useState('');
  const [doc, setDoc] = useState<DocId | null>(null);
  const [now, setNow] = useState(() => spNow());
  const [showBar, setShowBar] = useState(false);
  const [coupon, setCoupon] = useState({ input: '', applied: '', value: 0, error: '' });
  const [ageOk, setAgeOk] = useState(false);
  const [healthOk, setHealthOk] = useState(false);
  const [sendErr, setSendErr] = useState('');
  // Pagamento criado (Pix ou cartão — o nome `pix` é histórico: antes só
  // existia Pix). No cartão, qr/copia ficam vazios e valem metodo,
  // parcelas, parcelaValor e, quando o banco pede 3DS, authUrl/authCreq.
  const [pix, setPix] = useState<{
    paymentId: string; qr: string; copia: string; total: number; sinal: number; expira: string;
    metodo?: 'pix' | 'cartao'; tipoCartao?: string | null; parcelas?: number; parcelaValor?: number;
    authUrl?: string | null; authCreq?: string | null;
  } | null>(null);
  // Método escolhido no passo 4 (Pix ou cartão). O cartão usa os campos
  // seguros do MercadoPago.js — ver o bloco no topo do arquivo.
  const [metodo, setMetodo] = useState<'pix' | 'cartao'>('pix')
  const [cartaoPronto, setCartaoPronto] = useState(false) // SDK carregado + campos montados
  const [cartaoErro, setCartaoErro] = useState('')
  const [cartaoTipos, setCartaoTipos] = useState<MpPaymentMethod[]>([]) // crédito/débito do BIN
  const [cartaoTipo, setCartaoTipo] = useState<'credit_card' | 'debit_card' | null>(null)
  const [cartaoBandeira, setCartaoBandeira] = useState('') // payment_method_id: visa, master, debvisa...
  const [cartaoEmissor, setCartaoEmissor] = useState<number | null>(null)
  const [cartaoParcelas, setCartaoParcelas] = useState<MpPayerCost[]>([]) // payer_costs REAIS do MP
  const [cartaoParcela, setCartaoParcela] = useState(1)
  const [cartaoNome, setCartaoNome] = useState('')
  const [cartaoCpf, setCartaoCpf] = useState('')
  const [cartaoEnviando, setCartaoEnviando] = useState(false)
  const mpRef = useRef<MpInstance | null>(null)
  const mpCamposRef = useRef<MpField[]>([])
  const mpBinRef = useRef('')
  const desafioFormRef = useRef<HTMLFormElement>(null)
  const [pixErr, setPixErr] = useState('');
  const [pixGerando, setPixGerando] = useState(false);
  const [pixPago, setPixPago] = useState(false);
  const [pixVerificando, setPixVerificando] = useState(false);
  const [gateErr, setGateErr] = useState('');
  const [optIn, setOptIn] = useState(false);
  const [hp, setHp] = useState('');
  const [busy, setBusy] = useState<Busy>([]);
  const [liveCal, setLiveCal] = useState(false);
  const [quiz, setQuiz] = useState<{ step: number; need: string; first: string; freq: string }>({ step: 0, need: '', first: '', freq: '' });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [nudge, setNudge] = useState(false);
  const deepLink = useRef<{ pkg: string; coupon: string; book: boolean } | null>(null);
  const [data, setData] = useState<Booking>({
    name: '', whatsapp: '', locType: 'studio', cep: '', street: '', number: '', comp: '', bairro: '',
    date: null, time: '', packageId: '',
    incense: true, music: true,
  });
  const set = (patch: Partial<Booking>) => setData((p) => ({ ...p, ...patch }));

  const narr = useNarrator(lang);

  const bookRef = useRef<HTMLDivElement>(null);
  const s3Ref = useRef<HTMLDivElement>(null);
  const s4Ref = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (m: string) => {
    setToast(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3500);
  };
  const scrollToRef = (r: Ref<HTMLDivElement>, ms = 140) => setTimeout(() => r.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), ms);
  const goBook = () => scrollToRef(bookRef, 30);
  const firstView = useRef(true);
  useEffect(() => { if (firstView.current) { firstView.current = false; return; } scrollToRef(bookRef, 30); }, [view]);

  useEffect(() => {
    let reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* */ }
    try {
      const q = new URLSearchParams(window.location.search);
      const pkgQ = SLUG_TO_PKG[(q.get('sessao') || '').toLowerCase()] || '';
      const couponQ = (q.get('cupom') || '').trim().toUpperCase();
      if (pkgQ || couponQ || q.has('agendar')) deepLink.current = { pkg: pkgQ, coupon: couponQ, book: true };
    } catch { /* */ }
    const onboarded = store.get('thaly_onboard_final') === 'yes';
    // Sem espera artificial: abre assim que o navegador terminou de montar a página.
    const id = setTimeout(() => {
      if (onboarded) { setAgeOk(true); setPhase('site'); } else setPhase('welcome');
    }, 0);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/disponibilidade', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive || !j) return;
        setLiveCal(!!j.live);
        if (Array.isArray(j.busy)) {
          setBusy(
            j.busy
              .map((b: { start: string; end: string }) => [Date.parse(b.start), Date.parse(b.end)] as [number, number])
              .filter(([s, e]: [number, number]) => Number.isFinite(s) && Number.isFinite(e)),
          );
        }
      })
      .catch(() => { /* sem agenda: mantém horários padrão */ });
    load();
    const i = setInterval(load, 120000);
    return () => { alive = false; clearInterval(i); };
  }, []);
  useEffect(() => {
    if (phase === 'loading') return;
    window.scrollTo({ top: 0 });
    if (phase === 'site' && window.location.hash) {
      const hid = window.location.hash.slice(1);
      setTimeout(() => document.getElementById(hid)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    }
  }, [phase]);
  useEffect(() => { if (!prefsReady) return; store.set('thaly_lang', lang); document.documentElement.lang = LOCALE[lang]; }, [lang, prefsReady]);
  useEffect(() => { document.title = SITE_NAME; }, []);
  useEffect(() => { if (!prefsReady) return; store.set('thaly_theme2', theme); document.documentElement.dataset.theme = theme; }, [theme, prefsReady]);
  useEffect(() => { const i = setInterval(() => setNow(spNow()), 60000); return () => clearInterval(i); }, []);
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  useEffect(() => { narr.stop(); }, [data.packageId, lang, narr.stop]);
  useEffect(() => {
    if (phase !== 'site') { setShowBar(false); return undefined; }
    const onScroll = () => {
      const r = bookRef.current?.getBoundingClientRect();
      setShowBar(window.scrollY > 480 && !!r && r.top > window.innerHeight * 0.6);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [phase]);

  const chosen = data.packageId !== '';
  const pkg = useMemo(() => PACKAGES.find((p) => p.id === data.packageId) || PACKAGES[1], [data.packageId]);
  const pt = pkg.L[lang];
  const isHome = data.locType === 'home';
  const isSolo = pkg.id === 'aparo_solo';
  const offerEff: Offer = isSolo ? 'single' : offer;
  const isMonthly = offerEff === 'monthly';
  const isPack = offerEff === 'pack2' || offerEff === 'pack4' || offerEff === 'pack6';
  const hasPlan = isMonthly || isPack;
  const planId: PlanoId | null = hasPlan ? (offerEff as PlanoId) : null;
  const planSessions = planId ? PLANOS[planId].sessoes : 0;
  const planPrice = planId ? (precoPlano(planId, pkg.id) ?? pkg.price) : pkg.price;
  const offerLabel = hasPlan ? (isMonthly ? t('oMonthly') : t('plPack').replace('{n}', String(planSessions))) : t('oSingle');
  // Passos: sessão, formato (não existe para o aparo avulso), dia e nome, revisão
  const stepTotal = isSolo ? 3 : 4;
  const stepNow = view === 1 ? 1 : view === 2 ? 2 : isSolo ? view - 1 : view;
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(LOCALE[lang], o);

  const getVisualPrice = useCallback((basePrice: number, noDisc = false) => {
    let disc = 0;
    if (noDisc) disc = 0;
    else if (coupon.applied) disc = coupon.value < 1 ? Math.floor(basePrice * coupon.value) : coupon.value;
    else if (!isReturning) disc = C.FIRST;
    const finalPrice = Math.max(0, basePrice - disc);
    const pixPrice = finalPrice - Math.ceil(finalPrice * C.PIX_DISC);
    return { finalPrice, disc, pixPrice };
  }, [coupon.applied, coupon.value, isReturning]);

  const invoice = useMemo(() => {
    const dur = pkg.min;
    // Avulsa: preço da sessão menos cupom (só RELAX25). Plano: preço fixo do
    // plano, sem cupom — pago integral no Pix (sinal = total, resto 0).
    const fullUnitsPrice = hasPlan ? planPrice : pkg.price;
    const planDiscount = hasPlan ? planSessions * pkg.price - planPrice : 0;
    let discount = 0;
    if (!hasPlan && !isSolo && coupon.applied) {
      discount = coupon.value < 1 ? Math.floor(pkg.price * coupon.value) : coupon.value;
    }
    discount = Math.min(discount, pkg.price);
    const total = fullUnitsPrice - discount;
    const sinal = hasPlan ? total : Math.min(C.SIGNAL, total);
    const rest = total - sinal;
    const saved = planDiscount + discount;
    return {
      fullUnitsPrice,
      sessionPrice: fullUnitsPrice,
      planDiscount,
      discount,
      total,
      sinal,
      rest,
      dur,
      durMax: dur + (pkg.max - pkg.min),
      saved,
    };
  }, [pkg, isMonthly, planPrice, planSessions, hasPlan, isSolo, coupon.applied, coupon.value]);

  const todayKey = dateKey(now);
  const days = useMemo(() => {
    const baseDate = new Date(now);
    baseDate.setHours(0, 0, 0, 0);
    return Array.from({ length: C.DAYS }, (_, i) => {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + i);
      return { d, i };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey]);

  const slots = useMemo(() => (data.date ? buildSlots(data.date, invoice.durMax, isHome, now, busy) : []), [data.date, invoice.durMax, isHome, now, busy]);
  const availableCount = slots.filter((s) => s.ok).length;
  const endTime = data.time ? fromMin(toMin(data.time) + invoice.dur) : '';
  const endMax = data.time ? fromMin(toMin(data.time) + invoice.durMax) : '';
  const ranged = invoice.durMax > invoice.dur;
  useEffect(() => { if (data.time && !slots.some((s) => s.t === data.time && s.ok)) set({ time: '' }); }, [slots, data.time]);

  const nextFree = useMemo(() => {
    const baseDate = new Date(now);
    baseDate.setHours(0, 0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + k);
      const s = buildSlots(d, pkg.max, isHome, now, busy).find((x) => x.ok);
      if (s) return { d, t: s.t, k };
    }
    return null;
  }, [now, pkg.max, isHome, busy]);

  const zapDigitos = data.whatsapp.replace(/\D/g, '');
  const errors = {
    name: data.name.trim().length < 3 ? t('nameErr') : '',
    // WhatsApp OPCIONAL: vazio passa; preenchido tem que ser válido.
    whatsapp: zapDigitos.length > 0 && (zapDigitos.length < 10 || zapDigitos.length > 11) ? t('waZapErr') : '',
    date: !data.date ? t('dateErr') : '',
    time: data.date && !data.time ? t('timeErr') : '',
    address: isHome && !(data.street && data.number && data.bairro) ? t('addrErr') : '',
  };
  const step3Valid = !errors.name && !errors.whatsapp && !!data.date && !!data.time && !errors.address;

  const selectCouponCode = (rawCode: string) => {
    const code = rawCode.trim().toUpperCase().slice(0, 30);
    if (!code) return;
    const v = C.COUPONS[code] || 0;
    if (v > 0) {
      vibrate([20, 40]);
      setCoupon({ input: '', applied: code, value: v, error: '' });
      showToast(`${t('couponOk')} (${code})`);
    } else {
      vibrate(50);
      setCoupon((c) => ({ ...c, error: t('couponBad') }));
    }
  };

  const clearCoupon = () => {
    vibrate(10);
    setCoupon({ input: '', applied: '', value: 0, error: '' });
  };

  const copyPix = async () => { const ok = await copyText(C.PIX_KEY); showToast(ok ? t('pixCopied') : `Pix: ${C.PIX_KEY}`); };

  const handleCep = async (val: string) => {
    const masked = maskCEP(val);
    set({ cep: masked });
    if (masked.length === 9) {
      try {
        const res = await fetch(`https://viacep.com.br/ws/${masked.replace('-', '')}/json/`);
        if (!res.ok) throw new Error('CEP fetch fail');
        const j = await res.json();
        if (!j.erro) { setData((p) => ({ ...p, street: j.logradouro || p.street, bairro: j.bairro || p.bairro })); setTimeout(() => numberRef.current?.focus(), 150); }
        else showToast(t('cepFail'));
      } catch { showToast(t('cepFail')); }
    }
  };

  const pickPkg = (id: string) => {
    if (id === 'aparo_solo') { openAparoWa(); return; }
    vibrate(15);
    if (id !== data.packageId) safeTrack('sessao_escolhida', { sessao: id });
    const chosenPkg = PACKAGES.find((p) => p.id === id) || PACKAGES[1];
    if (!data.date) {
      const baseDate = new Date(now);
      baseDate.setHours(0, 0, 0, 0);
      for (let k = 0; k < 4; k++) {
        const d = new Date(baseDate);
        d.setDate(d.getDate() + k);
        const s = buildSlots(d, chosenPkg.max, isHome, now, busy).find((x) => x.ok);
        if (s) {
          set({ packageId: id, date: d, time: s.t });
          return;
        }
      }
    }
    set({ packageId: id });
  };
  const chooseFromShow = (id: string) => { if (id === 'aparo_solo') { openAparoWa(); return; } pickPkg(id); safeTrack('vitrine_escolha', { sessao: id }); setView(2); goBook(); };
  const packIdForN = (n: number): PlanoId => (n === 4 ? 'pack4' : n === 6 ? 'pack6' : 'pack2');
  const openPlan = (pkgId: string | null, plan: PlanoId) => {
    // Plano abre o wizard (nunca o WhatsApp): com sessão, vai direto ao
    // passo 2 com o plano já escolhido; sem sessão, começa no passo 1 e o
    // plano fica pré-selecionado para a sessão que a pessoa escolher.
    // pickPkg não zera o offer, então a pré-seleção sobrevive à escolha.
    if (pkgId) { pickPkg(pkgId); setOffer(plan); setView(2); }
    else { setOffer(plan); setView(1); }
    safeTrack('plano_abrir', { sessao: pkgId ?? '', plano: plan });
    goBook();
  };
  const pickOffer = (o: Offer) => { vibrate(20); setOffer(o); goBook(); };

  const mapsLink = () => {
    if (!isHome) return '';
    const query = [clean(data.street), clean(data.number), clean(data.bairro), data.cep, 'São Paulo - SP'].filter(Boolean).join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  };

  // Aparo só é agendado no WhatsApp (não entra no wizard nem no checkout Pix).
  const aparoWa = () => waLink('Oi, Thalyson! Quero agendar o Aparo Masculino na Máquina (R$ 130, 40 a 60 min).');
  const openAparoWa = () => { const w = window.open(aparoWa(), '_blank'); if (!w) window.location.href = aparoWa(); };

  // WhatsApp SÓ depois do pagamento aprovado: confirmação final com tudo
  // descrito (sessão, plano ou avulsa, dia, horário, local com endereço,
  // nome, total e valor pago). Nunca é o canal de fechar a compra.
  const whatsappLink = () => {
    const dStr = data.date ? data.date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) : '';
    const pk = pkg.L.pt;
    const fullAddr = `${clean(data.street)}, ${clean(data.number)}${data.comp ? ' - ' + clean(data.comp) : ''} - ${clean(data.bairro)}${data.cep ? ` (CEP ${data.cep})` : ''}`;
    const locTxt = isHome ? `No meu endereço: ${fullAddr}` : 'Na sua suíte (Bela Vista)';
    if (pixPago && pix) {
      let m = `Oi, Thalyson! Sou ${clean(data.name)} e confirmei meu agendamento:\n\n`;
      m += `• Sessão: ${pk.title} (${invoice.dur} min)\n`;
      if (hasPlan) m += pix.metodo === 'cartao'
        ? `• Plano: ${offerLabel} — ${money(pix.total)} pago no cartão${(pix.parcelas ?? 1) > 1 ? ` (${pix.parcelas}x de ${money(pix.parcelaValor ?? pix.sinal)})` : ''}${isMonthly ? ' (1 sessão por mês)' : ` (${planSessions} sessões, esta é a 1ª)`}\n`
        : `• Plano: ${offerLabel} — ${money(pix.total)} pago no Pix${isMonthly ? ' (1 sessão por mês)' : ` (${planSessions} sessões, esta é a 1ª)`}\n`;
      else m += `• Formato: Avulsa\n`;
      m += `• Quando: ${dStr} às ${data.time}\n`;
      m += `• Onde: ${locTxt}\n`;
      if (isHome) m += `• Mapa: ${mapsLink()}\n`;
      m += `• Nome: ${clean(data.name)}\n`;
      m += `• Total: ${money(pix.total)}\n`;
      m += pix.metodo === 'cartao'
        ? `• Pago no cartão: ${money(pix.sinal)}${(pix.parcelas ?? 1) > 1 ? ` (${pix.parcelas}x de ${money(pix.parcelaValor ?? pix.sinal)})` : ' (à vista)'}\n`
        : `• Pago no Pix: ${money(pix.sinal)}\n`;
      if (!hasPlan && invoice.rest > 0) m += `• Restante após a sessão: ${money(invoice.rest)}\n`;
      if (coupon.applied) m += `• Cupom ${coupon.applied} aplicado.\n`;
      m += `Me confirma o horário?`;
      return waLink(m);
    }
    return waLink(t('chatMsg'));
  };

  const googleCalendarLink = () => {
    if (!data.date || !data.time) return '';
    const startMin = toMin(data.time);
    const endMinTotal = startMin + invoice.dur;
    const startDay = dateKey(data.date).replace(/-/g, '');
    const endDate = new Date(data.date);
    endDate.setDate(endDate.getDate() + Math.floor(endMinTotal / 1440));
    const endDay = dateKey(endDate).replace(/-/g, '');
    const startDateTime = `${startDay}T${data.time.replace(':', '')}00`;
    const endDateTime = `${endDay}T${fromMin(endMinTotal % 1440).replace(':', '')}00`;
    const text = encodeURIComponent(`Massagem: ${pkg.L.pt.title} - Thalyson`);
    const hygieneNote = isHome ? 'Estar já de banho tomado quando o massagista chegar.' : 'Ir já de banho tomado.';
    const details = encodeURIComponent(hasPlan ? `${offerLabel}: ${money(invoice.total)} ${pix?.metodo === 'cartao' ? 'pago no cartão' : 'pago no Pix'}. ${hygieneNote}` : `Total: ${money(invoice.total)}. Sinal: ${money(invoice.sinal)} ${pix?.metodo === 'cartao' ? 'no cartão' : `via Pix (${C.PIX_KEY})`}. Restante após a sessão: ${money(invoice.rest)}. ${hygieneNote}`);
    const location = encodeURIComponent(isHome ? `${data.street}, ${data.number} - ${data.bairro}, São Paulo` : 'Bela Vista, São Paulo - SP');
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${startDateTime}/${endDateTime}&details=${details}&location=${location}&ctz=America/Sao_Paulo`;
  };

  const goReview = () => {
    if (!chosen) { showToast(t('s1')); goBook(); return; }
    if (!step3Valid) { vibrate(50); setTouched(true); showToast(t('fill')); return; }
    vibrate(30); setReviewed(true); setView(4);
    safeTrack('revisar_valores', { sessao: pkg.id, plano: offerEff, local: data.locType });
  };

  const gerarPix = async () => {
    if (!step3Valid) { setTouched(true); showToast(t('fill')); setView(3); return; }
    if (!healthOk) { vibrate(50); setSendErr(t('needHealth')); document.getElementById('health-ok')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (!ageOk) { vibrate(50); setSendErr(t('needAge')); return; }
    if (!data.date || !data.time) return;
    setSendErr(''); setPixErr(''); setPixGerando(true);
    try {
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessao: pkg.id,
          data: dateKey(data.date),
          hora: data.time,
          nome: data.name.trim(),
          whatsapp: zapDigitos,
          ...(hasPlan ? { plano: planId } : {}),
          ...(!hasPlan && coupon.applied ? { cupom: coupon.applied } : {}),
        }),
      });
      const j = (await r.json()) as { paymentId?: string; qrCodeBase64?: string; copiaECola?: string; total?: number; valorSinal?: number; expiraEm?: string; erro?: string };
      if (!r.ok || !j.paymentId || !j.qrCodeBase64 || !j.copiaECola) { setPixErr(j.erro ?? t('pixErr')); return; }
      setPix({ paymentId: j.paymentId, qr: j.qrCodeBase64, copia: j.copiaECola, total: j.total ?? invoice.total, sinal: j.valorSinal ?? invoice.sinal, expira: j.expiraEm ?? '', metodo: 'pix' });
      safeTrack('pix_gerado', { sessao: pkg.id, plano: planId ?? 'avulsa', valor: j.valorSinal ?? invoice.sinal });
    } catch {
      setPixErr(t('pixErr'));
    } finally {
      setPixGerando(false);
    }
  };

  // --- Cartão (Checkout Transparente) ------------------------------------
  // Limpa tudo que depende do BIN digitado (bandeira, tipo, parcelas).
  const limparCartao = useCallback(() => {
    mpBinRef.current = '';
    setCartaoTipos([]); setCartaoTipo(null); setCartaoBandeira(''); setCartaoEmissor(null);
    setCartaoParcelas([]); setCartaoParcela(1); setCartaoErro('');
  }, []);

  // Escolhe o método (crédito ou débito) de um BIN já detectado e carrega
  // as parcelas REAIS do MP (crédito) ou fixa 1x (débito).
  const escolherMetodoBin = async (mp: MpInstance, metodoBin: MpPaymentMethod, bin: string) => {
    setCartaoTipo(metodoBin.payment_type_id as 'credit_card' | 'debit_card');
    setCartaoBandeira(metodoBin.id);
    setCartaoEmissor(metodoBin.issuer ? metodoBin.issuer.id : null);
    setCartaoParcelas([]); setCartaoParcela(1);
    if (metodoBin.additional_info_needed?.includes('issuer_id')) {
      try {
        const emissores = await mp.getIssuers({ paymentMethodId: metodoBin.id, bin });
        if (emissores.length > 0) setCartaoEmissor(emissores[0].id);
      } catch { /* fica o emissor do método */ }
    }
    if (metodoBin.payment_type_id === 'credit_card') {
      try {
        const lista = await mp.getInstallments({ amount: invoice.sinal, bin, paymentTypeId: 'credit_card' });
        const custos = lista[0]?.payer_costs ?? [];
        if (custos.length === 0) { setCartaoErro(t('cardInstErr')); return; }
        setCartaoParcelas(custos);
        setCartaoParcela(1);
      } catch {
        setCartaoErro(t('cardInstErr'));
      }
    } else {
      // Débito: à vista — uma única "parcela" com o valor cheio.
      setCartaoParcelas([{ installments: 1, installment_amount: invoice.sinal, total_amount: invoice.sinal, recommended_message: '' }]);
      setCartaoParcela(1);
    }
  };

  // BIN digitado no campo seguro: descobre a bandeira e o tipo (crédito
  // e/ou débito) e carrega as parcelas. O número do cartão nunca sai do
  // iframe do MP — aqui só chega o BIN.
  const aoMudarBin = useCallback(async (bin: string) => {
    if (!bin || bin === mpBinRef.current) return;
    mpBinRef.current = bin;
    setCartaoTipos([]); setCartaoTipo(null); setCartaoBandeira(''); setCartaoEmissor(null);
    setCartaoParcelas([]); setCartaoParcela(1); setCartaoErro('');
    const mp = mpRef.current;
    if (!mp) return;
    try {
      const { results } = await mp.getPaymentMethods({ bin });
      const validos = (results ?? []).filter((r) => r.payment_type_id === 'credit_card' || r.payment_type_id === 'debit_card');
      if (validos.length === 0) { setCartaoErro(t('cardBrandErr')); return; }
      setCartaoTipos(validos);
      // Prefere crédito (permite parcelar); se o cartão só tem débito, vai de débito à vista.
      const escolhido = validos.find((r) => r.payment_type_id === 'credit_card') ?? validos[0];
      await escolherMetodoBin(mp, escolhido, bin);
    } catch {
      setCartaoErro(t('cardBrandErr'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice.sinal]);

  // Cartão múltiplo (crédito + débito): o cliente escolhe o tipo.
  const escolherTipoCartao = (tipo: 'credit_card' | 'debit_card') => {
    const mp = mpRef.current;
    if (!mp) return;
    const alvo = cartaoTipos.find((r) => r.payment_type_id === tipo);
    if (!alvo) return;
    void escolherMetodoBin(mp, alvo, mpBinRef.current);
  };

  // Monta os campos seguros do cartão quando a aba Cartão abre no passo 4.
  // Os divs mp-card-number/expiry/cvv só existem nesse estado — o efeito
  // roda depois do render, então eles já estão no DOM.
  useEffect(() => {
    if (metodo !== 'cartao' || view !== 4 || !reviewed || pix) return undefined;
    // A aba Cartão só existe com a chave pública (o seletor não a mostra
    // sem ela), então aqui a chave sempre existe — sem estado de "cartão
    // indisponível" no ar.
    let vivo = true;
    setCartaoErro('');
    carregarMpJs()
      .then(() => {
        if (!vivo || !window.MercadoPago) return;
        const mp = new window.MercadoPago(MP_PUBLIC_KEY, { locale: 'pt-BR' });
        mpRef.current = mp;
        const estilo = { fontSize: '17px', color: '#161412', fontFamily: 'inherit' };
        const num = mp.fields.create('cardNumber', { placeholder: '0000 0000 0000 0000', style: estilo }).mount('mp-card-number');
        const exp = mp.fields.create('expirationDate', { placeholder: 'MM/AA', style: estilo }).mount('mp-card-expiry');
        const cvv = mp.fields.create('securityCode', { placeholder: 'CVV', style: estilo }).mount('mp-card-cvv');
        mpCamposRef.current = [num, exp, cvv];
        num.on('binChange', (d) => { void aoMudarBin(d.bin); });
        if (vivo) setCartaoPronto(true);
      })
      .catch(() => { if (vivo) setCartaoErro(t('cardLoadErr')); });
    return () => {
      vivo = false;
      for (const c of mpCamposRef.current) { try { c.unmount(); } catch { /* campo já saiu */ } }
      mpCamposRef.current = [];
      mpRef.current = null;
      setCartaoPronto(false);
    };
  }, [metodo, view, reviewed, pix, aoMudarBin]);

  // Desafio 3DS: o MP devolve authUrl + authCreq; o desafio é um POST do
  // navegador para o banco, dentro do iframe mp-3ds-frame. O form é
  // enviado sozinho quando aparece na tela.
  useEffect(() => {
    if (pix?.authUrl && pix?.authCreq) desafioFormRef.current?.submit();
  }, [pix?.authUrl, pix?.authCreq]);

  // Cria o token no navegador (MercadoPago.js) e cobra no servidor.
  // O token é o único dado do cartão que sai daqui — número, validade e
  // CVV ficam nos iframes do MP e nunca chegam neste fetch.
  const pagarCartao = async () => {
    if (!step3Valid) { setTouched(true); showToast(t('fill')); setView(3); return; }
    if (!healthOk) { vibrate(50); setSendErr(t('needHealth')); document.getElementById('health-ok')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (!ageOk) { vibrate(50); setSendErr(t('needAge')); return; }
    if (!data.date || !data.time) return;
    const cpfDigitos = cartaoCpf.replace(/\D/g, '');
    if (cpfDigitos.length !== 11) { setPixErr(t('cardCpfErr')); return; }
    if (cartaoNome.trim().length < 2) { setPixErr(t('cardNameErr')); return; }
    if (!cartaoBandeira || !cartaoTipo) { setPixErr(t('cardBrandErr')); return; }
    if (cartaoTipo === 'credit_card' && cartaoParcelas.length === 0) { setPixErr(t('cardInstErr')); return; }
    const mp = mpRef.current;
    if (!mp) { setPixErr(t('cardLoadErr')); return; }
    setSendErr(''); setPixErr(''); setCartaoEnviando(true);
    try {
      let token: { id: string };
      try {
        token = await mp.fields.createCardToken({
          cardholderName: cartaoNome.trim(),
          identificationType: 'CPF',
          identificationNumber: cpfDigitos,
        });
      } catch {
        setPixErr(t('cardTokenErr'));
        return;
      }
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessao: pkg.id,
          data: dateKey(data.date),
          hora: data.time,
          nome: data.name.trim(),
          whatsapp: zapDigitos,
          ...(hasPlan ? { plano: planId } : {}),
          ...(!hasPlan && coupon.applied ? { cupom: coupon.applied } : {}),
          metodo: 'cartao',
          cardToken: token.id,
          parcelas: cartaoParcela,
          paymentMethodId: cartaoBandeira,
          ...(cartaoEmissor !== null ? { issuerId: cartaoEmissor } : {}),
          identificationType: 'CPF',
          identificationNumber: cpfDigitos,
          cardholderName: cartaoNome.trim(),
        }),
      });
      const j = (await r.json()) as {
        paymentId?: string; status?: string; statusDetail?: string; tipoCartao?: string;
        valorCobrado?: number; parcelas?: number; parcelaValor?: number;
        total?: number; authUrl?: string | null; authCreq?: string | null; erro?: string;
      };
      if (!r.ok || !j.paymentId) { setPixErr(j.erro ?? t('cardErr')); return; }
      setPix({
        paymentId: j.paymentId, qr: '', copia: '', total: j.total ?? invoice.total,
        sinal: j.valorCobrado ?? invoice.sinal, expira: '', metodo: 'cartao',
        tipoCartao: j.tipoCartao ?? cartaoTipo, parcelas: j.parcelas ?? cartaoParcela,
        parcelaValor: j.parcelaValor ?? invoice.sinal,
        authUrl: j.authUrl ?? null, authCreq: j.authCreq ?? null,
      });
      safeTrack('cartao_gerado', { sessao: pkg.id, plano: planId ?? 'avulsa', valor: j.valorCobrado ?? invoice.sinal, parcelas: j.parcelas ?? cartaoParcela });
      // Aprovado na hora: confirma direto; senão o polling acompanha
      // (pendente, desafio 3DS) até aprovar ou recusar.
      if (j.status === 'approved') {
        setPixPago(true);
        setDone(true);
        store.set('thaly_returning_final', 'yes');
        store.del(DRAFT_KEY);
        safeTrack('cartao_aprovado', { sessao: pkg.id });
        scrollToRef(bookRef, 60);
      }
    } catch {
      setPixErr(t('cardErr'));
    } finally {
      setCartaoEnviando(false);
    }
  };

  const checarPix = useCallback(async () => {
    if (!pix || pixPago) return;
    setPixVerificando(true);
    try {
      const r = await fetch(`/api/checkout/${encodeURIComponent(pix.paymentId)}`, { cache: 'no-store' });
      if (!r.ok) return;
      const j = (await r.json()) as { status?: string };
      if (j.status === 'approved') {
        setPixPago(true);
        setDone(true);
        store.set('thaly_returning_final', 'yes');
        store.del(DRAFT_KEY);
        safeTrack('pix_aprovado', { sessao: pkg.id });
        scrollToRef(bookRef, 60);
      } else if ((j.status === 'rejected' || j.status === 'expired') && pix.metodo === 'cartao') {
        // Cartão recusado: o token é de uso único e o pagamento morreu —
        // limpa e deixa tentar outro cartão (ou o Pix) do zero.
        setPixErr(t('cardRejected'));
        setPix(null);
        limparCartao();
      }
    } catch { /* tenta de novo no próximo ciclo */ } finally {
      setPixVerificando(false);
    }
  }, [pix, pixPago, pkg.id, limparCartao]);

  const copyPixCode = async () => {
    if (!pix) return;
    const ok = await copyText(pix.copia);
    showToast(ok ? t('pixCopied2') : pix.copia);
  };

  // Mudou a escolha depois do Pix gerado: o Pix era do horário antigo, descarta e gera outro.
  const pixFirst = useRef(true);
  useEffect(() => {
    if (pixFirst.current) { pixFirst.current = false; return; }
    if (!pixPago) { setPix(null); setPixErr(''); limparCartao(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.packageId, offer, data.date, data.time, coupon.applied]);

  // Poll do pagamento a cada 5 s até aprovar (o webhook cria o atendimento; a tela só afirma quando o status vira approved).
  useEffect(() => {
    if (!pix || pixPago) return undefined;
    const id = setInterval(() => { void checarPix(); }, 5000);
    return () => clearInterval(id);
  }, [pix, pixPago, checarPix]);

  const resetBooking = () => {
    setTouched(false); setHealthOk(false); setDone(false); setReviewed(false); setOffer('single'); setView(1);
    setPix(null); setPixPago(false); setPixErr(''); setSendErr('');
    setMetodo('pix'); limparCartao(); setCartaoNome(''); setCartaoCpf('');
    setData((p) => ({ ...p, whatsapp: '', locType: 'studio', cep: '', street: '', number: '', comp: '', bairro: '', date: null, time: '', packageId: '', incense: true, music: true }));
  };
  const restart = () => {
    vibrate(15);
    if (store.get('thaly_returning_final') === 'yes') setIsReturning(true);
    resetBooking(); goBook();
  };

  const forgetMe = () => {
    ['thaly_returning_final', 'thaly_onboard_final', 'thaly_cid', 'thaly_name', DRAFT_KEY].forEach((k) => store.del(k));
    setDraft(null);
    narr.stop();
    setIsReturning(false); setAgeOk(false); setHealthOk(false); setCoupon({ input: '', applied: '', value: 0, error: '' });
    resetBooking(); setData((p) => ({ ...p, name: '', whatsapp: '' }));
    setProfileOpen(false); setPhase('welcome'); showToast(t('forgot'));
  };

  const enter = () => {
    if (!ageOk) { vibrate(50); setGateErr(t('needAgeEnter')); return; }
    vibrate(30); store.set('thaly_onboard_final', 'yes'); setPhase('site');
  };

  const dayName = (d: Date, i: number) => (i === 0 ? t('today') : i === 1 ? t('tomorrow') : fmt(d, { weekday: 'short' }).replace('.', ''));
  const greeting = now.getHours() < 12 ? t('gm') : now.getHours() < 18 ? t('ga') : t('gn');
  // Saudação do topo: usa a hora do aparelho de quem está vendo (madrugada 0h-4h59, dia 5h-11h59, tarde 12h-17h59, noite 18h-23h59)
  const [hora, setHora] = useState<number | null>(null);
  useEffect(() => { const f = () => setHora(new Date().getHours()); f(); const id = setInterval(f, 60000); return () => clearInterval(id); }, []);
  const saudacao = hora === null ? '' : hora < 5 ? t('gd') : hora < 12 ? t('gm') : hora < 18 ? t('ga') : t('gn');
  const chatLink = chosen ? waLink(t('nudgeMsg').replace('{s}', pt.title)) : waLink(t('chatMsg'));
  const onChat = () => safeTrack('duvida_whatsapp', { sessao: chosen ? pkg.id : 'nenhuma' });
  const nextLabel = nextFree ? `${nextFree.k === 0 ? t('today') : nextFree.k === 1 ? t('tomorrow') : fmt(nextFree.d, { weekday: 'long' })} ${nextFree.t}` : '';
  const minMassagePrice = useMemo(() => Math.min(...MASSAGES.map((p) => p.price)), []);
  const minVisual = getVisualPrice(minMassagePrice);
  const allReviews = HOME_REVIEWS[lang];
  const visibleReviews = showAllReviews ? allReviews : allReviews.slice(0, 3);

  // ---- Deep links (?sessao=, ?cupom=, ?agendar) aplicados quando o site abre ----
  useEffect(() => {
    if (phase !== 'site' || !deepLink.current) return;
    const dl = deepLink.current; deepLink.current = null;
    if (dl.pkg && dl.pkg !== 'aparo_solo') { pickPkg(dl.pkg); setView(2); }
    if (dl.coupon && C.COUPONS[dl.coupon]) setCoupon({ input: '', applied: dl.coupon, value: C.COUPONS[dl.coupon], error: '' });
    safeTrack('link_direto', { sessao: dl.pkg || 'nenhuma', cupom: dl.coupon || 'nenhum' });
    if (dl.book) scrollToRef(bookRef, 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ---- Rascunho: lembra sessão/dia/horário (sem nome nem endereço) por 3 dias ----
  useEffect(() => {
    if (phase !== 'site') return;
    try {
      const raw = store.get(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Draft;
      const stillValid = d && Date.now() - d.at < DRAFT_TTL && PACKAGES.some((p) => p.id === d.packageId) && (!d.date || d.date >= dateKey(spNow()));
      if (stillValid) setDraft(d); else store.del(DRAFT_KEY);
    } catch { store.del(DRAFT_KEY); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  useEffect(() => {
    if (phase !== 'site' || done || !data.packageId || draft) return;
    const d: Draft = { packageId: data.packageId, offer, date: data.date ? dateKey(data.date) : '', time: data.time, locType: data.locType, at: Date.now() };
    store.set(DRAFT_KEY, JSON.stringify(d));
  }, [phase, done, draft, data.packageId, data.date, data.time, data.locType, offer]);
  const resumeDraft = () => {
    if (!draft) return;
    const day = draft.date ? days.find((x) => dateKey(x.d) === draft.date)?.d ?? null : null;
    if (draft.packageId === 'aparo_solo') { openAparoWa(); setDraft(null); return; }
    setOffer(draft.offer === 'monthly' ? 'monthly' : 'single');
    set({ packageId: draft.packageId, date: day, time: day ? draft.time : '', locType: draft.locType });
    setDraft(null); safeTrack('rascunho_retomado', { sessao: draft.packageId }); setView(3);
  };
  const dropDraft = () => { store.del(DRAFT_KEY); setDraft(null); };
  // Pedido proposto pelo assistente de IA: preenche sessão, plano, dia e horário e leva a pessoa para o passo seguinte
  const applyChatBooking = (b: ChatBooking) => {
    const day = days.find((x) => dateKey(x.d) === b.date)?.d ?? null;
    if (!PACKAGES.some((x) => x.id === b.packageId) || !day) { showToast(t('fill')); return; }
    setDraft(null);
    if (b.packageId === 'aparo_solo') { openAparoWa(); return; }
    setOffer(b.offer === 'monthly' ? 'monthly' : 'single');
    set({ packageId: b.packageId, date: day, time: b.time, locType: b.locType });
    setView(3);
  };

  // ---- Quiz "qual sessão é pra você" ----
  const quizResult = useMemo(() => {
    if (quiz.step < 3) return null;
    const first = quiz.first === 'yes';
    const id = quiz.need === 'muscle' ? 'classica' : quiz.need === 'relax' ? 'sensitiva' : quiz.need === 'intense' ? 'completa' : 'aparo_solo';
    const p = PACKAGES.find((x) => x.id === id) || PACKAGES[1];
    const plan: Offer = quiz.freq === 'routine' && id !== 'aparo_solo' ? 'monthly' : 'single';
    const monthly = MONTHLY_PRICE[id] ?? p.price;
    return { p, plan, monthly };
  }, [quiz]);
  const answerQuiz = (patch: Partial<typeof quiz>) => {
    vibrate(12);
    setQuiz((q) => {
      const next = { ...q, ...patch, step: q.step + 1 };
      // Aparo não precisa das outras perguntas.
      if (next.need === 'aparo') return { ...next, first: 'no', freq: 'once', step: 3 };
      return next;
    });
  };
  const applyQuiz = () => {
    if (!quizResult) return;
    if (quizResult.p.id === 'aparo_solo') { openAparoWa(); return; }
    safeTrack('quiz_concluido', { sessao: quizResult.p.id, plano: quizResult.plan });
    pickPkg(quizResult.p.id); setOffer(quizResult.plan); setView(3);
  };

  // ---- Ajuda na hora certa: quem escolheu e parou, ou vai sair, recebe um convite para tirar dúvida ----
  useEffect(() => {
    if (phase !== 'site' || !chosen || reviewed || done || nudge) return undefined;
    let seen = false; try { seen = sessionStorage.getItem('thaly_nudge') === '1'; } catch { /* */ }
    if (seen) return undefined;
    const show = () => { setNudge(true); try { sessionStorage.setItem('thaly_nudge', '1'); } catch { /* */ } safeTrack('ajuda_exibida', { sessao: data.packageId }); };
    const idle = setTimeout(show, 50000);
    const onLeave = (e: MouseEvent) => { if (e.clientY <= 0) show(); };
    document.addEventListener('mouseleave', onLeave);
    return () => { clearTimeout(idle); document.removeEventListener('mouseleave', onLeave); };
  }, [phase, chosen, reviewed, done, nudge, data.packageId, data.date, data.time]);

  const renderAge = (id: string) => (
    <div className="flex items-start gap-3 text-sm leading-relaxed">
      <Checkbox id={id} checked={ageOk} onCheckedChange={setAgeOk} />
      <p>
        <Label htmlFor={id} className="lbl-chk">{t('ageA')} </Label>
        <LinkBtn onClick={() => setDoc('privacy')}>{t('privacy')}</LinkBtn>, <LinkBtn onClick={() => setDoc('terms')}>{t('terms')}</LinkBtn> {t('and')} <LinkBtn onClick={() => setDoc('refund')}>{t('refund')}</LinkBtn>.
      </p>
    </div>
  );

  if (phase === 'loading') {
    return (
      <div className="app flex flex-col items-center justify-center px-6 text-center" data-theme={theme} role="status" aria-live="polite" aria-busy="true">
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="relative" style={{ width: 176, height: 176 }}>
          <span className="ring" /><span className="ring" style={{ animationDelay: '1.2s' }} /><span className="ring" style={{ animationDelay: '2.4s' }} />
          <div className="core" style={{ display: 'grid', placeItems: 'center', background: 'var(--acc)', color: 'var(--onacc)' }}><span className="serif" style={{ fontSize: 64, lineHeight: 1 }}>T</span></div>
        </div>
        <p className="serif font-light mt-10 rise" style={{ fontSize: 'clamp(30px,7vw,44px)', letterSpacing: '-0.01em', lineHeight: 1.1, animationDelay: '.3s' }}>{SITE_NAME}</p>
        <p className="mt-3 rise text-sm c-mute" style={{ animationDelay: '.7s' }}>{t('loadMsg')}</p>
        <div className="mt-8 w-48 rounded-full overflow-hidden" style={{ height: 3, background: 'var(--line)' }}><div className="loadbar h-full" style={{ background: 'var(--acc)' }} /></div>
      </div>
    );
  }

  return (
    <div className="app" data-theme={theme} style={{ paddingBottom: showBar ? 96 : 24 }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      {toast && <div role="status" aria-live="polite" className="fixed left-1/2 -translate-x-1/2 px-6 py-3 rounded-full text-sm font-semibold text-center shadow-xl" style={{ top: 80, zIndex: 200, maxWidth: '90vw', background: 'var(--ink)', color: 'var(--bg)' }}>{toast}</div>}

      <a href="#main" className="skip">{t('skip')}</a>

      <header className="sticky top-0" style={{ zIndex: 50, background: 'color-mix(in srgb,var(--bg) 90%,transparent)', backdropFilter: 'blur(14px)', borderBottom: '1px solid var(--line)', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-5xl mx-auto px-4 py-2 flex items-center justify-between gap-2">
          <Button onClick={() => { vibrate(10); setProfileOpen(true); }} aria-label={t('openProfile')} aria-haspopup="dialog" className="btn-ui btn-ghost min-w-0 gap-3 shrink-0" style={{ paddingLeft: 4, paddingRight: 8 }}>
            <Avatar className="w-11 h-11 rounded-full shrink-0" alt="" />
            <span className="serif brand whitespace-nowrap" style={{ fontSize: 17 }}>Relaxar hoje</span>
          </Button>
          <div className="flex items-center gap-2 shrink-0">
            <div className="seg" role="group" aria-label={t('lang')}>
              {(['pt', 'en', 'es'] as Lang[]).map((l) => (
                <button key={l} type="button" aria-pressed={lang === l} aria-label={LANG_NAME[l]} onClick={() => { vibrate(10); setLang(l); }}>{l.toUpperCase()}</button>
              ))}
            </div>
            <Button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? t('srLight') : t('srDark')} title={t('theme')} className="btn-ui btn-g btn-icon">
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} />
            </Button>
          </div>
        </div>
      </header>

      <main id="main" className="max-w-5xl mx-auto px-5">
        {phase === 'welcome' && (
          <section className="max-w-xl mx-auto flex flex-col justify-center py-10" style={{ minHeight: '84vh' }} aria-labelledby="wt">
            <div className="av-frame mb-8 rise"><Avatar className="w-full h-full rounded-full text-4xl" alt="Thalyson" /></div>
            <p className="rise inline-flex items-center gap-2 text-sm font-semibold mb-4 self-start c-mute" style={{ animationDelay: '.1s' }}><Icon name="map" size={16} /> {t('badge')}</p>
            <h1 id="wt" className="serif font-light leading-[1.02] mb-5 rise" style={{ fontSize: 'clamp(46px,12vw,78px)', letterSpacing: '-0.02em', animationDelay: '.2s' }}>Relaxar hoje<br />com Thalyson</h1>
            <p className="text-lg leading-relaxed mb-8 rise c-mute" style={{ animationDelay: '.35s' }}>{t('wSub')}</p>
            <div className="rise mb-6" style={{ animationDelay: '.6s' }}>{renderAge('age-w')}</div>
            <Button onClick={enter} className="btn-ui btn-p btn-xl w-full rise" style={{ animationDelay: '.7s' }}>{t('enter')}</Button>
            {gateErr && !ageOk && <p className="err" role="alert">{gateErr}</p>}
          </section>
        )}

        {phase === 'site' && (<>
          <section className="relative pt-8 pb-14 flex flex-col justify-center" style={{ minHeight: 'calc(100svh - 76px)' }}>
            <div className="glow" aria-hidden="true" />
            <div className="relative hero-grid">
              <div className="min-w-0">
                <div className="hero-photo-mob rise"><HeroSlides alt={t('slidesAlt')} caps={[1, 2, 3, 4, 5].map((n) => t(`slide${n}`))} /></div>
                <Reveal><p className="greet-sub"><Icon name="map" size={16} /> {t('badge')}</p></Reveal>
                <Title as="h1" className="mb-4" style={{ fontSize: 'clamp(40px,9.5vw,74px)' }}>{t('h1')}</Title>
                <Reveal delay={200}><p className="text-lg leading-relaxed mb-6 max-w-md c-mute">{isReturning ? t('smartSub') : t('sub')}</p></Reveal>
                <Reveal delay={300}>
                  <ul className="hero-chips">
                    <li><Icon name="tag" size={16} /> <span className="numw">{t('fromM')} {money(minMassagePrice)}</span></li>
                    <li><Icon name="clock" size={16} /> {t('heroHours')}</li>
                    <li><Icon name="star" size={16} /> <span className="numw">{allReviews.length} {t('heroRev')}</span></li>
                  </ul>
                  <div className="btn-row mb-4">
                    <Button onClick={goBook} className="btn-ui btn-p btn-lg"><Icon name="cal" size={18} /> {t('cta')}</Button>
                    <Button onClick={() => document.getElementById('sessoes')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="btn-ui btn-g btn-lg">{t('heroCompare')}</Button>
                  </div>
                  {nextFree && <p className="hero-next"><span className="dot" aria-hidden="true" /> {t('nextFree')}: <strong className="num c-ink">{nextLabel}</strong></p>}
                </Reveal>
              </div>
              <aside className="hero-side" aria-label={SITE_NAME}>
                <div className="glass-ui p-7 space-y-5">
                  <div className="hero-photo-card"><HeroSlides alt={t('slidesAlt')} caps={[1, 2, 3, 4, 5].map((n) => t(`slide${n}`))} /></div>
                  <div className="flex items-center gap-4">
                    <div className="min-w-0">
                      <p className="serif text-2xl leading-tight">Thalyson</p>
                      <p className="text-sm c-mute">{t('badge')}</p>
                    </div>
                  </div>
                  <div className="sep-ui" />
                  <ul className="space-y-3 text-sm c-mute">
                    <li className="flex items-center gap-2.5"><Icon name="clock" size={16} /><span>{lang === 'en' ? 'Daily from 09:00 to 22:00' : lang === 'es' ? 'Todos los días de 09:00 a 22:00' : 'Todos os dias das 09h às 22h'}</span></li>
                    <li className="flex items-center gap-2.5"><span className="dot" aria-hidden="true" /><span>{liveCal ? t('liveCal') : t('demo')}</span></li>
                  </ul>
                </div>
              </aside>
            </div>
          </section>

          <section id="avaliacoes" className="mb-24 scroll-mt-20" aria-labelledby="rv-sec">
            <Title id="rv-sec" className="text-[30px] md:text-[38px] mb-1">{t('revH')}</Title>
            <Reveal delay={100}><p className="text-sm mb-6 c-mute">{t('revS')}</p></Reveal>
            <div className="rev-grid">
              {visibleReviews.map((r, i) => (
                <Reveal key={`${r.name}-${i}`} delay={(i % 3) * 80} className="h-full">
                  <figure className="glass-rev rev-card h-full">
                    <div className="rev-stars" role="img" aria-label={`${r.stars}/5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <svg key={n} width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ opacity: n <= r.stars ? 1 : 0.25 }}><path d={ICONS.star} /></svg>
                      ))}
                    </div>
                    <blockquote className="text-[15px] leading-relaxed c-ink">{r.text}</blockquote>
                    <figcaption className="rev-by">
                      <span className="glass-avatar" aria-hidden="true">{r.initials}</span>
                      <span className="min-w-0"><strong className="block text-sm leading-tight c-ink">{r.name}</strong><span className="block text-xs c-mute">{r.tag}, {r.when}</span></span>
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
            <div className="btn-row mt-6">
              {allReviews.length > 3 && (
                <Button onClick={() => { vibrate(10); setShowAllReviews((v) => !v); }} className="btn-ui btn-g btn-md">
                  {showAllReviews ? t('revLess') : t('revMore').replace('{n}', String(allReviews.length))}
                </Button>
              )}
              <Button asChild className="btn-ui btn-g btn-md">
                <a href={C.REVIEW_LINK} target="_blank" rel="noopener noreferrer"><Icon name="star" size={16} /> {t('revBtn')}</a>
              </Button>
            </div>
          </section>

          <section id="sessoes" className="mb-24 scroll-mt-20" aria-labelledby="ss-h">
            <Title id="ss-h" className="text-[30px] md:text-[40px] mb-2">{t('ssH')}</Title>
            <Reveal delay={100}><p className="mb-8 c-mute max-w-xl">{t('ssS')}</p></Reveal>
            <div className="show-grid">
              {MASSAGES.map((p, i) => {
                const L = p.L[lang];
                const ico: IconName = p.id === 'classica' ? 'activity' : p.id === 'sensitiva' ? 'feather' : 'users';
                return (
                  <Reveal key={p.id} delay={i * 80} className="h-full">
                    <article className="show-card glass-ui" style={{ ['--c' as string]: `rgb(${THEME_RGB[p.theme][theme]})` } as CSSProperties}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="show-img" src={p.id === 'classica' ? '/hero-massagem.webp' : p.id === 'sensitiva' ? '/espaco-maca.webp' : '/espaco-sala.webp'} alt="" aria-hidden="true" loading="lazy" width={720} height={480} />
                      <div className="show-top">
                        <span className="show-ico" aria-hidden="true"><Icon name={ico} size={20} /></span>
                        <span className="show-tag">{t(`ssTag_${p.id}`)}</span>
                      </div>
                      <div>
                        <h3 className="serif text-[26px] leading-tight">{L.title}</h3>
                        <p className="text-sm c-mute num"><Icon name="clock" size={13} className="inline -mt-0.5" /> {dr(p, lang)} {t('min')}</p>
                      </div>
                      <p className="show-for">{t(`ssFor_${p.id}`)}</p>
                      <ol className="show-flow">{L.flow.map((st) => <li key={st}><Icon name="check" size={15} /><span>{st}</span></li>)}</ol>
                      <div className="show-price">
                        <span className="serif text-[30px] leading-none num">{money(p.price)}</span>
                        <span className="text-xs c-ok font-bold num">{t('withCoupon').replace('{v}', money(p.price - C.COUPONS.RELAX25))}</span>
                      </div>
                      <Button onClick={() => chooseFromShow(p.id)} className="btn-ui btn-p w-full">{t('ssPick')}</Button>
                    </article>
                  </Reveal>
                );
              })}
            </div>
            <p className="text-sm mt-6 c-mute">{t('ssAparo')} <a href={aparoWa()} target="_blank" rel="noopener noreferrer" className="lnk-ui" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>{t('ssAparoBtn')}</a></p>
          </section>

          <section id="planos" className="mb-24 scroll-mt-20" aria-labelledby="pl-h">
            <Title id="pl-h" className="text-[30px] md:text-[40px] mb-2">{t('plH')}</Title>
            <Reveal delay={100}><p className="mb-8 c-mute max-w-xl">{t('plS')}</p></Reveal>
            <div className="show-grid">
              {PLANOS_MENSAIS.map((pl) => {
                const pkgName = (PACKAGES.find((p) => p.id === pl.id) || PACKAGES[1]).L[lang].title;
                return (
                  <article key={pl.id} className="show-card glass-ui">
                    <div>
                      <h3 className="serif text-[26px] leading-tight">{t('plMensal')}</h3>
                      <p className="text-sm c-mute">{pkgName}</p>
                    </div>
                    <div className="show-price">
                      <span className="serif text-[30px] leading-none num">{money(pl.mensal)}<span className="text-[16px]"> {t('plPerMonth')}</span></span>
                      <span className="text-xs c-mute num"><s>{money(pl.avulsa)}</s></span>
                      <span className="text-xs c-ok font-bold num">−10%</span>
                    </div>
                    <ul className="text-sm space-y-1 c-mute">
                      <li className="flex items-center gap-2"><Icon name="check" size={15} /> {t('plOnePerMonth')}</li>
                      <li className="flex items-center gap-2"><Icon name="check" size={15} /> {t('plNoAcc')}</li>
                    </ul>
                    <Button onClick={() => openPlan(pl.id, 'monthly')} className="btn-ui btn-p w-full">{t('plWantMonthly')}</Button>
                  </article>
                );
              })}
            </div>
            <div className="show-grid mt-6">
              {PACOTES.map((pc) => (
                <article key={pc.n} className="show-card glass-ui">
                  <div>
                    <h3 className="serif text-[26px] leading-tight">{t('plPack').replace('{n}', String(pc.n))}</h3>
                    <p className="text-sm c-mute">{t('plValid').replace('{m}', String(pc.meses))} · −{Math.round(pc.desc * 100)}%</p>
                  </div>
                  <ul className="text-sm space-y-1 c-mute">
                    {PLANOS_MENSAIS.map((pl) => {
                      const pkgName = (PACKAGES.find((p) => p.id === pl.id) || PACKAGES[1]).L[lang].title;
                      return <li key={pl.id} className="flex items-center justify-between gap-2"><span>{pkgName}</span><strong className="num c-ink">{money(pc.precos[pl.id])}</strong></li>;
                    })}
                  </ul>
                  <Button onClick={() => openPlan(null, packIdForN(pc.n))} className="btn-ui btn-g w-full">{t('plWantPack').replace('{n}', String(pc.n))}</Button>
                </article>
              ))}
            </div>
            <p className="text-sm mt-6 c-mute">{t('plNote')} {t('plGift')}: {t('plGiftD')}</p>
          </section>

          <section id="como-funciona" className="mb-24 scroll-mt-20" aria-labelledby="how-h">
            <Title id="how-h" className="text-[30px] md:text-[40px] mb-2">{t('howH')}</Title>
            <Reveal delay={100}><p className="mb-8 c-mute">{t('howS')}</p></Reveal>
            <ul className="arrive-grid">
              {([['map', 'ar1'], ['idcard', 'ar2'], ['droplet', 'ar3'], ['card', 'ar4']] as [IconName, string][]).map(([ic, k], i) => (
                <li key={k}>
                  <Reveal delay={i * 70} className="arrive-item glass-ui h-full">
                    <span className="arrive-ico" aria-hidden="true"><Icon name={ic} size={20} /></span>
                    <div className="min-w-0">
                      <p className="font-semibold mb-1">{t(`${k}T`)}</p>
                      <p className="text-sm leading-relaxed c-mute">{t(`${k}D`)}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ul>
          </section>

          <section id="sobre" className="mb-24 scroll-mt-20" aria-labelledby="ab">
            <Reveal>
              <div className="about">
                <div className="about-photo"><Avatar className="w-full h-full" alt="Thalyson" /></div>
                <div className="min-w-0">
                  <Title id="ab" className="text-[30px] md:text-[38px] mb-1">{t('aboutH')}</Title>
                  <p className="text-sm font-semibold mb-4">{t('aboutN')}</p>
                  <p className="leading-relaxed mb-5 c-mute">{t('about1')}</p>
                  <ul className="about-facts">
                    <li><Icon name="map" size={18} /><span>{t('about2')}</span></li>
                    <li><Icon name="check" size={18} /><span>{t('pBul1')}</span></li>
                  </ul>
                  <div className="btn-row mt-6">
                    <Button onClick={() => setProfileOpen(true)} className="btn-ui btn-p btn-md">{t('seeProfile')}</Button>
                    <Button asChild className="btn-ui btn-g btn-md"><a href={C.INSTAGRAM} target="_blank" rel="noopener noreferrer"><Icon name="instagram" size={18} /> Instagram</a></Button>
                  </div>
                </div>
              </div>
            </Reveal>
          </section>

          <section className="mb-20" aria-labelledby="fq">
            <Title id="fq" className="text-[30px] md:text-[38px] mb-2">{t('faqH')}</Title>
            <Reveal delay={100}><p className="mb-5 c-mute">{t('faqS')}</p></Reveal>
            <Reveal>
              <div className="ask-list">
                {(['q2', 'q3', 'q5', 'q6'] as const).map((q) => (
                  <button key={q} type="button" className="ask-ui" onClick={() => { vibrate(10); safeTrack('duvida_pergunta', { q }); setAsk({ q: t(q), k: Date.now() }); }}>
                    <span className="min-w-0">{t(q)}</span>
                    <Icon name="chat" size={16} />
                  </button>
                ))}
                <button type="button" className="ask-ui ask-own" onClick={() => { vibrate(10); setAsk({ q: '', k: Date.now() }); }}>
                  <span className="min-w-0 font-semibold">{t('faqOwn')}</span>
                  <Icon name="chat" size={16} />
                </button>
              </div>
            </Reveal>
          </section>

          {draft && !chosen && (
            <Reveal className="mb-10">
              <Card className="draft-card p-5" style={{ borderColor: 'var(--acc)' }}>
                <div className="min-w-0">
                  <p className="text-sm font-bold c-mute">{t('draftH')}</p>
                  <p className="font-extrabold numw leading-snug">{(PACKAGES.find((p) => p.id === draft.packageId) || PACKAGES[1]).L[lang].title}</p>
                  {draft.date && <p className="text-sm font-semibold numw c-mute cap1">{fmt(new Date(`${draft.date}T12:00:00`), { weekday: 'long', day: 'numeric', month: 'long' })}{draft.time ? `, ${draft.time}` : ''}</p>}
                </div>
                <div className="draft-actions">
                  <Button onClick={dropDraft} className="btn-ui btn-g btn-sm">{t('draftNo')}</Button>
                  <Button onClick={resumeDraft} className="btn-ui btn-p btn-sm">{t('draftBtn')}</Button>
                </div>
              </Card>
            </Reveal>
          )}

          <section id="agendar" ref={bookRef} className="scroll-mt-20 mb-24" aria-label={t('cta')}>
            {!done && (
              <div className="book-head">
                <Title id="bk-h" className="text-[30px] md:text-[40px] mb-2">{t('bookH')}</Title>
                <p className="c-mute">{t('bookS')}</p>
              </div>
            )}
            {done ? (
              <Reveal>
                <Card className="card-flat p-6 sm:p-8">
                  <div className="w-16 h-16 rounded-full flex items-center justify-center mb-6 c-ok" style={{ background: 'color-mix(in srgb,var(--ok) 18%,transparent)' }}><Icon name="check" size={32} /></div>
                  <h2 className="serif text-4xl font-light mb-4">{t(hasPlan ? 'donePlanH' : 'donePixH')}</h2>
                  <p className="leading-relaxed mb-4 c-mute">{t(hasPlan ? 'donePlanP' : 'donePixP')}</p>
                  {pixPago && pix && <p className="font-bold mb-8 numw">{hasPlan ? `${offerLabel} · ${pt.title} · ${money(pix.total)} (${pix.metodo === 'cartao' ? t('paidCard') : t('paidPix')})` : `${pt.title} · ${money(pix.total)} (${pix.metodo === 'cartao' ? t('signalCard') : t('signal')}: ${money(pix.sinal)} — pago)`}</p>}
                  <div className="btn-col max-w-sm">
                    <Button asChild className="btn-ui btn-p w-full">
                      <a href={sentLink || whatsappLink()} target="_blank" rel="noopener noreferrer">{t('confirmWa')}</a>
                    </Button>
                    {pixPago && googleCalendarLink() && (
                      <Button asChild className="btn-ui btn-g w-full">
                        <a href={googleCalendarLink()} target="_blank" rel="noopener noreferrer"><Icon name="cal" size={16} /> {t('addCal')}</a>
                      </Button>
                    )}
                    <Button onClick={restart} className="lnk-ui lnk-block lnk-mute lnk-full">{t('restart')}</Button>
                  </div>
                </Card>
              </Reveal>
            ) : (
              <div className={cn('wiz-shell', chosen && view >= 2 && 'with-aside')}>
              <div className="space-y-10 min-w-0">
                <div className="wiz-top" aria-live="polite">
                  <p className="text-sm font-semibold numw">{t('stepOf').replace('{a}', String(stepNow)).replace('{b}', String(stepTotal))}{view > 1 && <span className="c-mute font-normal"> · {view === 2 ? t('s2') : view === 3 ? t('s3') : t('s4')}</span>}</p>
                  <div className="wiz-bar" aria-hidden="true"><span style={{ width: `${(stepNow / stepTotal) * 100}%` }} /></div>
                </div>
                {view === 1 && (<div>
                  <StepHead n={1} title={t('s1')} done={chosen} />
                  <p className="text-sm mb-5 -mt-3 c-mute">{t('sessS')}</p>
                  {!chosen && data.date && data.time && <p className="pre-pick" role="status"><span className="dot" aria-hidden="true" /> {t('prePick').replace('{d}', `${dayName(data.date, days.findIndex((x) => sameDay(x.d, data.date as Date)))} ${data.time}`)}</p>}
                  {quiz.step === 0 ? (
                    <div className="quiz-inline glass-ui">
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug">{t('quizH')}</p>
                        <p className="text-sm c-mute">{t('quizS')}</p>
                      </div>
                      <Button onClick={() => { vibrate(10); setQuiz({ step: 1, need: '', first: '', freq: '' }); safeTrack('quiz_iniciado'); }} className="btn-ui btn-g btn-sm"><Icon name="sparkle" size={16} /> {t('quizStart')}</Button>
                    </div>
                  ) : (
                    <Card className="p-5 sm:p-7 mb-5">
                {quiz.step >= 1 && quiz.step <= 2 && (
                  <div className="rise" key={quiz.step} aria-live="polite">
                    <p className="text-xs font-bold uppercase tracking-wider c-mute mb-2 numw">{t('quizStep').replace('{a}', String(quiz.step)).replace('{b}', '2')}</p>
                    <div className="h-1 rounded-full mb-5 overflow-hidden" style={{ background: 'var(--line)' }}><div className="h-full" style={{ width: `${(quiz.step / 2) * 100}%`, background: 'var(--acc)', transition: 'width .3s' }} /></div>
                    <h2 id="quiz-h" className="serif text-[24px] md:text-[30px] leading-tight mb-5">{t(quiz.step === 1 ? 'quizQ1' : 'quizQ3')}</h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {(quiz.step === 1
                        ? [['muscle', 'quizA1a'], ['relax', 'quizA1b'], ['intense', 'quizA1c'], ['aparo', 'quizA1d']]
                        : [['once', 'quizA3a'], ['routine', 'quizA3b']]
                      ).map(([v, k]) => (
                        <button key={v} type="button" className="chip-ui" style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '16px 18px', fontSize: 15.5 }}
                          onClick={() => answerQuiz(quiz.step === 1 ? { need: v } : { freq: v })}>
                          {t(k)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {quizResult && (
                  <div className="rise" aria-live="polite">
                    <p className="text-xs font-bold uppercase tracking-wider c-ok mb-2">{t('quizRes')}</p>
                    <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
                      <h2 id="quiz-h" className="serif text-[30px] md:text-[38px] leading-tight">{quizResult.p.L[lang].title}</h2>
                      <span className="serif text-[26px] num" style={{ color: 'var(--acc)' }}>
                        {quizResult.plan === 'monthly'
                          ? <>{money(quizResult.monthly)} <span className="text-sm c-mute">{t('plPerMonth')}</span></>
                          : money(getVisualPrice(quizResult.p.price).finalPrice)}
                      </span>
                    </div>
                    <p className="leading-relaxed mb-3">{quizResult.p.L[lang].subtitle}</p>
                    <ul className="text-sm space-y-1 mb-6 c-mute">
                      <li className="flex items-center gap-2"><Icon name="clock" size={15} /> <span className="num">{dr(quizResult.p, lang)} {t('min')}</span></li>
                      {quizResult.plan === 'monthly' && <li className="flex items-center gap-2 c-ok"><Icon name="check" size={15} /> {t('quizPlan').replace('{v}', money(quizResult.monthly))}</li>}
                      {quizResult.plan === 'single' && !isReturning && quizResult.p.id !== 'aparo_solo' && <li className="flex items-center gap-2 c-ok"><Icon name="check" size={15} /> {t('quizFirst')}</li>}
                      {nextFree && <li className="flex items-center gap-2"><span className="dot" aria-hidden="true" /> {t('nextFree')}: <strong className="c-ink num">{nextLabel}</strong></li>}
                    </ul>
                    <div className="btn-row">
                      <Button onClick={applyQuiz} className="btn-ui btn-p btn-md">{t('quizGo')}</Button>
                      <Button onClick={() => setQuiz({ step: 0, need: '', first: '', freq: '' })} className="btn-ui btn-g btn-md">{t('close')}</Button>
                    </div>
                  </div>
                )}
                    </Card>
                  )}
                  <RadioGroup value={data.packageId} onValueChange={pickPkg} aria-label={t('s1')} className="pkg-grid">
                    {PACKAGES.filter((p) => p.id !== 'aparo_solo').map((p, i) => {
                      const on = data.packageId === p.id;
                      const L = discreet
                        ? {
                            ...p.L[lang],
                            title: lang === 'en' ? `Wellness Session ${i + 1}` : lang === 'es' ? `Sesión de Bienestar ${i + 1}` : `Sessão Bem-estar ${i + 1}`,
                            subtitle: lang === 'en' ? 'Individual therapeutic massage.' : lang === 'es' ? 'Masaje terapéutico individual.' : 'Massagem terapêutica individual.',
                          }
                        : p.L[lang];
                      const isRec = false;
                      const rgb = THEME_RGB[p.theme][theme];
                      const mine = narr.activeId === p.id;
                      const playing = mine && narr.state === 'playing';
                      const paused = mine && narr.state === 'paused';
                      const vp = getVisualPrice(p.price, p.id === 'aparo_solo');
                      const narrText = `${L.title}. ${L.subtitle} ${t('flowH')}: ${L.flow.join('. ')}. ${L.desc}`;
                      return (
                        <Reveal key={p.id} delay={i * 50}>
                          <div
                            className="pkg-ui"
                            style={{
                              borderColor: on ? `rgb(${rgb})` : isRec ? `rgba(${rgb}, 0.55)` : undefined,
                              boxShadow: on ? `0 0 0 1px rgb(${rgb})` : isRec ? `0 0 0 1px rgba(${rgb}, 0.25)` : undefined,
                              backgroundColor: on ? `rgba(${rgb}, 0.06)` : isRec ? `rgba(${rgb}, 0.03)` : undefined,
                            }}
                          >
                            <Label className="pkg-head">
                              <RadioGroupItem value={p.id} />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                  <span className="serif text-[21px] sm:text-[23px] leading-tight">{L.title}</span>
                                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-s2 num">{dr(p, lang)} {t('min')}</span>
                                </div>
                                <div className="pkg-price num">
                                  <span className="serif text-[22px] sm:text-[24px] leading-none font-semibold" style={{ color: on ? `rgb(${rgb})` : 'var(--acc)' }}>{money(p.price)}</span>
                                  {p.id !== 'aparo_solo' && <span className="text-xs c-ok font-bold">{t('withCoupon').replace('{v}', money(p.price - C.COUPONS.RELAX25))}</span>}
                                </div>
                              </div>
                            </Label>
                            {on && (
                              <div className="rise px-5 pb-5" style={{ borderTop: '1px solid var(--line)' }}>
                                <div className="flex flex-wrap gap-2 pt-4">
                                  <Button
                                    disabled={!narr.supported}
                                    onClick={() => { vibrate(10); narr.toggle(p.id, narrText); }}
                                    className="btn-ui btn-g btn-sm"
                                    style={{ borderColor: `rgba(${rgb}, 0.5)`, color: `rgb(${rgb})` }}
                                  >
                                    <Icon name={playing ? 'pause' : 'play'} size={16} />
                                    {playing ? t('pause') : paused ? t('resume') : t('listen')}
                                  </Button>
                                  {mine && (
                                    <Button onClick={() => { vibrate(10); narr.stop(); }} className="btn-ui btn-g btn-sm">
                                      <Icon name="stop" size={14} /> {t('stopA')}
                                    </Button>
                                  )}
                                </div>
                                {!narr.supported && <p className="text-xs mt-2 c-mute" role="status">{t('noTts')}</p>}
                                <Button onClick={() => { vibrate(15); setView(p.id === 'aparo_solo' ? 3 : 2); }} className="btn-ui btn-p btn-md w-full mt-5">{t('wizPkg')}</Button>
                                
                              </div>
                            )}
                          </div>
                        </Reveal>
                      );
                    })}
                  </RadioGroup>
                </div>)}

                {chosen && !isSolo && view === 2 && (
                  <div className="scroll-mt-24">
                    <Reveal>
                      <StepHead n={2} title={t('s2')} done={false} />
                      <p className="text-sm mb-5 -mt-3 c-mute">{pt.title} · {dr(pkg, lang)} {t('min')}</p>
                      <RadioGroup value={offerEff} onValueChange={(v) => { vibrate(15); setOffer(v as Offer); }} aria-label={t('s2')} className="grid sm:grid-cols-2 gap-3">
                        {(() => {
                          const vs = getVisualPrice(pkg.price);
                          const monthly = MONTHLY_PRICE[pkg.id] ?? pkg.price;
                          const packOpts = (['pack2', 'pack4', 'pack6'] as const).map((pid) => {
                            const pc = PLANOS[pid];
                            const price = PRECO_PACOTE[pid][pkg.id] ?? pkg.price * pc.sessoes;
                            return { o: pid as Offer, a: t('plPack').replace('{n}', String(pc.sessoes)), b: `${pc.sessoes} ${lang === 'en' ? 'sessions' : lang === 'es' ? 'sesiones' : 'sessões'} · ${t('plValid').replace('{m}', String(pc.meses))} · −${pc.desconto}%`, price, was: pkg.price * pc.sessoes, per: price / pc.sessoes, foot: '' };
                          });
                          const opts: { o: Offer; a: string; b: string; price: number; was: number; per: number; foot: string }[] = [
                            { o: 'single', a: t('oSingle'), b: t('oSingleD'), price: vs.finalPrice, was: vs.disc > 0 ? pkg.price : 0, per: 0, foot: vs.disc > 0 ? '' : t('withCoupon').replace('{v}', money(pkg.price - C.COUPONS.RELAX25)) },
                            { o: 'monthly', a: t('oMonthly'), b: t('oMonthlyD'), price: monthly, was: pkg.price, per: monthly, foot: '' },
                            ...packOpts,
                          ];
                          return opts.map(({ o, a, b, price, was, per, foot }) => (
                            <Label key={o} className={cn('opt-ui flex flex-col justify-between', offerEff === o && 'on')}>
                              <RadioGroupItem value={o} />
                              <div>
                                <div className="flex justify-between items-start gap-3">
                                  <span className="font-bold leading-snug min-w-0 flex-1">{a}</span>
                                  <span className="text-right num">
                                    <span className="serif text-[21px] sm:text-[22px] block leading-none font-semibold" style={{ color: 'var(--acc)' }}>{money(price)}</span>
                                    {was > price && <span className="block text-xs mt-1"><s className="c-mute">{money(was)}</s></span>}
                                  </span>
                                </div>
                                {per > 0 && <span className="block text-sm font-semibold mt-1 num">{t('perSess').replace('{v}', money(per))}</span>}
                                <span className="block text-sm mt-2 c-mute">{b}</span>
                                {foot && <span className="block text-xs mt-2 c-mute">{foot}</span>}
                              </div>
                              {was > price && <Badge className="mt-3 self-start c-ok num" style={{ background: 'color-mix(in srgb,var(--ok) 16%,transparent)' }}>{t('save')} {money(was - price)}</Badge>}
                            </Label>
                          ));
                        })()}
                      </RadioGroup>
                      {hasPlan && <p className="text-sm leading-relaxed mt-3 c-mute">{t('packNote')}</p>}
                      <div className="wiz-nav">
                        <Button onClick={() => setView(1)} className="btn-ui btn-g btn-md">{t('wizBack')}</Button>
                        <Button onClick={() => { vibrate(15); setView(3); }} className="btn-ui btn-p btn-md">{t('wizNext')}</Button>
                      </div>
                    </Reveal>
                  </div>
                )}

                {chosen && view === 3 && (
                  <div ref={s3Ref} className="scroll-mt-24">
                    <Reveal>
                      <StepHead n={isSolo ? 2 : 3} title={t('s3')} done={step3Valid} />
                      <div className="space-y-8">
                        <div style={{ minWidth: 0 }}>
                          <p className="lbl-ui" id="loc-lbl">{t('place')}</p>
                          <RadioGroup aria-labelledby="loc-lbl" value={data.locType} onValueChange={(v) => set({ locType: v as 'studio' | 'home' })} className="g-2">
                            {([['studio', t('studio')], ['home', t('home')]] as const).map(([id, label]) => (
                              <Label key={id} className={cn('chip-ui', data.locType === id && 'on')}>
                                <RadioGroupItem value={id} />{label}
                              </Label>
                            ))}
                          </RadioGroup>
                          <p className="text-sm mt-3 leading-relaxed c-mute">{isHome ? t('homeInfo') : t('studioInfo')}</p>
                        </div>

                        {isHome && (
                          <div className="space-y-3 rise">
                            <Input type="tel" inputMode="numeric" autoComplete="postal-code" maxLength={9} placeholder={t('cep')} aria-label="CEP" value={data.cep} onChange={(e) => handleCep(e.target.value)} />
                            <Input type="text" autoComplete="street-address" placeholder={t('street')} aria-label={t('street')} maxLength={100} value={data.street} onChange={(e) => set({ street: e.target.value })} />
                            <div className="flex gap-3">
                              <Input ref={numberRef} type="text" inputMode="numeric" placeholder={t('number')} aria-label={t('number')} maxLength={10} value={data.number} onChange={(e) => set({ number: e.target.value })} style={{ flex: '0 0 34%', minWidth: 0 }} />
                              <Input type="text" placeholder={t('comp')} aria-label={t('comp')} maxLength={40} value={data.comp} onChange={(e) => set({ comp: e.target.value })} style={{ flex: '1 1 0', minWidth: 0 }} />
                            </div>
                            <Input type="text" placeholder={t('bairro')} aria-label={t('bairro')} maxLength={60} value={data.bairro} onChange={(e) => set({ bairro: e.target.value })} />
                            {touched && errors.address && <p className="err" role="alert">{errors.address}</p>}
                          </div>
                        )}

                        <div style={{ minWidth: 0 }}>
                          <p className="lbl-ui" id="date-lbl">{t('date')}</p>
                          <RadioGroup
                            aria-labelledby="date-lbl"
                            value={data.date ? dateKey(data.date) : ''}
                            onValueChange={(v) => { const f = days.find((x) => dateKey(x.d) === v); if (f) { vibrate(10); set({ date: f.d, time: '' }); } }}
                            className="flex gap-3 overflow-x-auto py-1 hide-sb -mx-5 px-5 snap-x"
                          >
                            {days.map(({ d, i }) => {
                              const sel = sameDay(data.date, d);
                              const dayCount = buildSlots(d, invoice.durMax, isHome, now, busy).filter((x) => x.ok).length;
                              const dayCap = dayCount === 0 ? (lang === 'en' ? 'Full' : lang === 'es' ? 'Lleno' : 'Lotado') : dayCount === 1 ? (lang === 'en' ? '1 slot' : lang === 'es' ? '1 libre' : '1 vaga') : `${dayCount} ${lang === 'en' ? 'slots' : lang === 'es' ? 'libres' : 'vagas'}`;
                              return (
                                <Label key={dateKey(d)} className={cn('chip-ui col shrink-0 snap-start num', sel && 'on', dayCount === 0 && 'off')} style={{ width: 88, minWidth: 88, padding: '10px 4px' }}>
                                  <RadioGroupItem value={dateKey(d)} disabled={dayCount === 0} aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })} (${dayCap})`} />
                                  <span aria-hidden="true" className="text-xs font-bold capitalize">{dayName(d, i)}</span>
                                  <span aria-hidden="true" className="serif text-[26px] leading-tight">{d.getDate()}</span>
                                  <span aria-hidden="true" className="text-[11px] opacity-80">{dayCap}</span>
                                </Label>
                              );
                            })}
                          </RadioGroup>
                          {touched && errors.date && <p className="err" role="alert">{errors.date}</p>}
                        </div>

                        {data.date && (
                          <div className="rise" style={{ minWidth: 0 }}>
                            <div className="flex justify-between items-baseline flex-wrap gap-x-4 mb-3">
                              <p className="lbl-ui lbl-flat" id="time-lbl">{t('time')}</p>
                              <span className="text-xs c-mute num">{t('session')} {ranged ? `${invoice.dur} ${lang === 'en' ? 'to' : 'a'} ${invoice.durMax}` : invoice.dur} {t('min')}</span>
                            </div>
                            {availableCount > 0 && availableCount <= 2 && <p className="text-xs font-bold mb-3 c-warn">{t('lastSlots')}</p>}
                            <RadioGroup aria-labelledby="time-lbl" value={data.time} onValueChange={(v) => { vibrate(15); set({ time: v }); }} className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                              {slots.map(({ t: tm, ok }) => {
                                const sel = data.time === tm;
                                return (
                                  <Label key={tm} className={cn('chip-ui col num', sel && 'on', !ok && 'off')} style={{ padding: '12px 4px' }}>
                                    <RadioGroupItem value={tm} disabled={!ok} aria-label={`${tm}${!ok ? ', ' + t('unavailable') : ''}`} />
                                    <span aria-hidden="true">{tm}</span>
                                  </Label>
                                );
                              })}
                            </RadioGroup>
                            {availableCount === 0 && <p className="text-sm py-5 c-mute">{t('noSlots')}</p>}
                            {data.time && <p className="text-[15.5px] font-semibold mt-4 flex items-start gap-2 c-ok numw"><Icon name="check" size={16} className="mt-1" /> {t('from')} {data.time} {t('to')} {endTime}{ranged ? ` (${t('upTo')} ${endMax})` : ''}</p>}
                            <p className="text-xs mt-3 c-mute">{liveCal ? <><span className="dot" aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, marginRight: 6, verticalAlign: 'middle' }} />{t('liveCal')}</> : t('demo')}</p>
                            {touched && errors.time && <p className="err" role="alert">{errors.time}</p>}
                          </div>
                        )}

                        <div>
                          <Label htmlFor="nm" className="lbl-ui">{t('name')}</Label>
                          <p className="text-xs c-mute mb-2 flex items-center gap-1.5"><Icon name="lock" size={13} /> {lang === 'en' ? 'Your name stays off the public calendar.' : lang === 'es' ? 'Tu nombre no sale en la agenda pública.' : 'Seu nome não aparece na agenda pública.'}</p>
                          <Input id="nm" autoComplete="given-name" type="text" value={data.name} maxLength={60} placeholder={t('namePh')} onChange={(e) => set({ name: e.target.value })} aria-invalid={touched && !!errors.name} aria-describedby={touched && errors.name ? 'nm-err' : undefined} />
                          {touched && errors.name && <p id="nm-err" className="err" role="alert">{errors.name}</p>}
                          <input type="text" name="website" value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
                        </div>

                        <div>
                          <Label htmlFor="zap" className="lbl-ui">{t('waZap')}</Label>
                          <p className="text-xs c-mute mb-2">{lang === 'en' ? 'so I can send you the address and the confirmation' : lang === 'es' ? 'para enviarte la dirección y la confirmación' : 'pra eu te mandar o endereço e a confirmação'}</p>
                          <Input id="zap" autoComplete="tel" type="tel" inputMode="tel" value={data.whatsapp} maxLength={16} placeholder={t('waZapPh')} onChange={(e) => set({ whatsapp: e.target.value })} aria-invalid={touched && !!errors.whatsapp} aria-describedby={touched && errors.whatsapp ? 'zap-err' : undefined} />
                          {touched && errors.whatsapp && <p id="zap-err" className="err" role="alert">{errors.whatsapp}</p>}
                        </div>

                        <div>
                          <p className="lbl-ui" id="prefs-lbl">{t('prefsH')}</p>
                          <div className="g-2" role="group" aria-labelledby="prefs-lbl">
                            <button type="button" aria-pressed={data.incense} className={cn('chip-ui', data.incense && 'on')} onClick={() => { vibrate(10); set({ incense: !data.incense }); }}>{data.incense && <Icon name="check" size={16} />} {t('prefIncenseS')}</button>
                            <button type="button" aria-pressed={data.music} className={cn('chip-ui', data.music && 'on')} onClick={() => { vibrate(10); set({ music: !data.music }); }}>{data.music && <Icon name="check" size={16} />} {t('prefMusicS')}</button>
                          </div>
                        </div>

                        <div>
                          <div className="wiz-nav">
                            <Button onClick={() => setView(isSolo ? 1 : 2)} className="btn-ui btn-g btn-md">{t('wizBack')}</Button>
                            <Button className="btn-ui btn-p btn-md" onClick={goReview}>{t('cont')}</Button>
                          </div>
                          <p className="text-sm mt-4 c-mute">{t('chatQ')} <a href={chatLink} onClick={onChat} target="_blank" rel="noopener noreferrer" className="lnk-ui" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>{t('chatBtn')}</a></p>
                        </div>
                      </div>
                    </Reveal>
                  </div>
                )}

                {chosen && reviewed && view === 4 && (
                  <div ref={s4Ref} className="scroll-mt-24">
                    <Reveal>
                      <StepHead n={isSolo ? 3 : 4} title={t('s4')} done={false} />
                      <div className="space-y-8">
                        <Card className="p-6 space-y-3">
                          <Row label={t('sPack')} value={pt.title} />
                          {!isSolo && <Row label={t('sFormat')} value={offerLabel} />}
                          <Row label={t('sWhen')} value={data.date ? `${fmt(data.date, { weekday: 'short', day: '2-digit', month: 'short' })}, ${data.time} – ${endTime}${ranged ? ` (${t('upTo')} ${endMax})` : ''}` : ''} />
                          <Row label={t('sLoc')} value={isHome ? `${data.street}, ${data.number} - ${data.bairro}` : t('sLocStudio')} />
                          <Button onClick={() => setView(3)} className="lnk-ui lnk-block lnk-left text-sm">{t('change')}</Button>
                        </Card>

                        <Card className="p-6">
                          <div className="space-y-3 mb-5">
                            <Row label={hasPlan ? offerLabel : t('lPack')} value={money(invoice.fullUnitsPrice)} />
                            {invoice.planDiscount > 0 && <Row tone="ok" label={t('lPlanDisc')} value={`-${money(invoice.planDiscount)}`} />}
                            {invoice.discount > 0 && <Row tone="ok" label={`${t('lCoupon')} ${coupon.applied}`} value={`-${money(invoice.discount)}`} />}
                          </div>
                          {!isSolo && (hasPlan
                            ? <p className="text-sm mb-5 c-mute">{t('noCouponPlan')}</p>
                            : coupon.applied
                              ? <div className="flex items-center justify-between gap-3 px-4 py-2 rounded-2xl bg-s2 text-sm mb-5"><span className="font-bold c-ok">{t('couponOn').replace('{c}', coupon.applied)}</span><Button onClick={clearCoupon} className="lnk-ui text-sm" style={{ minHeight: 44 }}>{t('couponRemove')}</Button></div>
                              : <Button onClick={() => selectCouponCode('RELAX25')} className="btn-ui btn-g btn-md w-full mb-5"><Icon name="check" size={16} /> {t('couponUse')}</Button>)}
                          <Separator />
                          <div className="flex justify-between items-baseline gap-3 pt-5">
                            <span className="c-mute min-w-0">{t('total')}</span>
                            <span className="serif text-[34px] sm:text-[46px] leading-none font-light num">{money(invoice.total)}</span>
                          </div>
                          {invoice.saved > 0 && <p className="mt-4 text-[15px] font-extrabold px-4 py-2.5 rounded-2xl c-ok numw" style={{ background: 'color-mix(in srgb,var(--ok) 15%,transparent)' }}>{t('saved')}: -{money(invoice.saved)}</p>}
                        </Card>

                        {hasPlan && (
                          <div className="pay-step glass-ui" role="group">
                            <p className="pay-h numw">{offerLabel}: {money(planPrice)}{isMonthly ? t('plPerMonth') : ''}</p>
                            <p className="text-sm c-mute">{t('packNote')}</p>
                          </div>
                        )}

                        <div className="space-y-4">
                          <div className="flex items-start gap-3 text-sm leading-relaxed">
                            <Checkbox id="health-ok" checked={healthOk} onCheckedChange={(c) => { setHealthOk(c); if (c) setSendErr(''); }} />
                            <Label htmlFor="health-ok" className="lbl-chk font-semibold">{isHome ? t('healthHome') : t('healthStudio')}</Label>
                          </div>

                          <div className="flex items-start gap-3 text-sm leading-relaxed c-mute">
                            <Checkbox id="opt-in" checked={optIn} onCheckedChange={setOptIn} />
                            <Label htmlFor="opt-in" className="lbl-chk">{t('optIn')}</Label>
                          </div>

                          {!ageOk && renderAge('age-ok')}
                        </div>

                        {/* Método de pagamento: Pix ou cartão (Checkout
                            Transparente). A escolha some depois que o
                            pagamento é criado — trocar o método no meio
                            invalidaria o pagamento pendente. A aba Cartão
                            só aparece com a chave pública do MP
                            (NEXT_PUBLIC_MP_PUBLIC_KEY); sem ela, só o Pix
                            — nunca um botão morto. */}
                        <div>
                          <p className="lbl-ui">{t('payMethod')}</p>
                          <div className={cn('grid gap-3', MP_PUBLIC_KEY ? 'grid-cols-2' : 'grid-cols-1')} role="group" aria-label={t('payMethod')}>
                            <Button
                              type="button"
                              aria-pressed={metodo === 'pix'}
                              disabled={pix !== null}
                              onClick={() => { vibrate(15); setMetodo('pix'); }}
                              className={cn('btn-ui btn-md', metodo === 'pix' ? 'btn-p' : 'btn-g')}
                            >
                              {t('payPix')}
                            </Button>
                            {MP_PUBLIC_KEY && (
                            <Button
                              type="button"
                              aria-pressed={metodo === 'cartao'}
                              disabled={pix !== null}
                              onClick={() => { vibrate(15); setMetodo('cartao'); if (!cartaoNome.trim() && data.name.trim()) setCartaoNome(data.name.trim()); }}
                              className={cn('btn-ui btn-md', metodo === 'cartao' ? 'btn-p' : 'btn-g')}
                            >
                              {t('payCard')}
                            </Button>
                            )}
                          </div>
                        </div>

                        {/* Cartão: número, validade e CVV são iframes do
                            MercadoPago.js (mp-field) — o dado do cartão
                            nunca toca o nosso DOM. */}
                        {metodo === 'cartao' && !pix && (
                          <Card className="p-6 space-y-4">
                                <div>
                                  <Label className="lbl-ui" htmlFor="mp-card-number">{t('cardNumber')}</Label>
                                  <div id="mp-card-number" className="mp-field" />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <Label className="lbl-ui" htmlFor="mp-card-expiry">{t('cardExpiry')}</Label>
                                    <div id="mp-card-expiry" className="mp-field" />
                                  </div>
                                  <div>
                                    <Label className="lbl-ui" htmlFor="mp-card-cvv">{t('cardCvv')}</Label>
                                    <div id="mp-card-cvv" className="mp-field" />
                                  </div>
                                </div>
                                <div>
                                  <Label className="lbl-ui" htmlFor="mp-nome">{t('cardName')}</Label>
                                  <Input id="mp-nome" autoComplete="cc-name" type="text" value={cartaoNome} maxLength={100} placeholder={t('cardNamePh')} onChange={(e) => setCartaoNome(e.target.value)} />
                                </div>
                                <div>
                                  <Label className="lbl-ui" htmlFor="mp-cpf">{t('cardCpf')}</Label>
                                  <Input id="mp-cpf" autoComplete="off" type="text" inputMode="numeric" value={cartaoCpf} maxLength={14} placeholder={t('cardCpfPh')} onChange={(e) => setCartaoCpf(formatarCpf(e.target.value))} />
                                </div>
                                {cartaoTipos.length > 1 && (
                                  <div className="grid grid-cols-2 gap-3" role="group" aria-label={t('payCard')}>
                                    <Button
                                      type="button"
                                      aria-pressed={cartaoTipo === 'credit_card'}
                                      onClick={() => escolherTipoCartao('credit_card')}
                                      className={cn('btn-ui btn-md', cartaoTipo === 'credit_card' ? 'btn-p' : 'btn-g')}
                                    >
                                      {t('cardCredit')}
                                    </Button>
                                    <Button
                                      type="button"
                                      aria-pressed={cartaoTipo === 'debit_card'}
                                      onClick={() => escolherTipoCartao('debit_card')}
                                      className={cn('btn-ui btn-md', cartaoTipo === 'debit_card' ? 'btn-p' : 'btn-g')}
                                    >
                                      {t('cardDebit')}
                                    </Button>
                                  </div>
                                )}
                                {cartaoTipo === 'credit_card' && cartaoParcelas.length > 0 && (
                                  <div>
                                    <Label className="lbl-ui" htmlFor="mp-parcelas">{t('cardInstallments')}</Label>
                                    <select id="mp-parcelas" className="inp-ui w-full" value={cartaoParcela} onChange={(e) => setCartaoParcela(Number(e.target.value))}>
                                      {cartaoParcelas.map((p) => (
                                        <option key={p.installments} value={p.installments}>{p.recommended_message}</option>
                                      ))}
                                    </select>
                                    <p className="text-xs mt-2 c-mute">{t('cardInstNote')}</p>
                                  </div>
                                )}
                                {cartaoTipo === 'debit_card' && (
                                  <p className="text-sm c-mute">{t('cardDebitNote')}</p>
                                )}
                                {cartaoErro && <p className="err" role="alert">{cartaoErro}</p>}
                                <p className="text-xs c-mute">{t('cardSecure')}</p>
                          </Card>
                        )}

                        <div className="btn-col">
                          {metodo === 'cartao' ? (
                            <Button
                              onClick={pagarCartao}
                              disabled={cartaoEnviando || !cartaoPronto}
                              className="btn-ui btn-p btn-xl"
                            >
                              {cartaoEnviando
                                ? t('pixWait')
                                : cartaoTipo === 'credit_card' && cartaoParcela > 1
                                  ? t('cardPayBtnInst').replace('{n}', String(cartaoParcela)).replace('{v}', money(cartaoParcelas.find((p) => p.installments === cartaoParcela)?.installment_amount ?? invoice.sinal))
                                  : t('cardPayBtn').replace('{v}', money(invoice.sinal))}
                            </Button>
                          ) : (
                            <Button onClick={gerarPix} disabled={pixGerando} className="btn-ui btn-p btn-xl">{pixGerando ? t('pixWait') : hasPlan ? t('pagarPix').replace('{v}', money(invoice.total)) : t('gerarPix')}</Button>
                          )}
                          {sendErr && <p className="err" role="alert">{sendErr}</p>}
                          {pixErr && <p className="err" role="alert">{pixErr}</p>}
                          <Button onClick={() => setView(3)} className="btn-ui btn-g btn-md">{t('wizBack')}</Button>
                        </div>
                        {pix && !pixPago && pix.metodo === 'cartao' && (
                          <Card className="p-6 text-center">
                            <p className="pay-h numw">{hasPlan ? t('cardPlanH') : t('cardH')}</p>
                            <p className="text-sm mb-4 c-mute">
                              {(pix.parcelas ?? 1) > 1
                                ? t('cardPayBtnInst').replace('{n}', String(pix.parcelas)).replace('{v}', money(pix.parcelaValor ?? pix.sinal))
                                : `${t('signalCard')}: ${money(pix.sinal)} · Total: ${money(pix.total)}`}
                            </p>
                            {pix.authUrl && pix.authCreq ? (
                              <>
                                <p className="text-sm mb-4 c-mute">{t('cardAuthP')}</p>
                                <form ref={desafioFormRef} method="post" action={pix.authUrl} target="mp-3ds-frame">
                                  <input type="hidden" name="creq" value={pix.authCreq} />
                                </form>
                                <iframe name="mp-3ds-frame" title={t('cardAuthH')} className="mp-3ds" />
                              </>
                            ) : (
                              <p className="text-xs mt-3 c-mute">{t('pixWait')}</p>
                            )}
                            <div className="btn-col mt-4">
                              <Button onClick={() => void checarPix()} disabled={pixVerificando} className="btn-ui btn-p btn-md w-full">{t('cardCheck')}</Button>
                            </div>
                          </Card>
                        )}
                        {pix && !pixPago && pix.metodo !== 'cartao' && (
                          <Card className="p-6 text-center">
                            <p className="pay-h numw">{hasPlan ? t('pixPlanH') : t('pixH')}</p>
                            <p className="text-sm mb-4 c-mute">{hasPlan ? t('pixPlanP') : t('pixP')}</p>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`data:image/png;base64,${pix.qr}`} alt="QR Code Pix" width={240} height={240} className="mx-auto rounded-2xl" />
                            <p className="mt-4 text-sm font-bold numw">{hasPlan ? `${t('total')}: ${money(pix.total)} · ${t('paidPix')}` : `${t('signal')}: ${money(pix.sinal)} · Total: ${money(pix.total)}`}</p>
                            <div className="btn-col mt-4">
                              <Button onClick={copyPixCode} className="btn-ui btn-g btn-md w-full"><Icon name="copy" size={16} /> {t('pixCopy')}</Button>
                              <Button onClick={checarPix} disabled={pixVerificando} className="btn-ui btn-p btn-md w-full">{t('pixCheck')}</Button>
                            </div>
                            <p className="text-xs mt-3 c-mute">{t('pixWait')}</p>
                          </Card>
                        )}
                      </div>
                    </Reveal>
                  </div>
                )}
              </div>
              {chosen && view >= 2 && (
                <aside className="wiz-aside" aria-label={t('s4')}>
                  <div className="glass-ui p-6 space-y-4">
                    <p className="text-xs font-bold uppercase tracking-wider c-mute">{t('s4')}</p>
                    <p className="serif text-2xl leading-tight">{discreet ? (lang === 'en' ? 'Selected session' : 'Sessão selecionada') : pt.title}</p>
                    <div className="sep-ui" />
                    <div className="space-y-2 text-sm">
                      {!isSolo && <Row label={t('sFormat')} value={offerLabel} />}
                      <Row label={t('sLoc')} value={isHome ? (data.bairro || t('home')) : t('sLocStudio')} />
                      {data.date && <Row label={t('date')} value={`${fmt(data.date, { weekday: 'short', day: '2-digit', month: 'short' })}${data.time ? ` · ${data.time}` : ''}`} />}
                      <Row label={t('session')} value={`${ranged ? `${invoice.dur}–${invoice.durMax}` : invoice.dur} ${t('min')}`} />
                      {invoice.saved > 0 && <Row label={lang === 'en' ? 'Savings' : 'Economia'} value={`-${money(invoice.saved)}`} />}
                    </div>
                    <div className="sep-ui" />
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm c-mute">Total</span>
                      <strong className="serif text-3xl num">{money(invoice.total)}</strong>
                    </div>
                    <p className="text-xs c-mute numw">
                      {hasPlan
                        ? `${offerLabel} · ${money(planPrice)}${isMonthly ? t('plPerMonth') : ''} · ${metodo === 'cartao' ? t('paidCard') : t('paidPix')}`
                        : lang === 'en'
                          ? `Deposit: ${money(invoice.sinal)} via ${metodo === 'cartao' ? 'card' : 'Pix'} · Rest after: ${money(invoice.rest)}`
                          : lang === 'es'
                            ? `Seña: ${money(invoice.sinal)} vía ${metodo === 'cartao' ? 'tarjeta' : 'Pix'} · Restante después: ${money(invoice.rest)}`
                            : `Sinal: ${money(invoice.sinal)} via ${metodo === 'cartao' ? 'cartão' : 'Pix'} · Restante após: ${money(invoice.rest)}`}
                    </p>
                  </div>
                </aside>
              )}
              </div>
            )}
          </section>

        </>)}
      </main>

      <footer className="max-w-5xl mx-auto px-5 mt-16 pt-6 text-xs leading-relaxed c-mute" style={{ borderTop: '1px solid var(--line)' }}>
        <nav aria-label={t('legalNav')} className="flex flex-wrap gap-x-2 -mx-2">
          {([['privacy', 'footPrivacy'], ['terms', 'footTerms'], ['refund', 'footRefund'], ['cookies', 'footCookies']] as [DocId, string][]).map(([id, k]) => (
            <Button key={id} onClick={() => setDoc(id)} className="lnk-ui lnk-block lnk-mute">{t(k)}</Button>
          ))}
        </nav>
        <p className="mt-2">
          {SITE_NAME} • Bela Vista, São Paulo - SP<br />
          <span style={{ overflowWrap: 'anywhere' }}>{LEGAL.EMAIL}</span>
        </p>
        <p className="mt-2 font-semibold">{t('adults')}</p>
        <p className="mt-5 pt-4" style={{ borderTop: '1px solid var(--line)' }}>
          {t('builtBy')}{' '}
          <a href={C.PORTFOLIO} target="_blank" rel="noopener noreferrer" className="lnk-ui c-ink" style={{ display: 'inline-block', padding: '13px 6px' }}>
            Thalyson Design
          </a>
        </p>
      </footer>

      {showBar && !done && (
        <div className="bar">
          <div className="max-w-5xl mx-auto flex items-center gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-xs leading-tight c-mute truncate">{chosen ? pt.title : t('fromM')}</p>
              <p className="serif text-xl sm:text-2xl leading-none num">
                {money(chosen ? (view >= 2 ? invoice.total : getVisualPrice(pkg.price).finalPrice) : minVisual.finalPrice)}
              </p>
            </div>
            <Button onClick={goBook} className="btn-ui btn-p shrink-0 whitespace-nowrap">{chosen ? (lang === 'en' ? 'Continue' : lang === 'es' ? 'Seguir' : 'Continuar') : (lang === 'en' ? 'Book now' : lang === 'es' ? 'Reservar' : 'Agendar')}</Button>
          </div>
        </div>
      )}

      {phase === 'site' && <LiquidLens />}

      {phase === 'site' && !done && (
        <AssistantChat
          lang={lang}
          bottom={showBar ? 100 : 18}
          avatar={C.AVATAR}
          whatsappUrl={chatLink}
          labelFor={(id) => (PACKAGES.find((x) => x.id === id) || PACKAGES[1]).L[lang].title}
          dateLabel={(iso) => fmt(new Date(`${iso}T12:00:00`), { weekday: 'short', day: '2-digit', month: 'short' })}
          onApply={applyChatBooking}
          onEvent={safeTrack}
          ask={ask}
        />
      )}

      {nudge && chosen && !done && (
        <div role="dialog" aria-labelledby="nudge-h" className="fixed left-1/2 -translate-x-1/2 rise" style={{ bottom: showBar ? 104 : 20, zIndex: 120, width: 'min(560px, calc(100vw - 24px))' }}>
          <Card className="p-5 shadow-xl" style={{ background: 'var(--bg)', borderColor: 'var(--acc)' }}>
            <div className="flex items-start gap-3">
              <span className="nudge-ico" aria-hidden="true"><Icon name="chat" size={22} /></span>
              <div className="min-w-0 flex-1">
                <p id="nudge-h" className="font-extrabold">{t('nudgeH')}</p>
                <p className="text-sm leading-relaxed c-mute mb-4">{t('nudgeP')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild className="btn-ui btn-p btn-sm">
                    <a href={chatLink} target="_blank" rel="noopener noreferrer" onClick={() => { safeTrack('ajuda_clicada', { sessao: data.packageId }); setNudge(false); }}><Icon name="chat" size={16} /> {t('nudgeBtn')}</a>
                  </Button>
                  <Button onClick={() => setNudge(false)} className="btn-ui btn-g btn-sm">{t('nudgeClose')}</Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {profileOpen && (
        <Modal title={t('profile')} onClose={() => setProfileOpen(false)} closeLabel={t('close')}>
          <div className="p-6">
            <div className="flex items-center gap-4 mb-5">
              <Avatar className="w-20 h-20 rounded-full shrink-0" alt="Thalyson" />
              <div className="min-w-0">
                <h3 className="serif text-2xl leading-tight">{t('aboutN')}</h3>
                <p className="text-sm font-bold">{t('aboutR')}</p>
              </div>
            </div>
            <p className="leading-relaxed mb-2">{greeting}. {t('about1')}</p>
            <ul className="my-4 space-y-2">
              {['pBul1', 'pBul2', 'pBul3'].map((k) => (<li key={k} className="flex items-start gap-3 text-[15.5px] leading-relaxed"><Icon name="check" size={18} className="mt-1" /><span>{t(k)}</span></li>))}
            </ul>
            <dl className="rounded-2xl p-5 space-y-4 mb-6 bg-s2">
              {([['pHours', t('pHoursV').replace('{a}', fromMin(C.OPEN)).replace('{b}', fromMin(C.LAST_END))], ['pWhere', t('pWhereV')], ['pPay', t('pPayV')], ['pCancel', t('pCancelV')]] as [string, string][]).map(([k, v]) => (
                <div key={k}><dt className="text-xs font-bold c-mute">{t(k)}</dt><dd className="text-[15.5px] font-semibold">{v}</dd></div>
              ))}
              <div><dt className="text-xs font-bold c-mute">{t('sLoc')}</dt><dd className="text-[15.5px] font-semibold">{t('about2')}</dd></div>
            </dl>
            <div className="grid gap-3 mb-6">
              {phase === 'site' && <Button className="btn-ui btn-p w-full" onClick={() => { setProfileOpen(false); goBook(); }}>{t('cta')}</Button>}
              <Button asChild className="btn-ui btn-g w-full">
                <a href={chatLink} onClick={onChat} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={18} /> {t('chatBtn')}</a>
              </Button>
              <SocialButtons reviewsLabel={t('reviews')} grid />
            </div>
            <Button onClick={forgetMe} className="lnk-ui lnk-block lnk-mute lnk-full">{t('pForget')}</Button>
          </div>
        </Modal>
      )}

      {doc && (
        <Modal title={DOCS[doc].title} onClose={() => setDoc(null)} closeLabel={t('close')}>
          <div className="p-5 text-sm leading-relaxed c-mute" tabIndex={0}>
            {t('legalNote') && <p className="mb-3 font-semibold c-ink">{t('legalNote')}</p>}
            {DOCS[doc].body}
          </div>
        </Modal>
      )}
    </div>
  );
}
