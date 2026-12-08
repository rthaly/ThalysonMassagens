// Banco de conteúdos do calendário de criativos (área de gestão).
// Fala do dia do homem de São Paulo, sem cara de venda. Sem termos adultos: vai para o Instagram.
// Cada item: [título da arte, complemento da arte]. A legenda é montada a partir deles e pode ser editada na tela.
import { reviews, whatsapp } from './content'

export type Tipo = 'dia' | 'tarde' | 'noite' | 'edu' | 'reflexao'

export const ROTULO: Record<Tipo, string> = { dia: 'Bom dia', tarde: 'Boa tarde', noite: 'Boa noite', edu: 'Você sabia?', reflexao: 'Pra pensar' }

export const BANCO: Record<Tipo, [string, string][]> = {
  dia: [
    ['A cidade acelera. Você não precisa.', 'Antes do trânsito e da primeira reunião, três respirações lentas.'],
    ['Respira antes de responder o mundo.', 'Ombro solto, cabeça leve. O resto do dia agradece.'],
    ['Hoje, cuida de quem cuida de tudo.', 'Você também entra na sua lista de prioridades.'],
    ['Acordou com o pescoço travado?', 'Gira os ombros para trás, devagar, cinco vezes.'],
    ['Um café, um respiro, um passo de cada vez.', 'Não precisa resolver o dia inteiro agora.'],
    ['Segunda não precisa doer.', 'Começa devagar. O corpo acompanha melhor assim.'],
    ['Antes do celular, você.', 'Os primeiros cinco minutos do dia são seus.'],
    ['O dia pode ser corrido. Você não.', 'Pressa demais vira tensão no ombro.'],
    ['Bebe água antes do café.', 'O corpo acorda com sede depois de uma noite inteira.'],
    ['Alonga antes de sair de casa.', 'Trinta segundos esticando as costas mudam a postura do dia.'],
    ['Começa o dia sem pressa no peito.', 'Inspira pelo nariz, solta pela boca, três vezes.'],
    ['Cuidar do corpo também é trabalho.', 'E rende mais do que qualquer reunião.'],
    ['Hoje, menos ombro na orelha.', 'Repara agora: ele está tenso? Solta.'],
    ['Sol, água e um pouco de silêncio.', 'O básico ainda funciona.'],
    ['Quem descansa decide melhor.', 'Dormiu mal? Vai com calma nas decisões grandes.'],
    ['Seu corpo carrega a semana. Cuida dele.', 'Uma pausa de verdade muda o resto dos dias.'],
    ['Bom dia pra quem acordou cansado.', 'Cansaço acumulado não some sozinho. Pede pausa.'],
    ['Começa pela respiração.', 'Ela é o único controle remoto do sistema nervoso.'],
    ['Hoje você não precisa provar nada.', 'Faz o seu, no seu ritmo.'],
    ['Seu corpo te leva pra todo lado.', 'Lembra de agradecer de vez em quando.'],
    ['Seis da manhã em São Paulo.', 'A cidade já buzina. Você ainda pode respirar.'],
    ['Antes de vestir a armadura do dia…', 'Fica um minuto só com você.'],
    ['Postura começa no travesseiro.', 'Dormir de bruços força o pescoço a noite toda.'],
    ['Um homem tranquilo resolve mais.', 'Calma não é lentidão. É clareza.'],
    ['O dia começa pelos ombros.', 'Se eles acordam tensos, o resto vai junto.'],
    ['Respira. Você chegou até aqui.', 'O resto a gente resolve um passo por vez.'],
    ['Pequenos cuidados, todo dia.', 'É assim que o corpo aguenta a rotina.'],
    ['Hoje é um bom dia pra se priorizar.', 'Nem que seja por uma hora.'],
    ['Acordar não é correr.', 'Levanta, estica, respira. Depois o resto.'],
    ['Bom dia, Bela Vista.', 'Café na padaria, céu cinza, e você aí, firme.'],
    ['Seu ombro não é cabide de problema.', 'Solta o que não é seu.'],
    ['O corpo avisa antes de cobrar.', 'Escuta os sinais pequenos.'],
  ],
  tarde: [
    ['Metade do dia. Como está o seu ombro?', 'Se ele subiu até a orelha, solta. Ninguém está vendo.'],
    ['Pausa de três respirações. Agora.', 'Inspira em 4, segura em 4, solta em 6.'],
    ['O e-mail espera. Seu corpo, não.', 'Levanta, estica as costas, bebe água.'],
    ['A tarde pesa mais na nuca.', 'Celular na altura dos olhos alivia o pescoço.'],
    ['Cansaço também é sinal.', 'Corpo pedindo pausa não é fraqueza, é aviso.'],
    ['Depois do almoço, cinco minutos.', 'Uma caminhada curta ajuda a digestão e a cabeça.'],
    ['Reunião atrás de reunião?', 'Entre uma e outra, solta a mandíbula.'],
    ['Três da tarde: o corpo pede café.', 'Às vezes ele só quer água e um alongamento.'],
    ['Sentado há quanto tempo?', 'A cada hora, um minuto em pé. Suas costas agradecem.'],
    ['A tarde não precisa ser maratona.', 'Divide em pedaços. Respira entre eles.'],
    ['Olha pela janela por um minuto.', 'Os olhos descansam quando olham longe.'],
    ['Seu pescoço está pra frente agora?', 'Puxa o queixo levemente para trás. Pronto.'],
    ['Trânsito na volta? Respira no sinal.', 'Cada sinal vermelho é uma pausa grátis.'],
    ['Tarde pesada, mãos tensas.', 'Abre e fecha as mãos dez vezes. Solta os dedos.'],
    ['Ninguém rende oito horas seguidas.', 'Pausa curta também é produtividade.'],
    ['O corpo fala baixo à tarde.', 'Dor de cabeça, olho cansado, costas duras. Escuta.'],
    ['Respira antes de responder.', 'Aquela mensagem pode esperar trinta segundos.'],
    ['Metade da semana já foi.', 'Você está indo bem. De verdade.'],
    ['Ombro, pescoço, mandíbula.', 'Os três guardam o estresse da tarde. Solta um por vez.'],
    ['Lembra de almoçar sentado.', 'Comer correndo também é tensão.'],
    ['Boa tarde pra quem está segurando tudo.', 'Você não precisa carregar sozinho.'],
    ['Faltam poucas horas.', 'Termina o dia sem levar o trabalho no corpo.'],
  ],
  noite: [
    ['O dia acabou. Deixa o corpo saber disso.', 'Banho quente, luz baixa, celular longe.'],
    ['Desliga o celular. Liga você.', 'A cabeça só desacelera quando o corpo para.'],
    ['Noite boa começa com o corpo leve.', 'Sono que descansa começa antes de deitar.'],
    ['Você segurou o dia inteiro.', 'Agora pode soltar.'],
    ['Amanhã você resolve. Hoje, descansa.', 'Um homem descansado decide melhor.'],
    ['Banho quente não é só higiene.', 'É o sinal que o corpo precisa pra desligar.'],
    ['A cidade não para. Você pode.', 'Fecha a cortina, abaixa a luz, respira fundo.'],
    ['Deita e repara nos ombros.', 'Eles ainda estão no expediente? Solta.'],
    ['Sexta à noite também é pra descansar.', 'Nem todo fim de semana precisa de agenda cheia.'],
    ['Cabeça a mil antes de dormir?', 'Escreve o que preocupa num papel e deixa ali.'],
    ['Noite de domingo pesa?', 'A semana começa amanhã. Hoje ainda é seu.'],
    ['Respira mais longo do que inspira.', 'Soltar devagar acalma o coração.'],
    ['Telas acendem a cabeça.', 'Meia hora sem celular antes de dormir muda o sono.'],
    ['Você merece uma noite inteira.', 'Sem acordar travado, sem acordar cansado.'],
    ['O corpo cobra o que a mente ignora.', 'Escuta antes que ele grite.'],
    ['Fim de expediente. Fim de tensão.', 'Deixa o trabalho no trabalho.'],
    ['Silêncio também é cuidado.', 'Dez minutos sem barulho nenhum. Tenta hoje.'],
    ['Boa noite pra quem chegou tarde.', 'Não importa a hora. Descansa.'],
    ['A noite é do corpo.', 'De dia ele trabalha pra você. De noite, você trabalha pra ele.'],
    ['Deixa o dia escorrer no banho.', 'Água quente nas costas, olhos fechados, um minuto.'],
    ['Travesseiro alto demais?', 'O pescoço precisa ficar alinhado com as costas.'],
    ['Respira e solta a mandíbula.', 'Muita gente dorme com os dentes cerrados.'],
    ['Mais uma semana vencida.', 'Você aguentou muita coisa. Merece descanso.'],
    ['Noite tranquila, manhã melhor.', 'O amanhã começa hoje, na hora de deitar.'],
    ['Não leva a briga pra cama.', 'Resolve, ou deixa pra amanhã com a cabeça fria.'],
    ['Luz baixa, corpo mole.', 'O cérebro entende que é hora de parar.'],
    ['O descanso também é seu trabalho.', 'Sem ele, nada rende.'],
  ],
  edu: [
    ['O estresse fica guardado nas costas.', 'Ombro alto, nuca dura, mandíbula travada. A massagem terapêutica solta esses pontos.'],
    ['Toque lento tira o corpo do modo alerta.', 'Toques leves avisam ao corpo que ele está seguro. A respiração desce.'],
    ['Pescoço de celular existe.', 'Cada centímetro de cabeça pra frente pesa mais na nuca.'],
    ['Dor nas costas e estresse andam juntos.', 'Tensão emocional vira tensão muscular.'],
    ['Massagem melhora o sono.', 'Corpo solto adormece mais rápido e acorda menos travado.'],
    ['Por que a pistola nos nós?', 'Ela alcança pontos mais duros que as mãos sozinhas demoram a soltar.'],
    ['Respiração lenta baixa a ansiedade.', 'Soltar o ar devagar ativa o lado do sistema nervoso que acalma.'],
    ['Mandíbula travada dá dor de cabeça.', 'Muita dor de cabeça começa nos músculos do rosto e da nuca.'],
    ['Sentar muito encurta o quadril.', 'E aí a lombar paga a conta.'],
    ['Primeira massagem? Tudo combinado antes.', 'Pressão, música e o que você prefere. Sem julgamento.'],
    ['O que levar pra sessão?', 'Nada. Só vir de banho tomado.'],
    ['Massagem não é luxo.', 'É manutenção pro corpo que aguenta a rotina toda.'],
    ['Com que frequência fazer?', 'Pra quem vive tenso, uma vez a cada duas ou três semanas já faz diferença.'],
    ['Água depois da massagem.', 'Ajuda o corpo a se recuperar e evita a sensação de peso.'],
    ['Ombro dolorido de academia?', 'Massagem terapêutica ajuda na recuperação muscular.'],
    ['Por que a cabeça desliga na massagem?', 'O toque contínuo tira a atenção dos pensamentos e leva pro corpo.'],
    ['A experiência sensorial: o que é?', 'Começa com a terapêutica e segue com toques leves e lentos. Uma sessão pra desligar a cabeça.'],
    ['Clássica: o que é?', 'Massagem terapêutica do corpo todo, pressão firme, pra soltar a tensão.'],
    ['Massagem Mix: o que é?', 'A experiência mais completa, sempre combinada antes, no seu ritmo.'],
    ['Discrição em primeiro lugar.', 'Atendimento individual, com hora marcada, um cliente por vez.'],
    ['Como reservar?', 'Escolha a sessão no site, sinal de R$ 40 no Pix e pronto.'],
    ['Precisa remarcar?', 'É grátis até 12 horas antes.'],
    ['Cupom RELAX25.', 'R$ 25 de desconto em qualquer massagem reservando pelo link do site.'],
    ['Onde fica?', 'Bela Vista, a 5 minutos do metrô Anhangabaú.'],
    ['Atende em casa também.', 'No seu endereço em São Paulo, com hora marcada.'],
    ['Sinais de que você precisa de pausa:', 'Ombro duro, sono ruim, cabeça que não desliga.'],
    ['Tensão no ombro direito?', 'Mouse e celular costumam ser os culpados.'],
    ['Respirar pelo peito cansa.', 'Respirar pela barriga relaxa. Testa agora.'],
    ['Por que homens adiam o cuidado?', 'Porque aprenderam a aguentar. Não precisa ser assim.'],
    ['Pausa não é preguiça.', 'É o que mantém o corpo funcionando por anos.'],
    ['O corpo lembra do estresse.', 'Mesmo quando a cabeça já esqueceu.'],
    ['Massagem e humor.', 'Corpo relaxado deixa a irritação mais longe.'],
    ['Primeira vez dá receio. Normal.', 'Por isso tudo começa com uma conversa rápida.'],
    ['Pressão forte ou leve?', 'Você escolhe. E pode mudar no meio da sessão.'],
    ['Lombar travada?', 'Muitas vezes o problema começa no quadril e na postura sentada.'],
    ['Quanto tempo dura?', 'Clássica de 40 a 60 min. A experiência sensorial e a Massagem Mix, de 60 a 80 min.'],
  ],
  reflexao: [
    ['Você resolve tudo. Quem resolve você?', 'Hoje é um bom dia pra se colocar na agenda.'],
    ['Homem também precisa de cuidado.', 'Não é luxo. É manutenção.'],
    ['Quando foi sua última pausa de verdade?', 'Sem celular, sem pressa, sem cobrança.'],
    ['Força também é saber parar.', 'Quem nunca descansa, uma hora quebra.'],
    ['Você não precisa aguentar tudo calado.', 'O corpo sente o que a gente não fala.'],
    ['Cuidar de si não é egoísmo.', 'É o que te deixa inteiro pra cuidar dos outros.'],
    ['Tempo pra você não é tempo perdido.', 'É investimento que volta em disposição.'],
    ['Seu corpo é a sua casa.', 'Nenhuma casa aguenta anos sem manutenção.'],
    ['Pressa em tudo, presença em nada.', 'Hoje, faz uma coisa de cada vez.'],
    ['O que te tira do eixo?', 'Reconhecer já é metade do caminho.'],
    ['Descansar sem culpa.', 'Você não precisa merecer uma pausa.'],
    ['Sua cabeça descansa quando?', 'Se a resposta é "nunca", tem algo pra mudar.'],
    ['Sentir também é coisa de homem.', 'Cansaço, saudade, alívio. Tudo cabe.'],
    ['Você cuida do carro, do celular, da casa…', 'E do corpo que leva tudo isso?'],
    ['Uma hora só sua.', 'Sem ser pai, chefe, filho ou marido. Só você.'],
    ['Silêncio não é vazio.', 'É espaço pra respirar.'],
    ['O corpo guarda o que a mente evita.', 'Cuidar de um ajuda o outro.'],
    ['Você é mais que a sua produtividade.', 'Descansar também é viver.'],
    ['Ninguém vê sua tensão.', 'Mas você sente. Isso basta pra cuidar.'],
    ['Quanto pesa a sua semana?', 'Divide o peso. Não carrega tudo nos ombros.'],
    ['Respira. Ninguém está te cobrando agora.', 'Só você.'],
    ['Autocuidado não tem gênero.', 'Tem necessidade.'],
    ['O que você faria com uma hora de paz?', 'Pensa nisso hoje.'],
    ['Leveza também se treina.', 'Um respiro por vez.'],
  ],
}

// Ordem da semana: começa no domingo. Cada dia tem um tipo, e cada tipo anda no seu próprio banco, sem repetir.
const SEMANA: Tipo[] = ['reflexao', 'dia', 'edu', 'noite', 'tarde', 'edu', 'dia']

export const HASHTAGS = [
  '#massagemsp #massagemmasculina #belavistasp #autocuidadomasculino #relaxarhoje',
  '#saopaulo #bemestarmasculino #massagemterapeutica #relaxamento #relaxarhoje',
  '#autocuidado #homemquesecuida #massagemsaopaulo #centrosp #relaxarhoje',
]

const dia0 = Date.UTC(2026, 0, 4) // um domingo: referência fixa para contar os dias
export const indiceDoDia = (data: string) => Math.round((Date.UTC(+data.slice(0, 4), +data.slice(5, 7) - 1, +data.slice(8, 10)) - dia0) / 86400000)

export type Post = { data: string; tipo: Tipo; titulo: string; sub: string; n: number; rodada: number; legenda: string }

/** Conteúdo do dia. Cada tipo percorre o banco inteiro antes de repetir; na volta, o complemento muda de par para variar. */
export function postDoDia(data: string): Post {
  const g = indiceDoDia(data)
  const tipo = SEMANA[((g % 7) + 7) % 7]
  const semanas = Math.floor(g / 7)
  const porSemana = SEMANA.filter((t) => t === tipo).length
  const posNaSemana = SEMANA.slice(0, ((g % 7) + 7) % 7).filter((t) => t === tipo).length
  const k = semanas * porSemana + posNaSemana
  const banco = BANCO[tipo]
  const rodada = Math.floor(k / banco.length)
  const i = ((k % banco.length) * 7 + rodada * 3) % banco.length // embaralha sem repetir dentro da rodada (7 é primo com os tamanhos)
  const [titulo, sub0] = banco[i]
  const sub = rodada % 2 === 0 ? sub0 : banco[(i + 1 + rodada) % banco.length][1]
  const legenda = montarLegenda(tipo, titulo, sub, g)
  return { data, tipo, titulo, sub, n: i, rodada, legenda }
}

export function montarLegenda(tipo: Tipo, titulo: string, sub: string, g = 0) {
  const abre = tipo === 'dia' ? 'Bom dia! ' : tipo === 'tarde' ? 'Boa tarde! ' : tipo === 'noite' ? 'Boa noite! ' : ''
  const fecha = ['', '\n\nSe fizer sentido, o link da bio tem tudo.', '\n\nAtendimento individual na Bela Vista, com discrição.', ''][((g % 4) + 4) % 4]
  return `${abre}${titulo} ${sub}${fecha}\n\n${HASHTAGS[((g % 3) + 3) % 3]}`
}

// ---- Banco de ideias: um fluxo só ----
// Todos os posts num lugar só, organizados por objetivo. O pacote de 15 dias
// foi dobrado aqui dentro (origem 'pacote15') com as legendas reescritas no
// tom terapêutico. Textos novos evitam os termos adultos e a palavra
// "Sensitiva": usa-se "experiência sensorial", "sessão" ou "massagem relaxante".

export type Objetivo = 'atrair' | 'educar' | 'vender' | 'prova'
export type IdeiaTipo = Tipo | 'dor' | 'pergunta' | 'horarios' | 'prova' | 'oferta'
export type Ideia = { id: string; objetivo: Objetivo; tipo: IdeiaTipo; titulo: string; sub: string; legenda: string; origem: 'pacote15' | 'banco' | 'novo' }

/** Rótulo da arte: dor, pergunta, oferta e horários usam o rótulo educativo; prova usa o de reflexão. */
export function tipoArte(i: Ideia): Tipo {
  if (i.tipo === 'dor' || i.tipo === 'pergunta' || i.tipo === 'horarios' || i.tipo === 'oferta') return 'edu'
  if (i.tipo === 'prova') return 'reflexao'
  return i.tipo
}

const WA = `https://wa.me/${whatsapp}`
const H = HASHTAGS[0]

const DOR: Ideia[] = [
  { id: 'dor-1', objetivo: 'vender', tipo: 'dor', titulo: 'Ombro travado no fim do dia?', sub: 'A massagem terapêutica solta o que a semana prendeu.', legenda: `Você passa o dia inteiro com o ombro lá em cima e só percebe quando chega em casa. O estresse do dia fica guardado nas costas, e a massagem terapêutica solta o que a semana prendeu.\n\nSe você se reconheceu, chama no WhatsApp e garante o seu horário: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'dor-2', objetivo: 'vender', tipo: 'dor', titulo: 'Lombar travada de tanto sentar?', sub: 'Pressão firme e pistola nos nós mais duros.', legenda: `Trabalho sentado o dia inteiro cobra na lombar. A clássica trabalha o corpo todo com pressão firme e pistola nos pontos mais tensos, pra você sair de lá solto.\n\nChama no WhatsApp e garante o seu horário: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'dor-3', objetivo: 'vender', tipo: 'dor', titulo: 'A cabeça não desliga nem no fim de semana?', sub: 'Toque lento tira o corpo do modo alerta.', legenda: `Quando a cabeça não para, o corpo também não descansa. Toques leves e lentos avisam ao corpo que ele está seguro, a respiração desce e a cabeça para de correr.\n\nSe a sua cabeça precisa de uma pausa, chama no WhatsApp: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'dor-4', objetivo: 'vender', tipo: 'dor', titulo: 'Dormindo mal e acordando cansado?', sub: 'Corpo solto adormece mais rápido e acorda menos travado.', legenda: `Sono que não descansa não é só cansaço, é o corpo pedindo uma pausa. Uma sessão no fim da tarde muda a noite inteira.\n\nChama no WhatsApp e garante o seu horário: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'dor-5', objetivo: 'vender', tipo: 'dor', titulo: 'Dor de cabeça que começa na mandíbula?', sub: 'Muita dor de cabeça começa nos músculos do rosto e da nuca.', legenda: `Mandíbula travada, nuca dura, dor de cabeça no fim do dia. Muita gente dorme com os dentes cerrados sem perceber, e o corpo cobra.\n\nSe essa dor é a sua rotina, chama no WhatsApp: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'dor-6', objetivo: 'vender', tipo: 'dor', titulo: 'Pescoço duro de olhar pro celular o dia todo?', sub: 'Cada centímetro de cabeça pra frente pesa mais na nuca.', legenda: `Celular na mão, cabeça pra frente, pescoço reclamando. O pescoço de celular existe, e a massagem terapêutica solta essa tensão.\n\nChama no WhatsApp e garante o seu horário: ${WA}\n\n${H}`, origem: 'novo' },
]

const PERGUNTA: Ideia[] = [
  { id: 'pergunta-1', objetivo: 'educar', tipo: 'pergunta', titulo: 'É tudo discreto?', sub: 'Atendimento individual, um cliente por vez, com hora marcada.', legenda: `Sim. Atendimento individual, com hora marcada e total discrição. O endereço exato só vai pra você depois da reserva, pelo WhatsApp.\n\nFicou alguma dúvida? Chama no WhatsApp: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'pergunta-2', objetivo: 'educar', tipo: 'pergunta', titulo: 'O que eu levo pra sessão?', sub: 'Nada. Só vir de banho tomado.', legenda: `Nada. Você só precisa vir de banho tomado. Pressão, música e o que você prefere, a gente combina antes de começar, sem julgamento.\n\nChama no WhatsApp pra marcar: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'pergunta-3', objetivo: 'educar', tipo: 'pergunta', titulo: 'Como funciona a reserva?', sub: 'Escolhe a sessão no site e segura o horário com R$ 40 no Pix.', legenda: `É simples: você escolhe a sessão no site e faz o sinal de R$ 40 no Pix, que é descontado do total. O restante é só depois da sessão. O endereço chega 1 hora antes, no dia da sessão.\n\nReserva pelo link da bio ou chama no WhatsApp: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'pergunta-4', objetivo: 'educar', tipo: 'pergunta', titulo: 'Precisou remarcar?', sub: 'É grátis até 12 horas antes.', legenda: `Avisando até 12 horas antes, você remarca sem custo nenhum. Imprevisto acontece, e aqui não vira dor de cabeça.\n\nChama no WhatsApp pra remarcar: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'pergunta-5', objetivo: 'educar', tipo: 'pergunta', titulo: 'Onde fica o atendimento?', sub: 'Bela Vista, a 5 minutos do metrô Anhangabaú. Também atendo no seu endereço.', legenda: `O atendimento é na Bela Vista, a 5 minutos do metrô Anhangabaú, numa suíte simples e reservada. Também atendo no seu endereço em São Paulo, com hora marcada.\n\nChama no WhatsApp pra marcar: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'pergunta-6', objetivo: 'educar', tipo: 'pergunta', titulo: 'Primeira vez dá receio. Normal.', sub: 'Tudo começa com uma conversa rápida, no seu ritmo.', legenda: `Primeira vez dá receio, e isso é normal. Por isso tudo começa com uma conversa rápida: pressão, música e o que você prefere. Você não precisa saber nada antes, só vir.\n\nChama no WhatsApp e tira suas dúvidas: ${WA}\n\n${H}`, origem: 'novo' },
]

const OFERTA: Ideia[] = [
  { id: 'oferta-1', objetivo: 'vender', tipo: 'oferta', titulo: 'R$ 25 off pelo link do site.', sub: 'Cupom RELAX25 em qualquer sessão, até 30 de dezembro.', legenda: `Cupom RELAX25: R$ 25 off em qualquer massagem reservando pelo site. Clássica R$ 155, experiência sensorial R$ 225, Massagem Mix R$ 365.\n\nVale até 30 de dezembro. Reserva pelo link da bio.\n\n${H}`, origem: 'novo' },
  { id: 'oferta-2', objetivo: 'vender', tipo: 'oferta', titulo: 'Leve 5, pague 4.', sub: 'Cinco sessões pra usar em até 60 dias. A quinta é por conta da casa.', legenda: `Pacote de 5 sessões: você paga 4 e usa em até 60 dias. Marca a primeira data no site e combina as próximas direto comigo no WhatsApp.\n\nPacote não acumula com cupom. Chama pra fechar o seu: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'oferta-3', objetivo: 'vender', tipo: 'oferta', titulo: 'Duas vezes no mês, com 10% off.', sub: 'Duas sessões pra usar em até 30 dias.', legenda: `Plano 2x no mês: duas sessões pra usar em até 30 dias, com 10% de desconto nas duas. Pra quem quer uma pausa de verdade na rotina, toda quinzena.\n\nPlano não acumula com cupom. Chama no WhatsApp pra fechar: ${WA}\n\n${H}`, origem: 'novo' },
  { id: 'oferta-4', objetivo: 'vender', tipo: 'oferta', titulo: 'Vale-presente pra quem você gosta.', sub: 'Uma sessão de presente, sem precisar escolher a data agora.', legenda: `Conhece alguém que está precisando de uma pausa? O vale-presente é uma sessão pra essa pessoa usar quando quiser, com hora marcada.\n\nChama no WhatsApp pra combinar: ${WA}\n\n${H}`, origem: 'novo' },
]

// Prova: as 11 avaliações reais de lib/content.ts. O rótulo de sessão não
// aparece no post, só o texto, o nome e quando foi — nada inventado.
const PROVA: Ideia[] = reviews
  .map((r, k) => {
    const primeira = r.text.split('. ')[0]
    const frase = primeira.endsWith('.') ? primeira : `${primeira}.`
    return {
      id: `prova-${k + 1}`,
      objetivo: 'prova' as const,
      tipo: 'prova' as const,
      titulo: `“${frase}”`,
      sub: `${r.name} · ${r.stars} ${r.stars === 1 ? 'estrela' : 'estrelas'}`,
      legenda: `“${r.text}”\n\n${r.name} · ${r.when}\n\nQuem veio, conta. Quer sentir isso também? Chama no WhatsApp: ${WA}\n\n${H}`,
      origem: 'novo' as const,
    }
  })

// Pacote de 15 dias dobrado para dentro do banco. Legendas 06, 10 e 14
// reescritas no tom terapêutico (antes citavam "Sensitiva" e "Mix Tântrico");
// as demais são as originais de lib/criativos.ts. As imagens diaN-feed/story
// continuam em public/criativos para uso manual.
const PACOTE15: Ideia[] = [
  { id: 'pacote-01', objetivo: 'atrair', tipo: 'dia', titulo: 'A cidade acelera. Você não precisa.', sub: 'Antes do trânsito e da primeira reunião, três respirações lentas.', legenda: `Bom dia, São Paulo. A cidade acelera, mas você não precisa. Antes do trânsito e da primeira reunião, três respirações lentas. Seu ombro agradece.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-02', objetivo: 'educar', tipo: 'edu', titulo: 'O estresse do dia fica guardado nas costas.', sub: 'A massagem terapêutica solta o que a semana prendeu.', legenda: `Ombro alto, nuca dura, mandíbula travada. O estresse do dia fica guardado nas costas, e a massagem terapêutica solta o que a semana prendeu. Reserve pelo link da bio com R$ 25 off.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-03', objetivo: 'atrair', tipo: 'reflexao', titulo: 'Homem também precisa de cuidado.', sub: 'Quando foi a última vez que você parou uma hora por você?', legenda: `Bom dia. Homem também precisa de cuidado. Não é luxo, é manutenção. Quando foi a última vez que você parou uma hora por você?\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-04', objetivo: 'vender', tipo: 'dor', titulo: 'Seu corpo está pedindo uma pausa.', sub: 'Ombro duro, sono que não descansa e cabeça que não desliga.', legenda: `3 sinais de que seu corpo pede uma pausa: ombro duro no fim do expediente, sono que não descansa e cabeça que não desliga nem no fim de semana. Se identificou? Me chama no WhatsApp.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-05', objetivo: 'atrair', tipo: 'dia', titulo: 'Depois da Marginal, você merece silêncio.', sub: 'Uma hora só sua, longe do celular, a 5 minutos do metrô Anhangabaú.', legenda: `Bom dia. Depois da Marginal, você merece silêncio. Uma hora só sua, longe do celular, a 5 minutos do metrô Anhangabaú.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-06', objetivo: 'vender', tipo: 'edu', titulo: 'Três jeitos de desligar.', sub: 'Clássica, experiência sensorial e Massagem Mix. Detalhes no site.', legenda: `Três jeitos de desligar: a clássica pra soltar o corpo, a experiência sensorial de toque lento e a Massagem Mix, a experiência mais completa. Detalhes no site, link na bio.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-07', objetivo: 'atrair', tipo: 'dia', titulo: 'Sem pressa. No seu ritmo.', sub: 'Atendimento individual, com hora marcada e total discrição.', legenda: `Bom dia. Sem pressa, no seu ritmo. Atendimento individual, com hora marcada e total discrição.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-08', objetivo: 'educar', tipo: 'pergunta', titulo: 'Tudo combinado antes de começar.', sub: 'Pressão, música e o que você prefere. Sem julgamento, no seu ritmo.', legenda: `Primeira vez? Antes de começar a gente combina pressão, música e o que você prefere. Sem julgamento, no seu ritmo. Você só precisa vir de banho tomado.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-09', objetivo: 'atrair', tipo: 'reflexao', titulo: 'Você resolve tudo. Quem resolve você?', sub: 'Hoje é um bom dia pra se colocar na agenda.', legenda: `Bom dia. Você resolve tudo: trabalho, casa, problema dos outros. Quem resolve você? Hoje é um bom dia pra se colocar na agenda.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-10', objetivo: 'educar', tipo: 'edu', titulo: 'Toque lento tira o corpo do modo alerta.', sub: 'A respiração desce e a cabeça para de correr.', legenda: `Toques leves e lentos avisam ao corpo que ele está seguro. A respiração desce e a cabeça para de correr. É por isso que a experiência sensorial desliga de verdade.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-11', objetivo: 'atrair', tipo: 'dia', titulo: 'Ansiedade também mora no corpo.', sub: 'Solta o corpo que a cabeça acompanha.', legenda: `Bom dia. Ansiedade também mora no corpo. Solta o corpo que a cabeça acompanha.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-12', objetivo: 'educar', tipo: 'pergunta', titulo: 'Simples. Discreto. Rápido.', sub: 'Sinal de R$ 40 no Pix. Remarque grátis até 12h antes.', legenda: `Reservar é simples e discreto: escolha a sessão no site, faça o sinal de R$ 40 no Pix e pronto. Precisou mudar? Remarque grátis até 12h antes.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-13', objetivo: 'atrair', tipo: 'dia', titulo: 'Uma hora sua muda a semana inteira.', sub: 'Bela Vista, a 5 minutos do metrô Anhangabaú.', legenda: `Bom dia. Uma hora sua muda a semana inteira. Bela Vista, a 5 minutos do metrô Anhangabaú.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-14', objetivo: 'vender', tipo: 'oferta', titulo: 'R$ 25 off pelo link do site.', sub: 'Clássica R$ 155, experiência sensorial R$ 225, Massagem Mix R$ 365.', legenda: `Cupom RELAX25: R$ 25 off em qualquer massagem pelo link do site. Clássica R$ 155, experiência sensorial R$ 225, Massagem Mix R$ 365.\n\n${H}`, origem: 'pacote15' },
  { id: 'pacote-15', objetivo: 'atrair', tipo: 'dia', titulo: 'Sábado é pra soltar o corpo.', sub: 'Agenda aberta, te espero.', legenda: `Bom fim de semana. Sábado é pra soltar o corpo. Agenda aberta, te espero.\n\n${H}`, origem: 'pacote15' },
]

// Saudações do ciclo como complemento: uma amostra do BANCO, não a base.
const SAUDACAO: Ideia[] = ([
  ['dia', 0], ['dia', 2], ['tarde', 0], ['tarde', 4], ['noite', 0], ['noite', 3],
] as [Tipo, number][]).map(([t, k], i) => {
  const [titulo, sub] = BANCO[t][k]
  return { id: `saudacao-${i + 1}`, objetivo: 'atrair', tipo: t, titulo, sub, legenda: montarLegenda(t, titulo, sub, i), origem: 'banco' }
})

export const BANCO_IDEIAS: Ideia[] = [...DOR, ...PERGUNTA, ...OFERTA, ...PROVA, ...PACOTE15, ...SAUDACAO]
