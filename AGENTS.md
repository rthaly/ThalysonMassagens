# Regras compartilhadas: Muse e Claude Code

Fonte única: GitHub. Antes de qualquer tarefa: `git pull --rebase`, ler este arquivo, o `PASSAGEM.md` e **olhar os PRs abertos** (`gh pr list`).

## Regras do Thalyson
- Português brasileiro, direto e completo; nunca chamar de "amor".
- Contexto antes de agir: encaixar o pedido nas decisões anteriores; a correção mais recente vence.
- Pergunta ou plano: opções/prévia antes. Execução pedida: fazer tudo sem confirmar cada passo.
- Aprovação não é publicação. Publicar, gastar, enviar ou apagar só com ok exato.
- **Nunca fazer merge na `main` sem o ok dele.** Em repositório com deploy automático, merge é publicação.
- Mudança visual ou de sistema: prévia primeiro, teste em versão separada real, virada só com ok explícito depois do teste. HTML solto não é teste de sistema.
- Nunca inventar preço, comissão, prova, design, mascote, cor ou copy. Nunca mudar contato, preço ou copy pública por inferência.
- Conferir o resultado real e renderizado; mergeado não é publicado; o teste no celular dele é a prova final.
- Nunca criar chaves de API; chave existente, ele mesmo cola e salva.
- Nunca colocar no repositório, em log ou na passagem: senha, token, chave, dado de cliente ou de saúde.
- Criativos: foto real rotacionada, nunca rosto falso ou de IA; olhar a imagem pronta antes de entregar.

## Branch, reserva e passagem
- Uma frente = um dono = uma branch: `muse/<tema>-<data>` ou `claude/<tema>-<data>`.
- **Reserva:** antes de codar, registrar dono, branch e escopo no `PASSAGEM.md`, enviar e **abrir um PR em rascunho**. É o PR que o outro agente enxerga. Se já houver PR aberto na mesma frente, parar e avisar.
- Commits pequenos, PR para `main`, nunca force-push em branch compartilhada.
- Ao terminar ou pausar, atualizar o `PASSAGEM.md`: feito, arquivos, testes, estado ao vivo, pendências, próximo passo e o que NÃO mexer.
- Conflito: preservar o trabalho dos dois; se for decisão de produto, mostrar ao Thalyson. Nunca descartar commit alheio.

## Qual repositório está no ar (conferido em 17/12/2026; conferir de novo antes de confiar)
- `relaxarhoje.com.br` e `/gestao`: respondem com o app do `wemake-sistema`, não com o `ThalysonMassagens`.
- `ag.wemake.app.br`: `wemake-sistema`.

## Relaxe
- Este repositório é **público**: nada de nome de cliente, dado interno de operação ou de servidor.
- Preços e sessões têm fonte única em `lib/content.ts`; não copiar valores para outros arquivos.
- Copy pública discreta; vocabulário explícito só no WhatsApp. Ver o `CLAUDE.md`.
