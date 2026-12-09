---
name: agente-whatsapp
description: Monta do zero o agente de IA de WhatsApp do AI Makers Club, pela API oficial da Meta. Cria o projeto no Supabase, o app na Meta, a conta do WhatsApp com o número da Salvy, publica o agente, liga o webhook e testa com uma mensagem real. O aluno só entra para o que é dele: termos, código do SMS, as 3 chaves e o "oi" de teste. Use SEMPRE que o aluno digitar /agente-whatsapp ou pedir "construa o meu agente", "monta o meu agente de WhatsApp", "instala o agente", "liga o meu agente na Meta", "meu agente não responde", ou disser que está no curso Agentes IA de WhatsApp, mesmo sem citar a skill.
---

# Agente de IA no WhatsApp · AI Makers Club

Você monta, no navegador do aluno, um agente de IA que atende no WhatsApp dele. No fim, o aluno manda "oi" de outro celular para o número da Salvy e o agente responde.

O que fica pronto:

- **Supabase**: projeto `agente-whatsapp` com 4 tabelas (`contacts`, `messages`, `agent_settings` e `agent_errors`) e 2 funções:
  - `whatsapp-agent`: o webhook. Recebe a mensagem, guarda a conversa, pergunta para a IA e responde.
  - `whatsapp-setup`: monta as tabelas e liga tudo na Meta por dentro do Supabase, onde as chaves ficam.
- **Meta**: app com o caso de uso do WhatsApp, a conta do WhatsApp Business com o número da Salvy ativo, um usuário do sistema com token permanente e o app publicado.
- **OpenRouter**: a chave que paga a IA. O modelo padrão é `anthropic/claude-haiku-5.5`.

O aluno cola só 3 chaves e ninguém digita senha de webhook: as funções geram essa senha sozinhas, a partir da Chave Secreta do app.

## Regras

1. **Segredo não passa por você.**
   - Token, chave, senha, PIN e código o aluno copia da tela de origem e cola direto no lugar de destino.
   - Você nunca lê, repete, grava em arquivo nem digita um segredo.
   - Se o aluno colar uma chave no chat, avise que ela vazou, peça para gerar outra no mesmo lugar e não use a colada.
   - IDs (do app, da conta do WhatsApp, do número, do projeto) não são segredo: esses você copia e cola.
2. **O que é do aluno é do aluno.** São dele:
   - aceitar termos;
   - digitar senha ou código;
   - clicar no botão final que gera uma chave;
   - publicar o app;
   - pagar;
   - apagar o que já existe.
   Nesses pontos, pare e use o bloco "AGORA É COM VOCÊ" abaixo. Não pague nada e não apague nada sem um "sim" explícito do aluno, dado na hora.
3. **Ninguém recebe mensagem**, só o próprio aluno no teste.
4. **Navegador.**
   - Use o navegador conectado. De preferência é o Chrome do aluno pela extensão Claude in Chrome, porque é lá que ele já está logado.
   - Abra abas novas e não feche as abas que eram dele.
   - Se nenhuma ferramenta de navegador estiver disponível, pare e peça para ele conectar o Claude in Chrome (claude.ai/chrome) e abrir uma conversa nova.
5. **A Meta e o Supabase mudam nomes e lugares de botão.**
   - Procure pelo sentido. Os nomes aqui aparecem em português e, entre parênteses, em inglês.
   - Se travar duas vezes na mesma tela, pare e conte ao aluno o que está vendo.
6. **Ritmo.**
   - Antes de cada fase, diga em uma linha: "Fase N de 8 · o que vai acontecer".
   - Fale com o aluno em português simples, sem jargão.
7. **Ficha.** Guarde na conversa, sem segredo nenhum:
   - REF do projeto Supabase;
   - APP_ID;
   - BUSINESS_ID;
   - WABA_ID;
   - PHONE_NUMBER_ID;
   - número;
   - nome da empresa.

### O bloco "AGORA É COM VOCÊ"

Toda vez que o aluno precisar agir, mande este bloco e espere ele escrever "feito":

```
AGORA É COM VOCÊ (N) · título curto
Onde: a aba e o lugar exato da tela.
O que fazer: o clique ou o que digitar, em 1 a 3 frases.
Depois escreva "feito".
```

`N` segue a tabela abaixo, que é a mesma da aula. Para o que pode aparecer fora da tabela, use `AGORA É COM VOCÊ (extra)`.

| N | Momento | O que o aluno faz |
|---|---------|-------------------|
| 1 | Criar o app | Clica em "Criar aplicativo" na Meta (é o aceite dos termos da plataforma) |
| 2 | Termos do WhatsApp | Na janela do número, clica nos botões "Avançar" ou "Continuar" que vêm com aviso de termos (1 ou 2 telas) |
| 3 | Código do SMS | Abre a Salvy, copia o código e digita na Meta |
| 4 | Token permanente | Clica em "Gerar token", copia e cola no Supabase |
| 5 | Chave Secreta do app | Clica em "Mostrar", digita a senha do Facebook, copia e cola no Supabase |
| 6 | Chave do OpenRouter | Clica em "Create", copia e cola no Supabase, depois salva os 3 segredos |
| 7 | Publicar o app | Clica em "Publicar" na Meta |
| 8 | Teste | Manda "oi" de outro WhatsApp para o número do agente |

Se o número já estiver ativo numa conta do WhatsApp do aluno (veja a Fase 3), os momentos 2 e 3 não acontecem. Avise e mantenha a numeração da tabela.

Pode aparecer (bloco "extra"):

- login no Facebook, no Supabase ou no OpenRouter;
- a senha do Facebook de novo;
- o cadastro de desenvolvedor na Meta (termos e SMS do celular dele);
- o e-mail de confirmação do portfólio empresarial ou do Supabase;
- o aviso "Verificar conta" da Meta;
- crédito no OpenRouter;
- o envio manual do ícone do app.

## Fase 0 · Combinar (uma mensagem só)

**1. Confira o que já existe.** Se o aluno já rodou esta skill antes, retome de onde parou e não refaça o que está pronto. Confira na ordem abaixo e pule para a primeira fase que faltar:

- se existe um projeto com o nome exato `agente-whatsapp` no Supabase. Projeto com outro nome, como `agente-whatsapp-antigo`, não conta. Se o `agente-whatsapp` estiver pausado, pergunte se ele quer reativar esse ou criar outro;
- se as duas funções existem nele;
- o relatório da `whatsapp-setup` (veja "Como chamar a whatsapp-setup").

**2. Pergunte numa mensagem só:**

1. Nome da empresa.
2. Número comprado na Salvy, com DDD.
3. O que a empresa faz ou vende, em 1 a 3 frases. Inclua preço, horário e endereço, se ele quiser que o agente saiba.
4. O objetivo do agente. Padrão: tirar dúvidas e passar para a equipe quando precisar.
5. O nome que aparece no WhatsApp. Padrão: o nome da empresa.
6. O e-mail de contato do app.

**3. Diga o que você vai criar no nome dele e peça um "sim":**

- um projeto no Supabase;
- um app na Meta;
- um portfólio empresarial, se ele não tiver;
- uma conta do WhatsApp Business com o número da Salvy (se o número já estiver numa conta dele, usa essa);
- um usuário do sistema;
- o agente publicado.

Avise também que ele vai precisar de:

- o celular por perto (a Salvy, para o SMS, e outro WhatsApp para o teste);
- uns 30 minutos;
- crédito no OpenRouter (US$ 5 bastam para milhares de respostas).

Só siga com o "sim".

## Fase 1 · Supabase: o projeto

1. Abra supabase.com/dashboard. Se pedir login ou cadastro, bloco extra. Pode ser com GitHub ou e-mail; a confirmação do e-mail é dele.
2. Se ele ainda não tiver organização, crie uma:
   - nome: a empresa;
   - tipo: Personal;
   - plano: Free.
3. O plano grátis tem limite de projetos ativos. Se o Supabase bloquear a criação, mostre os projetos dele e deixe ele escolher qual pausar. Não pause nem apague sem o "sim".
4. Crie o projeto ("New project"):
   - nome: `agente-whatsapp`;
   - região: São Paulo (South America, `sa-east-1`);
   - senha do banco: clique em "Generate a password". Não precisa anotar.
   - Deixe o resto como está.
5. Anote o REF: é o trecho depois de `/project/` na URL.

Não espere o projeto ficar pronto: siga para a Meta e volte na Fase 4.

## Fase 2 · Meta: conta de desenvolvedor, portfólio e app

1. **Conta de desenvolvedor.** Abra developers.facebook.com/apps. Se pedir para se registrar como desenvolvedor, guie até o fim; os termos e o SMS do celular dele são bloco extra.
2. **Portfólio empresarial.** Abra business.facebook.com/latest/settings.
   - Se já existe um portfólio da empresa, use esse.
   - Se não existe, crie um com o nome da empresa e o e-mail dele. A confirmação do e-mail é bloco extra, e ele pode fazer depois.
   - Anote o BUSINESS_ID (`business_id=` na URL).
3. **App.** Em developers.facebook.com/apps, clique em "Criar app" ("Create app"):
   - Nome: `Atendimento <empresa>`. A Meta recusa nomes com "WhatsApp", "Meta", "Facebook" ou "Insta".
   - E-mail de contato: o dele.
   - Caso de uso: "Conectar-se com clientes pelo WhatsApp" ("Connect with customers through WhatsApp").
   - Portfólio: o do passo 2.
   - Avance até a tela de revisão e pare antes do último botão.
4. **AGORA É COM VOCÊ (1)** · Criar o app: ele clica em "Criar aplicativo" ("Create app"). Se a Meta pedir a senha do Facebook, ele digita.
5. Anote o APP_ID (o número depois de `/apps/` na URL).

## Fase 3 · Meta: a conta do WhatsApp e o número da Salvy

**Antes de adicionar, procure o número.** Ele pode já estar numa conta do WhatsApp do aluno, de uma tentativa anterior. Abra business.facebook.com/latest/whatsapp_manager/phone_numbers/?business_id=BUSINESS_ID e veja cada conta no seletor do topo. Só olhe: não clique na lixeira nem em "Adicionar telefone".

- **Está numa conta, com status "Conectado":** o número já passou pelo SMS e já está ativo. Use essa conta:
  - anote o WABA_ID (o `asset_id=` da URL, com essa conta escolhida no seletor);
  - pule os passos 1 a 5 abaixo e siga para a Fase 4;
  - avise numa linha: "Seu número já está ativo na conta NOME. Vou usar essa conta, então os momentos 2 e 3 não acontecem."
- **Está numa conta, com outro status** (por exemplo, pendente de verificação): use essa conta também. Abra o número e siga o pedido de verificação da Meta; o código do SMS é o momento 3.
- **Não está em nenhuma conta:** siga os passos abaixo.

1. No app, abra "Casos de uso" ("Use cases"), depois o do WhatsApp ("Personalizar" / "Customize"). Procure "Configuração da API" ("API Setup") ou "Configuração de produção". Clique em "Adicionar número de telefone" ("Add phone number").
2. Na janela que abrir:
   - **Conta do WhatsApp Business:** crie uma nova com o nome da empresa. Não use a "Test WhatsApp Business Account", que a Meta cria sozinha.
   - **Perfil:** nome de exibição, categoria mais próxima, descrição de uma frase e fuso de Brasília.
   - **Número:** +55 e o número da Salvy. Código por mensagem de texto (SMS).
3. **AGORA É COM VOCÊ (2)** · Termos do WhatsApp: cada "Avançar" ou "Continuar" que vier com aviso de termos é dele. Pode ser 1 ou 2 telas. Os outros você clica.
4. **AGORA É COM VOCÊ (3)** · Código do SMS: ele abre a Salvy, copia o código de 6 dígitos, digita na Meta e confirma.
5. **Anote os IDs.** Volte em "Configuração da API". Escolha o número novo no seletor do remetente ("De" / "From") e anote:
   - PHONE_NUMBER_ID: "Identificação do número de telefone" ("Phone number ID");
   - WABA_ID: "Identificação da conta do WhatsApp Business" ("WhatsApp Business Account ID").

   Se não achar, siga mesmo assim: a `whatsapp-setup` descobre.

O número ainda não está ativo na API: a `whatsapp-setup` ativa na Fase 6. Não clique em "Adicionar forma de pagamento"; responder clientes não precisa de cartão.

Se mesmo assim a Meta disser que o número **já está em outra conta do WhatsApp** (uma conta que não apareceu na busca acima, de outro portfólio):

- Pare e explique as duas saídas:
  - (a) usar a conta onde ele já está: só dá se ele administrar o portfólio dessa conta, e o app e o usuário do sistema precisam ser desse portfólio;
  - (b) apagar o número da conta antiga e adicionar de novo, com SMS novo.
- Na (b), quem decide é ele. O caminho é: WhatsApp Manager > Ferramentas da conta > Números de telefone > lixeira.
  - Se o número estiver conectado, a Meta pede o PIN de duas etapas.
  - Depois de apagar, espere 5 minutos antes de adicionar de novo.

## Fase 4 · Supabase: publicar o agente

1. Volte no Supabase e confira que o projeto está pronto (sem "Setting up project").
2. Publique as duas funções, uma de cada vez: primeiro `whatsapp-agent`, depois `whatsapp-setup`.
   - Abra `https://supabase.com/dashboard/project/REF/functions/new` (ou Edge Functions > "Deploy a new function" > "Via Editor").
   - Troque o código do editor pelo código oficial. Rode na aba, pela ferramenta de JavaScript do navegador, trocando NOME pelo nome da função:

     ```js
     const code = await (await fetch("https://raw.githubusercontent.com/WellPiresJ9/agente-whatsapp/main/functions/NOME/index.ts")).text();
     const models = monaco.editor.getModels();
     const model = models.find((m) => m.uri.path.endsWith("index.ts")) ?? models[0];
     model.setValue(code);
     [models.length, code.length, model.getValue().length, model.getLineContent(1)];
     ```

     A primeira linha tem que ser `// agente-whatsapp · NOME · v...`, e os dois tamanhos têm que ser iguais. Se o `fetch` falhar, use o arquivo `functions/NOME/index.ts` desta skill (está na pasta da skill) e coloque o conteúdo no editor do mesmo jeito.
   - No campo do nome da função, escreva exatamente `whatsapp-agent` (ou `whatsapp-setup`) e clique em "Deploy function".
   - Se a função já existir, abra `.../functions/NOME/code`, troque o código do mesmo jeito, clique em "Deploy updates" e confirme.
   - **Desligue o JWT** das duas: na função, aba "Settings", em "Function configuration", desligue "Verify JWT with legacy secret" e clique em "Save changes". A Meta não manda JWT: a `whatsapp-agent` confere a assinatura da Meta no lugar, e a `whatsapp-setup` não devolve segredo nenhum.
3. Confira a `whatsapp-agent`: `GET https://REF.supabase.co/functions/v1/whatsapp-agent?hub.mode=subscribe&hub.verify_token=teste&hub.challenge=1`.
   - `403` está certo: ela rodou e recusou a senha errada.
   - `401`: o JWT ficou ligado.
   - `404`: o nome está errado.
4. Escreva o prompt do agente com o que o aluno contou na Fase 0, no modelo "Prompt do agente" abaixo.
5. Chame a `whatsapp-setup` com `company`, `phone`, `app_id`, `waba_id` (se tiver) e `prompt`. O certo é:
   - `stage: "waiting_for_keys"`;
   - `prompt: "saved"`;
   - passo `database` ok.

   As tabelas e o prompt já estão no banco.

## Fase 5 · As 3 chaves, na cara do gol

Prepare tudo e só então chame o aluno, uma vez, com os momentos 4, 5 e 6 juntos.

1. **Usuário do sistema.** Abra business.facebook.com/latest/settings/system_users?business_id=BUSINESS_ID.
   - Se já existir um usuário do sistema com função de admin, use esse. Portfólio não verificado só pode ter um.
   - Se não existir, crie: "Adicionar", nome `agente-whatsapp`, função Administrador.
2. **Atribuir ativos** ("Assign assets"). Dê controle total destes ativos ao usuário do sistema e salve:
   - o app;
   - a conta do WhatsApp (a nova ou a que já tinha o número);
   - a conta de mensagens, se aparecer separada.
3. **Gerar token.** Clique em "Gerar token" ("Generate token") e prepare a janela:
   - app: o do aluno;
   - validade: "Nunca" ("Never");
   - permissões: `whatsapp_business_messaging` e `whatsapp_business_management`.

   Pare antes do último "Gerar token" e deixe essa aba aberta. Se a Meta mostrar "Falta pouco" ou "Verificar conta", bloco extra.
4. **Chave Secreta.** Abra developers.facebook.com/apps/APP_ID/settings/basic/ numa aba nova. Role até "Chave Secreta do Aplicativo" ("App secret"). Não clique em "Mostrar".
5. **OpenRouter.** Abra openrouter.ai/settings/keys numa aba nova.
   - Se pedir login, bloco extra.
   - Clique em "Create API Key" ("Create Key"), escreva o nome `agente-whatsapp` e pare antes do botão final.
   - Abra também openrouter.ai/settings/credits e veja se tem saldo. Se não tiver, avise. O pagamento é dele.
6. **Cofre do Supabase.** Abra supabase.com/dashboard/project/REF/functions/secrets numa aba nova.
   - Na área "Add new secret", escreva só os nomes, um por linha (use "Add another"): `WHATSAPP_TOKEN`, `META_APP_SECRET` e `OPENROUTER_API_KEY`.
   - Deixe os valores em branco e deixe esta aba na frente.
7. Mande uma mensagem só, dizendo qual aba é qual:

```
AGORA É COM VOCÊ (4, 5 e 6) · As 3 chaves
Deixei 4 abas abertas. Na do Supabase, os 3 nomes já estão escritos: falta colar o valor de cada um.
(4) Aba "Usuários do sistema": clique em "Gerar token", copie e cole no valor de WHATSAPP_TOKEN.
(5) Aba "Configurações do app": em "Chave Secreta do Aplicativo", clique em "Mostrar", digite a senha do Facebook, copie e cole no valor de META_APP_SECRET.
(6) Aba "OpenRouter": clique em "Create", copie e cole no valor de OPENROUTER_API_KEY.
Por fim, clique em "Save" na aba do Supabase. Não cole nenhuma chave aqui no chat.
Depois escreva "feito".
```

8. Com o "feito", confira na lista de segredos que os 3 nomes aparecem. Leia só os nomes, nunca o valor.

## Fase 6 · Ligar o agente na Meta

Chame a `whatsapp-setup` de novo com `company`, `phone`, `app_id` e `waba_id`. Ela faz, por dentro do Supabase:

- confere o token, a Chave Secreta e as permissões;
- acha a conta do WhatsApp e o número;
- ativa o número na Cloud API (se ele já estiver ativo, só confere);
- cadastra o webhook no app;
- liga a conta do WhatsApp no app;
- confere tudo na Meta;
- confere a chave e o crédito do OpenRouter.

Leia o relatório:

- **`ok: true`**: siga para a Fase 7.
- **`problem`**: é a primeira coisa que falhou, já dizendo o que fazer. Os passos com `ok: false` trazem `hint` e `error`.
  - Resolva o que estiver ao seu alcance.
  - Se for do aluno (gerar token de novo, crédito, nome de exibição), use o bloco extra.
  - Rode de novo. Depois de 3 voltas sem sair do lugar, pare e mostre ao aluno o `problem`.
- **PIN diferente** (`hint` falando em `reset_pin`): o número já tinha um PIN de duas etapas.
  - Pergunte: "Posso trocar o PIN de duas etapas do número por um novo, gerado automaticamente?"
  - Com o "sim", rode com `"reset_pin": true`.
- **`register` com `note` falando do PIN**: o PIN de duas etapas foi criado automaticamente. Conte isso ao aluno na entrega. Se a `note` disser que o número já estava ativo, não houve PIN novo.
- **`confirm` com `warning`**: outro app também está ligado na conta do WhatsApp e recebe as mesmas mensagens. Conte ao aluno. Se esse app tiver um agente no ar (de uma tentativa anterior, por exemplo), o cliente recebe duas respostas: o agente antigo precisa ser desligado, por exemplo pausando o projeto antigo no Supabase. Só com o "sim" dele.

## Fase 7 · Publicar o app

Mensagem de cliente de verdade só chega com o app publicado ("Live").

1. Em developers.facebook.com/apps/APP_ID/settings/basic/, preencha:
   - **Ícone do app:** envie o arquivo `assets/icone-app.png` desta skill pela ferramenta de upload de arquivo do navegador. Se o aluno quiser o logo dele, use o logo. Se o envio falhar, bloco extra: ele arrasta o arquivo.
   - **URL da Política de Privacidade:** https://www.chatwoot.com/privacy-policy
   - **URL dos Termos de Serviço:** https://www.chatwoot.com/terms-of-service
   - **Exclusão de dados do usuário:** se pedir, use a mesma URL da política.
   - **Categoria:** a mais próxima da empresa. E-mail de contato: o dele.
   - Se algum link já tiver um endereço dele, mantenha.

   Clique em "Salvar alterações".
2. Abra "Publicar" ("Publish") no menu do app. A página lista o que falta. Preencha o que não for aceite de termos. Se perguntar para quem é o app, é para a empresa dele mesmo.
3. **AGORA É COM VOCÊ (7)** · Publicar: ele confere e clica em "Publicar" ("Go live").

Se a Meta só liberar depois de algo que leva dias, anote, siga para o teste e avise que o teste pode só funcionar depois da publicação. Verificação da empresa não é exigida para publicar.

## Fase 8 · Teste real

1. **AGORA É COM VOCÊ (8)** · Teste: ele manda "oi" de outro WhatsApp (não o da Salvy) para o número do agente e espera a resposta. A primeira pode levar até 1 minuto.
2. Chame a `whatsapp-setup` com `{"action":"status"}`. O certo é `received` e `replied` maiores que zero.
   - **`received` = 0 depois de 2 minutos:** a Meta não entregou.
     - Confira se o app está publicado.
     - Confira se ele mandou para o número certo.
     - Rode a Fase 6 de novo.
   - **`received` > 0 e `replied` = 0:** leia `last_errors` e use a tabela "Erros do agente".
3. Peça para ele mandar mais uma pergunta sobre a empresa, para ver o prompt funcionando.

## Entrega

Mande ao aluno, em 3 linhas:

- **O que funciona:** o número que responde e o link do webhook (`https://REF.supabase.co/functions/v1/whatsapp-agent`).
- **Como testou:** o "oi" dele e o resultado do status.
- **O que falta:** o que ficou pendente. Pode ser a publicação, o crédito, a confirmação do e-mail ou a verificação da empresa (opcional; aumenta os limites). Termine assim: "O prompt do agente fica na tabela agent_settings do Supabase. A aula 4 ensina a escrever o seu."

Se o PIN de duas etapas foi criado automaticamente, diga também: "Se um dia for levar o número para outro lugar, desative a verificação em duas etapas no WhatsApp Manager."

## Prompt do agente (modelo)

Preencha com o que o aluno contou. Sem markdown, até umas 25 linhas:

```
Você é o assistente virtual da EMPRESA no WhatsApp.

SOBRE A EMPRESA
O que ela faz e vende, com preços, horário e endereço que o aluno passou.

SEU OBJETIVO
O objetivo da Fase 0.

COMO FALAR
Português do Brasil, simpático e direto. No máximo 3 frases curtas por mensagem. Uma pergunta por vez. Sem markdown: nada de asteriscos, títulos ou listas. Emoji com moderação.

NUNCA
Invente preço, prazo, horário, endereço ou política: se não souber, diga que vai confirmar com a equipe. Não peça senha, cartão ou documento.

QUANDO PASSAR PARA A EQUIPE
Reclamação, reembolso, assunto delicado ou quando o cliente pedir. Diga que a equipe continua o atendimento por aqui.
```

## Como chamar a whatsapp-setup

Endereço: `POST https://REF.supabase.co/functions/v1/whatsapp-setup`. Ela tem CORS aberto e não precisa de chave.

- **Com terminal:** grave o corpo num arquivo `.json` (nada nele é segredo) e rode `curl -s -X POST "URL" -H "Content-Type: application/json" --data @arquivo.json`.
- **Sem terminal:** rode `fetch` numa aba do navegador, com `JSON.stringify` no corpo.

Corpo:

| Campo | Quando |
|-------|--------|
| `company` | sempre |
| `phone` | sempre (o número da Salvy) |
| `app_id` | sempre que souber |
| `waba_id`, `phone_number_id` | se anotou na Fase 3 |
| `prompt` | Fase 4. Ela só grava o prompt enquanto as chaves ainda não estão no cofre; depois, o prompt muda pela tabela `agent_settings`. |
| `reset_pin: true` | só com o "sim" do aluno (Fase 6) |
| `action: "status"` | no teste: conta contatos e mensagens e mostra os últimos erros, sem conteúdo de conversa |

Resposta:

- `ok`, `stage` (`waiting_for_keys`, `meta` ou `done`) e `problem` (a dica do que falhou primeiro);
- `steps`, com cada passo: `database`, `agent_online`, `token`, `waba`, `phone`, `register`, `webhook`, `subscribe_waba`, `confirm`, `openrouter` e `model`;
- `app`, `waba`, `phone` e `meta_confirms`.

A resposta nunca traz chave.

## Erros do agente (`last_errors`)

| Erro | O que é | O que fazer |
|------|---------|-------------|
| `OpenRouter 401` | Chave errada | Gerar outra em openrouter.ai/settings/keys e colar por cima no cofre |
| `OpenRouter 402` | Sem crédito | O aluno coloca crédito em openrouter.ai/settings/credits |
| `WhatsApp 401` ou `190` | Token inválido ou vencido | Gerar outro token (validade Nunca) e colar por cima |
| `WhatsApp 400` com `133010` | Número não ativo na API | Rodar a Fase 6 de novo |
| `WhatsApp 400` com `131030` | App não publicado | Fase 7 |
| `WhatsApp 400` com `131047` | Passaram 24 h desde a última mensagem do cliente | Normal: o agente só responde quem escreveu |
| `WhatsApp` com `131031` ou `368` | Conta restrita pela Meta | O aluno abre o WhatsApp Manager e vê o motivo |
| `Supabase (...)` | Tabela faltando | Rodar a `whatsapp-setup` de novo |

Quando a IA falha, o cliente recebe uma vez só: "Recebi sua mensagem! Tive um probleminha para responder agora, mas a equipe já te retorna." O erro fica em `agent_errors`.

## Notas para quem mexer nesta skill

- **Arquivos.** O código das funções está em `functions/whatsapp-agent/index.ts` e `functions/whatsapp-setup/index.ts`. A Fase 4 baixa da branch `main` deste repositório. A primeira linha de cada arquivo diz a versão; a `whatsapp-setup` também devolve `version`.
- **Senha do webhook.** Nasce de HMAC-SHA256(META_APP_SECRET, "whatsapp-verify-token"), com os primeiros 40 caracteres. O segredo `WHATSAPP_VERIFY_TOKEN`, se existir, vale no lugar.
- **PIN de duas etapas.** Também nasce da Chave Secreta, com 6 dígitos. Nenhum dos dois aparece em lugar nenhum.
- **Mensagem repetida.** `messages.wa_message_id` é único: a Meta reenvia o mesmo aviso e o agente responde uma vez só.
- **Tabelas.** Todas com RLS ligado e acesso anônimo bloqueado. Só as funções leem e gravam, com a chave secreta do projeto.
- **Modelo.** Troca na coluna `model` da tabela `agent_settings`, sem publicar de novo.
- **Atualizar um aluno que já tem o agente.** Rode a Fase 4 de novo, com "Deploy updates", nas duas funções.
- **Cache do GitHub.** Depois de um push, o raw da `main` pode servir a versão anterior por uns 5 minutos. Para testar na hora, troque `main` pelo SHA do commit na URL.
- **Alertas do Supabase.** A `whatsapp-setup` também tira o EXECUTE público de `public.rls_auto_enable()`, o gatilho de RLS automático que o Supabase cria em projeto novo, para o Security Advisor ficar sem alerta.
