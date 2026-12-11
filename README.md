# agente-whatsapp

Skill do Claude que monta, do zero, um agente de IA que atende no seu WhatsApp pela API oficial da Meta. Faz parte do curso **Agentes IA de WhatsApp** do AI Makers Club.

Na aula 1 você abre as contas e verifica o seu número. Na aula 2 você instala a skill, digita `/agente-whatsapp` e o Claude faz o resto no seu navegador:

- cria o projeto no Supabase;
- cria o app na Meta e liga na sua conta de mensagens;
- publica o agente;
- ativa o número e liga o webhook;
- testa com uma mensagem real.

Você só entra nos momentos que são seus: criar o app, as 3 chaves, publicar, escolher o modelo da IA e o "oi" de teste.

## O que você precisa antes (aula 1)

- **Claude Code** (app desktop) com a extensão **Claude in Chrome** conectada: [claude.ai/chrome](https://claude.ai/chrome).
- **Conta no Supabase** (plano grátis): [supabase.com](https://supabase.com).
- **Conta no OpenRouter** com crédito e uma **chave de API** guardada ([openrouter.ai](https://openrouter.ai)). US$ 5 bastam para milhares de respostas.
- **Cadastro de desenvolvedor** na Meta for Developers e um **portfólio empresarial** no Meta Business.
- **Uma conta de mensagens** (WhatsApp Business) no portfólio, com o **número da Salvy adicionado e verificado** pelo código do SMS.
- **Outro WhatsApp** (o seu pessoal) para o teste.

## Instalar

No app do Claude para computador, aba **Code**, cole:

```
Instale a skill https://github.com/WellPiresJ9/agente-whatsapp e comece a criar o meu agente de WhatsApp.
```

O Claude instala a skill e já começa a Fase 0. Se a conversa fechar no meio, abra outra e digite `/agente-whatsapp`: ele confere o que já existe e continua de onde parou.

Prefere o terminal?

```bash
git clone https://github.com/WellPiresJ9/agente-whatsapp.git ~/.claude/skills/agente-whatsapp
```

## Quando é com você

O Claude para e mostra um bloco **AGORA É COM VOCÊ (N)** nestes momentos:

| N | Momento | O que você faz |
|---|---------|----------------|
| 1 | Criar o app | Clica em "Criar aplicativo" na Meta |
| 2 | Token permanente | Clica em "Gerar token", copia e cola no Supabase |
| 3 | Chave Secreta do app | Clica em "Mostrar", digita a senha do Facebook, copia e cola no Supabase |
| 4 | Chave do OpenRouter | Cola a chave da aula 1 no Supabase e salva |
| 5 | Publicar o app | Clica em "Publicar" na Meta |
| 6 | Modelo da IA | Escolhe o modelo do OpenRouter (ou fica com o padrão) |
| 7 | Teste | Manda "oi" de outro WhatsApp para o número do agente |

Se algo da aula 1 ficou faltando, o Claude percebe e te guia antes de seguir.

Também pode aparecer:

- login nas contas;
- confirmação de e-mail;
- o aviso "Verificar conta" da Meta;
- crédito no OpenRouter.

## O que fica pronto

- **Supabase**:
  - as tabelas `contacts`, `messages`, `agent_settings` (o prompt e o modelo do agente) e `agent_errors`;
  - as funções `whatsapp-agent` (o webhook) e `whatsapp-setup` (monta e confere tudo).
- **Meta**: app publicado, conta do WhatsApp Business com o seu número ativo e um usuário do sistema com token permanente.
- **IA**: `anthropic/claude-haiku-5.5` pelo OpenRouter. Você escolhe outro no momento 6, e ele troca na tabela `agent_settings`, sem mexer em código.

## Segurança

- Nenhuma chave passa pelo chat. Você copia da Meta ou do OpenRouter e cola direto no cofre do Supabase (Edge Functions > Secrets).
- O webhook só aceita aviso assinado pela Meta (`X-Hub-Signature-256`) e responde uma vez só por mensagem, mesmo quando a Meta reenvia.
- As tabelas têm RLS ligado e acesso público bloqueado.
- A `whatsapp-setup` nunca devolve chave e pode rodar de novo quantas vezes quiser.

## Estrutura

```
SKILL.md                            as instruções que o Claude segue
functions/whatsapp-agent/index.ts   o webhook do agente
functions/whatsapp-setup/index.ts   monta o banco e liga na Meta
assets/icone-app.png                ícone para publicar o app na Meta
```

## Atualizar

Rode `/agente-whatsapp` de novo. O Claude vê o que já existe, publica a versão nova das funções e confere tudo, sem apagar nada.
