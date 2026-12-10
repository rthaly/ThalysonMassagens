// Páginas de SEO local. Cada uma tem texto próprio (não é o mesmo texto trocando o bairro).
// Só vocabulário público: nada de termos adultos. Sem distâncias ou tempos de caminhada inventados.
export type Local = {
  slug: string
  title: string // até 60 caracteres, antes do " | Relaxar hoje com Thalyson"
  description: string // até 155 caracteres
  h1: string
  intro: string
  blocos: { h2: string; p: string }[]
  faq: { q: string; a: string }[]
}

export const LOCAIS: Local[] = [
  {
    slug: 'bela-vista',
    title: 'Massagem na Bela Vista, São Paulo',
    description: 'Massagem individual na Bela Vista, SP, com hora marcada e valores claros antes de ir. Atendimento direto com Thalyson. Reserve pelo WhatsApp.',
    h1: 'Massagem na Bela Vista, em São Paulo',
    intro: 'Atendo na Bela Vista, numa suíte residencial simples e reservada, perto do Metrô Anhangabaú. Cada horário é de uma pessoa só: você chega, a gente alinha pressão e música, e o tempo todo é seu.',
    blocos: [
      { h2: 'Para quem é este atendimento', p: 'Para quem trabalha sentado o dia inteiro, treina pesado ou chega ao fim da semana com o corpo travado e a cabeça ligada. Muita gente que passa por aqui nunca fez uma sessão assim, e tudo bem: antes de começar eu pergunto o que você prefere e o que não quer.' },
      { h2: 'Como funciona a reserva', p: 'Você escolhe a sessão e o horário no site, manda o pedido pelo WhatsApp e faz o Pix do sinal de R$ 40, que entra como desconto no valor total. Eu confirmo pessoalmente. O endereço exato da suíte vai pelo WhatsApp depois da reserva.' },
      { h2: 'Sessões e valores', p: 'A Massagem Terapêutica Relaxante (40 a 60 minutos) custa a partir de R$ 180 e é a mais indicada para costas, ombros e pescoço travados. A Massagem Sensitiva (60 a 80 minutos), a partir de R$ 250, é a mais pedida por quem quer desligar da rotina. O aparo masculino na máquina custa R$ 130.' },
    ],
    faq: [
      { q: 'A suíte fica em qual região da Bela Vista?', a: 'Na região da Avenida 9 de Julho, perto do Metrô Anhangabaú. O endereço exato eu mando pelo WhatsApp depois da reserva.' },
      { q: 'Posso remarcar se algo mudar?', a: 'Pode. Avisando até 12 horas antes, devolvo o sinal no Pix ou troco o dia sem custo.' },
      { q: 'Preciso levar alguma coisa?', a: 'Venha de banho tomado e traga um documento com foto: o prédio tem recepção.' },
    ],
  },
  {
    slug: 'avenida-paulista',
    title: 'Massagem perto da Avenida Paulista, SP',
    description: 'Massagem individual perto da Av. Paulista e da Consolação, em São Paulo. Hora marcada, valores claros e atendimento direto com Thalyson.',
    h1: 'Massagem perto da Avenida Paulista',
    intro: 'Se você trabalha na Paulista ou na Consolação, dá para marcar uma sessão depois do expediente. Atendo na Bela Vista, vizinha da Paulista, com horário marcado e só uma pessoa por vez.',
    blocos: [
      { h2: 'Depois do expediente na Paulista', p: 'Se você sai do escritório com o pescoço duro e os ombros sobrecarregados, a Massagem Terapêutica Relaxante foi feita para isso. Ela dura de 40 a 60 minutos, cabe numa saída do trabalho e trabalha o corpo todo com pressão firme, de pés e panturrilhas a costas, pescoço, braços e mãos.' },
      { h2: 'Horários', p: 'Atendo todos os dias, das 9h às 22h. O site mostra os horários livres e o próximo disponível. Se preferir, também vou até o seu endereço em São Paulo; o deslocamento é calculado depois e confirmado no WhatsApp antes de fechar.' },
      { h2: 'Como reservar', p: 'Escolha a sessão no site e envie o pedido pelo WhatsApp. O sinal de R$ 40 no Pix segura o horário e é descontado do total.' },
    ],
    faq: [
      { q: 'Você atende em hotel ou escritório perto da Paulista?', a: 'Atendo no endereço do cliente em São Paulo. Combinamos os detalhes pelo WhatsApp antes de confirmar.' },
      { q: 'Quanto custa a primeira sessão?', a: 'A Massagem Terapêutica Relaxante começa em R$ 180. Os valores de cada sessão aparecem antes de você enviar o pedido.' },
      { q: 'Dá para fazer uma sessão curta?', a: 'A Massagem Terapêutica Relaxante dura de 40 a 60 minutos e o aparo masculino, de 40 a 60. As demais sessões duram de 60 a 80 minutos, e o tempo exato varia de acordo com o ritmo da sessão.' },
    ],
  },
  {
    slug: 'anhangabau-centro',
    title: 'Massagem no Centro de SP, perto do Anhangabaú',
    description: 'Massagem individual no Centro de São Paulo, perto do Metrô Anhangabaú, República e Liberdade. Hora marcada e atendimento direto com Thalyson.',
    h1: 'Massagem no Centro de São Paulo, perto do Metrô Anhangabaú',
    intro: 'A suíte fica perto do Metrô Anhangabaú. Atendo quem vem do Centro, de República, da Liberdade ou de outras regiões da cidade.',
    blocos: [
      { h2: 'Chegando de metrô', p: 'A suíte fica perto do Metrô Anhangabaú. Depois da reserva eu mando o endereço exato e a orientação de como chegar pelo WhatsApp, para você não se perder na região.' },
      { h2: 'Um horário só seu', p: 'Atendo uma pessoa por vez, sem sala de espera e sem cruzar com ninguém na entrada ou na saída. O espaço é simples e reservado, com maca de madeira, música e incenso se você quiser. Se preferir sem incenso, é só pedir.' },
      { h2: 'Valores sem surpresa', p: 'Você vê o valor total, o sinal de R$ 40 e o que sobra para pagar depois da sessão antes de enviar o pedido. O restante pode ser no Pix, no cartão por aproximação ou em dinheiro.' },
    ],
    faq: [
      { q: 'Qual estação de metrô fica mais perto?', a: 'O Metrô Anhangabaú. Passo o endereço exato pelo WhatsApp depois da reserva.' },
      { q: 'Posso pagar no cartão?', a: 'Pode, em até 12 vezes. As taxas do parcelamento eu informo antes, pelo WhatsApp.' },
      { q: 'Tem plano para quem vem com frequência?', a: 'Tem. O plano mensal dá 15% de desconto (Relaxante R$ 153, Sensitiva R$ 212,50, Mix R$ 331,50 por mês) e os pacotes de 2, 4 ou 6 sessões dão 15%, 20% e 25% off.' },
    ],
  },
  {
    slug: 'domicilio-sao-paulo',
    title: 'Massagem em domicílio em São Paulo',
    description: 'Massagem individual no seu endereço em São Paulo. Eu levo os cremes, com hora marcada e valores claros. Atendimento direto com Thalyson.',
    h1: 'Massagem em domicílio em São Paulo',
    intro: 'Se você prefere ficar em casa, eu vou até você. Levo os cremes; só peço que você já esteja de banho tomado na hora combinada.',
    blocos: [
      { h2: 'Como funciona em casa', p: 'Você informa o CEP, o número e o bairro no pedido, e o site já preenche a rua. Eu chego no horário combinado, a gente conversa dois minutos para alinhar pressão e música, e começamos.' },
      { h2: 'Horários e deslocamento', p: 'Para atendimento no endereço, deixo uma folga de 30 minutos antes e depois do horário para o deslocamento. O valor do deslocamento é calculado depois e confirmado no WhatsApp antes de fechar.' },
      { h2: 'Reserva e pagamento', p: 'O sinal de R$ 40 no Pix segura o horário e é descontado do total. O restante você paga depois da sessão, no Pix, no cartão ou em dinheiro. Avisando até 12 horas antes, você remarca ou recebe o sinal de volta.' },
    ],
    faq: [
      { q: 'Quais regiões de São Paulo você atende?', a: 'Atendo no endereço do cliente em São Paulo. Combinamos pelo WhatsApp para confirmar se o horário e o local funcionam.' },
      { q: 'O que eu preciso preparar em casa?', a: 'Estar de banho tomado na hora combinada. Os demais detalhes combinamos pelo WhatsApp antes de confirmar o atendimento.' },
      { q: 'Tem taxa para ir até o endereço?', a: 'O deslocamento é calculado depois e confirmado no WhatsApp antes de fechar.' },
    ],
  },
  {
    slug: 'liberdade',
    title: 'Massagem perto da Liberdade, São Paulo',
    description: 'Massagem individual perto da Liberdade, em São Paulo, com hora marcada e preço antes de ir. Atendimento com Thalyson na Bela Vista.',
    h1: 'Massagem perto da Liberdade',
    intro: 'Mora ou trabalha na Liberdade? Atendo na Bela Vista, bairro vizinho, numa suíte reservada perto do Metrô Anhangabaú. Uma pessoa por horário e sessão sem pressa.',
    blocos: [
      { h2: 'Para quem vem da Liberdade', p: 'Muita gente chega aqui depois de um dia em pé no comércio ou sentado no escritório. Antes de começar, você me diz onde está travado e qual pressão prefere. A Massagem Terapêutica Relaxante trabalha o corpo todo e usa a pistola massageadora nos nós mais duros.' },
      { h2: 'Valores antes de marcar', p: 'A Massagem Terapêutica Relaxante dura de 40 a 60 minutos e custa R$ 180. Para desligar por mais tempo, a Massagem Sensitiva dura de 60 a 80 minutos e custa R$ 250. Com o cupom RELAX25 você paga R$ 25 a menos.' },
      { h2: 'Como reservar', p: 'No site você vê os horários livres, escolhe a sessão e manda o pedido pelo WhatsApp. O sinal de R$ 40 no Pix segura o horário e sai do valor total.' },
    ],
    faq: [
      { q: 'O atendimento é na Liberdade?', a: 'O atendimento é na Bela Vista, bairro vizinho, perto do Metrô Anhangabaú. Também vou até o seu endereço em São Paulo.' },
      { q: 'Tem cupom de desconto?', a: 'Tem: o cupom RELAX25 dá R$ 25 a menos em qualquer massagem.' },
      { q: 'Preciso levar alguma coisa?', a: 'Venha de banho tomado e traga um documento com foto: o prédio tem recepção.' },
    ],
  },
  {
    slug: 'republica',
    title: 'Massagem perto da República, Centro de SP',
    description: 'Massagem individual perto da República, no Centro de São Paulo. Horários livres no site, preço claro e reserva pelo WhatsApp com Thalyson.',
    h1: 'Massagem perto da República',
    intro: 'Quem passa pela República sabe como o Centro cansa. Atendo na Bela Vista, perto do Metrô Anhangabaú, com hora marcada e atenção só para você.',
    blocos: [
      { h2: 'Um respiro no meio do Centro', p: 'Dá para encaixar a sessão no almoço estendido ou na saída do trabalho. A Massagem Terapêutica Relaxante leva de 40 a 60 minutos. Se quiser mais tempo, a Massagem Sensitiva e a Massagem Mix duram de 60 a 80 minutos.' },
      { h2: 'Horários', p: 'Atendo todos os dias, das 9h às 22h. O site mostra o próximo horário livre, então você não precisa ficar perguntando pelo WhatsApp.' },
      { h2: 'Sinal e pagamento', p: 'O sinal de R$ 40 no Pix confirma o horário e é descontado do total. O endereço exato vai pelo WhatsApp depois da reserva.' },
    ],
    faq: [
      { q: 'Quanto custa a massagem mais curta?', a: 'A Massagem Terapêutica Relaxante, de 40 a 60 minutos, custa R$ 180, ou R$ 155 com o cupom RELAX25.' },
      { q: 'Posso remarcar?', a: 'Pode. Avisando até 12 horas antes, troco o dia sem custo ou devolvo o sinal.' },
      { q: 'Atende à noite?', a: 'Sim, até as 22h, todos os dias.' },
    ],
  },
  {
    slug: 'consolacao',
    title: 'Massagem perto da Consolação, São Paulo',
    description: 'Massagem individual perto da Consolação, em São Paulo. Escolha a sessão, veja o preço e reserve pelo WhatsApp. Atendimento com Thalyson.',
    h1: 'Massagem perto da Consolação',
    intro: 'Da Consolação até a Bela Vista é um pulo. Atendo numa suíte reservada, com hora marcada e um cliente por vez, para você chegar, deitar e esquecer o relógio.',
    blocos: [
      { h2: 'Escolha pela sessão', p: 'A Massagem Terapêutica Relaxante (R$ 180) foca em costas, ombros e pescoço travados. A Massagem Sensitiva (R$ 250) junta a terapêutica com toques leves pelo corpo todo. A Massagem Mix (R$ 390) inclui troca de massagem entre os dois.' },
      { h2: 'Atendimento no seu endereço', p: 'Se preferir não sair de casa, vou até você em São Paulo. O deslocamento é calculado depois e confirmado no WhatsApp antes de fechar.' },
      { h2: 'Como reservar', p: 'Veja os horários livres no site, monte o pedido e envie pelo WhatsApp. Eu confirmo pessoalmente.' },
    ],
    faq: [
      { q: 'Qual sessão escolher na primeira vez?', a: 'Para dor e tensão, a Massagem Terapêutica Relaxante. Para relaxar por mais tempo, a Massagem Sensitiva.' },
      { q: 'Tem desconto?', a: 'O cupom RELAX25 dá R$ 25 a menos em qualquer massagem.' },
      { q: 'Onde fica o atendimento?', a: 'Na Bela Vista, perto do Metrô Anhangabaú. O endereço exato vai pelo WhatsApp depois da reserva.' },
    ],
  },
]

export const getLocal = (slug: string) => LOCAIS.find((l) => l.slug === slug)
