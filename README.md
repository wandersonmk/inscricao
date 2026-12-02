# Agzap Academy · Inscrições

Pré-matrículas e matrículas da Agzap Academy, com painel para a equipe. O que o app precisa fazer está no [PRD](PRD-inscricoes-academy.md).

## Links

| Endereço | Para quem | O que faz |
|---|---|---|
| `/pre-matricula` | Público | Registra interesse num curso (ou em "Outro curso"). |
| `/matricula` | Público | Salva a matrícula e mostra o botão de pagamento do curso. |
| `/painel` | Equipe | Lista, busca e filtros das inscrições; ficha com WhatsApp e status. |
| `/painel/cursos` | Equipe | Cadastro de cursos: valor, link de pagamento, matrícula aberta. |

## Rodar no computador

```bash
npm install
npm run dev
```

Abre em http://localhost:3000. Não precisa de `.env`: a URL e a chave publicável do Supabase estão em `nuxt.config.ts`. A chave é pública por natureza e o acesso é travado por RLS. Para trocar, use `NUXT_PUBLIC_SUPABASE_URL` e `NUXT_PUBLIC_SUPABASE_KEY`.

## Banco de dados

As tabelas ficam no projeto Supabase do Agzap, com o prefixo `academy_`, e não têm ligação com as tabelas do Agzap. O SQL aplicado está em [supabase/academy.sql](supabase/academy.sql).

- **Visitante:** não lê nenhuma tabela. Só usa duas funções: `academy_cursos_publicos` (lista os cursos, sem o link de pagamento) e `academy_enviar_inscricao` (confere tudo de novo e salva). O mesmo `chave_envio` nunca cria duas inscrições.
- **Equipe:** entra com a conta do Agzap e precisa estar na tabela `academy_equipe`. Pode ler as inscrições e mudar só o status. Não apaga inscrições.

### Dar acesso ao painel

A pessoa precisa ter uma conta no Agzap. Depois, rode no SQL Editor:

```sql
insert into public.academy_equipe (user_id, nome)
select id, 'Nome da pessoa' from auth.users where email = 'email@da.pessoa';
```

Para tirar o acesso, apague a linha dela em `academy_equipe`.

## Estrutura

```
app/
  pages/         index, pre-matricula, matricula, painel/(login, index, cursos, inscricao/[id])
  components/    App* (botão, campo, seleção, modal, cabeçalho, rodapé), inscricao/*, painel/*
  composables/   useInscricao (envio), useBuscaCep (ViaCEP), useSupabase e useEquipe (painel)
  layouts/       default (público) e painel
  middleware/    equipe (protege o painel)
  utils/         formatos (telefone, CPF, CEP, dinheiro, data, link do WhatsApp)
  constants/     nome do app, tipos e status
server/api/      cursos.get, inscricoes.post (falam com o banco pelas funções públicas)
shared/          tipos e validação usados pela tela e pelo servidor
supabase/        SQL das tabelas, funções e regras de acesso
```
