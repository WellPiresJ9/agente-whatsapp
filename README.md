# agente-whatsapp

Skill do Claude que monta, do zero, um agente de IA que atende no seu WhatsApp pela API oficial da Meta. Faz parte do curso **Agentes IA de WhatsApp** do AI Makers Club.

Você instala a skill, digita `/agente-whatsapp` e o Claude faz o trabalho no seu navegador:

- cria o projeto no Supabase;
- cria o app na Meta;
- adiciona o seu número da Salvy;
- publica o agente;
- liga o webhook;
- testa com uma mensagem real.

Você só entra nos momentos que são seus: termos, código do SMS, as 3 chaves e o "oi" de teste.

## O que você precisa antes

- **Claude Code** (app desktop) com a extensão **Claude in Chrome** conectada: [claude.ai/chrome](https://claude.ai/chrome).
- **Conta no Facebook.** É por ela que você entra na Meta for Developers e no Meta Business.
- **Conta no Supabase** (plano grátis): [supabase.com](https://supabase.com).
- **Conta no OpenRouter** com crédito ([openrouter.ai](https://openrouter.ai)). US$ 5 bastam para milhares de respostas.
- **Um número da Salvy** que não esteja em nenhum WhatsApp. O código da Meta chega no app ou no painel da Salvy.
- **Outro WhatsApp** (o seu pessoal) para o teste.

## Instalar

No app do Claude para computador, aba **Code**, cole:

```
Instale a skill https://github.com/WellPiresJ9/agente-whatsapp na minha pasta de skills (~/.claude/skills/agente-whatsapp).
```

Ou, no terminal:

```bash
git clone https://github.com/WellPiresJ9/agente-whatsapp.git ~/.claude/skills/agente-whatsapp
```

Depois abra uma conversa nova no Claude Code e digite:

```
/agente-whatsapp
```

## Quando é com você

O Claude para e mostra um bloco **AGORA É COM VOCÊ (N)** nestes momentos:

| N | Momento | O que você faz |
|---|---------|----------------|
| 1 | Criar o app | Clica em "Criar aplicativo" na Meta |
| 2 | Termos do WhatsApp | Clica em "Avançar" nas telas de termos do número |
| 3 | Código do SMS | Abre a Salvy e digita o código na Meta |
| 4 | Token permanente | Clica em "Gerar token", copia e cola no Supabase |
| 5 | Chave Secreta do app | Clica em "Mostrar", digita a senha do Facebook, copia e cola no Supabase |
| 6 | Chave do OpenRouter | Clica em "Create", copia e cola no Supabase, e salva |
| 7 | Publicar o app | Clica em "Publicar" na Meta |
| 8 | Teste | Manda "oi" de outro WhatsApp para o número do agente |

Se o seu número já estiver ativo numa conta do WhatsApp sua (de uma tentativa anterior, por exemplo), o Claude usa essa conta e os momentos 2 e 3 não acontecem.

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
- **IA**: `anthropic/claude-haiku-5.5` pelo OpenRouter. O modelo troca na tabela `agent_settings`, sem mexer em código.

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
