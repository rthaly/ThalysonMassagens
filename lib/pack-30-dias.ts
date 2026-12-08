// Pack de 30 dias @relaxecomthalyson — artes e legendas aprovadas em 08/12/2026.
// Público: homem de 35 a 60 anos, gay e hétero, curioso. Legendas copiadas
// verbatim de pack-30-dias/legendas.md (nunca reescrever o texto aqui).
// As artes estão em public/criativos/pack-30-dias/diaNN.jpg (1080x1350).
import { indiceDoDia } from './banco-conteudo'

export type PackDia = {
  dia: number
  pilar: string
  gancho: string
  imagem: string
  story: string
  legenda: string
}

const H = '#massagemparahomens #massagemrelaxante #massagemsaopaulo #belavista #terapeutacorporal #desligueacabeca'

export const PACK_30_DIAS: PackDia[] = [
  {
    dia: 1,
    pilar: 'o dia pesa',
    gancho: 'o laptop desligou antes de você.',
    imagem: '/criativos/pack-30-dias/dia01.jpg',
    story: '/criativos/pack-30-dias/story/dia01.jpg',
    legenda: `o laptop desligou antes de você.

o dia foi pesado e o corpo sente tudo. deita aqui. o resto fica pra depois da sessão.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 2,
    pilar: 'o corpo avisa',
    gancho: 'ombro pesado. pescoço duro.',
    imagem: '/criativos/pack-30-dias/dia02.jpg',
    story: '/criativos/pack-30-dias/story/dia02.jpg',
    legenda: `ombro pesado. pescoço duro. todo dia a mesma coisa.

quando a dor vira rotina, o corpo para de avisar e começa a cobrar. não precisa esperar travar de vez.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 3,
    pilar: 'primeira vez',
    gancho: 'curioso pra saber como é?',
    imagem: '/criativos/pack-30-dias/dia03.jpg',
    story: '/criativos/pack-30-dias/story/dia03.jpg',
    legenda: `curioso pra saber como é?

nunca fez massagem e não sabe nem como começa. te explico tudo antes: o que acontece, o que vestir, quanto tempo dura. você manda no ritmo.

relaxante, 40 a 60 minutos, r$ 180. sinal de r$ 40 no pix. cupom relax25: r$ 25 off na primeira sessão, válido até 30/12.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

marca o seu horário no whatsapp.

${H}`,
  },
  {
    dia: 4,
    pilar: 'a noite não desliga',
    gancho: 'três da manhã. olho aberto.',
    imagem: '/criativos/pack-30-dias/dia04.jpg',
    story: '/criativos/pack-30-dias/story/dia04.jpg',
    legenda: `três da manhã. olho aberto. cabeça repassando o dia inteiro.

o corpo cansado e a cabeça ligada não combinam. quando o corpo desliga, o sono vem.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 5,
    pilar: 'treino cobra',
    gancho: 'a escada virou negociação.',
    imagem: '/criativos/pack-30-dias/dia05.jpg',
    story: '/criativos/pack-30-dias/story/dia05.jpg',
    legenda: `treinou perna ontem e hoje descer escada virou negociação.

treino cobra. manutenção não é luxo, é o que deixa você treinar de novo amanhã.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

agenda no whatsapp.

${H}`,
  },
  {
    dia: 6,
    pilar: 'o dia pesa',
    gancho: 'segunda de manhã. o corpo não largou.',
    imagem: '/criativos/pack-30-dias/dia06.jpg',
    story: '/criativos/pack-30-dias/story/dia06.jpg',
    legenda: `segunda de manhã e a semana passada ainda está no corpo.

o corpo não largou o que a semana passada deixou. dá pra começar a semana mais leve.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 7,
    pilar: 'o corpo avisa',
    gancho: 'acostumou com a dor?',
    imagem: '/criativos/pack-30-dias/dia07.jpg',
    story: '/criativos/pack-30-dias/story/dia07.jpg',
    legenda: `acostumou com a dor?

lombar, ombro, pescoço. quando a dor vira rotina, a gente para de perceber, mas o corpo continua cobrando.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 8,
    pilar: 'primeira vez',
    gancho: 'vergonha do corpo.',
    imagem: '/criativos/pack-30-dias/dia08.jpg',
    story: '/criativos/pack-30-dias/story/dia08.jpg',
    legenda: `vergonha do corpo. não sabe o que vestir.

fica de roupa íntima. só a área massageada fica descoberta. ninguém vê nada além do que precisa. e te explico tudo antes.

relaxante, 40 a 60 minutos, r$ 180. sinal de r$ 40 no pix.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

marca o seu horário no whatsapp.

${H}`,
  },
  {
    dia: 9,
    pilar: 'a noite não desliga',
    gancho: 'dormiu oito horas e acordou cansado do mesmo jeito.',
    imagem: '/criativos/pack-30-dias/dia09.jpg',
    story: '/criativos/pack-30-dias/story/dia09.jpg',
    legenda: `dormiu oito horas e acordou cansado do mesmo jeito.

dormir não é o mesmo que descansar. quando o corpo desliga de verdade, o sono restaura.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 10,
    pilar: 'treino cobra',
    gancho: 'voltou a treinar. o corpo sentiu.',
    imagem: '/criativos/pack-30-dias/dia10.jpg',
    story: '/criativos/pack-30-dias/story/dia10.jpg',
    legenda: `voltou a treinar depois de meses parado e o corpo sentiu tudo.

a volta pede cuidado. não é luxo, é manutenção pra continuar treinando.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

agenda no whatsapp.

${H}`,
  },
  {
    dia: 11,
    pilar: 'o dia pesa',
    gancho: 'reunião atrás de reunião.',
    imagem: '/criativos/pack-30-dias/dia11.jpg',
    story: '/criativos/pack-30-dias/story/dia11.jpg',
    legenda: `reunião atrás de reunião. almoço em dez minutos. o dia não parou.

o dia inteiro resolvendo coisa dos outros e o corpo segurando tudo. sessenta minutos sem ninguém pedindo nada.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 12,
    pilar: 'o corpo avisa',
    gancho: 'a mandíbula apertou no trânsito.',
    imagem: '/criativos/pack-30-dias/dia12.jpg',
    story: '/criativos/pack-30-dias/story/dia12.jpg',
    legenda: `a mandíbula apertou no trânsito da volta, sem você perceber.

o corpo segura a tensão do dia inteiro sem avisar. dá pra soltar isso hoje.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 13,
    pilar: 'primeira vez',
    gancho: 'quer marcar. ninguém precisa saber.',
    imagem: '/criativos/pack-30-dias/dia13.jpg',
    story: '/criativos/pack-30-dias/story/dia13.jpg',
    legenda: `quer marcar. ninguém precisa saber.

lugar fechado, só nosso. te explico tudo antes: o que acontece, o que vestir, quanto tempo dura. você manda no ritmo.

relaxante, 40 a 60 minutos, r$ 180. sinal de r$ 40 no pix.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

marca o seu horário no whatsapp.

${H}`,
  },
  {
    dia: 14,
    pilar: 'a noite não desliga',
    gancho: 'cochilou no sofá. acordou pior?',
    imagem: '/criativos/pack-30-dias/dia14.jpg',
    story: '/criativos/pack-30-dias/story/dia14.jpg',
    legenda: `cochilou no sofá depois do jantar e acordou pior, com o pescoço torto.

descanso de sofá não descansa ninguém. sessenta minutos de verdade fazem o que o cochilo não faz.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 15,
    pilar: 'treino cobra',
    gancho: 'correu no fim de semana.',
    imagem: '/criativos/pack-30-dias/dia15.jpg',
    story: '/criativos/pack-30-dias/story/dia15.jpg',
    legenda: `correu no fim de semana e a panturrilha ainda está dura na terça.

corrida cobra. manutenção não é luxo, é o que deixa você correr de novo no fim de semana.

leve 5, pague 4. vale por 30 dias, combina no whatsapp.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

agenda no whatsapp.

${H}`,
  },
  {
    dia: 16,
    pilar: 'o dia pesa',
    gancho: 'sexta chegou. e a respiração?',
    imagem: '/criativos/pack-30-dias/dia16.jpg',
    story: '/criativos/pack-30-dias/story/dia16.jpg',
    legenda: `sexta chegou. e a respiração?

você não lembra quando foi a última vez que respirou fundo. a semana acaba aqui.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 17,
    pilar: 'o corpo avisa',
    gancho: 'dor de cabeça de fim de tarde.',
    imagem: '/criativos/pack-30-dias/dia17.jpg',
    story: '/criativos/pack-30-dias/story/dia17.jpg',
    legenda: `dor de cabeça de fim de tarde. nem o café ajudou hoje.

quando a dor de cabeça vira rotina, o corpo está pedindo outra coisa. dá pra sair daqui mais leve hoje.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 18,
    pilar: 'primeira vez',
    gancho: 'pode falar. ou ficar quieto.',
    imagem: '/criativos/pack-30-dias/dia18.jpg',
    story: '/criativos/pack-30-dias/story/dia18.jpg',
    legenda: `pode falar. ou ficar quieto.

você escolhe. pode parar quando quiser. te explico tudo antes, e na sessão você manda no ritmo.

relaxante, 40 a 60 minutos, r$ 180. sinal de r$ 40 no pix.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

marca o seu horário no whatsapp.

${H}`,
  },
  {
    dia: 19,
    pilar: 'a noite não desliga',
    gancho: 'domingo à noite. sem dormir.',
    imagem: '/criativos/pack-30-dias/dia19.jpg',
    story: '/criativos/pack-30-dias/story/dia19.jpg',
    legenda: `domingo à noite. sem dormir. pensando na semana que nem começou.

a cabeça já está na segunda e o corpo ainda está no domingo. dá pra desligar antes da semana começar.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 20,
    pilar: 'treino cobra',
    gancho: 'jogo no fim de semana.',
    imagem: '/criativos/pack-30-dias/dia20.jpg',
    story: '/criativos/pack-30-dias/story/dia20.jpg',
    legenda: `jogo no fim de semana. dor na segunda, treino na terça. o corpo não acompanha.

futebol cobra. manutenção não é luxo, é o que deixa você jogar de novo no fim de semana.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

agenda no whatsapp.

${H}`,
  },
  {
    dia: 21,
    pilar: 'o dia pesa',
    gancho: 'domingo à noite. a cabeça já tá na segunda?',
    imagem: '/criativos/pack-30-dias/dia21.jpg',
    story: '/criativos/pack-30-dias/story/dia21.jpg',
    legenda: `domingo à noite. a cabeça já tá na segunda?

o fim de semana acabou antes de começar. dá pra desligar antes da semana começar.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 22,
    pilar: 'o corpo avisa',
    gancho: 'perna pesada. o dia todo em pé.',
    imagem: '/criativos/pack-30-dias/dia22.jpg',
    story: '/criativos/pack-30-dias/story/dia22.jpg',
    legenda: `perna pesada. o dia todo em pé.

o dia inteiro sem sentar cobra na perna e na lombar. dá pra sair daqui mais leve hoje.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 23,
    pilar: 'primeira vez',
    gancho: 'não é luxo. manutenção.',
    imagem: '/criativos/pack-30-dias/dia23.jpg',
    story: '/criativos/pack-30-dias/story/dia23.jpg',
    legenda: `não é luxo. é manutenção.

acha que massagem é coisa de quem tem tempo e dinheiro sobrando. 40 a 60 minutos, perto do metrô. te explico tudo antes.

relaxante, 40 a 60 minutos, r$ 180. sinal de r$ 40 no pix. cupom relax25: r$ 25 off na primeira sessão, válido até 30/12.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

marca o seu horário no whatsapp.

${H}`,
  },
  {
    dia: 24,
    pilar: 'a noite não desliga',
    gancho: 'acordou no meio da noite.',
    imagem: '/criativos/pack-30-dias/dia24.jpg',
    story: '/criativos/pack-30-dias/story/dia24.jpg',
    legenda: `acordou no meio da noite e não voltou a dormir.

o corpo cansado e a cabeça ligada não combinam. quando o corpo desliga, o sono vem.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 25,
    pilar: 'treino cobra',
    gancho: 'treina todo dia. e o músculo?',
    imagem: '/criativos/pack-30-dias/dia25.jpg',
    story: '/criativos/pack-30-dias/story/dia25.jpg',
    legenda: `treina todo dia. e o músculo?

nunca desligou de verdade. treino todo dia pede manutenção, não só esforço.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

agenda no whatsapp.

${H}`,
  },
  {
    dia: 26,
    pilar: 'o dia pesa',
    gancho: 'semana de entrega. dormindo pouco.',
    imagem: '/criativos/pack-30-dias/dia26.jpg',
    story: '/criativos/pack-30-dias/story/dia26.jpg',
    legenda: `semana de entrega. dormindo pouco, comendo mal, sem tempo pra nada.

a semana cobra no corpo. dá pra atravessar ela mais leve.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 27,
    pilar: 'o corpo avisa',
    gancho: 'acordou travado. de novo.',
    imagem: '/criativos/pack-30-dias/dia27.jpg',
    story: '/criativos/pack-30-dias/story/dia27.jpg',
    legenda: `acordou travado. de novo.

dormiu torto. o pescoço cobra no dia seguinte. não precisa acostumar com isso.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 28,
    pilar: 'primeira vez',
    gancho: 'pensou mil vezes e deixou pra depois?',
    imagem: '/criativos/pack-30-dias/dia28.jpg',
    story: '/criativos/pack-30-dias/story/dia28.jpg',
    legenda: `pensou mil vezes. e deixou pra depois?

curioso pra saber como é? te explico tudo antes: o que acontece, o que vestir, quanto tempo dura. você manda no ritmo.

relaxante, 40 a 60 minutos, r$ 180. sinal de r$ 40 no pix.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

marca o seu horário no whatsapp.

${H}`,
  },
  {
    dia: 29,
    pilar: 'a noite não desliga',
    gancho: 'vive cansado mesmo descansando.',
    imagem: '/criativos/pack-30-dias/dia29.jpg',
    story: '/criativos/pack-30-dias/story/dia29.jpg',
    legenda: `vive cansado mesmo descansando no fim de semana.

descansou o fim de semana inteiro e continua cansado. descansar não é o mesmo que desligar.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

chama no whatsapp e agenda o seu horário.

${H}`,
  },
  {
    dia: 30,
    pilar: 'treino cobra',
    gancho: 'alonga em casa. o nó continua lá.',
    imagem: '/criativos/pack-30-dias/dia30.jpg',
    story: '/criativos/pack-30-dias/story/dia30.jpg',
    legenda: `alonga em casa, mas o nó no ombro continua lá.

alongar ajuda, mas o nó pede mão. manutenção não é luxo.

leve 5, pague 4. vale por 30 dias, combina no whatsapp.

bela vista, perto do metrô anhangabaú. a domicílio em sp.

agenda no whatsapp.

${H}`,
  },
]

/** Dia do pack para uma data: o dia 1 do pack é o dia 1 do ciclo
 * (data de início guardada em `criativos:inicio`). O ciclo recomeça
 * sozinho a cada 30 dias, do dia 1. */
export function packDoDia(data: string, inicio: string): PackDia {
  const pos = (((indiceDoDia(data) - indiceDoDia(inicio)) % 30) + 30) % 30
  return PACK_30_DIAS[pos]
}
