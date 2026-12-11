# CRM do agente de WhatsApp (base da aula "Integrando o CRM")

Código de referência do CRM que roda em cima do agente da skill `agente-whatsapp`.
O Claude do aluno usa esta pasta como base e troca só o visual, seguindo a referência do Dribbble que o aluno mandar.

## O que tem aqui

| Arquivo | O que é |
|---------|---------|
| `supabase/crm.sql` | Migration que só adiciona: estágios do pipeline, colunas de mídia e de CRM, linha do tempo (`contact_events`), equipe (`crm_members`), bucket privado `whatsapp-media`, RLS e realtime. |
| `functions/whatsapp-agent/index.ts` | Agente v1.1. Substitui o da skill: baixa e guarda áudio, imagem, documento e vídeo; transcreve áudio, descreve imagem e resume PDF; atualiza o CRM por tool calling (`mover_estagio`, `atualizar_contato`, `registrar_nota`, `pedir_humano`); não responde quando a equipe assumiu (`ai_paused`). |
| `functions/crm-send/index.ts` | Resposta humana pelo CRM (texto ou arquivo). Confere o login e a tabela `crm_members`. Pausa a IA no contato. |
| `web/` | Next.js + TypeScript + Tailwind. Telas: Visão geral, Conversas (helpdesk com toda a mídia), Pipeline (kanban de arrastar), Contatos e Agente de IA (prompt do sistema, modelos, estágios e erros). |

## Ordem de instalação

1. **Banco.** Rode `supabase/crm.sql` no SQL Editor do projeto `agente-whatsapp` (o painel avisa "destructive operations" por causa dos `drop policy if exists`: pode confirmar). Depois inclua em `crm_members` o e-mail da conta do Supabase do aluno: o e-mail padrão do Supabase só entrega o link de login para membros da organização.
2. **Funções.** Troque o código da `whatsapp-agent` pelo `functions/whatsapp-agent/index.ts` ("Deploy updates"). Crie a `crm-send` com `functions/crm-send/index.ts` e **desligue** "Verify JWT with legacy secret" nela (a função confere o login sozinha).
3. **Visual.** Adapte `web/` à referência do Dribbble: cores, fontes, raios, sombras, ícones e animações. Mantenha as telas, os dados e as permissões.
4. **Variáveis.** `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (a chave pública, `sb_publishable_...`, em Settings > API Keys). Nunca a chave secreta ou a service_role no front.
5. **Vercel.** Projeto novo, as duas variáveis em Production, deploy de produção. O `vercel.json` já define o framework Next.js (sem ele a Vercel publica um 404).
6. **Login.** Em Authentication > URL Configuration do Supabase: Site URL = endereço da Vercel, e Redirect URL = `https://<endereço>/**`.
7. **Teste.** Login pelo link do e-mail; mandar do WhatsApp pessoal um texto, um áudio, uma foto e um PDF; ver tudo chegar no CRM, o contato mudar de estágio e a resposta humana chegar no celular.

## Notas

- O `whatsapp-agent` v1.1 depende das colunas do `crm.sql`. Rode a migration antes de trocar a função.
- Se o aluno rodar a skill de novo depois do CRM, a Fase 4 tem que publicar `crm/functions/whatsapp-agent`, não `functions/whatsapp-agent`.
- O modelo de mídia fica em `agent_settings.media_model` (padrão `google/gemini-2.5-flash-lite`, que lê áudio, imagem e PDF).
- A Meta só deixa a equipe responder dentro de 24 horas da última mensagem do cliente. O CRM avisa quando a janela fecha.
