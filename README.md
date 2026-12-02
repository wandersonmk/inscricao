# Agzap Academy · Inscrições

Pré-matrículas e matrículas da Agzap Academy, com painel para a equipe. O que o app precisa fazer está no [PRD](PRD-inscricoes-academy.md).

## Links

| Endereço | Para quem | O que faz |
|---|---|---|
| `/` | Público | Página inicial: turmas abertas com valor, "Como funciona" e, só se algum curso aceitar, o convite para a pré-matrícula. |
| `/matricula` | Público | Matrícula em etapas (curso, nome, WhatsApp, CPF, endereço, revisão) e o botão de pagamento. `?curso=<id>` já começa com o curso escolhido. |
| `/pre-matricula` | Público | Pré-matrícula em etapas (curso ou "Outro curso", nome, WhatsApp, revisão). Só abre quando algum curso aceita pré-matrícula (marcado em Cursos, no painel). |
| `/painel` | Equipe | Dashboard: inscritos, quem abriu o link e não se inscreveu, quem parou no formulário, conversão, falta pagar, pagos, gráfico por dia, origem e cursos. Hoje, 7 ou 30 dias. |
| `/painel/inscricoes` | Equipe | Lista, busca e filtros das inscrições, com WhatsApp em cada linha; ficha com WhatsApp e status. |
| `/painel/cursos` | Equipe | Cadastro de cursos: valor, link de pagamento, matrícula aberta. |

O site público é sempre claro, com o logotipo (arquivos em `public/marca/`: `logo.webp`/`logo.png` leves para o site, `logo-original.png`, ícones). O visual segue o Stripe como referência: fonte Inter (servida pelo próprio site, só nas páginas públicas), selos com contorno fino (`AppSelo`), cartões com sombra em camadas (`.cartao-site`), botão `.botao-site` e a matrícula em formato de checkout (resumo do curso ao lado do formulário). O painel tem menu lateral e tema claro ou escuro (sol/lua no pé do menu; a escolha fica no navegador).

### De onde vêm as pessoas

Divulgue o link com a origem no fim: `/?origem=instagram`, `/?origem=whatsapp`, `/?origem=bio` etc. (também vale `utm_source`). Sem isso, o dashboard usa o site de onde a pessoa clicou; link aberto direto no app do WhatsApp aparece como "Direto".

## Rodar no computador

```bash
npm install
npm run dev
```

Abre em http://localhost:3000. Não precisa de `.env`: a URL e a chave publicável do Supabase estão em `nuxt.config.ts`. A chave é pública por natureza e o acesso é travado por RLS. Para trocar, use `NUXT_PUBLIC_SUPABASE_URL` e `NUXT_PUBLIC_SUPABASE_KEY`.

## Banco de dados

As tabelas ficam no projeto Supabase do Agzap, com o prefixo `academy_`, e não têm ligação com as tabelas do Agzap. O SQL aplicado está em [supabase/academy.sql](supabase/academy.sql).

- **Visitante:** não lê nenhuma tabela. Só usa três funções: `academy_cursos_site` (lista os cursos com os detalhes da turma, sem o link de pagamento; substituiu a `academy_cursos_publicos`, que ficou sem uso), `academy_enviar_inscricao` (confere tudo de novo e salva; o mesmo `chave_envio` nunca cria duas inscrições) e `academy_registrar_evento` (visita, começou a preencher, enviou).
- **Contagem de visitas:** tabela `academy_eventos`. Cada navegador ganha um código aleatório (sem nome, telefone ou e-mail). A mesma página do mesmo visitante só conta uma vez a cada 30 minutos.
- **Equipe:** entra com a conta do Agzap e precisa estar na tabela `academy_equipe`. Pode ler as inscrições e mudar só o status. Não apaga inscrições. Os números do dashboard vêm da função `academy_metricas`, que só responde para a equipe.

### Dar acesso ao painel

A pessoa precisa ter uma conta no Agzap. Depois, rode no SQL Editor:

```sql
insert into public.academy_equipe (user_id, nome)
select id, 'Nome da pessoa' from auth.users where email = 'email@da.pessoa';
```

Para tirar o acesso, apague a linha dela em `academy_equipe`.

## Pix pela Woovi

Com a Woovi ligada, a matrícula gera um Pix com QR Code e copia e cola no valor do curso. A tela confere o pagamento sozinha a cada poucos segundos. Quando o Pix cai, a matrícula vira "pagamento confirmado" e aparece a tela de parabéns e boas-vindas. O cartão continua pelo link da InfinitePay.

- **Variáveis (só no servidor, também na Vercel):**
  - `NUXT_WOOVI_APP_ID`: AppID criado no painel da Woovi, em API/Plugins → Nova API/Plugin, tipo "API".
  - `NUXT_WOOVI_API_URL`: `https://api.woovi.com`. Para testes, use `https://api.woovi-sandbox.com` com um AppID do ambiente de testes.
  - `NUXT_ACADEMY_SEGREDO`: segredo que libera a confirmação no banco. O banco guarda só o hash, em `academy_segredos`.
- **Sem AppID:** o site segue como antes, com o link da InfinitePay e a chave Pix do curso. O mesmo acontece se a Woovi falhar na hora de gerar o Pix.
- **Webhook:** cadastre `https://SEU-DOMINIO/api/woovi/webhook` na Woovi com o evento `OPENPIX:CHARGE_COMPLETED`. Ele confirma a matrícula mesmo se a pessoa fechar a tela antes do Pix cair. O servidor nunca confia no corpo do aviso: sempre consulta a cobrança na Woovi antes de confirmar.
- A cobrança usa o id da matrícula como `correlationID`, então dá para achar a matrícula no painel da Woovi pelo mesmo id. No painel do site, a confirmação aparece como "automático, Pix".

## Estrutura

```
app/
  pages/         index, pre-matricula, matricula, painel/(login, index = dashboard, inscricoes, cursos, inscricao/[id])
  components/    App* (botão, campo, seleção, modal, logo, selo, pagamentos, cabeçalho, rodapé), inscricao/* (Assistente = inscrição em etapas, CursoCartao, CursoDetalhes, TurmaDestaque = um cartão por curso no topo quando há várias turmas, Resumo, ProximosPassos, Confirmacao, PagamentoPix = chave do curso, PixWoovi = QR Code que confirma sozinho, BoasVindas = parabéns depois do Pix), painel/* (Kpi, Cartao, Funil, GraficoDias, BotaoWhatsApp, TemaBotao...)
  composables/   useCursosPublicos (lista do site, uma busca só), useInscricao (envio), useBuscaCep (ViaCEP), useSupabase, useEquipe, useMetricas e useTemaPainel (painel)
  layouts/       default (público) e painel (menu lateral)
  middleware/    equipe (protege o painel)
  plugins/       eventos.client (conta as visitas das páginas públicas)
  utils/         formatos (telefone, CPF, CEP, dinheiro, data, link do WhatsApp), eventos (visitante e origem)
  constants/     nome do app e endereço, tipos e status, turmas (cor de cada turma no site)
server/api/      cursos.get, inscricoes.post, eventos.post (falam com o banco pelas funções públicas), pagamentos/[id].get e woovi/webhook.post (Pix da Woovi)
server/utils/    supabase (funções do banco) e woovi (cobrança Pix)
shared/          tipos e validação usados pela tela e pelo servidor
supabase/        SQL das tabelas, funções e regras de acesso
```
