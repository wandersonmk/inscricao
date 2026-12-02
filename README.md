# Agzap Academy · Inscrições

Pré-matrículas e matrículas da Agzap Academy, com painel para a equipe. O que o app precisa fazer está no [PRD](PRD-inscricoes-academy.md).

## Links

| Endereço | Para quem | O que faz |
|---|---|---|
| `/` | Público | Página inicial: turmas com valor e vagas ("Restam 8 vagas", "Turma lotada"), "Como funciona" e, só se algum curso aceitar, o convite para a pré-matrícula. Os atalhos do topo (Início, Como funciona…) descem devagar até a seção. |
| `/matricula` | Público | Matrícula em etapas (curso, nome, WhatsApp, CPF, endereço, revisão) e o pagamento (Pix ou cartão digitado no próprio site). `?curso=<id>` já começa com o curso escolhido. |
| `/pre-matricula` | Público | Pré-matrícula em etapas (curso ou "Outro curso", nome, WhatsApp, revisão). Só abre quando algum curso aceita pré-matrícula (marcado em Cursos, no painel). |
| `/pagar/<id da matrícula>` | Público | Link de pagamento que a equipe reenvia pelo WhatsApp: abre o mesmo Pix e cartão da matrícula. |
| `/f/<código>` | Público | Formulário de interesse (link curto), criado em Formulários. |
| `/painel` | Equipe | Dashboard: inscritos, quem abriu o link e não se inscreveu, quem parou no formulário, conversão, falta pagar, pagos, gráfico por dia, origem e cursos. Hoje, 7 ou 30 dias. |
| `/painel/inscricoes` | Equipe | Lista, busca e filtros das inscrições, com WhatsApp e lixeira em cada linha; apagar várias marcadas ou todas de um filtro. Ficha com status, link de pagamento para reenviar, conferir pagamento no Asaas e apagar. |
| `/painel/turmas` | Equipe | Andamento de cada turma: alunos com pagamento confirmado, aguardando, pré-matrículas, vagas, receita e a lista dos pagos (CSV). |
| `/painel/cursos` | Equipe | Cadastro de cursos: valor (mínimo R$ 5,00), parcelas e juros, vagas, detalhes da turma, matrícula aberta. Assistente com IA que cria o curso pela conversa e gera a frase abaixo do nome. |
| `/painel/formularios` | Equipe | Formulários de interesse com link curto, criados ou ajustados pela IA, e o painel de respostas (interesse, região etc.). |
| `/painel/assistente` | Equipe | Assistente do site (botão "Tire suas dúvidas"): ligar e desligar, o que ele sabe, testar e ver as conversas. |
| `/painel/configuracoes` | Equipe | Integrações: conector do Claude (a chave fica no Vault do Supabase). |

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
- **Equipe:** entra com a conta do Agzap e precisa estar na tabela `academy_equipe`. Pode ler as inscrições, mudar o status e apagar inscrições (migração `academy_45`). Os números do dashboard vêm da função `academy_metricas`, que só responde para a equipe.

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
- **Cartão (checkout transparente):** escolhe as parcelas (até o máximo do curso) e digita o cartão no próprio site (número, nome, validade, CVV e e-mail; CPF só se o cartão for de outra pessoa). O servidor manda direto para o Asaas (`POST /payments` com `creditCard`) e devolve "pago" ou "em análise". Os dados do cartão passam pelo nosso servidor só na hora do pagamento: nunca são salvos nem vão para os logs (o que nos coloca no escopo do PCI-DSS). Limite de tentativas por matrícula e por IP (`academy_tentativa_cartao`). Se preferir, a pessoa ainda pode abrir a fatura do Asaas em outra aba.

**Valor mínimo:** R$ 5,00. Abaixo disso o Asaas não gera Pix nem cartão; o cadastro do curso não aceita.

**Reenviar o pagamento:** na ficha da inscrição, "Enviar link de pagamento" manda pelo WhatsApp o link `/pagar/<id>`, que abre o mesmo Pix e cartão. "Conferir pagamento no Asaas" consulta na hora (útil quando a pessoa pagou com a tela fechada e o aviso do webhook ainda não chegou).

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
- **Testar no computador:** com a chave sandbox, a cobrança é de mentira. Para simular o pagamento: Pix com `POST /v3/sandbox/payment/{id}/confirm`; cartão com o cartão de teste 4539 6560 4839 2220 ou 5162 3062 1937 8829 (qualquer validade futura e CVV). No sandbox todo cartão é aprovado, então a recusa só dá para ver em produção. Sem webhook no computador: a confirmação vem da tela aberta ou do botão "Conferir pagamento no Asaas".

## Estrutura

```
app/
  pages/         index, pre-matricula, matricula, pagar/[id] (link de pagamento), f/[codigo] (formulário público), painel/(login, index = dashboard, inscricoes, inscricao/[id], turmas, cursos, formularios/(index, [id]), assistente, configuracoes)
  components/    App* (botão, campo, seleção, modal, logo, selo, pagamentos, cabeçalho, rodapé), AssistenteSite + AssistenteConversa (chat "Tire suas dúvidas"), inscricao/* (Assistente = inscrição em etapas, CursoCartao, CursoDetalhes, TurmaDestaque = um cartão por curso no topo quando há várias turmas, Vagas = "Restam X vagas", Resumo, ProximosPassos, Confirmacao, PagamentoPix = chave do curso, PixAsaas = QR Code do Pix, CartaoAsaas = cartão digitado no site, BoasVindas = parabéns depois do pagamento), formulario/* (formulário público), painel/* (Kpi, Avatar, BotaoWhatsApp, CursoModal, turmas/Detalhe, cursos/Assistente = criar curso com IA, formularios/*, assistente/*...)
  composables/   useCursosPublicos (lista do site, uma busca só), useInscricao (envio), useConferirPagamento (confere o Asaas sozinho), useBuscaCep (ViaCEP), useSupabase, useEquipe, useMetricas, useTemaPainel e useApiPainel (chamadas ao servidor com o login da equipe)
  layouts/       default (público), formulario (formulário público, só o logo) e painel (menu lateral)
  middleware/    equipe (protege o painel)
  plugins/       eventos.client (conta as visitas do site; fora painel, /f/ e /pagar/), rolagem-suave.client (atalhos "#seção" descem devagar)
  utils/         formatos (telefone, CPF, CEP, dinheiro, data, link do WhatsApp), eventos (visitante e origem), parcelas (texto "até 3x sem juros ou 12x com juros"), vagas (situação das vagas no site), turmasPainel (números de cada turma e CSV), textoChat (mensagens do chat)
  constants/     nome do app e endereço, tipos e status, turmas (cor de cada turma no site)
server/api/      cursos.get, inscricoes.post, eventos.post (falam com o banco pelas funções públicas), pagamentos/[id].get (confere), pagamentos/[id]/link.get (link de pagamento), pagamentos/[id]/cartao-direto.post (cartão digitado no site), pagamentos/[id]/cartao.post (fatura do Asaas, alternativa), asaas/webhook.post, assistente/* (chat do site), f/* (formulário público), ia/* (Claude: formulários, análises, frase e cadastro de curso)
server/utils/    supabase (funções do banco), asaas (clientes, cobranças, cartão), pagamento (Pix e cartão de uma matrícula), cursos, equipe, claude (chamadas ao Claude com saída estruturada) e assistente (instruções do chat)
shared/          tipos, validação e conta das parcelas do cartão, usados pela tela e pelo servidor
supabase/        SQL das tabelas, funções e regras de acesso
```
