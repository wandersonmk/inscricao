-- Agzap Academy · banco de dados
-- Cópia do que foi aplicado em 02/12/2026 no projeto Supabase do Agzap
-- (qiqfbfbgxychkqgmkdmb), em 7 migrations: academy_01_cursos ...
-- academy_07_funcoes_publicas. Tabelas isoladas, com prefixo academy_ e sem
-- ligação com as tabelas do Agzap.
--
-- Visitante (anon): nenhuma tabela; só as funções academy_cursos_publicos e
-- academy_enviar_inscricao.
-- Equipe (authenticated + linha em academy_equipe): lê inscrições, muda só o
-- status, gerencia cursos.

-- 01 · Cursos -------------------------------------------------------------
create table public.academy_cursos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  valor numeric(10,2) check (valor is null or valor > 0),
  link_pagamento text check (link_pagamento is null or link_pagamento ~* '^https://'),
  mostrar_na_pre_matricula boolean not null default true,
  matricula_aberta boolean not null default false,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.academy_cursos is 'Agzap Academy: cursos. Matrícula só abre com valor e link de pagamento.';
alter table public.academy_cursos enable row level security;
revoke all on public.academy_cursos from anon;

-- 02 · Inscrições ---------------------------------------------------------
create table public.academy_inscricoes (
  id uuid primary key default gen_random_uuid(),
  chave_envio uuid not null unique,
  tipo text not null check (tipo in ('pre_matricula', 'matricula')),
  status text not null,
  nome text not null,
  whatsapp text not null,
  cpf text,
  cep text,
  rua text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf text,
  curso_id uuid references public.academy_cursos (id) on delete set null,
  curso_nome text,
  curso_sugerido text,
  valor numeric(10,2),
  link_pagamento text,
  pagamento_confirmado_em timestamptz,
  pagamento_confirmado_por uuid,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  constraint academy_inscricoes_status_do_tipo check (
    (tipo = 'pre_matricula' and status in ('novo_interesse', 'em_contato'))
    or (tipo = 'matricula' and status in ('aguardando_pagamento', 'pagamento_confirmado'))
  ),
  constraint academy_inscricoes_tem_curso check (curso_nome is not null or curso_sugerido is not null)
);
comment on table public.academy_inscricoes is 'Agzap Academy: pré-matrículas e matrículas. Só entra pela função academy_enviar_inscricao.';
create index academy_inscricoes_criada_em_idx on public.academy_inscricoes (criada_em desc);
create index academy_inscricoes_curso_id_idx on public.academy_inscricoes (curso_id);
alter table public.academy_inscricoes enable row level security;
revoke all on public.academy_inscricoes from anon;

-- 03 · Equipe -------------------------------------------------------------
-- Sem FK para auth.users de propósito: não trava nada do login do Agzap.
create table public.academy_equipe (
  user_id uuid primary key,
  nome text,
  criado_em timestamptz not null default now()
);
comment on table public.academy_equipe is 'Agzap Academy: usuários com acesso ao painel de inscrições.';
alter table public.academy_equipe enable row level security;
revoke all on public.academy_equipe from anon;

-- 04 · Funções de apoio ---------------------------------------------------
create or replace function public.academy_eh_equipe()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.academy_equipe e where e.user_id = auth.uid());
$$;
revoke all on function public.academy_eh_equipe() from public, anon;
grant execute on function public.academy_eh_equipe() to authenticated;

create or replace function public.academy_cpf_valido(cpf text)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare
  soma integer;
  resto integer;
  i integer;
begin
  if cpf is null or cpf !~ '^[0-9]{11}$' or cpf = repeat(substr(cpf, 1, 1), 11) then
    return false;
  end if;
  soma := 0;
  for i in 1..9 loop soma := soma + substr(cpf, i, 1)::integer * (11 - i); end loop;
  resto := (soma * 10) % 11;
  if resto = 10 then resto := 0; end if;
  if resto <> substr(cpf, 10, 1)::integer then return false; end if;
  soma := 0;
  for i in 1..10 loop soma := soma + substr(cpf, i, 1)::integer * (12 - i); end loop;
  resto := (soma * 10) % 11;
  if resto = 10 then resto := 0; end if;
  return resto = substr(cpf, 11, 1)::integer;
end;
$$;

-- 05 · Acesso da equipe ---------------------------------------------------
revoke all on public.academy_equipe from authenticated;
grant select on public.academy_equipe to authenticated;
create policy "academy: membro vê a própria linha"
  on public.academy_equipe for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.academy_cursos from authenticated;
grant select, insert, update, delete on public.academy_cursos to authenticated;
create policy "academy: equipe gerencia cursos"
  on public.academy_cursos for all to authenticated
  using ((select public.academy_eh_equipe()))
  with check ((select public.academy_eh_equipe()));

revoke all on public.academy_inscricoes from authenticated;
grant select on public.academy_inscricoes to authenticated;
grant update (status) on public.academy_inscricoes to authenticated;
create policy "academy: equipe lê inscrições"
  on public.academy_inscricoes for select to authenticated
  using ((select public.academy_eh_equipe()));
create policy "academy: equipe muda status"
  on public.academy_inscricoes for update to authenticated
  using ((select public.academy_eh_equipe()))
  with check ((select public.academy_eh_equipe()));

-- 06 · Gatilhos -----------------------------------------------------------
create or replace function public.academy_curso_antes_de_atualizar()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;
create trigger academy_curso_antes_de_atualizar
  before update on public.academy_cursos
  for each row execute function public.academy_curso_antes_de_atualizar();

create or replace function public.academy_inscricao_antes_de_atualizar()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.atualizada_em := now();
  if new.status = 'pagamento_confirmado' and old.status is distinct from 'pagamento_confirmado' then
    new.pagamento_confirmado_em := now();
    new.pagamento_confirmado_por := auth.uid();
  elsif new.status <> 'pagamento_confirmado' then
    new.pagamento_confirmado_em := null;
    new.pagamento_confirmado_por := null;
  end if;
  return new;
end;
$$;
create trigger academy_inscricao_antes_de_atualizar
  before update on public.academy_inscricoes
  for each row execute function public.academy_inscricao_antes_de_atualizar();

revoke all on function public.academy_curso_antes_de_atualizar() from public, anon, authenticated;
revoke all on function public.academy_inscricao_antes_de_atualizar() from public, anon, authenticated;

-- 07 · Funções públicas ---------------------------------------------------
create or replace function public.academy_cursos_publicos()
returns table (id uuid, nome text, valor numeric, aceita_matricula boolean, aceita_pre_matricula boolean)
language sql stable security definer set search_path = ''
as $$
  select
    c.id,
    c.nome,
    case when c.matricula_aberta and c.link_pagamento is not null then c.valor end,
    (c.matricula_aberta and c.valor is not null and c.link_pagamento is not null),
    c.mostrar_na_pre_matricula
  from public.academy_cursos c
  where c.mostrar_na_pre_matricula
     or (c.matricula_aberta and c.valor is not null and c.link_pagamento is not null)
  order by c.ordem, c.nome;
$$;

create or replace function public.academy_enviar_inscricao(dados jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_chave uuid;
  v_curso_id uuid;
  v_tipo text := dados->>'tipo';
  v_nome text := btrim(regexp_replace(coalesce(dados->>'nome', ''), '[[:space:]]+', ' ', 'g'));
  v_whatsapp text := regexp_replace(coalesce(dados->>'whatsapp', ''), '[^0-9]', '', 'g');
  v_cpf text := nullif(regexp_replace(coalesce(dados->>'cpf', ''), '[^0-9]', '', 'g'), '');
  v_cep text := nullif(regexp_replace(coalesce(dados->>'cep', ''), '[^0-9]', '', 'g'), '');
  v_rua text := nullif(btrim(coalesce(dados->>'rua', '')), '');
  v_numero text := nullif(btrim(coalesce(dados->>'numero', '')), '');
  v_complemento text := nullif(btrim(coalesce(dados->>'complemento', '')), '');
  v_bairro text := nullif(btrim(coalesce(dados->>'bairro', '')), '');
  v_cidade text := nullif(btrim(coalesce(dados->>'cidade', '')), '');
  v_uf text := nullif(upper(btrim(coalesce(dados->>'uf', ''))), '');
  v_sugerido text := nullif(btrim(regexp_replace(coalesce(dados->>'curso_sugerido', ''), '[[:space:]]+', ' ', 'g')), '');
  v_curso public.academy_cursos;
  v_inscricao public.academy_inscricoes;
begin
  begin
    v_chave := (dados->>'chave_envio')::uuid;
    v_curso_id := nullif(dados->>'curso_id', '')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'identificador';
  end;
  if v_chave is null then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'chave_envio';
  end if;

  -- Mesmo envio de novo (toque duplo ou nova tentativa): devolve o que já foi salvo.
  select * into v_inscricao from public.academy_inscricoes i where i.chave_envio = v_chave;
  if found then
    return jsonb_build_object(
      'id', v_inscricao.id, 'tipo', v_inscricao.tipo, 'status', v_inscricao.status,
      'curso_nome', v_inscricao.curso_nome, 'curso_sugerido', v_inscricao.curso_sugerido,
      'valor', v_inscricao.valor, 'link_pagamento', v_inscricao.link_pagamento);
  end if;

  if v_tipo is null or v_tipo not in ('pre_matricula', 'matricula') then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'tipo';
  end if;
  if coalesce(array_length(string_to_array(v_nome, ' '), 1), 0) < 2 or length(v_nome) > 120 then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'nome';
  end if;
  if length(v_whatsapp) not between 10 and 11 then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'whatsapp';
  end if;
  if v_cpf is not null and not public.academy_cpf_valido(v_cpf) then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'cpf';
  end if;
  if v_cep is not null and length(v_cep) <> 8 then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'cep';
  end if;
  if v_uf is not null and v_uf !~ '^[A-Z]{2}$' then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'uf';
  end if;
  if length(coalesce(v_rua, '')) > 200 or length(coalesce(v_numero, '')) > 20
     or length(coalesce(v_complemento, '')) > 100 or length(coalesce(v_bairro, '')) > 100
     or length(coalesce(v_cidade, '')) > 100 or length(coalesce(v_sugerido, '')) > 200 then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'tamanho';
  end if;

  if v_tipo = 'matricula' then
    if v_cpf is null then raise exception 'dados_invalidos' using errcode = '22023', detail = 'cpf'; end if;
    if v_cep is null then raise exception 'dados_invalidos' using errcode = '22023', detail = 'cep'; end if;
    if v_rua is null then raise exception 'dados_invalidos' using errcode = '22023', detail = 'rua'; end if;
    if v_numero is null then raise exception 'dados_invalidos' using errcode = '22023', detail = 'numero'; end if;
    if v_bairro is null then raise exception 'dados_invalidos' using errcode = '22023', detail = 'bairro'; end if;
    if v_cidade is null then raise exception 'dados_invalidos' using errcode = '22023', detail = 'cidade'; end if;
    if v_uf is null then raise exception 'dados_invalidos' using errcode = '22023', detail = 'uf'; end if;

    select * into v_curso from public.academy_cursos c
     where c.id = v_curso_id and c.matricula_aberta
       and c.valor is not null and c.link_pagamento is not null;
    if not found then
      raise exception 'curso_indisponivel' using errcode = 'P0001';
    end if;
    v_sugerido := null;
  elsif v_curso_id is not null then
    select * into v_curso from public.academy_cursos c
     where c.id = v_curso_id and c.mostrar_na_pre_matricula;
    if not found then
      raise exception 'curso_indisponivel' using errcode = 'P0001';
    end if;
    v_sugerido := null;
  elsif v_sugerido is null then
    raise exception 'dados_invalidos' using errcode = '22023', detail = 'curso';
  end if;

  insert into public.academy_inscricoes (
    chave_envio, tipo, status, nome, whatsapp, cpf,
    cep, rua, numero, complemento, bairro, cidade, uf,
    curso_id, curso_nome, curso_sugerido, valor, link_pagamento
  ) values (
    v_chave, v_tipo,
    case when v_tipo = 'matricula' then 'aguardando_pagamento' else 'novo_interesse' end,
    v_nome, v_whatsapp, v_cpf,
    v_cep, v_rua, v_numero, v_complemento, v_bairro, v_cidade, v_uf,
    v_curso.id, v_curso.nome, v_sugerido,
    case when v_tipo = 'matricula' then v_curso.valor end,
    case when v_tipo = 'matricula' then v_curso.link_pagamento end
  )
  on conflict (chave_envio) do nothing
  returning * into v_inscricao;

  if v_inscricao.id is null then
    select * into v_inscricao from public.academy_inscricoes i where i.chave_envio = v_chave;
  end if;

  return jsonb_build_object(
    'id', v_inscricao.id, 'tipo', v_inscricao.tipo, 'status', v_inscricao.status,
    'curso_nome', v_inscricao.curso_nome, 'curso_sugerido', v_inscricao.curso_sugerido,
    'valor', v_inscricao.valor, 'link_pagamento', v_inscricao.link_pagamento);
end;
$$;

revoke all on function public.academy_cursos_publicos() from public;
revoke all on function public.academy_enviar_inscricao(jsonb) from public;
grant execute on function public.academy_cursos_publicos() to anon, authenticated;
grant execute on function public.academy_enviar_inscricao(jsonb) to anon, authenticated;

-- Equipe inicial (02/12/2026): a conta principal do Agzap.
-- insert into public.academy_equipe (user_id, nome)
-- select id, 'Conta principal' from auth.users where email = '<e-mail da conta>';
