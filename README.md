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

## Pagamento pelo Asaas (Pix e cartão)

Depois de salvar a matrícula, a pessoa escolhe entre duas abas:

- **Pix:** QR Code e copia e cola no valor do curso.
- **Cartão:** escolhe as parcelas (até o máximo do curso) e digita o cartão na fatura segura do Asaas, em outra aba. Os dados do cartão não passam pelo site.

**Parcelas e juros (no cadastro do curso):** "Parcelas no cartão (máximo)", até 21x, e quem paga os juros:

- **Por nossa conta:** todas as parcelas sem juros; a escola paga a taxa do Asaas.
- **Do aluno:** à vista sem juros; parcelado, o aluno paga a taxa do Asaas.
- **Misto:** sem juros até um número (ex.: 3x) e, acima dele, o aluno paga (ex.: 4x a 12x).

**Recebimento em até 2 dias úteis:** a antecipação automática do cartão está ligada na conta Asaas (vale para todas as cobranças no cartão da conta). Sem ela, o cartão cai em 32 dias, uma parcela por mês. A taxa da conta é 1,15% ao mês no à vista e 1,60% ao mês no parcelado, sobre o líquido de cada parcela, pelos dias antecipados.

Nas parcelas com juros o total é calculado para a escola receber o valor cheio do curso, já descontadas as taxas do cartão (2,99% à vista, 3,49% até 6x, 3,99% até 12x, 4,29% até 21x, mais R$ 0,49) e da antecipação. Nas parcelas sem juros e no à vista, as taxas são da escola. As taxas ficam em `shared/utils/cartao.ts` (`ANTECIPACAO_CARTAO.ativa = false` se a antecipação for desligada no Asaas). O total é sempre recalculado no servidor (nunca vem do navegador), e a parcela mínima é R$ 5,00.

A tela confere o pagamento sozinha a cada poucos segundos e também quando a pessoa volta para a aba. Quando cai, a matrícula vira "pagamento confirmado", com a forma (Pix ou cartão) e o id da cobrança no Asaas, e aparece a tela de parabéns e boas-vindas. As outras cobranças pendentes daquela matrícula são removidas, para ninguém pagar duas vezes.

- **Variáveis (só no servidor; na Vercel já estão cadastradas):**
  - `NUXT_ASAAS_API_KEY`: chave da API do Asaas. No computador fica a de testes (sandbox, `$aact_hmlg_...`). Na Vercel, a produção usa a chave real e as prévias usam a sandbox.
  - `NUXT_ASAAS_API_URL`: `https://api.asaas.com/v3` (produção) ou `https://api-sandbox.asaas.com/v3` (testes).
  - `NUXT_ASAAS_WEBHOOK_TOKEN`: o mesmo token cadastrado no webhook do Asaas.
  - `NUXT_ACADEMY_SEGREDO`: segredo que libera a confirmação no banco. O banco guarda só o hash, em `academy_segredos`.
- **Sem chave ou sem segredo:** o site mostra o link reserva (InfinitePay) e a chave Pix do curso, se houver. O mesmo acontece se o Asaas falhar na hora da matrícula. Sem link e sem chave Pix, a tela avisa que a equipe vai chamar a pessoa no WhatsApp. O link reserva é opcional: para o curso aparecer no site bastam matrícula aberta e valor.
- **Webhook:** no Asaas, em Integrações → Webhooks, cadastre:
  - URL: `https://inscricao.agzapacademy.com.br/api/asaas/webhook`;
  - token de autenticação: o valor de `NUXT_ASAAS_WEBHOOK_TOKEN`;
  - eventos: "Cobrança confirmada" (`PAYMENT_CONFIRMED`) e "Cobrança recebida" (`PAYMENT_RECEIVED`).

  O webhook confirma a matrícula mesmo se a pessoa fechar a tela. O servidor nunca confia no corpo do aviso: sempre consulta a cobrança no Asaas antes de confirmar.
- **Clientes no Asaas:** criados com `externalReference` = `agzap-academy` e as notificações desligadas (o Asaas cobra por SMS e WhatsApp). Cada cobrança leva o id da matrícula em `externalReference`, então dá para achar a matrícula no Asaas pelo mesmo id.
- **Pagamento presencial:** na ficha da inscrição, "Aprovar pagamento" pergunta como foi pago (dinheiro, maquininha, Pix ou outro), com observação opcional.
- **Testar no computador:** com a chave sandbox, a cobrança é de mentira. Para simular o pagamento: Pix com `POST /v3/sandbox/payment/{id}/confirm`; cartão com o cartão de teste 4539 6560 4839 2220 (qualquer validade futura e CCV).

## Estrutura

```
app/
  pages/         index, pre-matricula, matricula, painel/(login, index = dashboard, inscricoes, cursos, inscricao/[id])
  components/    App* (botão, campo, seleção, modal, logo, selo, pagamentos, cabeçalho, rodapé), inscricao/* (Assistente = inscrição em etapas, CursoCartao, CursoDetalhes, TurmaDestaque = um cartão por curso no topo quando há várias turmas, Resumo, ProximosPassos, Confirmacao, PagamentoPix = chave do curso, PixAsaas = QR Code do Pix, CartaoAsaas = parcelas e fatura do cartão, BoasVindas = parabéns depois do pagamento), painel/* (Kpi, Cartao, Funil, GraficoDias, BotaoWhatsApp, TemaBotao...)
  composables/   useCursosPublicos (lista do site, uma busca só), useInscricao (envio), useConferirPagamento (confere o Asaas sozinho), useBuscaCep (ViaCEP), useSupabase, useEquipe, useMetricas e useTemaPainel (painel)
  layouts/       default (público) e painel (menu lateral)
  middleware/    equipe (protege o painel)
  plugins/       eventos.client (conta as visitas das páginas públicas)
  utils/         formatos (telefone, CPF, CEP, dinheiro, data, link do WhatsApp), eventos (visitante e origem), parcelas (texto "até 3x sem juros ou 12x com juros")
  constants/     nome do app e endereço, tipos e status, turmas (cor de cada turma no site)
server/api/      cursos.get, inscricoes.post, eventos.post (falam com o banco pelas funções públicas), pagamentos/[id].get (confere), pagamentos/[id]/cartao.post (abre a fatura) e asaas/webhook.post
server/utils/    supabase (funções do banco) e asaas (clientes, cobranças, confirmação)
shared/          tipos, validação e conta das parcelas do cartão, usados pela tela e pelo servidor
supabase/        SQL das tabelas, funções e regras de acesso
```
