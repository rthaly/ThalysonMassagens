// Banco de conteúdos do calendário de criativos (área de gestão).
// Fala do dia do homem de São Paulo, sem cara de venda. Sem termos adultos: vai para o Instagram.
// Cada item: [título da arte, complemento da arte]. A legenda é montada a partir deles e pode ser editada na tela.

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
    ['Sensitiva: o que é?', 'Começa com a terapêutica e segue com toques leves e lentos. Uma sessão sensorial.'],
    ['Clássica: o que é?', 'Massagem terapêutica do corpo todo, pressão firme, pra soltar a tensão.'],
    ['Mix Tântrico: o que é?', 'A experiência mais completa, sempre combinada antes, no seu ritmo.'],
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
    ['Quanto tempo dura?', 'Clássica de 40 a 60 min. Sensitiva e Mix de 60 a 80 min.'],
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
