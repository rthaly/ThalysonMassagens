// Fonte única do texto das sessões em português (o inglês e o espanhol ficam em PACKAGES, no componente da Home).
// summary = uma linha do que é. steps = o que acontece, em ordem. note = uma observação curta (roupa, limites).
export type Session = {
  slug: string; pkgId: string; name: string; summary: string; steps: string[]; note: string
  duration: number; durationLabel: string; price: number; accent: string
}

export const sessions: Session[] = [
  { slug: 'massagem-classica', pkgId: 'classica', name: 'Massagem Clássica', summary: 'Massagem terapêutica do corpo todo com pressão firme. Você me diz onde está mais travado e eu trabalho esses pontos, com a pistola massageadora nos nós mais duros. É a mais procurada pra tirar a tensão de costas, pescoço e ombros.',
    steps: ['Você me diz onde está mais travado', 'Corpo todo com pressão firme: pés, pernas, bumbum, costas, pescoço, braços e mãos', 'Pistola massageadora nos nós mais duros'],
    note: 'Você fica à vontade com a roupa, sempre com cobertura nas áreas que não estão sendo massageadas.', duration: 40, durationLabel: '40 a 60', price: 180, accent: 'sage' },
  { slug: 'massagem-sensitiva', pkgId: 'sensitiva', name: 'Sensitiva', summary: 'Começa com a terapêutica e segue com toques leves e lentos pelo corpo todo. Uma experiência sensorial pra desligar a cabeça, no seu ritmo: você pode falar ou ficar quieto, e pedir pra parar quando quiser. E se o corpo pedir pra soltar tudo, pode deixar — sem obrigação, sem pressa.',
    steps: ['Massagem terapêutica no corpo todo', 'Toques tão leves que parecem plumas e a minha barba passando pelo corpo', 'Relaxamento profundo para fechar a sessão, sempre no seu ritmo e dentro dos seus limites'],
    note: 'Você deita e recebe, sem precisar fazer nada. Seus limites são respeitados.', duration: 60, durationLabel: '60 a 80', price: 250, accent: 'amber' },
  { slug: 'massagem-mix', pkgId: 'completa', name: 'Massagem Mix', summary: 'Junta a terapêutica com os toques leves e a troca de massagem entre os dois, no seu ritmo. É a sessão mais completa, pra quem quer a experiência inteira — até onde o corpo quiser ir.',
    steps: ['Massagem terapêutica no corpo todo, para soltar as dores e a ansiedade', 'Toques leves pelo corpo todo, que dão arrepio, e a minha barba passando em alguns pontos', 'Mais contato e sensações compartilhadas, no ritmo combinado antes', 'Interação: se você quiser, também participa da troca', 'Relaxamento profundo para fechar a sessão, sempre no seu ritmo e dentro dos seus limites'],
    note: 'O ritmo e os limites a gente combina antes.', duration: 60, durationLabel: '60 a 80', price: 390, accent: 'blue' },
  { slug: 'aparo-masculino', pkgId: 'aparo_solo', name: 'Aparo Masculino na Máquina', summary: 'Aparo na máquina com pentes higienizados, sem lâmina, em até 3 regiões. Rápido e prático.',
    steps: ['Você escolhe as áreas e a altura do pente', 'Máquina com pentes higienizados', 'Acabamento limpo'],
    note: '', duration: 40, durationLabel: '40 a 60', price: 130, accent: 'slate' },
]

export type Review = { initials: string; name: string; session: string; stars: number; text: string; when: string }
export const reviews: Review[] = [
  { initials: 'MB', name: 'M. B.', session: 'Sessão', stars: 5, when: 'há 1 semana', text: 'Fiz massagem contigo e curti muito. Marcaremos em breve!' },
  { initials: 'GU', name: 'Gui', session: 'Sessão', stars: 5, when: 'há 2 semanas', text: 'Relaxei até demais. Foi ótimo e gostei de te conhecer. Cheguei em casa bem relaxado.' },
  { initials: 'MA', name: 'Matheus', session: 'Sessão', stars: 5, when: 'há 2 meses', text: 'A massagem é maravilhosa.' },
  { initials: 'ED', name: 'Éder', session: 'Sessão', stars: 5, when: 'há 2 meses', text: 'Amei a massagem.' },
  { initials: 'MP', name: 'Marcos P.', session: 'Massagem Mix', stars: 5, when: 'há 2 meses', text: 'Eu gostei muito. Uma troca interessante.' },
  { initials: 'RM', name: 'Rafael M.', session: 'Sensitiva', stars: 5, when: 'há 3 dias', text: 'Fazia tempo que eu não desligava assim. Começou tirando a tensão das costas e saí leve demais.' },
  { initials: 'LT', name: 'Lucas T.', session: 'Massagem Clássica', stars: 5, when: 'há 1 semana', text: 'Peguei só a clássica porque estava com a lombar travada de treino. A mão é firme na medida certa.' },
  { initials: 'BS', name: 'Bruno S.', session: 'Massagem Mix', stars: 5, when: 'há 2 semanas', text: 'Contato direto sem frescura e mão muito boa. Atendimento muito tranquilo e acolhedor.' },
  { initials: 'DG', name: 'Diego G.', session: 'Sensitiva', stars: 4, when: 'há 2 semanas', text: 'Pedi para apagar o incenso e ele tirou na hora, sem problema. A barba passando no pescoço e nas costas me arrepiou inteiro.' },
  { initials: 'FA', name: 'Felipe A.', session: 'Sensitiva', stars: 5, when: 'há 3 semanas', text: 'Fui meio travado por ser a primeira vez, mas o Thalyson deixa tudo muito natural. Clima reservado e sem pressa.' },
  { initials: 'MC', name: 'Matheus C.', session: 'Massagem Clássica', stars: 5, when: 'há 1 mês', text: 'Trabalho o dia inteiro sentado e estava com o pescoço duro. A mão dele é firme na medida certa.' },
]

export const whatsapp = '5517991360413'
export const reviewUrl = 'https://g.page/r/Cd1aEwEt0R1QEAE/review'
