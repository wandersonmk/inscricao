-- Agzap Academy · banco de dados
-- Cópia do que foi aplicado em 02/12/2026 no projeto Supabase do Agzap
-- (qiqfbfbgxychkqgmkdmb), em migrations: academy_01_cursos ...
-- academy_07_funcoes_publicas (02/12/2026) e academy_08_eventos ...
-- academy_10_metricas (dashboard, 02/12/2026). Tabelas isoladas, com prefixo
-- academy_ e sem ligação com as tabelas do Agzap.
--
-- Visitante (anon): nenhuma tabela; só as funções academy_cursos_publicos,
-- academy_enviar_inscricao e academy_registrar_evento.
-- Equipe (authenticated + linha em academy_equipe): lê inscrições, muda só o
-- status, gerencia cursos e vê os números pela academy_metricas.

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

-- 08 · Eventos (dashboard) ------------------------------------------------
-- Visitas e passos do formulário. Visitante = código aleatório guardado no
-- navegador; nenhum dado pessoal.
create table public.academy_eventos (
  id bigint generated always as identity primary key,
  visitante uuid not null,
  evento text not null check (evento in ('visita', 'inicio', 'envio')),
  pagina text check (char_length(pagina) <= 100),
  origem text check (char_length(origem) <= 60),
  criado_em timestamptz not null default now()
);
comment on table public.academy_eventos is 'Agzap Academy: visitas e passos do formulário (visitante anônimo, sem dados pessoais). Só entra pela função academy_registrar_evento; só é lida pela academy_metricas.';
create index academy_eventos_criado_em_idx on public.academy_eventos (criado_em desc);
create index academy_eventos_visitante_idx on public.academy_eventos (visitante, evento);
alter table public.academy_eventos enable row level security;
revoke all on public.academy_eventos from anon, authenticated;

-- 09 · Registrar evento (público) ------------------------------------------
create or replace function public.academy_registrar_evento(dados jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_visitante uuid;
  v_evento text := dados ->> 'evento';
  v_pagina text := left(nullif(btrim(coalesce(dados ->> 'pagina', '')), ''), 100);
  v_origem text := left(lower(nullif(btrim(coalesce(dados ->> 'origem', '')), '')), 60);
begin
  begin
    v_visitante := (dados ->> 'visitante')::uuid;
  exception when invalid_text_representation then
    v_visitante := null;
  end;
  if v_visitante is null or v_evento is null or v_evento not in ('visita', 'inicio', 'envio') then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  -- Mesmo visitante, mesmo passo e mesma página há menos de 30 min: já contou
  -- (recarregar a página não infla os números). Envio sempre conta.
  if v_evento <> 'envio' and exists (
    select 1 from public.academy_eventos e
    where e.visitante = v_visitante
      and e.evento = v_evento
      and e.pagina is not distinct from v_pagina
      and e.criado_em > now() - interval '30 minutes'
  ) then
    return;
  end if;

  insert into public.academy_eventos (visitante, evento, pagina, origem)
  values (v_visitante, v_evento, v_pagina, v_origem);
end;
$$;
revoke all on function public.academy_registrar_evento(jsonb) from public;
grant execute on function public.academy_registrar_evento(jsonb) to anon, authenticated;

-- 10 · Métricas do dashboard (equipe) --------------------------------------
-- Números do período [inicio, fim). Dias no horário de Brasília. O gráfico
-- mostra pelo menos 7 dias.
create or replace function public.academy_metricas(inicio timestamptz, fim timestamptz)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_dia_fim date;
  v_dia_inicio date;
  v_inicio_grafico timestamptz;
  r jsonb;
begin
  if not public.academy_eh_equipe() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if inicio is null or fim is null or fim <= inicio or fim - inicio > interval '400 days' then
    raise exception 'periodo_invalido' using errcode = '22023';
  end if;

  v_dia_fim := ((fim - interval '1 microsecond') at time zone 'America/Sao_Paulo')::date;
  v_dia_inicio := least((inicio at time zone 'America/Sao_Paulo')::date, v_dia_fim - 6);
  v_inicio_grafico := v_dia_inicio::timestamp at time zone 'America/Sao_Paulo';

  with ev as (
    select e.visitante, e.evento, e.origem
    from public.academy_eventos e
    where e.criado_em >= inicio and e.criado_em < fim
  ),
  enviou as (
    select distinct e.visitante
    from public.academy_eventos e
    where e.evento = 'envio' and e.criado_em < fim
  ),
  ins as (
    select i.tipo, i.status, i.valor, i.curso_nome
    from public.academy_inscricoes i
    where i.criada_em >= inicio and i.criada_em < fim
  ),
  conf as (
    select i.valor
    from public.academy_inscricoes i
    where i.status = 'pagamento_confirmado'
      and i.pagamento_confirmado_em >= inicio and i.pagamento_confirmado_em < fim
  ),
  pend as (
    select i.valor from public.academy_inscricoes i where i.status = 'aguardando_pagamento'
  )
  select jsonb_build_object(
    'visitantes', (select count(distinct visitante) from ev where evento = 'visita'),
    'comecaram', (select count(distinct visitante) from ev where evento = 'inicio'),
    'enviaram', (select count(distinct visitante) from ev where evento = 'envio'),
    'sem_inscricao', (
      select count(distinct ev.visitante) from ev
      where ev.evento = 'visita' and ev.visitante not in (select visitante from enviou)
    ),
    'pararam_no_formulario', (
      select count(distinct ev.visitante) from ev
      where ev.evento = 'inicio' and ev.visitante not in (select visitante from enviou)
    ),
    'inscricoes', (select count(*) from ins),
    'matriculas', (select count(*) from ins where tipo = 'matricula'),
    'pre_matriculas', (select count(*) from ins where tipo = 'pre_matricula'),
    'aguardando', (select count(*) from ins where status = 'aguardando_pagamento'),
    'aguardando_valor', (select coalesce(sum(valor), 0) from ins where status = 'aguardando_pagamento'),
    'confirmados', (select count(*) from conf),
    'confirmados_valor', (select coalesce(sum(valor), 0) from conf),
    'pendentes_total', (select count(*) from pend),
    'pendentes_valor', (select coalesce(sum(valor), 0) from pend),
    'origens', (
      select coalesce(jsonb_agg(o order by o.visitantes desc, o.origem), '[]'::jsonb) from (
        select coalesce(ev.origem, 'direto') as origem,
               count(distinct ev.visitante) as visitantes,
               count(distinct ev.visitante) filter (where ev.visitante in (select visitante from enviou)) as inscritos
        from ev where ev.evento = 'visita'
        group by 1 order by 2 desc limit 8
      ) o
    ),
    'cursos', (
      select coalesce(jsonb_agg(c order by c.inscricoes desc, c.curso), '[]'::jsonb) from (
        select coalesce(ins.curso_nome, 'Outro curso') as curso,
               count(*) as inscricoes,
               count(*) filter (where ins.status = 'pagamento_confirmado') as confirmados
        from ins group by 1 order by 2 desc limit 10
      ) c
    ),
    'por_dia', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia, 'visitantes', coalesce(v.n, 0), 'inscricoes', coalesce(i.n, 0)
             ) order by d.dia), '[]'::jsonb)
      from (select g::date as dia from generate_series(v_dia_inicio, v_dia_fim, interval '1 day') g) d
      left join (
        select (e.criado_em at time zone 'America/Sao_Paulo')::date as dia, count(distinct e.visitante) as n
        from public.academy_eventos e
        where e.evento = 'visita' and e.criado_em >= v_inicio_grafico and e.criado_em < fim
        group by 1
      ) v using (dia)
      left join (
        select (x.criada_em at time zone 'America/Sao_Paulo')::date as dia, count(*) as n
        from public.academy_inscricoes x
        where x.criada_em >= v_inicio_grafico and x.criada_em < fim
        group by 1
      ) i using (dia)
    )
  ) into r;

  return r;
end;
$$;
revoke all on function public.academy_metricas(timestamptz, timestamptz) from public, anon;
grant execute on function public.academy_metricas(timestamptz, timestamptz) to authenticated;

-- 11 · Detalhes da turma (site) --------------------------------------------
-- Todos opcionais: o site mostra só o que estiver preenchido.
alter table public.academy_cursos
  add column subtitulo text check (subtitulo is null or char_length(btrim(subtitulo)) between 2 and 160),
  add column carga_horas smallint check (carga_horas is null or carga_horas between 1 and 1000),
  add column encontros smallint check (encontros is null or encontros between 1 and 200),
  add column inicio date,
  add column agenda text check (agenda is null or char_length(btrim(agenda)) between 2 and 120),
  add column horario text check (horario is null or char_length(btrim(horario)) between 2 and 60),
  add column nivel text check (nivel is null or char_length(btrim(nivel)) between 2 and 40),
  add column professor text check (professor is null or char_length(btrim(professor)) between 2 and 80),
  add column parcelas smallint check (parcelas is null or parcelas between 1 and 24);

comment on column public.academy_cursos.subtitulo is 'Frase curta abaixo do nome (site).';
comment on column public.academy_cursos.carga_horas is 'Carga horária total, em horas.';
comment on column public.academy_cursos.encontros is 'Quantidade de encontros/aulas.';
comment on column public.academy_cursos.inicio is 'Data do primeiro encontro da turma.';
comment on column public.academy_cursos.agenda is 'Dias das aulas, em texto (ex.: Segundas, quartas e sextas).';
comment on column public.academy_cursos.horario is 'Horário das aulas, em texto (ex.: 18h às 21h).';
comment on column public.academy_cursos.nivel is 'Nível (ex.: Iniciante, Avançado).';
comment on column public.academy_cursos.professor is 'Nome do professor.';
comment on column public.academy_cursos.parcelas is 'Máximo de parcelas sem juros no cartão (vazio = não mostra).';

-- 12 · Lista do site com os detalhes (público) ------------------------------
-- Função nova, ao lado da academy_cursos_publicos (que ficou sem uso pelo
-- site, mas não foi apagada). O site chama esta (server/api/cursos.get.ts).
create function public.academy_cursos_site()
returns table (
  id uuid, nome text, valor numeric, aceita_matricula boolean, aceita_pre_matricula boolean,
  subtitulo text, carga_horas smallint, encontros smallint, inicio date, agenda text,
  horario text, nivel text, professor text, parcelas smallint
)
language sql stable security definer set search_path = ''
as $$
  select
    c.id,
    c.nome,
    case when c.matricula_aberta and c.link_pagamento is not null then c.valor end,
    (c.matricula_aberta and c.valor is not null and c.link_pagamento is not null),
    c.mostrar_na_pre_matricula,
    c.subtitulo,
    c.carga_horas,
    c.encontros,
    c.inicio,
    c.agenda,
    c.horario,
    c.nivel,
    c.professor,
    case when c.matricula_aberta and c.link_pagamento is not null then c.parcelas end
  from public.academy_cursos c
  where c.mostrar_na_pre_matricula
     or (c.matricula_aberta and c.valor is not null and c.link_pagamento is not null)
  order by c.ordem, c.nome;
$$;

revoke all on function public.academy_cursos_site() from public;
grant execute on function public.academy_cursos_site() to anon, authenticated;


-- 13 · Pix direto por curso (migrações academy_13, 14, 16 e 17) -----------------
-- Chave Pix que o aluno copia depois da matrícula, titular (para conferir) e o
-- WhatsApp que recebe o comprovante. A função de envio passa a devolver os três.
alter table public.academy_cursos
  add column if not exists chave_pix text
    constraint academy_cursos_chave_pix_tamanho check (chave_pix is null or char_length(chave_pix) between 1 and 140),
  add column if not exists whatsapp_comprovante text
    constraint academy_cursos_whatsapp_comprovante_formato check (whatsapp_comprovante is null or whatsapp_comprovante ~ '^[0-9]{10,11}$'),
  add column if not exists pix_titular text
    constraint academy_cursos_pix_titular_tamanho check (pix_titular is null or char_length(pix_titular) between 2 and 120);

comment on column public.academy_cursos.chave_pix is 'Chave Pix para pagamento direto (aparece depois da matrícula, com botão de copiar).';
comment on column public.academy_cursos.whatsapp_comprovante is 'WhatsApp (DDD + número) que recebe o comprovante do Pix.';
comment on column public.academy_cursos.pix_titular is 'Titular da chave Pix (ex.: Agzap Systems), mostrado ao aluno junto da chave.';

-- Mesma regra da seção 07; só a resposta da matrícula ganhou chave_pix, pix_titular e whatsapp_comprovante.
create or replace function public.academy_enviar_inscricao(dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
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
  v_pix text;
  v_pix_titular text;
  v_whatsapp_comprovante text;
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
    if v_inscricao.tipo = 'matricula' then
      select c.chave_pix, c.pix_titular, c.whatsapp_comprovante into v_pix, v_pix_titular, v_whatsapp_comprovante
        from public.academy_cursos c where c.id = v_inscricao.curso_id;
    end if;
    return jsonb_build_object(
      'id', v_inscricao.id, 'tipo', v_inscricao.tipo, 'status', v_inscricao.status,
      'curso_nome', v_inscricao.curso_nome, 'curso_sugerido', v_inscricao.curso_sugerido,
      'valor', v_inscricao.valor, 'link_pagamento', v_inscricao.link_pagamento,
      'chave_pix', v_pix, 'pix_titular', v_pix_titular, 'whatsapp_comprovante', v_whatsapp_comprovante);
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

    -- Link da InfinitePay opcional desde a seção 18.
    select * into v_curso from public.academy_cursos c
     where c.id = v_curso_id and c.matricula_aberta
       and c.valor is not null;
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

  if v_inscricao.tipo = 'matricula' then
    select c.chave_pix, c.pix_titular, c.whatsapp_comprovante into v_pix, v_pix_titular, v_whatsapp_comprovante
      from public.academy_cursos c where c.id = v_inscricao.curso_id;
  end if;

  return jsonb_build_object(
    'id', v_inscricao.id, 'tipo', v_inscricao.tipo, 'status', v_inscricao.status,
    'curso_nome', v_inscricao.curso_nome, 'curso_sugerido', v_inscricao.curso_sugerido,
    'valor', v_inscricao.valor, 'link_pagamento', v_inscricao.link_pagamento,
    'chave_pix', v_pix, 'pix_titular', v_pix_titular, 'whatsapp_comprovante', v_whatsapp_comprovante);
end;
$function$;


-- 14 · Vendas no dashboard (migração academy_15_metricas_vendas) ----------------
-- Substitui a função da seção 10: mesmas chaves + vendas_confirmado,
-- vendas_aguardando e vendas_por_dia (R$, só matrícula). Confirmado conta no dia
-- da confirmação do pagamento (pagamento_confirmado_em); aguardando, no dia da
-- inscrição (criada_em). Dias no horário de Brasília; o gráfico mostra pelo menos 7.
create or replace function public.academy_metricas(inicio timestamptz, fim timestamptz)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_dia_fim date;
  v_dia_inicio date;
  v_inicio_grafico timestamptz;
  r jsonb;
begin
  if not public.academy_eh_equipe() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if inicio is null or fim is null or fim <= inicio or fim - inicio > interval '400 days' then
    raise exception 'periodo_invalido' using errcode = '22023';
  end if;

  v_dia_fim := ((fim - interval '1 microsecond') at time zone 'America/Sao_Paulo')::date;
  v_dia_inicio := least((inicio at time zone 'America/Sao_Paulo')::date, v_dia_fim - 6);
  v_inicio_grafico := v_dia_inicio::timestamp at time zone 'America/Sao_Paulo';

  with ev as (
    select e.visitante, e.evento, e.origem
    from public.academy_eventos e
    where e.criado_em >= inicio and e.criado_em < fim
  ),
  enviou as (
    select distinct e.visitante
    from public.academy_eventos e
    where e.evento = 'envio' and e.criado_em < fim
  ),
  ins as (
    select i.tipo, i.status, i.valor, i.curso_nome
    from public.academy_inscricoes i
    where i.criada_em >= inicio and i.criada_em < fim
  ),
  conf as (
    select i.valor
    from public.academy_inscricoes i
    where i.status = 'pagamento_confirmado'
      and i.pagamento_confirmado_em >= inicio and i.pagamento_confirmado_em < fim
  ),
  pend as (
    select i.valor from public.academy_inscricoes i where i.status = 'aguardando_pagamento'
  )
  select jsonb_build_object(
    'visitantes', (select count(distinct visitante) from ev where evento = 'visita'),
    'comecaram', (select count(distinct visitante) from ev where evento = 'inicio'),
    'enviaram', (select count(distinct visitante) from ev where evento = 'envio'),
    'sem_inscricao', (
      select count(distinct ev.visitante) from ev
      where ev.evento = 'visita' and ev.visitante not in (select visitante from enviou)
    ),
    'pararam_no_formulario', (
      select count(distinct ev.visitante) from ev
      where ev.evento = 'inicio' and ev.visitante not in (select visitante from enviou)
    ),
    'inscricoes', (select count(*) from ins),
    'matriculas', (select count(*) from ins where tipo = 'matricula'),
    'pre_matriculas', (select count(*) from ins where tipo = 'pre_matricula'),
    'aguardando', (select count(*) from ins where status = 'aguardando_pagamento'),
    'aguardando_valor', (select coalesce(sum(valor), 0) from ins where status = 'aguardando_pagamento'),
    'confirmados', (select count(*) from conf),
    'confirmados_valor', (select coalesce(sum(valor), 0) from conf),
    'pendentes_total', (select count(*) from pend),
    'pendentes_valor', (select coalesce(sum(valor), 0) from pend),
    'origens', (
      select coalesce(jsonb_agg(o order by o.visitantes desc, o.origem), '[]'::jsonb) from (
        select coalesce(ev.origem, 'direto') as origem,
               count(distinct ev.visitante) as visitantes,
               count(distinct ev.visitante) filter (where ev.visitante in (select visitante from enviou)) as inscritos
        from ev where ev.evento = 'visita'
        group by 1 order by 2 desc limit 8
      ) o
    ),
    'cursos', (
      select coalesce(jsonb_agg(c order by c.inscricoes desc, c.curso), '[]'::jsonb) from (
        select coalesce(ins.curso_nome, 'Outro curso') as curso,
               count(*) as inscricoes,
               count(*) filter (where ins.status = 'pagamento_confirmado') as confirmados
        from ins group by 1 order by 2 desc limit 10
      ) c
    ),
    'por_dia', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia, 'visitantes', coalesce(v.n, 0), 'inscricoes', coalesce(i.n, 0)
             ) order by d.dia), '[]'::jsonb)
      from (select g::date as dia from generate_series(v_dia_inicio, v_dia_fim, interval '1 day') g) d
      left join (
        select (e.criado_em at time zone 'America/Sao_Paulo')::date as dia, count(distinct e.visitante) as n
        from public.academy_eventos e
        where e.evento = 'visita' and e.criado_em >= v_inicio_grafico and e.criado_em < fim
        group by 1
      ) v using (dia)
      left join (
        select (x.criada_em at time zone 'America/Sao_Paulo')::date as dia, count(*) as n
        from public.academy_inscricoes x
        where x.criada_em >= v_inicio_grafico and x.criada_em < fim
        group by 1
      ) i using (dia)
    ),
    -- Vendas (R$, só matrícula) no período.
    'vendas_confirmado', (
      select coalesce(sum(x.valor), 0)
      from public.academy_inscricoes x
      where x.tipo = 'matricula' and x.status = 'pagamento_confirmado'
        and x.pagamento_confirmado_em >= inicio and x.pagamento_confirmado_em < fim
    ),
    'vendas_aguardando', (
      select coalesce(sum(valor), 0) from ins
      where tipo = 'matricula' and status = 'aguardando_pagamento'
    ),
    -- Vendas por dia: mesmos dias do gráfico (pelo menos 7).
    'vendas_por_dia', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia, 'confirmado', coalesce(c.valor, 0), 'aguardando', coalesce(p.valor, 0)
             ) order by d.dia), '[]'::jsonb)
      from (select g::date as dia from generate_series(v_dia_inicio, v_dia_fim, interval '1 day') g) d
      left join (
        select (x.pagamento_confirmado_em at time zone 'America/Sao_Paulo')::date as dia, sum(x.valor) as valor
        from public.academy_inscricoes x
        where x.tipo = 'matricula' and x.status = 'pagamento_confirmado'
          and x.pagamento_confirmado_em >= v_inicio_grafico and x.pagamento_confirmado_em < fim
        group by 1
      ) c using (dia)
      left join (
        select (x.criada_em at time zone 'America/Sao_Paulo')::date as dia, sum(x.valor) as valor
        from public.academy_inscricoes x
        where x.tipo = 'matricula' and x.status = 'aguardando_pagamento'
          and x.criada_em >= v_inicio_grafico and x.criada_em < fim
        group by 1
      ) p using (dia)
    )
  ) into r;

  return r;
end;
$$;
revoke all on function public.academy_metricas(timestamptz, timestamptz) from public, anon;
grant execute on function public.academy_metricas(timestamptz, timestamptz) to authenticated;


-- 15 · Pix pela Woovi (migrações academy_18_segredos e academy_19_confirmar_pix) -
-- O servidor do site gera a cobrança na Woovi e, quando ela fica COMPLETED
-- (consultada na própria Woovi, nunca pelo que chega no webhook), confirma a
-- matrícula por esta função. Ela só aceita o segredo do servidor
-- (NUXT_ACADEMY_SEGREDO); o banco guarda só o hash SHA-256 dele, numa tabela
-- que ninguém lê pela API. Para trocar o segredo:
--   update public.academy_segredos set hash = '<sha256 hex do novo segredo>' where nome = 'servidor';
create table if not exists public.academy_segredos (
  nome text primary key check (nome ~ '^[a-z_]{2,40}$'),
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  criado_em timestamptz not null default now()
);
comment on table public.academy_segredos is 'Agzap Academy: hash SHA-256 dos segredos do servidor do site. Ninguém lê pela API; só funções security definer.';
alter table public.academy_segredos enable row level security;
revoke all on public.academy_segredos from anon, authenticated;
-- insert into public.academy_segredos (nome, hash) values ('servidor', '<sha256 hex>');

create or replace function public.academy_confirmar_pix(dados jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_hash text;
  v_id uuid;
  v_centavos bigint;
  v_inscricao public.academy_inscricoes;
begin
  select s.hash into v_hash from public.academy_segredos s where s.nome = 'servidor';
  if v_hash is null or coalesce(dados->>'segredo', '') = ''
     or encode(sha256(convert_to(dados->>'segredo', 'UTF8')), 'hex') <> v_hash then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;

  begin
    v_id := (dados->>'inscricao')::uuid;
    v_centavos := (dados->>'valor_centavos')::bigint;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;

  select * into v_inscricao from public.academy_inscricoes i where i.id = v_id for update;
  if not found or v_inscricao.tipo <> 'matricula' then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  if v_inscricao.status = 'pagamento_confirmado' then
    return jsonb_build_object('status', v_inscricao.status, 'ja_estava', true);
  end if;
  if v_centavos is null or v_inscricao.valor is null or v_centavos <> round(v_inscricao.valor * 100) then
    raise exception 'valor_divergente' using errcode = '22023';
  end if;

  -- O gatilho grava pagamento_confirmado_em; confirmado_por fica vazio (automático).
  update public.academy_inscricoes set status = 'pagamento_confirmado'
   where id = v_id
  returning * into v_inscricao;
  return jsonb_build_object('status', v_inscricao.status, 'ja_estava', false);
end;
$$;
revoke all on function public.academy_confirmar_pix(jsonb) from public;
grant execute on function public.academy_confirmar_pix(jsonb) to anon, authenticated;

-- 16 · Pagamento pelo Asaas e aprovação presencial ------------------------
-- (migrações academy_20_pagamento_meio, academy_21_gatilho_pagamento_meio e
-- academy_22_confirmar_pagamento). Substitui a confirmação da Woovi:
-- academy_confirmar_pix ficou sem uso (não foi apagada).
-- O servidor do site consulta a cobrança no próprio Asaas e, se estiver paga
-- (CONFIRMED ou RECEIVED), confirma por academy_confirmar_pagamento com o
-- segredo do servidor, a forma (pix ou cartao) e o id da cobrança/parcelamento.
-- A equipe aprova pagamento presencial pelo painel: grava status, forma
-- (dinheiro, cartao, pix ou outro) e uma observação.
alter table public.academy_inscricoes
  add column if not exists pagamento_meio text check (pagamento_meio in ('pix', 'cartao', 'dinheiro', 'outro')),
  add column if not exists pagamento_ref text check (char_length(pagamento_ref) <= 100),
  add column if not exists pagamento_obs text check (char_length(pagamento_obs) <= 200);

comment on column public.academy_inscricoes.pagamento_meio is 'Como foi pago: pix, cartao, dinheiro ou outro. Automático (Asaas) quando pagamento_confirmado_por é nulo.';
comment on column public.academy_inscricoes.pagamento_ref is 'Id da cobrança (ou do parcelamento) no Asaas. Só a confirmação automática grava.';
comment on column public.academy_inscricoes.pagamento_obs is 'Observação da equipe ao aprovar um pagamento presencial.';

grant update (pagamento_meio, pagamento_obs) on public.academy_inscricoes to authenticated;

-- Gatilho (substitui o da seção 05): limpa forma, referência e observação ao
-- sair de "pagamento confirmado"; aprovado pela equipe não guarda referência.
create or replace function public.academy_inscricao_antes_de_atualizar()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.atualizada_em := now();
  if new.status = 'pagamento_confirmado' and old.status is distinct from 'pagamento_confirmado' then
    new.pagamento_confirmado_em := now();
    new.pagamento_confirmado_por := auth.uid();
    -- Aprovado pela equipe: a referência é só da cobrança online (Asaas).
    if auth.uid() is not null then
      new.pagamento_ref := null;
    end if;
  elsif new.status <> 'pagamento_confirmado' then
    new.pagamento_confirmado_em := null;
    new.pagamento_confirmado_por := null;
    new.pagamento_meio := null;
    new.pagamento_ref := null;
    new.pagamento_obs := null;
  end if;
  return new;
end;
$$;
revoke all on function public.academy_inscricao_antes_de_atualizar() from public, anon, authenticated;

create or replace function public.academy_confirmar_pagamento(dados jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_hash text;
  v_id uuid;
  v_centavos bigint;
  v_meio text := dados->>'meio';
  v_ref text := nullif(left(coalesce(dados->>'ref', ''), 100), '');
  v_inscricao public.academy_inscricoes;
begin
  select s.hash into v_hash from public.academy_segredos s where s.nome = 'servidor';
  if v_hash is null or coalesce(dados->>'segredo', '') = ''
     or encode(sha256(convert_to(dados->>'segredo', 'UTF8')), 'hex') <> v_hash then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;

  if v_meio is null or v_meio not in ('pix', 'cartao') then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  begin
    v_id := (dados->>'inscricao')::uuid;
    v_centavos := (dados->>'valor_centavos')::bigint;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;

  select * into v_inscricao from public.academy_inscricoes i where i.id = v_id for update;
  if not found or v_inscricao.tipo <> 'matricula' then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  if v_inscricao.status = 'pagamento_confirmado' then
    return jsonb_build_object('status', v_inscricao.status, 'ja_estava', true);
  end if;
  -- Pago a mais é aceito: no cartão com juros o aluno paga a taxa do Asaas
  -- (migração academy_24_confirmar_pagamento_com_juros).
  if v_centavos is null or v_inscricao.valor is null or v_centavos < round(v_inscricao.valor * 100) then
    raise exception 'valor_divergente' using errcode = '22023';
  end if;

  -- O gatilho grava pagamento_confirmado_em; confirmado_por fica vazio (automático).
  update public.academy_inscricoes
     set status = 'pagamento_confirmado', pagamento_meio = v_meio, pagamento_ref = v_ref, pagamento_obs = null
   where id = v_id
  returning * into v_inscricao;
  return jsonb_build_object('status', v_inscricao.status, 'ja_estava', false);
end;
$$;
revoke all on function public.academy_confirmar_pagamento(jsonb) from public;
grant execute on function public.academy_confirmar_pagamento(jsonb) to anon, authenticated;

-- 17 · Parcelas do cartão por curso (migração academy_23_parcelas_max) -----
-- "parcelas" = sem juros até (a escola paga a taxa); "parcelas_max" = máximo
-- no cartão. Entre os dois, o aluno paga a taxa do Asaas e a escola recebe o
-- valor cheio (conta em shared/utils/cartao.ts). O Asaas aceita até 21x.
alter table public.academy_cursos
  add column if not exists parcelas_max smallint
  check (parcelas_max is null or (parcelas_max >= 1 and parcelas_max <= 21));

comment on column public.academy_cursos.parcelas is 'Parcelas sem juros no cartão (por conta da escola), até este número.';
comment on column public.academy_cursos.parcelas_max is 'Máximo de parcelas no cartão. Acima de "parcelas", o aluno paga a taxa do Asaas. Vazio = igual a parcelas.';

-- Parcelas dos cursos com matrícula aberta, para o site (academy_cursos_site
-- devolve um tipo fixo; mudar exigiria apagar e recriar a função).
create or replace function public.academy_cursos_cartao()
returns table (id uuid, parcelas smallint, parcelas_max smallint)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.parcelas, c.parcelas_max
    from public.academy_cursos c
   where c.matricula_aberta and c.valor is not null and c.link_pagamento is not null;
$$;
revoke all on function public.academy_cursos_cartao() from public;
grant execute on function public.academy_cursos_cartao() to anon, authenticated;

-- 18 · Link da InfinitePay opcional (migração academy_25_link_pagamento_opcional)
-- O site cobra pelo Asaas; o link de pagamento do curso virou reserva (aparece
-- só se o Asaas falhar na hora da matrícula). Matrícula aberta + valor já
-- bastam para o curso aparecer e aceitar matrícula. Em academy_enviar_inscricao
-- (seção 15) a busca do curso da matrícula deixou de exigir o link:
--   where c.id = v_curso_id and c.matricula_aberta and c.valor is not null;
-- (a migração trocou só esse trecho da função, sem mudar o resto).
create or replace function public.academy_cursos_site()
returns table (id uuid, nome text, valor numeric, aceita_matricula boolean, aceita_pre_matricula boolean, subtitulo text, carga_horas smallint, encontros smallint, inicio date, agenda text, horario text, nivel text, professor text, parcelas smallint)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.nome,
    case when c.matricula_aberta then c.valor end,
    (c.matricula_aberta and c.valor is not null),
    c.mostrar_na_pre_matricula, c.subtitulo, c.carga_horas, c.encontros, c.inicio,
    c.agenda, c.horario, c.nivel, c.professor,
    case when c.matricula_aberta then c.parcelas end
  from public.academy_cursos c
  where c.mostrar_na_pre_matricula or (c.matricula_aberta and c.valor is not null)
  order by c.ordem, c.nome;
$$;

create or replace function public.academy_cursos_cartao()
returns table (id uuid, parcelas smallint, parcelas_max smallint)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.parcelas, c.parcelas_max from public.academy_cursos c
   where c.matricula_aberta and c.valor is not null;
$$;


-- 19 · Integração com o Claude (migrações academy_26 a academy_31) ----------------
-- A chave da API do Claude fica cifrada no Vault do Supabase; a tabela só guarda
-- os 4 últimos caracteres e o resultado do teste. O 'sk-ant-' abaixo é só o
-- prefixo esperado na validação, não uma chave. As funções academy_claude_chave
-- (migrações 29 e 30) e academy_claude_salvar (28 e 31) aparecem aqui só na
-- versão final.
create table public.academy_integracoes (
  nome text primary key check (nome in ('claude')),
  final text,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid,
  testado_em timestamptz,
  ok boolean,
  -- Liga/desliga o uso do Claude sem apagar a chave (migração 30).
  ativo boolean not null default true
);
comment on table public.academy_integracoes is 'Agzap Academy: status das integrações (a chave fica no Vault, nunca aqui).';
alter table public.academy_integracoes enable row level security;
revoke all on public.academy_integracoes from anon, authenticated;
grant select on public.academy_integracoes to authenticated;
create policy "academy: equipe vê integrações" on public.academy_integracoes
  for select to authenticated using ((select public.academy_eh_equipe()));

-- Confere o segredo do servidor (o banco guarda só o hash em academy_segredos).
create or replace function public.academy_segredo_ok(segredo text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(segredo, '') <> '' and exists (
    select 1 from public.academy_segredos s
    where s.nome = 'servidor' and s.hash = encode(sha256(convert_to(segredo, 'UTF8')), 'hex')
  );
$$;
revoke all on function public.academy_segredo_ok(text) from public, anon, authenticated;

-- Salvar a chave no Vault: equipe (o servidor testa a chave antes e chama com o
-- login da pessoa) ou o próprio servidor (com o segredo). Salvar religa a integração.
create or replace function public.academy_claude_salvar(dados jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_chave text := btrim(coalesce(dados ->> 'chave', ''));
  v_id uuid;
begin
  if not (public.academy_eh_equipe() or public.academy_segredo_ok(dados ->> 'segredo')) then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if v_chave !~ '^sk-ant-[A-Za-z0-9_-]+$' or length(v_chave) not between 30 and 400 then
    raise exception 'chave_invalida' using errcode = '22023';
  end if;

  select s.id into v_id from vault.secrets s where s.name = 'academy_claude_api_key';
  if v_id is null then
    perform vault.create_secret(v_chave, 'academy_claude_api_key', 'Agzap Academy: chave da API do Claude');
  else
    perform vault.update_secret(v_id, v_chave);
  end if;

  insert into public.academy_integracoes as i (nome, final, atualizado_em, atualizado_por, testado_em, ok, ativo)
  values ('claude', right(v_chave, 4), now(), auth.uid(), now(), true, true)
  on conflict (nome) do update
    set final = excluded.final, atualizado_em = now(), atualizado_por = excluded.atualizado_por,
        testado_em = now(), ok = true, ativo = true;

  return jsonb_build_object('final', right(v_chave, 4));
end;
$$;
revoke all on function public.academy_claude_salvar(jsonb) from public;
grant execute on function public.academy_claude_salvar(jsonb) to anon, authenticated;

-- Ler a chave: só o servidor, com o segredo, e só com a integração ligada.
-- Nunca vai para o navegador.
create or replace function public.academy_claude_chave(dados jsonb)
returns text language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academy_integracoes i where i.nome = 'claude' and i.ativo) then
    return null;
  end if;
  return (select d.decrypted_secret from vault.decrypted_secrets d where d.name = 'academy_claude_api_key' limit 1);
end;
$$;
revoke all on function public.academy_claude_chave(jsonb) from public;
grant execute on function public.academy_claude_chave(jsonb) to anon, authenticated;

-- Resultado do botão "Testar conexão" do painel.
create or replace function public.academy_claude_teste(dados jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not (public.academy_eh_equipe() or public.academy_segredo_ok(dados ->> 'segredo')) then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  update public.academy_integracoes set testado_em = now(), ok = coalesce((dados ->> 'ok')::boolean, false)
  where nome = 'claude';
end;
$$;
revoke all on function public.academy_claude_teste(jsonb) from public;
grant execute on function public.academy_claude_teste(jsonb) to anon, authenticated;

-- Liga/desliga o uso do Claude (só a equipe).
create or replace function public.academy_claude_ativar(dados jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.academy_eh_equipe() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  update public.academy_integracoes set ativo = coalesce((dados ->> 'ativo')::boolean, true), atualizado_em = now()
  where nome = 'claude';
end;
$$;
revoke all on function public.academy_claude_ativar(jsonb) from public, anon;
grant execute on function public.academy_claude_ativar(jsonb) to authenticated;


-- 20 · Assistente do site (migrações academy_32 a academy_35) ---------------------
-- Chat do site respondido pelo Claude. A equipe configura e escreve a base de
-- conhecimento no painel; as conversas só entram pelo servidor (com o segredo).

-- Configuração única (uma linha só).
create table public.academy_assistente (
  id boolean primary key default true check (id),
  ativo boolean not null default false,
  nome text not null default 'Assistente da Academy' check (length(btrim(nome)) between 2 and 60),
  saudacao text not null default 'Oi! Sou o assistente da Agzap Academy. Posso tirar suas dúvidas sobre cursos, valores, datas e matrícula.' check (length(saudacao) between 2 and 500),
  instrucoes text not null default '' check (length(instrucoes) <= 8000),
  sugestoes jsonb not null default '["Quais cursos vocês têm?", "Quanto custa e posso parcelar?", "Onde são as aulas?", "Quando começa a próxima turma?"]'::jsonb check (jsonb_typeof(sugestoes) = 'array'),
  whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9]{10,13}$'),
  atualizado_em timestamptz not null default now()
);
comment on table public.academy_assistente is 'Agzap Academy: configuração do assistente do site (uma linha).';
alter table public.academy_assistente enable row level security;
revoke all on public.academy_assistente from anon, authenticated;
grant select, update on public.academy_assistente to authenticated;
create policy "academy: equipe gerencia assistente" on public.academy_assistente
  for all to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));
insert into public.academy_assistente default values;

-- Base de conhecimento (o que a equipe escreve no painel).
create table public.academy_assistente_conhecimento (
  id uuid primary key default gen_random_uuid(),
  categoria text not null default 'outros' check (categoria in ('cursos', 'datas', 'local', 'valores', 'pagamento', 'duvidas', 'outros')),
  titulo text not null check (length(btrim(titulo)) between 2 and 120),
  conteudo text not null check (length(btrim(conteudo)) between 1 and 6000),
  curso_id uuid references public.academy_cursos (id) on delete set null,
  ativo boolean not null default true,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.academy_assistente_conhecimento is 'Agzap Academy: informações que o assistente do site usa para responder.';
create index academy_assistente_conhecimento_ordem_idx on public.academy_assistente_conhecimento (categoria, ordem);
alter table public.academy_assistente_conhecimento enable row level security;
revoke all on public.academy_assistente_conhecimento from anon, authenticated;
grant select, insert, update, delete on public.academy_assistente_conhecimento to authenticated;
create policy "academy: equipe gerencia conhecimento" on public.academy_assistente_conhecimento
  for all to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));

-- Conversas (a equipe vê o que perguntam). A equipe lê e pode apagar.
create table public.academy_assistente_conversas (
  id uuid primary key,
  visitante uuid not null,
  ip_hash text,
  pagina text,
  mensagens jsonb not null default '[]'::jsonb check (jsonb_typeof(mensagens) = 'array'),
  perguntas integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.academy_assistente_conversas is 'Agzap Academy: conversas do assistente do site (visitante anônimo).';
create index academy_assistente_conversas_atualizado_idx on public.academy_assistente_conversas (atualizado_em desc);
create index academy_assistente_conversas_visitante_idx on public.academy_assistente_conversas (visitante, atualizado_em desc);
create index academy_assistente_conversas_ip_idx on public.academy_assistente_conversas (ip_hash, atualizado_em desc);
alter table public.academy_assistente_conversas enable row level security;
revoke all on public.academy_assistente_conversas from anon, authenticated;
grant select, delete on public.academy_assistente_conversas to authenticated;
create policy "academy: equipe lê conversas" on public.academy_assistente_conversas
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe apaga conversas" on public.academy_assistente_conversas
  for delete to authenticated using ((select public.academy_eh_equipe()));

-- Público: o que o botão do site precisa (nome, saudação, sugestões).
create or replace function public.academy_assistente_publico()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('ativo', a.ativo and exists (
           select 1 from public.academy_integracoes i where i.nome = 'claude' and i.ativo),
         'nome', a.nome, 'saudacao', a.saudacao, 'sugestoes', a.sugestoes)
  from public.academy_assistente a where a.id;
$$;
revoke all on function public.academy_assistente_publico() from public;
grant execute on function public.academy_assistente_publico() to anon, authenticated;

-- Servidor (segredo): instruções, conhecimento e quantas perguntas o visitante
-- (ou o mesmo IP) fez na última hora, para o limite de uso.
create or replace function public.academy_assistente_contexto(dados jsonb)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_cfg public.academy_assistente;
  v_visitante uuid;
  v_ip text := left(nullif(dados ->> 'ip_hash', ''), 64);
  v_recentes integer := 0;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_visitante := nullif(dados ->> 'visitante', '')::uuid;
  exception when invalid_text_representation then
    v_visitante := null;
  end;

  select * into v_cfg from public.academy_assistente a where a.id;
  select coalesce(sum(c.perguntas), 0) into v_recentes
  from public.academy_assistente_conversas c
  where c.atualizado_em > now() - interval '1 hour'
    and ((v_visitante is not null and c.visitante = v_visitante) or (v_ip is not null and c.ip_hash = v_ip));

  return jsonb_build_object(
    'ativo', v_cfg.ativo,
    'nome', v_cfg.nome,
    'saudacao', v_cfg.saudacao,
    'instrucoes', v_cfg.instrucoes,
    'whatsapp', v_cfg.whatsapp,
    'recentes', v_recentes,
    'conhecimento', coalesce((
      select jsonb_agg(jsonb_build_object('categoria', k.categoria, 'titulo', k.titulo, 'conteudo', k.conteudo, 'curso', cu.nome)
                       order by k.categoria, k.ordem, k.titulo)
      from public.academy_assistente_conhecimento k
      left join public.academy_cursos cu on cu.id = k.curso_id
      where k.ativo), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.academy_assistente_contexto(jsonb) from public;
grant execute on function public.academy_assistente_contexto(jsonb) to anon, authenticated;

-- Servidor (segredo): guarda a conversa depois de cada resposta.
create or replace function public.academy_assistente_salvar_conversa(dados jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_visitante uuid;
  v_mensagens jsonb := dados -> 'mensagens';
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_id := (dados ->> 'id')::uuid;
    v_visitante := (dados ->> 'visitante')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_id is null or v_visitante is null or jsonb_typeof(v_mensagens) <> 'array' then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  insert into public.academy_assistente_conversas as c (id, visitante, ip_hash, pagina, mensagens, perguntas)
  values (v_id, v_visitante, left(nullif(dados ->> 'ip_hash', ''), 64), left(nullif(dados ->> 'pagina', ''), 100), v_mensagens,
          (select count(*) from jsonb_array_elements(v_mensagens) m where m ->> 'role' = 'user'))
  on conflict (id) do update
    set mensagens = excluded.mensagens, perguntas = excluded.perguntas, atualizado_em = now()
    where c.visitante = excluded.visitante;
end;
$$;
revoke all on function public.academy_assistente_salvar_conversa(jsonb) from public;
grant execute on function public.academy_assistente_salvar_conversa(jsonb) to anon, authenticated;


-- 21 · Formulários de captação de leads (migrações academy_36 a academy_41) --------
-- Cada formulário tem um link curto (/f/<codigo>). As respostas viram leads e
-- entram só pela função academy_formulario_responder; a equipe lê, muda o
-- status e guarda a análise de interesse feita pela IA.
create or replace function public.academy_codigo_aleatorio()
returns text language sql volatile set search_path = ''
as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 6);
$$;
revoke all on function public.academy_codigo_aleatorio() from public, anon;
grant execute on function public.academy_codigo_aleatorio() to authenticated;

create table public.academy_formularios (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default public.academy_codigo_aleatorio()
    check (codigo ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  titulo text not null check (length(btrim(titulo)) between 2 and 160),
  descricao text check (descricao is null or length(descricao) <= 1000),
  campos jsonb not null default '[]'::jsonb check (jsonb_typeof(campos) = 'array'),
  aparencia jsonb not null default '{}'::jsonb check (jsonb_typeof(aparencia) = 'object'),
  ativo boolean not null default true,
  insights jsonb,
  insights_em timestamptz,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.academy_formularios is 'Agzap Academy: formulários de captação de leads (link curto /f/<codigo>).';
alter table public.academy_formularios enable row level security;
revoke all on public.academy_formularios from anon, authenticated;
grant select, insert, update, delete on public.academy_formularios to authenticated;
create policy "academy: equipe gerencia formulários" on public.academy_formularios
  for all to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));

-- Respostas (cada uma é um lead).
create table public.academy_formulario_respostas (
  id uuid primary key default gen_random_uuid(),
  formulario_id uuid not null references public.academy_formularios (id) on delete cascade,
  chave_envio uuid not null unique,
  respostas jsonb not null check (jsonb_typeof(respostas) = 'object'),
  nome text,
  whatsapp text,
  email text,
  cidade text,
  uf text,
  pais text,
  ddd text,
  origem text,
  utm jsonb,
  dispositivo text check (dispositivo is null or dispositivo in ('celular', 'computador', 'tablet')),
  visitante uuid,
  status text not null default 'novo' check (status in ('novo', 'em_contato', 'convertido', 'descartado')),
  analise jsonb,
  analisada_em timestamptz,
  criado_em timestamptz not null default now()
);
comment on table public.academy_formulario_respostas is 'Agzap Academy: respostas dos formulários (leads).';
create index academy_formulario_respostas_form_idx on public.academy_formulario_respostas (formulario_id, criado_em desc);
create index academy_formulario_respostas_criado_idx on public.academy_formulario_respostas (criado_em desc);
alter table public.academy_formulario_respostas enable row level security;
revoke all on public.academy_formulario_respostas from anon, authenticated;
grant select, delete on public.academy_formulario_respostas to authenticated;
grant update (status, analise, analisada_em) on public.academy_formulario_respostas to authenticated;
create policy "academy: equipe lê respostas" on public.academy_formulario_respostas
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe atualiza respostas" on public.academy_formulario_respostas
  for update to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));
create policy "academy: equipe apaga respostas" on public.academy_formulario_respostas
  for delete to authenticated using ((select public.academy_eh_equipe()));

-- Visitas e "começou a preencher" de cada formulário (sem dados pessoais).
create table public.academy_formulario_eventos (
  id bigint generated always as identity primary key,
  formulario_id uuid not null references public.academy_formularios (id) on delete cascade,
  visitante uuid not null,
  evento text not null check (evento in ('visita', 'inicio')),
  cidade text,
  uf text,
  pais text,
  origem text,
  dispositivo text,
  criado_em timestamptz not null default now()
);
comment on table public.academy_formulario_eventos is 'Agzap Academy: visitas e inícios dos formulários. Entra pela academy_formulario_evento; lido pela academy_formularios_metricas.';
create index academy_formulario_eventos_form_idx on public.academy_formulario_eventos (formulario_id, criado_em desc);
create index academy_formulario_eventos_visitante_idx on public.academy_formulario_eventos (formulario_id, visitante, evento, criado_em desc);
alter table public.academy_formulario_eventos enable row level security;
revoke all on public.academy_formulario_eventos from anon, authenticated;

-- Estado pelo DDD (a região do lead; o IP de celular costuma cair em outro estado).
create or replace function public.academy_uf_do_ddd(ddd text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when ddd ~ '^1[1-9]$' then 'SP'
    when ddd in ('21', '22', '24') then 'RJ'
    when ddd in ('27', '28') then 'ES'
    when ddd in ('31', '32', '33', '34', '35', '37', '38') then 'MG'
    when ddd in ('41', '42', '43', '44', '45', '46') then 'PR'
    when ddd in ('47', '48', '49') then 'SC'
    when ddd in ('51', '53', '54', '55') then 'RS'
    when ddd = '61' then 'DF'
    when ddd in ('62', '64') then 'GO'
    when ddd = '63' then 'TO'
    when ddd in ('65', '66') then 'MT'
    when ddd = '67' then 'MS'
    when ddd = '68' then 'AC'
    when ddd = '69' then 'RO'
    when ddd in ('71', '73', '74', '75', '77') then 'BA'
    when ddd = '79' then 'SE'
    when ddd in ('81', '87') then 'PE'
    when ddd = '82' then 'AL'
    when ddd = '83' then 'PB'
    when ddd = '84' then 'RN'
    when ddd in ('85', '88') then 'CE'
    when ddd in ('86', '89') then 'PI'
    when ddd in ('91', '93', '94') then 'PA'
    when ddd in ('92', '97') then 'AM'
    when ddd = '95' then 'RR'
    when ddd = '96' then 'AP'
    when ddd in ('98', '99') then 'MA'
  end;
$$;

-- Público: o formulário pelo link curto (só se estiver ativo).
create or replace function public.academy_formulario_publico(codigo text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', f.id, 'codigo', f.codigo, 'titulo', f.titulo, 'descricao', f.descricao,
                            'campos', f.campos, 'aparencia', f.aparencia)
  from public.academy_formularios f
  where f.codigo = lower(btrim(coalesce($1, ''))) and f.ativo;
$$;
revoke all on function public.academy_formulario_publico(text) from public;
grant execute on function public.academy_formulario_publico(text) to anon, authenticated;

-- Público: visita ou "começou a preencher" (uma vez a cada 30 min por visitante).
create or replace function public.academy_formulario_evento(dados jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_form uuid;
  v_visitante uuid;
  v_evento text := dados ->> 'evento';
begin
  begin
    v_form := (dados ->> 'formulario')::uuid;
    v_visitante := (dados ->> 'visitante')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_form is null or v_visitante is null or v_evento is null or v_evento not in ('visita', 'inicio') then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  if not exists (select 1 from public.academy_formularios f where f.id = v_form and f.ativo) then
    return;
  end if;
  if exists (select 1 from public.academy_formulario_eventos e
             where e.formulario_id = v_form and e.visitante = v_visitante and e.evento = v_evento
               and e.criado_em > now() - interval '30 minutes') then
    return;
  end if;

  insert into public.academy_formulario_eventos (formulario_id, visitante, evento, cidade, uf, pais, origem, dispositivo)
  values (v_form, v_visitante, v_evento,
          left(nullif(btrim(coalesce(dados ->> 'cidade', '')), ''), 80),
          upper(left(nullif(btrim(coalesce(dados ->> 'uf', '')), ''), 2)),
          upper(left(nullif(btrim(coalesce(dados ->> 'pais', '')), ''), 2)),
          left(lower(nullif(btrim(coalesce(dados ->> 'origem', '')), '')), 60),
          case when dados ->> 'dispositivo' in ('celular', 'computador', 'tablet') then dados ->> 'dispositivo' end);
end;
$$;
revoke all on function public.academy_formulario_evento(jsonb) from public;
grant execute on function public.academy_formulario_evento(jsonb) to anon, authenticated;

-- Público: enviar a resposta. Confere cada campo do formulário, guarda só os
-- campos conhecidos e tira nome, WhatsApp, e-mail e cidade para o lead.
-- Erros: campo_obrigatorio / campo_invalido (detail = id do campo).
create or replace function public.academy_formulario_responder(dados jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_form public.academy_formularios;
  v_form_id uuid;
  v_chave uuid;
  v_visitante uuid;
  v_respostas jsonb := coalesce(dados -> 'respostas', '{}'::jsonb);
  v_limpo jsonb := '{}'::jsonb;
  v_campo jsonb;
  v_id text;
  v_tipo text;
  v_obrig boolean;
  v_valor jsonb;
  v_txt text;
  v_num numeric;
  v_arr jsonb;
  v_item jsonb;
  v_nome text;
  v_whats text;
  v_email text;
  v_cidade_campo text;
  v_uf_campo text;
  v_geo_uf text := upper(left(nullif(btrim(coalesce(dados ->> 'uf', '')), ''), 2));
  v_geo_cidade text := left(nullif(btrim(coalesce(dados ->> 'cidade', '')), ''), 80);
  v_uf text;
  v_cidade text;
  v_existente uuid;
  v_novo uuid;
begin
  begin
    v_form_id := (dados ->> 'formulario')::uuid;
    v_chave := (dados ->> 'chave_envio')::uuid;
    v_visitante := nullif(dados ->> 'visitante', '')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_form_id is null or v_chave is null or jsonb_typeof(v_respostas) <> 'object' or length(v_respostas::text) > 30000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  select r.id into v_existente from public.academy_formulario_respostas r where r.chave_envio = v_chave;
  if v_existente is not null then
    return jsonb_build_object('id', v_existente, 'ja_enviado', true);
  end if;

  select * into v_form from public.academy_formularios f where f.id = v_form_id and f.ativo;
  if not found then
    raise exception 'formulario_indisponivel' using errcode = 'P0002';
  end if;

  for v_campo in select c from jsonb_array_elements(v_form.campos) c loop
    v_id := v_campo ->> 'id';
    v_tipo := v_campo ->> 'tipo';
    if v_id is null or v_tipo is null then continue; end if;
    v_obrig := coalesce((v_campo ->> 'obrigatorio')::boolean, false);
    v_valor := v_respostas -> v_id;

    if v_tipo = 'multipla' then
      v_arr := '[]'::jsonb;
      if jsonb_typeof(v_valor) = 'array' then
        for v_item in select i from jsonb_array_elements(v_valor) i limit 30 loop
          if jsonb_typeof(v_item) = 'string' and coalesce(v_campo -> 'opcoes', '[]'::jsonb) ? (v_item #>> '{}') then
            v_arr := v_arr || jsonb_build_array(v_item #>> '{}');
          end if;
        end loop;
      end if;
      if jsonb_array_length(v_arr) = 0 then
        if v_obrig then raise exception 'campo_obrigatorio' using errcode = '22023', detail = v_id; end if;
        continue;
      end if;
      v_limpo := v_limpo || jsonb_build_object(v_id, v_arr);

    elsif v_tipo = 'sim_nao' then
      if v_valor is null or jsonb_typeof(v_valor) <> 'boolean' then
        if v_obrig then raise exception 'campo_obrigatorio' using errcode = '22023', detail = v_id; end if;
        continue;
      end if;
      v_limpo := v_limpo || jsonb_build_object(v_id, v_valor);

    elsif v_tipo in ('escala', 'numero') then
      v_num := null;
      if v_valor is not null and jsonb_typeof(v_valor) in ('number', 'string') and btrim(v_valor #>> '{}') <> '' then
        begin
          v_num := (v_valor #>> '{}')::numeric;
        exception when others then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end;
      end if;
      if v_num is null then
        if v_obrig then raise exception 'campo_obrigatorio' using errcode = '22023', detail = v_id; end if;
        continue;
      end if;
      if v_tipo = 'escala' and (v_num < coalesce((v_campo ->> 'min')::numeric, 0) or v_num > coalesce((v_campo ->> 'max')::numeric, 10)) then
        raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
      end if;
      v_limpo := v_limpo || jsonb_build_object(v_id, v_num);

    else
      v_txt := btrim(coalesce(case when jsonb_typeof(v_valor) in ('string', 'number') then v_valor #>> '{}' end, ''));
      if v_txt = '' then
        if v_obrig then raise exception 'campo_obrigatorio' using errcode = '22023', detail = v_id; end if;
        continue;
      end if;
      if length(v_txt) > (case when v_tipo = 'texto_longo' then 3000 else 300 end) then
        raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
      end if;

      if v_tipo = 'whatsapp' then
        v_txt := regexp_replace(v_txt, '\D', '', 'g');
        if v_txt ~ '^55[1-9][0-9][0-9]{8,9}$' then v_txt := substr(v_txt, 3); end if;
        if v_txt !~ '^[1-9][0-9][0-9]{8,9}$' then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
        v_whats := coalesce(v_whats, v_txt);
      elsif v_tipo = 'email' then
        v_txt := lower(v_txt);
        if v_txt !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
        v_email := coalesce(v_email, v_txt);
      elsif v_tipo = 'nome' then
        if length(v_txt) < 2 then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
        v_nome := coalesce(v_nome, left(v_txt, 120));
      elsif v_tipo in ('escolha', 'lista') then
        if not (coalesce(v_campo -> 'opcoes', '[]'::jsonb) ? v_txt) then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
      elsif v_tipo = 'data' then
        if v_txt !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
      elsif v_tipo = 'cidade' and v_cidade_campo is null then
        -- "Salto - SP", "Salto/SP" ou só "Salto".
        if v_txt ~* '[[:space:]]*[-/,][[:space:]]*[a-z]{2}$' then
          v_uf_campo := upper(substring(v_txt from '([A-Za-z]{2})$'));
          v_cidade_campo := btrim(regexp_replace(v_txt, '[[:space:]]*[-/,][[:space:]]*[A-Za-z]{2}$', ''));
        else
          v_cidade_campo := v_txt;
        end if;
      end if;
      v_limpo := v_limpo || jsonb_build_object(v_id, v_txt);
    end if;
  end loop;

  -- Região: cidade escrita > DDD do WhatsApp > localização aproximada do acesso.
  v_uf := coalesce(v_uf_campo, public.academy_uf_do_ddd(left(v_whats, 2)), v_geo_uf);
  v_cidade := coalesce(v_cidade_campo, case when v_geo_uf is not null and v_geo_uf = v_uf then v_geo_cidade end);

  insert into public.academy_formulario_respostas
    (formulario_id, chave_envio, respostas, nome, whatsapp, email, cidade, uf, pais, ddd, origem, utm, dispositivo, visitante)
  values (v_form_id, v_chave, v_limpo, v_nome, v_whats, v_email, left(v_cidade, 80), v_uf,
          upper(left(nullif(btrim(coalesce(dados ->> 'pais', '')), ''), 2)),
          left(v_whats, 2),
          left(lower(nullif(btrim(coalesce(dados ->> 'origem', '')), '')), 60),
          case when jsonb_typeof(dados -> 'utm') = 'object' and length((dados -> 'utm')::text) < 1000 then dados -> 'utm' end,
          case when dados ->> 'dispositivo' in ('celular', 'computador', 'tablet') then dados ->> 'dispositivo' end,
          v_visitante)
  returning id into v_novo;

  return jsonb_build_object('id', v_novo, 'ja_enviado', false);
end;
$$;
revoke all on function public.academy_formulario_responder(jsonb) from public;
grant execute on function public.academy_formulario_responder(jsonb) to anon, authenticated;

-- Números do dashboard dos formulários (um formulário ou todos), no período
-- [inicio, fim) e no período anterior de mesmo tamanho. Só a equipe.
create or replace function public.academy_formularios_metricas(formulario uuid, inicio timestamptz, fim timestamptz)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_tz constant text := 'America/Sao_Paulo';
  v_ant_ini timestamptz := inicio - (fim - inicio);
  v_res jsonb;
begin
  if not public.academy_eh_equipe() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if inicio is null or fim is null or fim <= inicio or fim - inicio > interval '400 days' then
    raise exception 'periodo_invalido' using errcode = '22023';
  end if;

  with ev as (
    select e.* from public.academy_formulario_eventos e
    where (formulario is null or e.formulario_id = formulario) and e.criado_em >= inicio and e.criado_em < fim
  ), re as (
    select r.* from public.academy_formulario_respostas r
    where (formulario is null or r.formulario_id = formulario) and r.criado_em >= inicio and r.criado_em < fim
  ), ant as (
    select
      (select count(distinct e.visitante) from public.academy_formulario_eventos e
        where (formulario is null or e.formulario_id = formulario) and e.evento = 'visita'
          and e.criado_em >= v_ant_ini and e.criado_em < inicio) as visitantes,
      (select count(*) from public.academy_formulario_respostas r
        where (formulario is null or r.formulario_id = formulario)
          and r.criado_em >= v_ant_ini and r.criado_em < inicio) as respostas
  )
  select jsonb_build_object(
    'visitantes', (select count(distinct visitante) from ev where evento = 'visita'),
    'inicios', (select count(distinct visitante) from ev where evento = 'inicio'),
    'respostas', (select count(*) from re),
    'analisadas', (select count(*) from re where analise is not null),
    'pontuacao_media', (select round(avg((analise ->> 'pontuacao')::numeric)) from re where analise ? 'pontuacao'),
    'anterior', (select jsonb_build_object('visitantes', a.visitantes, 'respostas', a.respostas) from ant a),
    'por_dia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', d.dia, 'visitas', d.visitas, 'respostas', d.respostas) order by d.dia)
      from (
        select s.dia::date as dia,
          (select count(distinct visitante) from ev where evento = 'visita' and (criado_em at time zone v_tz)::date = s.dia::date) as visitas,
          (select count(*) from re where (criado_em at time zone v_tz)::date = s.dia::date) as respostas
        from generate_series((inicio at time zone v_tz)::date, ((fim - interval '1 second') at time zone v_tz)::date, interval '1 day') s(dia)
      ) d), '[]'::jsonb),
    'por_uf', coalesce((
      select jsonb_agg(jsonb_build_object('uf', x.uf, 'total', x.total) order by x.total desc, x.uf)
      from (select uf, count(*) total from re where uf is not null group by uf) x), '[]'::jsonb),
    'por_cidade', coalesce((
      select jsonb_agg(jsonb_build_object('cidade', x.cidade, 'uf', x.uf, 'total', x.total) order by x.total desc, x.cidade)
      from (select initcap(cidade) cidade, uf, count(*) total from re where cidade is not null
            group by initcap(cidade), uf order by count(*) desc limit 10) x), '[]'::jsonb),
    -- academy_46: ordena antes de cortar em 12 (ficam as origens que mais trouxeram respostas).
    'por_origem', coalesce((
      select jsonb_agg(jsonb_build_object('origem', x.origem, 'visitas', x.visitas, 'respostas', x.respostas) order by x.respostas desc, x.visitas desc)
      from (
        select y.origem, y.visitas, y.respostas
        from (
          select o.origem,
            (select count(distinct visitante) from ev where evento = 'visita' and coalesce(ev.origem, 'direto') = o.origem) visitas,
            (select count(*) from re where coalesce(re.origem, 'direto') = o.origem) respostas
          from (select distinct coalesce(origem, 'direto') origem from ev union select distinct coalesce(origem, 'direto') from re) o
        ) y
        order by y.respostas desc, y.visitas desc, y.origem
        limit 12) x), '[]'::jsonb),
    'por_dispositivo', coalesce((
      select jsonb_agg(jsonb_build_object('dispositivo', x.d, 'total', x.total) order by x.total desc)
      from (select coalesce(dispositivo, 'desconhecido') d, count(*) total from re group by 1) x), '[]'::jsonb),
    'por_hora', coalesce((
      select jsonb_agg(jsonb_build_object('hora', h.hora, 'total', h.total) order by h.hora)
      from (select s.hora, (select count(*) from re where extract(hour from criado_em at time zone v_tz) = s.hora) total
            from generate_series(0, 23) s(hora)) h), '[]'::jsonb),
    'por_status', coalesce((
      select jsonb_object_agg(x.status, x.total) from (select status, count(*) total from re group by status) x), '{}'::jsonb),
    'interesse', coalesce((
      select jsonb_object_agg(x.nivel, x.total)
      from (select coalesce(analise ->> 'interesse', 'sem_analise') nivel, count(*) total from re group by 1) x), '{}'::jsonb),
    'temas', coalesce((
      select jsonb_agg(jsonb_build_object('tema', x.tema, 'total', x.total) order by x.total desc, x.tema)
      from (select lower(btrim(t)) tema, count(*) total
            from re, jsonb_array_elements_text(case when jsonb_typeof(analise -> 'temas') = 'array' then analise -> 'temas' else '[]'::jsonb end) t
            group by lower(btrim(t)) order by count(*) desc limit 12) x), '[]'::jsonb),
    'por_formulario', case when formulario is null then coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'nome', f.nome, 'codigo', f.codigo,
               'visitantes', (select count(distinct visitante) from ev where evento = 'visita' and ev.formulario_id = f.id),
               'respostas', (select count(*) from re where re.formulario_id = f.id))
             order by f.criado_em desc)
      from public.academy_formularios f), '[]'::jsonb) end
  ) into v_res;

  return v_res;
end;
$$;
revoke all on function public.academy_formularios_metricas(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.academy_formularios_metricas(uuid, timestamptz, timestamptz) to authenticated;

-- Equipe (via servidor, com o login da pessoa): grava de uma vez a análise de
-- interesse feita pela IA em várias respostas.
-- itens: [{id, analise: {interesse, pontuacao, temas[], resumo, proximo_passo}}]
create or replace function public.academy_formulario_salvar_analises(itens jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_total integer;
begin
  if not public.academy_eh_equipe() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if jsonb_typeof(itens) <> 'array' or jsonb_array_length(itens) > 100 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  update public.academy_formulario_respostas r
  set analise = i.item -> 'analise', analisada_em = now()
  from jsonb_array_elements(itens) i(item)
  where r.id = (i.item ->> 'id')::uuid
    and jsonb_typeof(i.item -> 'analise') = 'object'
    and length((i.item -> 'analise')::text) < 4000;
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;
revoke all on function public.academy_formulario_salvar_analises(jsonb) from public, anon;
grant execute on function public.academy_formulario_salvar_analises(jsonb) to authenticated;


-- 22 · Vagas por turma (migração academy_42_vagas_turma) --------------------------
-- Vazio = sem limite (o site não mostra). Cada pagamento confirmado ocupa uma
-- vaga; a conta é feita na hora, então nunca descasa.
alter table public.academy_cursos add column vagas smallint check (vagas is null or vagas between 1 and 10000);
comment on column public.academy_cursos.vagas is 'Total de vagas da turma; ocupadas = inscrições com pagamento confirmado.';

-- Público: vagas e quantas restam por curso (só cursos que aparecem no site).
create or replace function public.academy_cursos_vagas()
returns table (id uuid, vagas smallint, ocupadas integer, restantes integer)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.vagas,
    o.total::integer,
    case when c.vagas is null then null else greatest(c.vagas - o.total, 0)::integer end
  from public.academy_cursos c
  cross join lateral (
    select count(*) total from public.academy_inscricoes i
    where i.curso_id = c.id and i.tipo = 'matricula' and i.status = 'pagamento_confirmado'
  ) o
  where c.mostrar_na_pre_matricula or c.matricula_aberta;
$$;
revoke all on function public.academy_cursos_vagas() from public;
grant execute on function public.academy_cursos_vagas() to anon, authenticated;


-- 23 · Dados do pagamento (migração academy_43_pagamento_dados) -------------------
-- Dados de uma matrícula para cobrar (link de pagamento e cartão no site). Só o
-- servidor (com o segredo) lê; o navegador nunca recebe CPF nem endereço.
create or replace function public.academy_pagamento_dados(dados jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_res jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_id := (dados ->> 'inscricao')::uuid;
  exception when others then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end;

  select jsonb_build_object(
    'id', i.id,
    'tipo', i.tipo,
    'status', i.status,
    'nome', i.nome,
    'whatsapp', i.whatsapp,
    'cpf', i.cpf,
    'cep', i.cep,
    'rua', i.rua,
    'numero', i.numero,
    'complemento', i.complemento,
    'bairro', i.bairro,
    'curso_id', i.curso_id,
    'curso_nome', i.curso_nome,
    'curso_sugerido', i.curso_sugerido,
    'valor', i.valor,
    'link_pagamento', coalesce(c.link_pagamento, i.link_pagamento),
    'chave_pix', c.chave_pix,
    'pix_titular', c.pix_titular,
    'whatsapp_comprovante', c.whatsapp_comprovante
  )
  into v_res
  from public.academy_inscricoes i
  left join public.academy_cursos c on c.id = i.curso_id
  where i.id = v_id and i.tipo = 'matricula';

  if v_res is null then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  return v_res;
end;
$$;

revoke all on function public.academy_pagamento_dados(jsonb) from public;
grant execute on function public.academy_pagamento_dados(jsonb) to anon, authenticated;


-- 24 · Limite de tentativas de cartão (migração academy_44_tentativas_cartao) -----
-- Trava robôs que testam cartões digitados no site. Guarda só a matrícula, um
-- hash do IP e a hora (nada do cartão).
create table if not exists public.academy_tentativas_cartao (
  id bigint generated always as identity primary key,
  inscricao_id uuid not null references public.academy_inscricoes (id) on delete cascade,
  ip_hash text not null check (length(ip_hash) between 8 and 64),
  criado_em timestamptz not null default now()
);
create index if not exists academy_tentativas_cartao_inscricao on public.academy_tentativas_cartao (inscricao_id, criado_em desc);
create index if not exists academy_tentativas_cartao_ip on public.academy_tentativas_cartao (ip_hash, criado_em desc);
alter table public.academy_tentativas_cartao enable row level security;
revoke all on public.academy_tentativas_cartao from anon, authenticated;

-- Registra uma tentativa e devolve quantas houve na última hora (com esta).
create or replace function public.academy_tentativa_cartao(dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_ip text := dados ->> 'ip_hash';
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  v_id := (dados ->> 'inscricao')::uuid;
  insert into public.academy_tentativas_cartao (inscricao_id, ip_hash) values (v_id, v_ip);
  -- Limpa o que passou de um dia.
  delete from public.academy_tentativas_cartao t where t.criado_em < now() - interval '1 day';
  return jsonb_build_object(
    'por_inscricao', (select count(*) from public.academy_tentativas_cartao t where t.inscricao_id = v_id and t.criado_em > now() - interval '1 hour'),
    'por_ip', (select count(*) from public.academy_tentativas_cartao t where t.ip_hash = v_ip and t.criado_em > now() - interval '1 hour')
  );
end;
$$;

revoke all on function public.academy_tentativa_cartao(jsonb) from public;
grant execute on function public.academy_tentativa_cartao(jsonb) to anon, authenticated;


-- 25 · Equipe apaga inscrições (migração academy_45_equipe_apaga_inscricoes) ------
-- A equipe pode apagar inscrições pelo painel (uma ou várias, com confirmação).
grant delete on public.academy_inscricoes to authenticated;
create policy "academy: equipe apaga inscrições"
  on public.academy_inscricoes
  for delete
  to authenticated
  using ((select public.academy_eh_equipe()));


-- 26 · Leads do assistente (migrações academy_47 a academy_50) --------------------
-- Antes da primeira pergunta no site, o assistente pede nome e WhatsApp. O
-- contato entra só pelo servidor (com o segredo); mesmo navegador + mesmo
-- WhatsApp = mesmo lead. Cada conversa fica ligada ao lead; apagar o lead
-- apaga as conversas dele. A equipe lê e apaga pela página Leads do painel.
create table public.academy_assistente_leads (
  id uuid primary key default gen_random_uuid(),
  visitante uuid not null,
  nome text not null check (length(btrim(nome)) between 2 and 80),
  whatsapp text not null check (whatsapp ~ '^[1-9]{2}9?[0-9]{8}$'),
  pagina text check (pagina is null or length(pagina) <= 100),
  ip_hash text check (ip_hash is null or length(ip_hash) <= 64),
  busca text generated always as (
    translate(lower(nome), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') || ' ' || whatsapp
  ) stored,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (visitante, whatsapp)
);
comment on table public.academy_assistente_leads is 'Agzap Academy: quem deixou nome e WhatsApp no assistente do site. Entra só pelo servidor (segredo).';
comment on column public.academy_assistente_leads.pagina is 'Página do site onde a pessoa estava ao deixar o contato.';
comment on column public.academy_assistente_leads.busca is 'Nome sem acento e WhatsApp, para a busca do painel.';
create index academy_assistente_leads_criado_idx on public.academy_assistente_leads (criado_em desc);
create index academy_assistente_leads_atualizado_idx on public.academy_assistente_leads (atualizado_em desc);
create index academy_assistente_leads_ip_idx on public.academy_assistente_leads (ip_hash, criado_em desc);
alter table public.academy_assistente_leads enable row level security;
revoke all on public.academy_assistente_leads from anon, authenticated;
grant select, delete on public.academy_assistente_leads to authenticated;
create policy "academy: equipe lê leads" on public.academy_assistente_leads
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe apaga leads" on public.academy_assistente_leads
  for delete to authenticated using ((select public.academy_eh_equipe()));

-- Conversa ligada ao lead (academy_48).
alter table public.academy_assistente_conversas
  add column lead_id uuid references public.academy_assistente_leads (id) on delete cascade;
comment on column public.academy_assistente_conversas.lead_id is 'Contato (nome e WhatsApp) de quem conversou. Apagar o lead apaga as conversas dele.';
create index academy_assistente_conversas_lead_idx on public.academy_assistente_conversas (lead_id, criado_em);

-- Interna: grava ou atualiza o lead (mesmo navegador + mesmo WhatsApp = mesmo lead).
-- Devolve null quando o nome ou o WhatsApp não servem. Só as funções do servidor chamam.
create or replace function public.academy_assistente_guardar_lead(p_visitante uuid, p_nome text, p_whatsapp text, p_pagina text, p_ip_hash text)
returns uuid language plpgsql set search_path = ''
as $$
declare
  v_nome text := left(regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g'), 80);
  v_whats text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_id uuid;
begin
  if p_visitante is null or length(v_nome) < 2 or v_nome !~ '[[:alpha:]]' or v_whats !~ '^[1-9]{2}9?[0-9]{8}$' then
    return null;
  end if;
  insert into public.academy_assistente_leads as l (visitante, nome, whatsapp, pagina, ip_hash)
  values (p_visitante, v_nome, v_whats, left(nullif(btrim(coalesce(p_pagina, '')), ''), 100), left(nullif(p_ip_hash, ''), 64))
  on conflict (visitante, whatsapp) do update set nome = excluded.nome, atualizado_em = now()
  returning l.id into v_id;
  return v_id;
end;
$$;
revoke all on function public.academy_assistente_guardar_lead(uuid, text, text, text, text) from public, anon, authenticated;

-- Servidor (segredo): nome e WhatsApp pedidos antes da primeira pergunta.
-- Contra robôs: no máximo 10 contatos novos por hora do mesmo IP.
create or replace function public.academy_assistente_salvar_lead(dados jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_visitante uuid;
  v_ip text := left(nullif(dados ->> 'ip_hash', ''), 64);
  v_whats text := regexp_replace(coalesce(dados ->> 'whatsapp', ''), '\D', '', 'g');
  v_id uuid;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_visitante := (dados ->> 'visitante')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if not exists (select 1 from public.academy_assistente a where a.id and a.ativo) then
    raise exception 'assistente_desligado' using errcode = 'P0001';
  end if;
  if v_ip is not null
     and not exists (select 1 from public.academy_assistente_leads l where l.visitante = v_visitante and l.whatsapp = v_whats)
     and (select count(*) from public.academy_assistente_leads l where l.ip_hash = v_ip and l.criado_em > now() - interval '1 hour') >= 10 then
    raise exception 'muitos_contatos' using errcode = 'P0001';
  end if;

  v_id := public.academy_assistente_guardar_lead(v_visitante, dados ->> 'nome', v_whats, dados ->> 'pagina', v_ip);
  if v_id is null then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke all on function public.academy_assistente_salvar_lead(jsonb) from public;
grant execute on function public.academy_assistente_salvar_lead(jsonb) to anon, authenticated;

-- Servidor (segredo): guarda a conversa depois de cada resposta e liga ao lead
-- (dados.contato = {nome, whatsapp}), se veio. Substitui a versão da seção 20.
create or replace function public.academy_assistente_salvar_conversa(dados jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_visitante uuid;
  v_mensagens jsonb := dados -> 'mensagens';
  v_lead uuid;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_id := (dados ->> 'id')::uuid;
    v_visitante := (dados ->> 'visitante')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_id is null or v_visitante is null or jsonb_typeof(v_mensagens) <> 'array' then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  if jsonb_typeof(dados -> 'contato') = 'object' then
    v_lead := public.academy_assistente_guardar_lead(v_visitante, dados -> 'contato' ->> 'nome', dados -> 'contato' ->> 'whatsapp',
                                                     dados ->> 'pagina', dados ->> 'ip_hash');
  end if;

  insert into public.academy_assistente_conversas as c (id, visitante, ip_hash, pagina, mensagens, perguntas, lead_id)
  values (v_id, v_visitante, left(nullif(dados ->> 'ip_hash', ''), 64), left(nullif(dados ->> 'pagina', ''), 100), v_mensagens,
          (select count(*) from jsonb_array_elements(v_mensagens) m where m ->> 'role' = 'user'), v_lead)
  on conflict (id) do update
    set mensagens = excluded.mensagens, perguntas = excluded.perguntas, atualizado_em = now(),
        lead_id = coalesce(excluded.lead_id, c.lead_id)
    where c.visitante = excluded.visitante;
end;
$$;

-- Lista do painel (Leads): cada lead com quantas conversas e mensagens teve
-- (academy_50). security_invoker: vale o RLS das tabelas (só a equipe lê).
create view public.academy_assistente_leads_painel with (security_invoker = true) as
select l.id, l.visitante, l.nome, l.whatsapp, l.pagina, l.busca, l.criado_em, l.atualizado_em,
  coalesce(c.conversas, 0)::integer as conversas,
  coalesce(c.mensagens, 0)::integer as mensagens
from public.academy_assistente_leads l
left join lateral (
  select count(*) as conversas, sum(x.perguntas) as mensagens
  from public.academy_assistente_conversas x
  where x.lead_id = l.id
) c on true;
comment on view public.academy_assistente_leads_painel is 'Agzap Academy: leads do assistente com o total de conversas e de mensagens (painel).';
revoke all on public.academy_assistente_leads_painel from anon, authenticated;
grant select on public.academy_assistente_leads_painel to authenticated;


-- 27 · Palestras (migrações academy_51 a academy_56) ---------------------------------
-- Palestras com data, hora e local, link curto (/p/<codigo>) e os campos extras
-- que a equipe escolhe captar (nome e WhatsApp são fixos, no primeiro passo).
-- A inscrição nasce "iniciada" no primeiro passo e vira "concluida" ao
-- confirmar, com o código do ingresso (vai no QR Code). Quem começou e não
-- terminou fica "iniciada": é o "desistiu" do painel. Tudo que é público entra
-- só pelo servidor (funções com o segredo); a equipe gerencia as palestras,
-- lê as inscrições, marca presença e apaga.
create table public.academy_palestras (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default public.academy_codigo_aleatorio()
    check (codigo ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  titulo text not null check (length(btrim(titulo)) between 2 and 160),
  descricao text check (descricao is null or length(descricao) <= 2000),
  palestrante text check (palestrante is null or length(btrim(palestrante)) between 2 and 120),
  data_hora timestamptz not null,
  duracao_min integer check (duracao_min is null or duracao_min between 10 and 1440),
  local text check (local is null or length(btrim(local)) between 2 and 160),
  endereco text check (endereco is null or length(btrim(endereco)) between 2 and 300),
  link_mapa text check (link_mapa is null or (length(link_mapa) <= 500 and link_mapa ~* '^https://[^[:space:]]+$')),
  vagas integer check (vagas is null or vagas between 1 and 100000),
  campos jsonb not null default '[]'::jsonb check (jsonb_typeof(campos) = 'array'),
  aparencia jsonb not null default '{}'::jsonb check (jsonb_typeof(aparencia) = 'object'),
  ativo boolean not null default true,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.academy_palestras is 'Agzap Academy: palestras com inscrição pelo link curto /p/<codigo> (ingresso com QR Code).';
comment on column public.academy_palestras.campos is 'Campos extras da inscrição (formato CampoFormulario[]); nome e WhatsApp são fixos e não entram aqui.';
comment on column public.academy_palestras.duracao_min is 'Duração em minutos (vazio = 2 horas). As inscrições fecham quando a palestra termina.';
create index academy_palestras_data_idx on public.academy_palestras (data_hora desc);
alter table public.academy_palestras enable row level security;
revoke all on public.academy_palestras from anon, authenticated;
grant select, insert, update, delete on public.academy_palestras to authenticated;
create policy "academy: equipe gerencia palestras" on public.academy_palestras
  for all to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));

create table public.academy_palestra_inscricoes (
  id uuid primary key default gen_random_uuid(),
  palestra_id uuid not null references public.academy_palestras (id) on delete cascade,
  chave uuid not null unique default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  whatsapp text not null check (whatsapp ~ '^[1-9]{2}9?[0-9]{8}$'),
  respostas jsonb not null default '{}'::jsonb check (jsonb_typeof(respostas) = 'object'),
  status text not null default 'iniciada' check (status in ('iniciada', 'concluida')),
  ingresso text unique check (ingresso is null or ingresso ~ '^[A-Z0-9]{8}$'),
  presente_em timestamptz,
  visitante uuid,
  ip_hash text check (ip_hash is null or length(ip_hash) <= 64),
  origem text check (origem is null or length(origem) <= 60),
  utm jsonb check (utm is null or jsonb_typeof(utm) = 'object'),
  dispositivo text check (dispositivo is null or dispositivo in ('celular', 'computador', 'tablet')),
  busca text generated always as (
    translate(lower(nome), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') || ' ' || whatsapp
  ) stored,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  concluido_em timestamptz,
  unique (palestra_id, whatsapp),
  constraint academy_palestra_inscricoes_ingresso_status check ((status = 'concluida') = (ingresso is not null)),
  constraint academy_palestra_inscricoes_presenca check (presente_em is null or status = 'concluida')
);
comment on table public.academy_palestra_inscricoes is 'Agzap Academy: inscrições das palestras (iniciada = começou e não terminou; concluida = tem ingresso). Entra só pelo servidor (segredo).';
comment on column public.academy_palestra_inscricoes.chave is 'Segredo do navegador para continuar a inscrição (nunca aparece no painel).';
comment on column public.academy_palestra_inscricoes.ingresso is 'Código do ingresso (vai no QR Code).';
comment on column public.academy_palestra_inscricoes.busca is 'Nome sem acento e WhatsApp, para a busca do painel.';
create index academy_palestra_inscricoes_palestra_idx on public.academy_palestra_inscricoes (palestra_id, status, criado_em desc);
create index academy_palestra_inscricoes_criado_idx on public.academy_palestra_inscricoes (criado_em desc);
create index academy_palestra_inscricoes_ip_idx on public.academy_palestra_inscricoes (ip_hash, criado_em desc);
alter table public.academy_palestra_inscricoes enable row level security;
revoke all on public.academy_palestra_inscricoes from anon, authenticated;
grant select, delete on public.academy_palestra_inscricoes to authenticated;
grant update (presente_em) on public.academy_palestra_inscricoes to authenticated;
create policy "academy: equipe lê inscrições das palestras" on public.academy_palestra_inscricoes
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe marca presença nas palestras" on public.academy_palestra_inscricoes
  for update to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));
create policy "academy: equipe apaga inscrições das palestras" on public.academy_palestra_inscricoes
  for delete to authenticated using ((select public.academy_eh_equipe()));

-- Interna: confere as respostas dos campos extras de uma palestra (as mesmas
-- regras de academy_formulario_responder) e devolve só os campos conhecidos.
-- Erros: campo_obrigatorio / campo_invalido (detail = id do campo).
create or replace function public.academy_palestra_respostas(p_campos jsonb, p_respostas jsonb)
returns jsonb language plpgsql immutable set search_path = ''
as $$
declare
  v_limpo jsonb := '{}'::jsonb;
  v_campo jsonb;
  v_id text;
  v_tipo text;
  v_obrig boolean;
  v_valor jsonb;
  v_txt text;
  v_num numeric;
  v_arr jsonb;
  v_item jsonb;
begin
  if p_respostas is null or jsonb_typeof(p_respostas) <> 'object' or length(p_respostas::text) > 30000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  for v_campo in select c from jsonb_array_elements(coalesce(p_campos, '[]'::jsonb)) c loop
    v_id := v_campo ->> 'id';
    v_tipo := v_campo ->> 'tipo';
    if v_id is null or v_tipo is null then continue; end if;
    v_obrig := coalesce((v_campo ->> 'obrigatorio')::boolean, false);
    v_valor := p_respostas -> v_id;

    if v_tipo = 'multipla' then
      v_arr := '[]'::jsonb;
      if jsonb_typeof(v_valor) = 'array' then
        for v_item in select i from jsonb_array_elements(v_valor) i limit 30 loop
          if jsonb_typeof(v_item) = 'string' and coalesce(v_campo -> 'opcoes', '[]'::jsonb) ? (v_item #>> '{}') then
            v_arr := v_arr || jsonb_build_array(v_item #>> '{}');
          end if;
        end loop;
      end if;
      if jsonb_array_length(v_arr) = 0 then
        if v_obrig then raise exception 'campo_obrigatorio' using errcode = '22023', detail = v_id; end if;
        continue;
      end if;
      v_limpo := v_limpo || jsonb_build_object(v_id, v_arr);

    elsif v_tipo = 'sim_nao' then
      if v_valor is null or jsonb_typeof(v_valor) <> 'boolean' then
        if v_obrig then raise exception 'campo_obrigatorio' using errcode = '22023', detail = v_id; end if;
        continue;
      end if;
      v_limpo := v_limpo || jsonb_build_object(v_id, v_valor);

    elsif v_tipo in ('escala', 'numero') then
      v_num := null;
      if v_valor is not null and jsonb_typeof(v_valor) in ('number', 'string') and btrim(v_valor #>> '{}') <> '' then
        begin
          v_num := (v_valor #>> '{}')::numeric;
        exception when others then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end;
      end if;
      if v_num is null then
        if v_obrig then raise exception 'campo_obrigatorio' using errcode = '22023', detail = v_id; end if;
        continue;
      end if;
      if v_tipo = 'escala' and (v_num < coalesce((v_campo ->> 'min')::numeric, 0) or v_num > coalesce((v_campo ->> 'max')::numeric, 10)) then
        raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
      end if;
      v_limpo := v_limpo || jsonb_build_object(v_id, v_num);

    else
      v_txt := btrim(coalesce(case when jsonb_typeof(v_valor) in ('string', 'number') then v_valor #>> '{}' end, ''));
      if v_txt = '' then
        if v_obrig then raise exception 'campo_obrigatorio' using errcode = '22023', detail = v_id; end if;
        continue;
      end if;
      if length(v_txt) > (case when v_tipo = 'texto_longo' then 3000 else 300 end) then
        raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
      end if;

      if v_tipo = 'whatsapp' then
        v_txt := regexp_replace(v_txt, '\D', '', 'g');
        if v_txt ~ '^55[1-9][0-9][0-9]{8,9}$' then v_txt := substr(v_txt, 3); end if;
        if v_txt !~ '^[1-9][0-9][0-9]{8,9}$' then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
      elsif v_tipo = 'email' then
        v_txt := lower(v_txt);
        if v_txt !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
      elsif v_tipo = 'nome' then
        if length(v_txt) < 2 then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
      elsif v_tipo in ('escolha', 'lista') then
        if not (coalesce(v_campo -> 'opcoes', '[]'::jsonb) ? v_txt) then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
      elsif v_tipo = 'data' then
        if v_txt !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
          raise exception 'campo_invalido' using errcode = '22023', detail = v_id;
        end if;
      end if;
      v_limpo := v_limpo || jsonb_build_object(v_id, v_txt);
    end if;
  end loop;

  return v_limpo;
end;
$$;
revoke all on function public.academy_palestra_respostas(jsonb, jsonb) from public, anon, authenticated;

-- Servidor (segredo): a palestra pelo link curto, com a situação para o
-- público (aberta, lotada, encerrada ou fechada). Sem dados internos; os
-- campos só vão quando a inscrição está aberta.
create or replace function public.academy_palestra_publica(dados jsonb)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_p public.academy_palestras;
  v_concluidas integer;
  v_situacao text;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select * into v_p from public.academy_palestras p where p.codigo = lower(btrim(coalesce(dados ->> 'codigo', '')));
  if not found then
    return null;
  end if;
  select count(*) into v_concluidas from public.academy_palestra_inscricoes i
  where i.palestra_id = v_p.id and i.status = 'concluida';
  v_situacao := case
    when not v_p.ativo then 'fechada'
    when now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then 'encerrada'
    when v_p.vagas is not null and v_concluidas >= v_p.vagas then 'lotada'
    else 'aberta'
  end;
  return jsonb_build_object(
    'id', v_p.id, 'codigo', v_p.codigo, 'titulo', v_p.titulo, 'descricao', v_p.descricao,
    'palestrante', v_p.palestrante, 'data_hora', v_p.data_hora, 'duracao_min', v_p.duracao_min,
    'local', v_p.local, 'endereco', v_p.endereco, 'link_mapa', v_p.link_mapa,
    'campos', case when v_situacao = 'aberta' then v_p.campos else '[]'::jsonb end,
    'aparencia', v_p.aparencia,
    'vagas_restantes', case when v_p.vagas is null then null else greatest(v_p.vagas - v_concluidas, 0) end,
    'situacao', v_situacao);
end;
$$;
revoke all on function public.academy_palestra_publica(jsonb) from public;
grant execute on function public.academy_palestra_publica(jsonb) to anon, authenticated;

-- Servidor (segredo): primeiro passo (nome e WhatsApp). Já grava a inscrição
-- como "iniciada" e devolve a chave para continuar. Mesma palestra + mesmo
-- WhatsApp = mesma inscrição. Inscrição já concluída só devolve o ingresso
-- para o mesmo navegador (visitante) ou para quem tem a chave.
-- Contra robôs: no máximo 20 inscrições novas por hora do mesmo IP.
create or replace function public.academy_palestra_iniciar(dados jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_palestra uuid;
  v_visitante uuid;
  v_chave uuid;
  v_nome text := left(regexp_replace(btrim(coalesce(dados ->> 'nome', '')), '\s+', ' ', 'g'), 120);
  v_whats text := regexp_replace(coalesce(dados ->> 'whatsapp', ''), '\D', '', 'g');
  v_ip text := left(nullif(dados ->> 'ip_hash', ''), 64);
  v_p public.academy_palestras;
  v_i public.academy_palestra_inscricoes;
  v_dono boolean;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_palestra := (dados ->> 'palestra')::uuid;
    v_visitante := nullif(dados ->> 'visitante', '')::uuid;
    v_chave := nullif(dados ->> 'chave', '')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_whats ~ '^55[1-9]{2}9?[0-9]{8}$' then v_whats := substr(v_whats, 3); end if;
  if v_palestra is null or length(v_nome) < 2 or v_nome !~ '[[:alpha:]]' or v_whats !~ '^[1-9]{2}9?[0-9]{8}$' then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  select * into v_p from public.academy_palestras p where p.id = v_palestra;
  if not found or not v_p.ativo
     or now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then
    raise exception 'palestra_indisponivel' using errcode = 'P0002';
  end if;

  -- Este WhatsApp já começou (ou terminou) a inscrição nesta palestra.
  select * into v_i from public.academy_palestra_inscricoes i
  where i.palestra_id = v_palestra and i.whatsapp = v_whats;
  if found then
    v_dono := (v_visitante is not null and v_i.visitante = v_visitante) or (v_chave is not null and v_i.chave = v_chave);
    if v_i.status = 'concluida' then
      if v_dono then
        return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status, 'ingresso', v_i.ingresso);
      end if;
      return jsonb_build_object('status', 'concluida', 'outro_aparelho', true);
    end if;
    -- Outro aparelho: a chave antiga deixa de valer (a inscrição segue com quem está preenchendo agora).
    update public.academy_palestra_inscricoes i
       set nome = v_nome,
           visitante = coalesce(v_visitante, i.visitante),
           chave = case when v_dono then i.chave else gen_random_uuid() end,
           atualizado_em = now()
     where i.id = v_i.id
    returning * into v_i;
    return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
  end if;

  -- Voltou e trocou o WhatsApp: a mesma inscrição segue (sem criar outra).
  if v_chave is not null then
    update public.academy_palestra_inscricoes i
       set nome = v_nome, whatsapp = v_whats, visitante = coalesce(v_visitante, i.visitante), atualizado_em = now()
     where i.chave = v_chave and i.palestra_id = v_palestra and i.status = 'iniciada'
    returning * into v_i;
    if found then
      return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
    end if;
  end if;

  if v_ip is not null and (select count(*) from public.academy_palestra_inscricoes i
                           where i.ip_hash = v_ip and i.criado_em > now() - interval '1 hour') >= 20 then
    raise exception 'muitas_tentativas' using errcode = 'P0001';
  end if;
  if v_p.vagas is not null and (select count(*) from public.academy_palestra_inscricoes i
                                where i.palestra_id = v_palestra and i.status = 'concluida') >= v_p.vagas then
    raise exception 'palestra_lotada' using errcode = 'P0001';
  end if;

  insert into public.academy_palestra_inscricoes (palestra_id, nome, whatsapp, visitante, ip_hash, origem, utm, dispositivo)
  values (v_palestra, v_nome, v_whats, v_visitante, v_ip,
          left(lower(nullif(btrim(coalesce(dados ->> 'origem', '')), '')), 60),
          case when jsonb_typeof(dados -> 'utm') = 'object' and length((dados -> 'utm')::text) < 1000 then dados -> 'utm' end,
          case when dados ->> 'dispositivo' in ('celular', 'computador', 'tablet') then dados ->> 'dispositivo' end)
  on conflict (palestra_id, whatsapp) do nothing
  returning * into v_i;
  if not found then
    -- Dois envios ao mesmo tempo com o mesmo WhatsApp: a tela tenta de novo.
    raise exception 'tente_de_novo' using errcode = 'P0001';
  end if;
  return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
end;
$$;
revoke all on function public.academy_palestra_iniciar(jsonb) from public;
grant execute on function public.academy_palestra_iniciar(jsonb) to anon, authenticated;

-- Servidor (segredo): conclui a inscrição (id + chave do primeiro passo) com as
-- respostas dos campos extras, já conferidas. Gera o código do ingresso (8
-- letras e números sem os parecidos: I, L, O, 0 e 1). Repetir não duplica.
-- Erros: inscricao_nao_encontrada, palestra_indisponivel, palestra_lotada,
-- campo_obrigatorio / campo_invalido (detail = id do campo).
create or replace function public.academy_palestra_concluir(dados jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_chave uuid;
  v_i public.academy_palestra_inscricoes;
  v_p public.academy_palestras;
  v_limpo jsonb;
  v_ingresso text;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_id := (dados ->> 'id')::uuid;
    v_chave := (dados ->> 'chave')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_id is null or v_chave is null then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  select * into v_i from public.academy_palestra_inscricoes i where i.id = v_id and i.chave = v_chave for update;
  if not found then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  if v_i.status = 'concluida' then
    return jsonb_build_object('ingresso', v_i.ingresso, 'ja_concluida', true);
  end if;

  -- Trava a palestra: duas pessoas não pegam a última vaga ao mesmo tempo.
  select * into v_p from public.academy_palestras p where p.id = v_i.palestra_id for update;
  if not v_p.ativo or now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then
    raise exception 'palestra_indisponivel' using errcode = 'P0002';
  end if;
  if v_p.vagas is not null and (select count(*) from public.academy_palestra_inscricoes i
                                where i.palestra_id = v_p.id and i.status = 'concluida') >= v_p.vagas then
    raise exception 'palestra_lotada' using errcode = 'P0001';
  end if;

  v_limpo := public.academy_palestra_respostas(v_p.campos, coalesce(dados -> 'respostas', '{}'::jsonb));

  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      into v_ingresso from generate_series(1, 8);
    exit when not exists (select 1 from public.academy_palestra_inscricoes i where i.ingresso = v_ingresso);
  end loop;

  update public.academy_palestra_inscricoes i
     set status = 'concluida', respostas = v_limpo, ingresso = v_ingresso, concluido_em = now(), atualizado_em = now()
   where i.id = v_i.id;
  return jsonb_build_object('ingresso', v_ingresso, 'ja_concluida', false);
end;
$$;
revoke all on function public.academy_palestra_concluir(jsonb) from public;
grant execute on function public.academy_palestra_concluir(jsonb) to anon, authenticated;

-- Servidor (segredo): o ingresso pelo código (o QR Code abre esta tela).
-- Com dados.codigo, o ingresso precisa ser daquela palestra.
create or replace function public.academy_palestra_ingresso(dados jsonb)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_resultado jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select jsonb_build_object(
           'ingresso', i.ingresso, 'nome', i.nome, 'presente_em', i.presente_em, 'concluido_em', i.concluido_em,
           'palestra', jsonb_build_object(
             'codigo', p.codigo, 'titulo', p.titulo, 'palestrante', p.palestrante, 'data_hora', p.data_hora,
             'duracao_min', p.duracao_min, 'local', p.local, 'endereco', p.endereco, 'link_mapa', p.link_mapa,
             'aparencia', p.aparencia))
    into v_resultado
  from public.academy_palestra_inscricoes i
  join public.academy_palestras p on p.id = i.palestra_id
  where i.ingresso = upper(btrim(coalesce(dados ->> 'ingresso', '')))
    and i.status = 'concluida'
    and (coalesce(dados ->> 'codigo', '') = '' or p.codigo = lower(btrim(dados ->> 'codigo')));
  return v_resultado;
end;
$$;
revoke all on function public.academy_palestra_ingresso(jsonb) from public;
grant execute on function public.academy_palestra_ingresso(jsonb) to anon, authenticated;

-- Lista do painel (Palestras): cada palestra com as contagens das inscrições.
-- desistiram = começou (nome e WhatsApp) e parou há mais de 30 minutos;
-- preenchendo = começou há menos tempo. security_invoker: vale o RLS das
-- tabelas (só a equipe lê).
create view public.academy_palestras_painel with (security_invoker = true) as
select p.id, p.codigo, p.titulo, p.descricao, p.palestrante, p.data_hora, p.duracao_min, p.local, p.endereco,
  p.link_mapa, p.vagas, p.campos, p.aparencia, p.ativo, p.criado_em, p.atualizado_em,
  coalesce(c.concluidas, 0)::integer as concluidas,
  coalesce(c.iniciadas, 0)::integer as iniciadas,
  coalesce(c.desistiram, 0)::integer as desistiram,
  coalesce(c.presentes, 0)::integer as presentes
from public.academy_palestras p
left join lateral (
  select count(*) filter (where i.status = 'concluida') as concluidas,
         count(*) filter (where i.status = 'iniciada') as iniciadas,
         count(*) filter (where i.status = 'iniciada' and i.atualizado_em < now() - interval '30 minutes') as desistiram,
         count(*) filter (where i.presente_em is not null) as presentes
  from public.academy_palestra_inscricoes i
  where i.palestra_id = p.id
) c on true;
comment on view public.academy_palestras_painel is 'Agzap Academy: palestras com o total de inscrições concluídas, iniciadas, desistências e presenças (painel).';
revoke all on public.academy_palestras_painel from anon, authenticated;
grant select on public.academy_palestras_painel to authenticated;

-- Palestra pública com a próxima palestra (academy_57): quando as inscrições
-- não estão abertas (encerradas pela equipe, lotada ou já aconteceu), devolve
-- também a próxima palestra com inscrições abertas, para a página oferecer a
-- inscrição nela. Mesma assinatura (create or replace mantém as permissões).
create or replace function public.academy_palestra_publica(dados jsonb)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  v_p public.academy_palestras;
  v_concluidas integer;
  v_situacao text;
  v_proxima jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select * into v_p from public.academy_palestras p where p.codigo = lower(btrim(coalesce(dados ->> 'codigo', '')));
  if not found then
    return null;
  end if;
  select count(*) into v_concluidas from public.academy_palestra_inscricoes i
  where i.palestra_id = v_p.id and i.status = 'concluida';
  v_situacao := case
    when not v_p.ativo then 'fechada'
    when now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then 'encerrada'
    when v_p.vagas is not null and v_concluidas >= v_p.vagas then 'lotada'
    else 'aberta'
  end;
  if v_situacao <> 'aberta' then
    select jsonb_build_object(
      'codigo', o.codigo, 'titulo', o.titulo, 'palestrante', o.palestrante,
      'data_hora', o.data_hora, 'duracao_min', o.duracao_min, 'local', o.local)
    into v_proxima
    from public.academy_palestras o
    where o.id <> v_p.id
      and o.ativo
      and now() < o.data_hora + make_interval(mins => coalesce(o.duracao_min, 120))
      and (o.vagas is null or o.vagas > (
        select count(*) from public.academy_palestra_inscricoes i2
        where i2.palestra_id = o.id and i2.status = 'concluida'))
    order by o.data_hora
    limit 1;
  end if;
  return jsonb_build_object(
    'id', v_p.id, 'codigo', v_p.codigo, 'titulo', v_p.titulo, 'descricao', v_p.descricao,
    'palestrante', v_p.palestrante, 'data_hora', v_p.data_hora, 'duracao_min', v_p.duracao_min,
    'local', v_p.local, 'endereco', v_p.endereco, 'link_mapa', v_p.link_mapa,
    'campos', case when v_situacao = 'aberta' then v_p.campos else '[]'::jsonb end,
    'aparencia', v_p.aparencia,
    'vagas_restantes', case when v_p.vagas is null then null else greatest(v_p.vagas - v_concluidas, 0) end,
    'situacao', v_situacao,
    'proxima', v_proxima);
end;
$function$;

-- ---------------------------------------------------------------------------
-- academy_58 a 61: link do grupo da palestra (WhatsApp, Telegram...).
-- Aparece só para quem concluiu (ingresso e resposta do concluir), nunca na
-- página pública (academy_palestra_publica não o devolve).
alter table public.academy_palestras add column if not exists link_grupo text;
alter table public.academy_palestras add constraint academy_palestras_link_grupo_check
  check (link_grupo is null or (length(link_grupo) <= 500 and link_grupo ~* '^https://[^[:space:]]+$'));
comment on column public.academy_palestras.link_grupo is 'Link do grupo da palestra (https). Só vai para quem concluiu (ingresso).';

create or replace view public.academy_palestras_painel with (security_invoker = true) as
select p.id, p.codigo, p.titulo, p.descricao, p.palestrante, p.data_hora, p.duracao_min,
       p.local, p.endereco, p.link_mapa, p.vagas, p.campos, p.aparencia, p.ativo,
       p.criado_em, p.atualizado_em,
       coalesce(c.concluidas, 0)::integer as concluidas,
       coalesce(c.iniciadas, 0)::integer as iniciadas,
       coalesce(c.desistiram, 0)::integer as desistiram,
       coalesce(c.presentes, 0)::integer as presentes,
       p.link_grupo
from public.academy_palestras p
left join lateral (
  select count(*) filter (where i.status = 'concluida') as concluidas,
         count(*) filter (where i.status = 'iniciada') as iniciadas,
         count(*) filter (where i.status = 'iniciada' and i.atualizado_em < now() - interval '30 minutes') as desistiram,
         count(*) filter (where i.presente_em is not null) as presentes
  from public.academy_palestra_inscricoes i
  where i.palestra_id = p.id
) c on true;

create or replace function public.academy_palestra_ingresso(dados jsonb)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_resultado jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select jsonb_build_object(
           'ingresso', i.ingresso, 'nome', i.nome, 'presente_em', i.presente_em, 'concluido_em', i.concluido_em,
           'palestra', jsonb_build_object(
             'codigo', p.codigo, 'titulo', p.titulo, 'palestrante', p.palestrante, 'data_hora', p.data_hora,
             'duracao_min', p.duracao_min, 'local', p.local, 'endereco', p.endereco, 'link_mapa', p.link_mapa,
             'link_grupo', p.link_grupo, 'aparencia', p.aparencia))
    into v_resultado
  from public.academy_palestra_inscricoes i
  join public.academy_palestras p on p.id = i.palestra_id
  where i.ingresso = upper(btrim(coalesce(dados ->> 'ingresso', '')))
    and i.status = 'concluida'
    and (coalesce(dados ->> 'codigo', '') = '' or p.codigo = lower(btrim(dados ->> 'codigo')));
  return v_resultado;
end;
$function$;

create or replace function public.academy_palestra_concluir(dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_id uuid;
  v_chave uuid;
  v_i public.academy_palestra_inscricoes;
  v_p public.academy_palestras;
  v_limpo jsonb;
  v_ingresso text;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_id := (dados ->> 'id')::uuid;
    v_chave := (dados ->> 'chave')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_id is null or v_chave is null then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  select * into v_i from public.academy_palestra_inscricoes i where i.id = v_id and i.chave = v_chave for update;
  if not found then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  if v_i.status = 'concluida' then
    return jsonb_build_object('ingresso', v_i.ingresso, 'ja_concluida', true,
      'link_grupo', (select p.link_grupo from public.academy_palestras p where p.id = v_i.palestra_id));
  end if;

  -- Trava a palestra: duas pessoas não pegam a última vaga ao mesmo tempo.
  select * into v_p from public.academy_palestras p where p.id = v_i.palestra_id for update;
  if not v_p.ativo or now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then
    raise exception 'palestra_indisponivel' using errcode = 'P0002';
  end if;
  if v_p.vagas is not null and (select count(*) from public.academy_palestra_inscricoes i
                                where i.palestra_id = v_p.id and i.status = 'concluida') >= v_p.vagas then
    raise exception 'palestra_lotada' using errcode = 'P0001';
  end if;

  v_limpo := public.academy_palestra_respostas(v_p.campos, coalesce(dados -> 'respostas', '{}'::jsonb));

  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      into v_ingresso from generate_series(1, 8);
    exit when not exists (select 1 from public.academy_palestra_inscricoes i where i.ingresso = v_ingresso);
  end loop;

  update public.academy_palestra_inscricoes i
     set status = 'concluida', respostas = v_limpo, ingresso = v_ingresso, concluido_em = now(), atualizado_em = now()
   where i.id = v_i.id;
  return jsonb_build_object('ingresso', v_ingresso, 'ja_concluida', false, 'link_grupo', v_p.link_grupo);
end;
$function$;


-- 28 · Grade do curso em PDF (migrações academy_62 a academy_64) ------------------
-- A equipe sobe o PDF no cadastro do curso (painel); o site mostra o botão
-- "Baixar a grade do curso (PDF)" na matrícula.

-- academy_62_grades_bucket: bucket público só de PDF, até 10 MB. A leitura
-- pública vem do bucket ser público (link direto do arquivo); listar, enviar,
-- trocar e apagar só a equipe.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('academy-grades', 'academy-grades', true, 10485760, array['application/pdf'])
on conflict (id) do nothing;

-- SELECT só da equipe: o remove() do Storage lê o arquivo antes de apagar.
create policy "academy: equipe vê grades" on storage.objects
  for select to authenticated
  using (bucket_id = 'academy-grades' and (select public.academy_eh_equipe()));
create policy "academy: equipe envia grades" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'academy-grades' and (select public.academy_eh_equipe()));
create policy "academy: equipe troca grades" on storage.objects
  for update to authenticated
  using (bucket_id = 'academy-grades' and (select public.academy_eh_equipe()))
  with check (bucket_id = 'academy-grades' and (select public.academy_eh_equipe()));
create policy "academy: equipe apaga grades" on storage.objects
  for delete to authenticated
  using (bucket_id = 'academy-grades' and (select public.academy_eh_equipe()));

-- academy_63_curso_grade_url: link público do PDF. Vazio = sem grade.
alter table public.academy_cursos add column if not exists grade_url text;
alter table public.academy_cursos add constraint academy_cursos_grade_url_check
  check (grade_url is null or (char_length(grade_url) <= 500 and grade_url ~* '^https://[^[:space:]]+$'));
comment on column public.academy_cursos.grade_url is 'Link público (https) do PDF da grade do curso. O site mostra o botão de baixar na matrícula.';

-- academy_64_cursos_grades: público, o link da grade de cada curso que aparece
-- no site. Função ao lado da academy_cursos_site (que devolve um tipo fixo),
-- como a academy_cursos_cartao e a academy_cursos_vagas.
create or replace function public.academy_cursos_grades()
returns table (id uuid, grade_url text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.grade_url
    from public.academy_cursos c
   where c.grade_url is not null
     and (c.mostrar_na_pre_matricula or (c.matricula_aberta and c.valor is not null));
$$;
revoke all on function public.academy_cursos_grades() from public;
grant execute on function public.academy_cursos_grades() to anon, authenticated;


-- 29 · Prospecção (migrações academy_70 a academy_76) ----------------------------
-- Lista de trabalho da equipe para ligar ou chamar no WhatsApp: contatos que
-- vêm de planilhas (Excel ou CSV), resultado de cada ligação, quem ligou,
-- interesse, curso, data de retorno (follow-up), observação e a mensagem.
-- O mesmo WhatsApp nunca entra duas vezes (unique no número normalizado).
-- Só a equipe lê e escreve (RLS com academy_eh_equipe); nada para anon.

-- academy_70_prospeccao_whatsapp: WhatsApp no formato único da Prospecção: só
-- números, com DDD, sem o 55 do Brasil e sem zeros na frente. Celular antigo
-- com 8 números (começa com 6 a 9) ganha o 9 na frente. Devolve null quando não
-- é um número válido. A mesma regra está em shared/utils/prospeccao.ts.
create or replace function public.academy_prospeccao_whatsapp(valor text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  d text := regexp_replace(coalesce(valor, ''), '[^0-9]', '', 'g');
begin
  d := regexp_replace(d, '^0+', '');
  if length(d) in (12, 13) and left(d, 2) = '55' then
    d := substr(d, 3);
  end if;
  if length(d) = 10 and substr(d, 3, 1) in ('6', '7', '8', '9') then
    d := left(d, 2) || '9' || substr(d, 3);
  end if;
  return case when d ~ '^[1-9]{2}(9[0-9]{8}|[2-5][0-9]{7})$' then d end;
end;
$$;
comment on function public.academy_prospeccao_whatsapp(text) is 'Agzap Academy: WhatsApp da Prospecção normalizado (só números, DDD, sem 55; null se inválido).';
revoke all on function public.academy_prospeccao_whatsapp(text) from public, anon;
grant execute on function public.academy_prospeccao_whatsapp(text) to authenticated;

-- academy_71_prospeccao_atendentes: quem liga para os leads (nem todo mundo tem
-- login no painel). A equipe cadastra e desativa na própria página; não se
-- apaga (o histórico guarda quem fez cada contato). user_id liga a pessoa ao
-- login dela no painel: vira a escolhida por padrão quando ela entra.
create table public.academy_prospeccao_atendentes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 60),
  ativo boolean not null default true,
  user_id uuid unique references public.academy_equipe (user_id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.academy_prospeccao_atendentes is 'Agzap Academy: quem faz os contatos da Prospecção (ativo/inativo; user_id = login do painel, para vir escolhido por padrão).';
create unique index academy_prospeccao_atendentes_nome_idx on public.academy_prospeccao_atendentes (lower(btrim(nome)));
alter table public.academy_prospeccao_atendentes enable row level security;
revoke all on public.academy_prospeccao_atendentes from anon, authenticated;
grant select on public.academy_prospeccao_atendentes to authenticated;
grant insert (nome, ativo, user_id) on public.academy_prospeccao_atendentes to authenticated;
grant update (nome, ativo, user_id, atualizado_em) on public.academy_prospeccao_atendentes to authenticated;
create policy "academy: equipe lê atendentes" on public.academy_prospeccao_atendentes
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe cadastra atendentes" on public.academy_prospeccao_atendentes
  for insert to authenticated with check ((select public.academy_eh_equipe()));
create policy "academy: equipe edita atendentes" on public.academy_prospeccao_atendentes
  for update to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));

-- Quem o dono citou. Gabriel já tem login no painel.
insert into public.academy_prospeccao_atendentes (nome, user_id)
values
  ('Gabriel', (select e.user_id from public.academy_equipe e where e.nome = 'Gabriel' limit 1)),
  ('Andres', null),
  ('Edjani', null)
on conflict do nothing;

-- academy_72_prospeccao_importacoes: cada planilha que a equipe sobe: arquivo,
-- linhas e o resultado (novos, já existiam, inválidos e repetidos dentro da
-- própria planilha). Criada e somada pela academy_prospeccao_importar (lotes).
create table public.academy_prospeccao_importacoes (
  id uuid primary key default gen_random_uuid(),
  arquivo text check (arquivo is null or length(arquivo) <= 200),
  linhas integer not null default 0 check (linhas between 0 and 100000),
  novos integer not null default 0 check (novos >= 0),
  ja_existiam integer not null default 0 check (ja_existiam >= 0),
  invalidos integer not null default 0 check (invalidos >= 0),
  repetidos integer not null default 0 check (repetidos >= 0),
  curso_id uuid references public.academy_cursos (id) on delete set null,
  autor text check (autor is null or length(autor) <= 200),
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
comment on table public.academy_prospeccao_importacoes is 'Agzap Academy: planilhas importadas na Prospecção (novos, já existiam, inválidos, repetidos na planilha).';
comment on column public.academy_prospeccao_importacoes.autor is 'Quem importou (nome na equipe ou e-mail do login).';
create index academy_prospeccao_importacoes_criado_idx on public.academy_prospeccao_importacoes (criado_em desc);
create index academy_prospeccao_importacoes_curso_idx on public.academy_prospeccao_importacoes (curso_id);
alter table public.academy_prospeccao_importacoes enable row level security;
revoke all on public.academy_prospeccao_importacoes from anon, authenticated;
grant select on public.academy_prospeccao_importacoes to authenticated;
grant insert (arquivo, linhas, repetidos, curso_id, autor) on public.academy_prospeccao_importacoes to authenticated;
grant update (novos, ja_existiam, invalidos, repetidos) on public.academy_prospeccao_importacoes to authenticated;
create policy "academy: equipe lê importações" on public.academy_prospeccao_importacoes
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe importa planilhas" on public.academy_prospeccao_importacoes
  for insert to authenticated with check ((select public.academy_eh_equipe()));
create policy "academy: equipe soma a importação" on public.academy_prospeccao_importacoes
  for update to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));

-- academy_73_prospeccao_contatos: os contatos. O WhatsApp é único e sempre no
-- formato de academy_prospeccao_whatsapp: o mesmo número nunca entra duas
-- vezes, venha de onde vier. Situação no padrão dos leads do painel
-- (STATUS_LEAD): novo, em_contato, convertido, descartado; sai do último
-- resultado da ligação. O último resultado, interesse, curso, retorno, quem
-- ligou, tentativas e a última observação vêm de cada registro do histórico
-- (gatilho em academy_74). retorno_em = quando ligar de novo ou quando a
-- pessoa quer entrar na turma; retorno_mes = só mês e ano (guarda o dia 1º).
create table public.academy_prospeccao_contatos (
  id uuid primary key default gen_random_uuid(),
  whatsapp text not null unique
    check (coalesce(public.academy_prospeccao_whatsapp(whatsapp) = whatsapp, false)),
  nome text check (nome is null or length(btrim(nome)) between 1 and 120),
  email text check (email is null or length(email) <= 200),
  cidade text check (cidade is null or length(cidade) <= 120),
  observacao_origem text check (observacao_origem is null or length(observacao_origem) <= 1000),
  curso_id uuid references public.academy_cursos (id) on delete set null,
  ultimo_resultado text check (ultimo_resultado is null or ultimo_resultado in ('contatado', 'nao_atendeu', 'retornar', 'sem_interesse', 'perdido', 'fechou')),
  status text not null generated always as (
    case
      when ultimo_resultado is null then 'novo'
      when ultimo_resultado = 'fechou' then 'convertido'
      when ultimo_resultado in ('sem_interesse', 'perdido') then 'descartado'
      else 'em_contato'
    end
  ) stored,
  interesse text check (interesse is null or interesse in ('alto', 'medio', 'baixo')),
  retorno_em date,
  retorno_mes boolean not null default false,
  observacao text check (observacao is null or length(observacao) <= 4000),
  ultima_observacao text check (ultima_observacao is null or length(ultima_observacao) <= 4000),
  mensagem text check (mensagem is null or length(mensagem) <= 4000),
  tentativas integer not null default 0 check (tentativas >= 0),
  ultimo_contato_em timestamptz,
  atendente_id uuid references public.academy_prospeccao_atendentes (id) on delete set null,
  importacao_id uuid references public.academy_prospeccao_importacoes (id) on delete set null,
  busca text generated always as (
    translate(lower(coalesce(nome, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') || ' ' || whatsapp
  ) stored,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint academy_prospeccao_contatos_retorno_mes check (not retorno_mes or extract(day from retorno_em) = 1)
);
comment on table public.academy_prospeccao_contatos is 'Agzap Academy: contatos da Prospecção (WhatsApp único, normalizado). Situação no padrão dos leads: novo, em_contato, convertido, descartado.';
comment on column public.academy_prospeccao_contatos.observacao_origem is 'Observação que veio na planilha importada.';
comment on column public.academy_prospeccao_contatos.observacao is 'Anotações livres da equipe sobre o contato.';
comment on column public.academy_prospeccao_contatos.ultima_observacao is 'Observação do último registro do histórico que tinha observação.';
comment on column public.academy_prospeccao_contatos.mensagem is 'Mensagem de WhatsApp que a equipe escreveu para o contato.';
comment on column public.academy_prospeccao_contatos.retorno_em is 'Quando ligar de novo ou quando a pessoa quer entrar na turma (follow-up).';
comment on column public.academy_prospeccao_contatos.retorno_mes is 'Só mês e ano (retorno_em é o dia 1º do mês).';
comment on column public.academy_prospeccao_contatos.atendente_id is 'Quem fez o último contato.';
create index academy_prospeccao_contatos_status_idx on public.academy_prospeccao_contatos (status, atualizado_em desc);
create index academy_prospeccao_contatos_criado_idx on public.academy_prospeccao_contatos (criado_em desc);
create index academy_prospeccao_contatos_retorno_idx on public.academy_prospeccao_contatos (retorno_em) where retorno_em is not null;
create index academy_prospeccao_contatos_curso_idx on public.academy_prospeccao_contatos (curso_id);
create index academy_prospeccao_contatos_atendente_idx on public.academy_prospeccao_contatos (atendente_id);
create index academy_prospeccao_contatos_importacao_idx on public.academy_prospeccao_contatos (importacao_id);

create or replace function public.academy_prospeccao_contato_antes_de_atualizar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;
revoke all on function public.academy_prospeccao_contato_antes_de_atualizar() from public, anon, authenticated;
create trigger academy_prospeccao_contato_antes_de_atualizar
  before update on public.academy_prospeccao_contatos
  for each row execute function public.academy_prospeccao_contato_antes_de_atualizar();

alter table public.academy_prospeccao_contatos enable row level security;
revoke all on public.academy_prospeccao_contatos from anon, authenticated;
grant select, delete on public.academy_prospeccao_contatos to authenticated;
grant insert (whatsapp, nome, email, cidade, observacao_origem, curso_id, observacao, importacao_id) on public.academy_prospeccao_contatos to authenticated;
grant update (nome, email, cidade, curso_id, observacao, mensagem, ultimo_resultado, interesse, retorno_em, retorno_mes,
  ultima_observacao, tentativas, ultimo_contato_em, atendente_id) on public.academy_prospeccao_contatos to authenticated;
create policy "academy: equipe lê contatos da prospecção" on public.academy_prospeccao_contatos
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe cadastra contatos da prospecção" on public.academy_prospeccao_contatos
  for insert to authenticated with check ((select public.academy_eh_equipe()));
create policy "academy: equipe atualiza contatos da prospecção" on public.academy_prospeccao_contatos
  for update to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));
create policy "academy: equipe apaga contatos da prospecção" on public.academy_prospeccao_contatos
  for delete to authenticated using ((select public.academy_eh_equipe()));

-- academy_74_prospeccao_historico: cada ligação ou mensagem com o resultado,
-- quem fez, interesse, curso, data de retorno e observação. Cada registro leva
-- a foto completa do contato naquela hora (o painel já manda o interesse, o
-- curso e o retorno atuais; vazio limpa). O gatilho copia para o contato e soma
-- a tentativa. "Desfazer" no painel apaga o registro e devolve o contato como
-- estava.
create table public.academy_prospeccao_historico (
  id uuid primary key default gen_random_uuid(),
  contato_id uuid not null references public.academy_prospeccao_contatos (id) on delete cascade,
  resultado text not null check (resultado in ('contatado', 'nao_atendeu', 'retornar', 'sem_interesse', 'perdido', 'fechou')),
  interesse text check (interesse is null or interesse in ('alto', 'medio', 'baixo')),
  curso_id uuid references public.academy_cursos (id) on delete set null,
  retorno_em date,
  retorno_mes boolean not null default false,
  atendente_id uuid references public.academy_prospeccao_atendentes (id) on delete set null,
  observacao text check (observacao is null or length(observacao) <= 4000),
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  constraint academy_prospeccao_historico_retorno_mes check (not retorno_mes or extract(day from retorno_em) = 1)
);
comment on table public.academy_prospeccao_historico is 'Agzap Academy: cada contato feito na Prospecção (resultado, quem, interesse, curso, retorno, observação).';
create index academy_prospeccao_historico_contato_idx on public.academy_prospeccao_historico (contato_id, criado_em desc);
create index academy_prospeccao_historico_atendente_idx on public.academy_prospeccao_historico (atendente_id, criado_em desc);
create index academy_prospeccao_historico_criado_idx on public.academy_prospeccao_historico (criado_em desc);
create index academy_prospeccao_historico_curso_idx on public.academy_prospeccao_historico (curso_id);

create or replace function public.academy_prospeccao_historico_depois_de_inserir()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.academy_prospeccao_contatos c
  set ultimo_resultado = new.resultado,
      interesse = new.interesse,
      curso_id = new.curso_id,
      retorno_em = new.retorno_em,
      retorno_mes = new.retorno_mes and new.retorno_em is not null,
      atendente_id = new.atendente_id,
      ultima_observacao = coalesce(nullif(btrim(new.observacao), ''), c.ultima_observacao),
      tentativas = c.tentativas + 1,
      ultimo_contato_em = new.criado_em
  where c.id = new.contato_id;
  return null;
end;
$$;
revoke all on function public.academy_prospeccao_historico_depois_de_inserir() from public, anon, authenticated;
create trigger academy_prospeccao_historico_depois_de_inserir
  after insert on public.academy_prospeccao_historico
  for each row execute function public.academy_prospeccao_historico_depois_de_inserir();

alter table public.academy_prospeccao_historico enable row level security;
revoke all on public.academy_prospeccao_historico from anon, authenticated;
grant select, delete on public.academy_prospeccao_historico to authenticated;
grant insert (contato_id, resultado, interesse, curso_id, retorno_em, retorno_mes, atendente_id, observacao) on public.academy_prospeccao_historico to authenticated;
create policy "academy: equipe lê histórico da prospecção" on public.academy_prospeccao_historico
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe registra contato da prospecção" on public.academy_prospeccao_historico
  for insert to authenticated with check ((select public.academy_eh_equipe()));
create policy "academy: equipe desfaz registro da prospecção" on public.academy_prospeccao_historico
  for delete to authenticated using ((select public.academy_eh_equipe()));

-- academy_75_prospeccao_importar: a equipe importa um lote de contatos da
-- planilha (até 1.000 por chamada).
-- dados = { importacao?: uuid (lotes seguintes), arquivo?, linhas?, repetidos?
--   (repetidos na planilha, contados no navegador), curso_id? (curso da lista),
--   contatos: [{ whatsapp, nome?, email?, cidade?, observacao?, curso_id? }] }
-- O número é normalizado aqui (academy_prospeccao_whatsapp): inválido não
-- entra; número que já existe não entra de novo (unique + on conflict do
-- nothing). Devolve as contagens do lote e soma na importação.
-- security invoker: vale o RLS (só a equipe insere).
create or replace function public.academy_prospeccao_importar(dados jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_lista jsonb := dados -> 'contatos';
  v_importacao uuid;
  v_curso uuid;
  v_invalidos integer;
  v_validos integer;
  v_distintos integer;
  v_novos integer;
  v_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if not coalesce(public.academy_eh_equipe(), false) then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if jsonb_typeof(v_lista) is distinct from 'array' or jsonb_array_length(v_lista) > 1000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  if coalesce(dados ->> 'curso_id', '') ~ v_uuid then
    select c.id into v_curso from public.academy_cursos c where c.id = (dados ->> 'curso_id')::uuid;
  end if;

  if coalesce(dados ->> 'importacao', '') ~ v_uuid then
    select i.id into v_importacao from public.academy_prospeccao_importacoes i where i.id = (dados ->> 'importacao')::uuid;
    if v_importacao is null then
      raise exception 'importacao_nao_encontrada' using errcode = 'P0002';
    end if;
  else
    insert into public.academy_prospeccao_importacoes (arquivo, linhas, repetidos, curso_id, autor)
    values (
      nullif(left(btrim(coalesce(dados ->> 'arquivo', '')), 200), ''),
      case when coalesce(dados ->> 'linhas', '') ~ '^[0-9]{1,5}$' then (dados ->> 'linhas')::integer else 0 end,
      case when coalesce(dados ->> 'repetidos', '') ~ '^[0-9]{1,5}$' then (dados ->> 'repetidos')::integer else 0 end,
      v_curso,
      left(coalesce(
        (select e.nome from public.academy_equipe e where e.user_id = (select auth.uid())),
        (select auth.jwt()) ->> 'email'
      ), 200)
    )
    returning id into v_importacao;
  end if;

  with entrada as (
    select
      public.academy_prospeccao_whatsapp(x ->> 'whatsapp') as whatsapp,
      nullif(left(btrim(regexp_replace(coalesce(x ->> 'nome', ''), '\s+', ' ', 'g')), 120), '') as nome,
      case when lower(btrim(coalesce(x ->> 'email', ''))) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
        then left(lower(btrim(x ->> 'email')), 200) end as email,
      nullif(left(btrim(regexp_replace(coalesce(x ->> 'cidade', ''), '\s+', ' ', 'g')), 120), '') as cidade,
      nullif(left(btrim(coalesce(x ->> 'observacao', '')), 1000), '') as observacao,
      case when coalesce(x ->> 'curso_id', '') ~ v_uuid then (x ->> 'curso_id')::uuid end as curso_pedido,
      e.ordem
    from jsonb_array_elements(v_lista) with ordinality as e(x, ordem)
  ),
  validos as (
    select distinct on (en.whatsapp) en.*
    from entrada en
    where en.whatsapp is not null
    order by en.whatsapp, en.ordem
  ),
  inseridos as (
    insert into public.academy_prospeccao_contatos (whatsapp, nome, email, cidade, observacao_origem, curso_id, importacao_id)
    select v.whatsapp, v.nome, v.email, v.cidade, v.observacao,
      coalesce((select c.id from public.academy_cursos c where c.id = v.curso_pedido), v_curso),
      v_importacao
    from validos v
    order by v.ordem
    on conflict (whatsapp) do nothing
    returning 1
  )
  select
    (select count(*) from entrada where whatsapp is null),
    (select count(*) from entrada where whatsapp is not null),
    (select count(*) from validos),
    (select count(*) from inseridos)
  into v_invalidos, v_validos, v_distintos, v_novos;

  update public.academy_prospeccao_importacoes
  set novos = novos + v_novos,
      ja_existiam = ja_existiam + (v_distintos - v_novos),
      invalidos = invalidos + v_invalidos,
      repetidos = repetidos + (v_validos - v_distintos)
  where id = v_importacao;

  return jsonb_build_object(
    'importacao', v_importacao,
    'novos', v_novos,
    'ja_existiam', v_distintos - v_novos,
    'invalidos', v_invalidos,
    'repetidos', v_validos - v_distintos
  );
end;
$$;
comment on function public.academy_prospeccao_importar(jsonb) is 'Agzap Academy: importa um lote da planilha da Prospecção sem repetir número (devolve novos, já existiam, inválidos, repetidos).';
revoke all on function public.academy_prospeccao_importar(jsonb) from public, anon;
grant execute on function public.academy_prospeccao_importar(jsonb) to authenticated;

-- academy_76_prospeccao_numeros: números do dashboard (security_invoker: vale
-- o RLS, só a equipe). resumo: contatos por curso, quem fez o último contato,
-- situação, último resultado e interesse (o painel soma conforme os filtros).
create view public.academy_prospeccao_resumo with (security_invoker = true) as
select c.curso_id, c.atendente_id, c.status, c.ultimo_resultado, c.interesse, count(*)::integer as total
from public.academy_prospeccao_contatos c
group by c.curso_id, c.atendente_id, c.status, c.ultimo_resultado, c.interesse;
comment on view public.academy_prospeccao_resumo is 'Agzap Academy: contatos da Prospecção agrupados por curso, atendente, situação, resultado e interesse (dashboard).';
revoke all on public.academy_prospeccao_resumo from anon, authenticated;
grant select on public.academy_prospeccao_resumo to authenticated;

-- atendimentos: por quem ligou e curso do contato, quantos registros, quantos
-- leads diferentes, quantos fechamentos e quantos registros hoje (Brasília).
create view public.academy_prospeccao_atendimentos with (security_invoker = true) as
select h.atendente_id, c.curso_id,
  count(*)::integer as registros,
  count(distinct h.contato_id)::integer as leads,
  (count(distinct h.contato_id) filter (where h.resultado = 'fechou'))::integer as fechamentos,
  (count(*) filter (where h.criado_em >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')))::integer as hoje
from public.academy_prospeccao_historico h
join public.academy_prospeccao_contatos c on c.id = h.contato_id
group by h.atendente_id, c.curso_id;
comment on view public.academy_prospeccao_atendimentos is 'Agzap Academy: contatos feitos na Prospecção por atendente e curso (registros, leads, fechamentos, hoje).';
revoke all on public.academy_prospeccao_atendimentos from anon, authenticated;
grant select on public.academy_prospeccao_atendimentos to authenticated;

-- 30 · Palestra paga pelo Asaas (migrações academy_90 a academy_99) ---------------
-- Valor vazio = palestra gratuita (como antes). Com valor, concluir guarda as
-- respostas e o CPF e deixa a inscrição "aguardando_pagamento"; o servidor gera
-- o Pix (ou a fatura do cartão) no Asaas com externalReference "palestra:<id>"
-- e, quando vê a cobrança paga no próprio Asaas, confirma aqui e o ingresso sai.

-- academy_90_palestra_valor
alter table public.academy_palestras add column if not exists valor numeric(10,2);
alter table public.academy_palestras add constraint academy_palestras_valor_check
  check (valor is null or (valor >= 5 and valor <= 100000));
comment on column public.academy_palestras.valor is 'Valor da inscrição (R$). Vazio = palestra gratuita.';

-- academy_91_palestra_inscricoes_pagamento
alter table public.academy_palestra_inscricoes
  add column if not exists cpf text,
  add column if not exists valor numeric(10,2),
  add column if not exists pagamento_meio text,
  add column if not exists pagamento_ref text,
  add column if not exists pago_em timestamptz;

alter table public.academy_palestra_inscricoes
  drop constraint academy_palestra_inscricoes_status_check,
  add constraint academy_palestra_inscricoes_status_check
    check (status = any (array['iniciada', 'aguardando_pagamento', 'concluida'])),
  add constraint academy_palestra_inscricoes_cpf_check check (cpf is null or cpf ~ '^[0-9]{11}$'),
  add constraint academy_palestra_inscricoes_valor_check check (valor is null or (valor > 0 and valor <= 100000)),
  add constraint academy_palestra_inscricoes_meio_check
    check (pagamento_meio is null or pagamento_meio = any (array['pix', 'cartao', 'dinheiro', 'outro'])),
  add constraint academy_palestra_inscricoes_ref_check check (pagamento_ref is null or length(pagamento_ref) <= 100),
  add constraint academy_palestra_inscricoes_pago check (pago_em is null or status = 'concluida');

comment on column public.academy_palestra_inscricoes.valor is 'Valor cobrado na inscrição (palestra paga). Vazio = gratuita.';
comment on column public.academy_palestra_inscricoes.pago_em is 'Quando o pagamento foi confirmado no Asaas (palestra paga).';

-- academy_92_palestra_publica_valor
create or replace function public.academy_palestra_publica(dados jsonb)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_p public.academy_palestras;
  v_concluidas integer;
  v_situacao text;
  v_proxima jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select * into v_p from public.academy_palestras p where p.codigo = lower(btrim(coalesce(dados ->> 'codigo', '')));
  if not found then
    return null;
  end if;
  select count(*) into v_concluidas from public.academy_palestra_inscricoes i
  where i.palestra_id = v_p.id and i.status = 'concluida';
  v_situacao := case
    when not v_p.ativo then 'fechada'
    when now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then 'encerrada'
    when v_p.vagas is not null and v_concluidas >= v_p.vagas then 'lotada'
    else 'aberta'
  end;
  if v_situacao <> 'aberta' then
    select jsonb_build_object(
      'codigo', o.codigo, 'titulo', o.titulo, 'palestrante', o.palestrante,
      'data_hora', o.data_hora, 'duracao_min', o.duracao_min, 'local', o.local, 'valor', o.valor)
    into v_proxima
    from public.academy_palestras o
    where o.id <> v_p.id
      and o.ativo
      and now() < o.data_hora + make_interval(mins => coalesce(o.duracao_min, 120))
      and (o.vagas is null or o.vagas > (
        select count(*) from public.academy_palestra_inscricoes i2
        where i2.palestra_id = o.id and i2.status = 'concluida'))
    order by o.data_hora
    limit 1;
  end if;
  return jsonb_build_object(
    'id', v_p.id, 'codigo', v_p.codigo, 'titulo', v_p.titulo, 'descricao', v_p.descricao,
    'palestrante', v_p.palestrante, 'data_hora', v_p.data_hora, 'duracao_min', v_p.duracao_min,
    'local', v_p.local, 'endereco', v_p.endereco, 'link_mapa', v_p.link_mapa,
    'campos', case when v_situacao = 'aberta' then v_p.campos else '[]'::jsonb end,
    'aparencia', v_p.aparencia,
    'vagas_restantes', case when v_p.vagas is null then null else greatest(v_p.vagas - v_concluidas, 0) end,
    'situacao', v_situacao,
    'proxima', v_proxima,
    'valor', v_p.valor);
end;
$function$;

-- academy_93_palestra_concluir_paga
-- Palestra paga: concluir guarda as respostas e o CPF e deixa a inscrição
-- "aguardando_pagamento" (o ingresso sai quando o Asaas confirmar). Gratuita: igual a antes.
create or replace function public.academy_palestra_concluir(dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_id uuid;
  v_chave uuid;
  v_i public.academy_palestra_inscricoes;
  v_p public.academy_palestras;
  v_limpo jsonb;
  v_ingresso text;
  v_cpf text;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_id := (dados ->> 'id')::uuid;
    v_chave := (dados ->> 'chave')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_id is null or v_chave is null then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  select * into v_i from public.academy_palestra_inscricoes i where i.id = v_id and i.chave = v_chave for update;
  if not found then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  if v_i.status = 'concluida' then
    return jsonb_build_object('ingresso', v_i.ingresso, 'ja_concluida', true,
      'link_grupo', (select p.link_grupo from public.academy_palestras p where p.id = v_i.palestra_id));
  end if;

  -- Trava a palestra: duas pessoas não pegam a última vaga ao mesmo tempo.
  select * into v_p from public.academy_palestras p where p.id = v_i.palestra_id for update;
  if not v_p.ativo or now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then
    raise exception 'palestra_indisponivel' using errcode = 'P0002';
  end if;
  if v_p.vagas is not null and (select count(*) from public.academy_palestra_inscricoes i
                                where i.palestra_id = v_p.id and i.status = 'concluida') >= v_p.vagas then
    raise exception 'palestra_lotada' using errcode = 'P0001';
  end if;

  v_limpo := public.academy_palestra_respostas(v_p.campos, coalesce(dados -> 'respostas', '{}'::jsonb));

  -- Paga: espera o pagamento (o servidor gera o Pix no Asaas com o CPF).
  if v_p.valor is not null then
    v_cpf := regexp_replace(coalesce(dados ->> 'cpf', ''), '\D', '', 'g');
    if v_cpf !~ '^[0-9]{11}$' then
      raise exception 'cpf_invalido' using errcode = '22023';
    end if;
    update public.academy_palestra_inscricoes i
       set status = 'aguardando_pagamento', respostas = v_limpo, cpf = v_cpf, valor = v_p.valor, atualizado_em = now()
     where i.id = v_i.id;
    return jsonb_build_object('pagar', true, 'valor', v_p.valor, 'titulo', v_p.titulo,
      'nome', v_i.nome, 'whatsapp', v_i.whatsapp, 'cpf', v_cpf);
  end if;

  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      into v_ingresso from generate_series(1, 8);
    exit when not exists (select 1 from public.academy_palestra_inscricoes i where i.ingresso = v_ingresso);
  end loop;

  update public.academy_palestra_inscricoes i
     set status = 'concluida', respostas = v_limpo, ingresso = v_ingresso, valor = null, concluido_em = now(), atualizado_em = now()
   where i.id = v_i.id;
  return jsonb_build_object('ingresso', v_ingresso, 'ja_concluida', false, 'link_grupo', v_p.link_grupo);
end;
$function$;

-- academy_94_palestra_iniciar_aguardando
-- Quem já gerou o pagamento e voltou para trocar o WhatsApp segue na mesma
-- inscrição (só muda a condição do "Voltou e trocou o WhatsApp").
create or replace function public.academy_palestra_iniciar(dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_palestra uuid;
  v_visitante uuid;
  v_chave uuid;
  v_nome text := left(regexp_replace(btrim(coalesce(dados ->> 'nome', '')), '\s+', ' ', 'g'), 120);
  v_whats text := regexp_replace(coalesce(dados ->> 'whatsapp', ''), '\D', '', 'g');
  v_ip text := left(nullif(dados ->> 'ip_hash', ''), 64);
  v_p public.academy_palestras;
  v_i public.academy_palestra_inscricoes;
  v_dono boolean;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_palestra := (dados ->> 'palestra')::uuid;
    v_visitante := nullif(dados ->> 'visitante', '')::uuid;
    v_chave := nullif(dados ->> 'chave', '')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_whats ~ '^55[1-9]{2}9?[0-9]{8}$' then v_whats := substr(v_whats, 3); end if;
  if v_palestra is null or length(v_nome) < 2 or v_nome !~ '[[:alpha:]]' or v_whats !~ '^[1-9]{2}9?[0-9]{8}$' then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  select * into v_p from public.academy_palestras p where p.id = v_palestra;
  if not found or not v_p.ativo
     or now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then
    raise exception 'palestra_indisponivel' using errcode = 'P0002';
  end if;

  -- Este WhatsApp já começou (ou terminou) a inscrição nesta palestra.
  select * into v_i from public.academy_palestra_inscricoes i
  where i.palestra_id = v_palestra and i.whatsapp = v_whats;
  if found then
    v_dono := (v_visitante is not null and v_i.visitante = v_visitante) or (v_chave is not null and v_i.chave = v_chave);
    if v_i.status = 'concluida' then
      if v_dono then
        return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status, 'ingresso', v_i.ingresso);
      end if;
      return jsonb_build_object('status', 'concluida', 'outro_aparelho', true);
    end if;
    -- Outro aparelho: a chave antiga deixa de valer (a inscrição segue com quem está preenchendo agora).
    update public.academy_palestra_inscricoes i
       set nome = v_nome,
           visitante = coalesce(v_visitante, i.visitante),
           chave = case when v_dono then i.chave else gen_random_uuid() end,
           atualizado_em = now()
     where i.id = v_i.id
    returning * into v_i;
    return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
  end if;

  -- Voltou e trocou o WhatsApp: a mesma inscrição segue (sem criar outra).
  if v_chave is not null then
    update public.academy_palestra_inscricoes i
       set nome = v_nome, whatsapp = v_whats, visitante = coalesce(v_visitante, i.visitante), atualizado_em = now()
     where i.chave = v_chave and i.palestra_id = v_palestra and i.status in ('iniciada', 'aguardando_pagamento')
    returning * into v_i;
    if found then
      return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
    end if;
  end if;

  if v_ip is not null and (select count(*) from public.academy_palestra_inscricoes i
                           where i.ip_hash = v_ip and i.criado_em > now() - interval '1 hour') >= 20 then
    raise exception 'muitas_tentativas' using errcode = 'P0001';
  end if;
  if v_p.vagas is not null and (select count(*) from public.academy_palestra_inscricoes i
                                where i.palestra_id = v_palestra and i.status = 'concluida') >= v_p.vagas then
    raise exception 'palestra_lotada' using errcode = 'P0001';
  end if;

  insert into public.academy_palestra_inscricoes (palestra_id, nome, whatsapp, visitante, ip_hash, origem, utm, dispositivo)
  values (v_palestra, v_nome, v_whats, v_visitante, v_ip,
          left(lower(nullif(btrim(coalesce(dados ->> 'origem', '')), '')), 60),
          case when jsonb_typeof(dados -> 'utm') = 'object' and length((dados -> 'utm')::text) < 1000 then dados -> 'utm' end,
          case when dados ->> 'dispositivo' in ('celular', 'computador', 'tablet') then dados ->> 'dispositivo' end)
  on conflict (palestra_id, whatsapp) do nothing
  returning * into v_i;
  if not found then
    -- Dois envios ao mesmo tempo com o mesmo WhatsApp: a tela tenta de novo.
    raise exception 'tente_de_novo' using errcode = 'P0001';
  end if;
  return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
end;
$function$;

-- academy_95_palestra_confirmar_pagamento
-- Palestra paga: o servidor viu a cobrança paga no Asaas e confirma aqui.
-- Gera o ingresso (a vaga já foi paga: entra mesmo se lotou no meio do caminho).
-- Pode repetir: a segunda vez só devolve o mesmo ingresso.
create or replace function public.academy_palestra_confirmar_pagamento(dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_id uuid;
  v_centavos bigint;
  v_meio text := dados ->> 'meio';
  v_ref text := nullif(left(coalesce(dados ->> 'ref', ''), 100), '');
  v_i public.academy_palestra_inscricoes;
  v_ingresso text;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if v_meio is null or v_meio not in ('pix', 'cartao') then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  begin
    v_id := (dados ->> 'inscricao')::uuid;
    v_centavos := (dados ->> 'valor_centavos')::bigint;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;

  select * into v_i from public.academy_palestra_inscricoes i where i.id = v_id for update;
  if not found then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  if v_i.status = 'concluida' then
    return jsonb_build_object('ingresso', v_i.ingresso, 'ja_estava', true,
      'link_grupo', (select p.link_grupo from public.academy_palestras p where p.id = v_i.palestra_id));
  end if;
  if v_i.status <> 'aguardando_pagamento' or v_i.valor is null then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  if v_centavos is null or v_centavos < round(v_i.valor * 100) then
    raise exception 'valor_divergente' using errcode = '22023';
  end if;

  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      into v_ingresso from generate_series(1, 8);
    exit when not exists (select 1 from public.academy_palestra_inscricoes i where i.ingresso = v_ingresso);
  end loop;

  update public.academy_palestra_inscricoes i
     set status = 'concluida', ingresso = v_ingresso, concluido_em = now(), atualizado_em = now(),
         pago_em = now(), pagamento_meio = v_meio, pagamento_ref = v_ref, valor = v_centavos / 100.0
   where i.id = v_i.id;
  return jsonb_build_object('ingresso', v_ingresso, 'ja_estava', false,
    'link_grupo', (select p.link_grupo from public.academy_palestras p where p.id = v_i.palestra_id));
end;
$function$;

-- Dados para cobrar e conferir o pagamento (só o servidor, com o segredo).
-- Só devolve com a chave do aparelho que está pagando.
create or replace function public.academy_palestra_pagamento_dados(dados jsonb)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_id uuid;
  v_chave uuid;
  v_r jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_id := (dados ->> 'id')::uuid;
    v_chave := (dados ->> 'chave')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  select jsonb_build_object(
           'id', i.id, 'status', i.status, 'nome', i.nome, 'whatsapp', i.whatsapp, 'cpf', i.cpf,
           'valor', i.valor, 'ingresso', i.ingresso, 'titulo', p.titulo, 'link_grupo', p.link_grupo)
    into v_r
  from public.academy_palestra_inscricoes i
  join public.academy_palestras p on p.id = i.palestra_id
  where i.id = v_id and i.chave = v_chave;
  if v_r is null then
    raise exception 'inscricao_nao_encontrada' using errcode = 'P0002';
  end if;
  return v_r;
end;
$function$;

-- academy_96_palestra_ingresso_pagamento
-- Ingresso de palestra paga: leva o pagamento (valor, meio e quando) para o comprovante.
create or replace function public.academy_palestra_ingresso(dados jsonb)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_resultado jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select jsonb_build_object(
           'ingresso', i.ingresso, 'nome', i.nome, 'presente_em', i.presente_em, 'concluido_em', i.concluido_em,
           'pagamento', case when i.pago_em is not null then jsonb_build_object(
             'valor', i.valor, 'meio', i.pagamento_meio, 'pago_em', i.pago_em) end,
           'palestra', jsonb_build_object(
             'codigo', p.codigo, 'titulo', p.titulo, 'palestrante', p.palestrante, 'data_hora', p.data_hora,
             'duracao_min', p.duracao_min, 'local', p.local, 'endereco', p.endereco, 'link_mapa', p.link_mapa,
             'link_grupo', p.link_grupo, 'aparencia', p.aparencia))
    into v_resultado
  from public.academy_palestra_inscricoes i
  join public.academy_palestras p on p.id = i.palestra_id
  where i.ingresso = upper(btrim(coalesce(dados ->> 'ingresso', '')))
    and i.status = 'concluida'
    and (coalesce(dados ->> 'codigo', '') = '' or p.codigo = lower(btrim(dados ->> 'codigo')));
  return v_resultado;
end;
$function$;

-- academy_97_palestras_painel_pagamento
-- Painel: valor da palestra, quantas esperam o pagamento, quantas pagaram e quanto entrou.
create or replace view public.academy_palestras_painel with (security_invoker = true) as
 select p.id,
    p.codigo,
    p.titulo,
    p.descricao,
    p.palestrante,
    p.data_hora,
    p.duracao_min,
    p.local,
    p.endereco,
    p.link_mapa,
    p.vagas,
    p.campos,
    p.aparencia,
    p.ativo,
    p.criado_em,
    p.atualizado_em,
    coalesce(c.concluidas, 0::bigint)::integer as concluidas,
    coalesce(c.iniciadas, 0::bigint)::integer as iniciadas,
    coalesce(c.desistiram, 0::bigint)::integer as desistiram,
    coalesce(c.presentes, 0::bigint)::integer as presentes,
    p.link_grupo,
    p.valor,
    coalesce(c.aguardando_pagamento, 0::bigint)::integer as aguardando_pagamento,
    coalesce(c.pagas, 0::bigint)::integer as pagas,
    coalesce(c.arrecadado, 0)::numeric(12,2) as arrecadado
   from public.academy_palestras p
     left join lateral ( select count(*) filter (where i.status = 'concluida') as concluidas,
            count(*) filter (where i.status = 'iniciada') as iniciadas,
            count(*) filter (where i.status = 'iniciada' and i.atualizado_em < (now() - '00:30:00'::interval)) as desistiram,
            count(*) filter (where i.presente_em is not null) as presentes,
            count(*) filter (where i.status = 'aguardando_pagamento') as aguardando_pagamento,
            count(*) filter (where i.pago_em is not null) as pagas,
            sum(i.valor) filter (where i.pago_em is not null) as arrecadado
           from public.academy_palestra_inscricoes i
          where i.palestra_id = p.id) c on true;

-- academy_98_palestra_recuperar_ingresso
-- Recuperar o ingresso pelo WhatsApp (outro aparelho ou fechou a página).
-- Só o servidor chama (com o segredo) e só devolve o ingresso se o primeiro
-- nome digitado bater com o da inscrição (a conferência é feita no servidor).
create or replace function public.academy_palestra_recuperar(dados jsonb)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_whats text := regexp_replace(coalesce(dados ->> 'whatsapp', ''), '\D', '', 'g');
  v_r jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if v_whats ~ '^55[1-9]{2}9?[0-9]{8}$' then v_whats := substr(v_whats, 3); end if;
  if v_whats !~ '^[1-9]{2}9?[0-9]{8}$' then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  select jsonb_build_object('status', i.status, 'nome', i.nome, 'ingresso', i.ingresso)
    into v_r
  from public.academy_palestra_inscricoes i
  join public.academy_palestras p on p.id = i.palestra_id
  where p.codigo = lower(btrim(coalesce(dados ->> 'codigo', '')))
    and i.whatsapp = v_whats;
  return v_r;
end;
$function$;

-- academy_99_palestra_iniciar_recuperar
-- Mesmo WhatsApp em outro aparelho: devolve nome e ingresso ao servidor, que
-- só mostra o ingresso se o primeiro nome digitado bater com o da inscrição.
create or replace function public.academy_palestra_iniciar(dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_palestra uuid;
  v_visitante uuid;
  v_chave uuid;
  v_nome text := left(regexp_replace(btrim(coalesce(dados ->> 'nome', '')), '\s+', ' ', 'g'), 120);
  v_whats text := regexp_replace(coalesce(dados ->> 'whatsapp', ''), '\D', '', 'g');
  v_ip text := left(nullif(dados ->> 'ip_hash', ''), 64);
  v_p public.academy_palestras;
  v_i public.academy_palestra_inscricoes;
  v_dono boolean;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  begin
    v_palestra := (dados ->> 'palestra')::uuid;
    v_visitante := nullif(dados ->> 'visitante', '')::uuid;
    v_chave := nullif(dados ->> 'chave', '')::uuid;
  exception when invalid_text_representation then
    raise exception 'dados_invalidos' using errcode = '22023';
  end;
  if v_whats ~ '^55[1-9]{2}9?[0-9]{8}$' then v_whats := substr(v_whats, 3); end if;
  if v_palestra is null or length(v_nome) < 2 or v_nome !~ '[[:alpha:]]' or v_whats !~ '^[1-9]{2}9?[0-9]{8}$' then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  select * into v_p from public.academy_palestras p where p.id = v_palestra;
  if not found or not v_p.ativo
     or now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then
    raise exception 'palestra_indisponivel' using errcode = 'P0002';
  end if;

  -- Este WhatsApp já começou (ou terminou) a inscrição nesta palestra.
  select * into v_i from public.academy_palestra_inscricoes i
  where i.palestra_id = v_palestra and i.whatsapp = v_whats;
  if found then
    v_dono := (v_visitante is not null and v_i.visitante = v_visitante) or (v_chave is not null and v_i.chave = v_chave);
    if v_i.status = 'concluida' then
      if v_dono then
        return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status, 'ingresso', v_i.ingresso);
      end if;
      -- Nome e ingresso só para o servidor: ele devolve o ingresso se o primeiro nome bater.
      return jsonb_build_object('status', 'concluida', 'outro_aparelho', true, 'nome', v_i.nome, 'ingresso', v_i.ingresso);
    end if;
    -- Outro aparelho: a chave antiga deixa de valer (a inscrição segue com quem está preenchendo agora).
    update public.academy_palestra_inscricoes i
       set nome = v_nome,
           visitante = coalesce(v_visitante, i.visitante),
           chave = case when v_dono then i.chave else gen_random_uuid() end,
           atualizado_em = now()
     where i.id = v_i.id
    returning * into v_i;
    return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
  end if;

  -- Voltou e trocou o WhatsApp: a mesma inscrição segue (sem criar outra).
  if v_chave is not null then
    update public.academy_palestra_inscricoes i
       set nome = v_nome, whatsapp = v_whats, visitante = coalesce(v_visitante, i.visitante), atualizado_em = now()
     where i.chave = v_chave and i.palestra_id = v_palestra and i.status in ('iniciada', 'aguardando_pagamento')
    returning * into v_i;
    if found then
      return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
    end if;
  end if;

  if v_ip is not null and (select count(*) from public.academy_palestra_inscricoes i
                           where i.ip_hash = v_ip and i.criado_em > now() - interval '1 hour') >= 20 then
    raise exception 'muitas_tentativas' using errcode = 'P0001';
  end if;
  if v_p.vagas is not null and (select count(*) from public.academy_palestra_inscricoes i
                                where i.palestra_id = v_palestra and i.status = 'concluida') >= v_p.vagas then
    raise exception 'palestra_lotada' using errcode = 'P0001';
  end if;

  insert into public.academy_palestra_inscricoes (palestra_id, nome, whatsapp, visitante, ip_hash, origem, utm, dispositivo)
  values (v_palestra, v_nome, v_whats, v_visitante, v_ip,
          left(lower(nullif(btrim(coalesce(dados ->> 'origem', '')), '')), 60),
          case when jsonb_typeof(dados -> 'utm') = 'object' and length((dados -> 'utm')::text) < 1000 then dados -> 'utm' end,
          case when dados ->> 'dispositivo' in ('celular', 'computador', 'tablet') then dados ->> 'dispositivo' end)
  on conflict (palestra_id, whatsapp) do nothing
  returning * into v_i;
  if not found then
    -- Dois envios ao mesmo tempo com o mesmo WhatsApp: a tela tenta de novo.
    raise exception 'tente_de_novo' using errcode = 'P0001';
  end if;
  return jsonb_build_object('id', v_i.id, 'chave', v_i.chave, 'status', v_i.status);
end;
$function$;

-- 31 · Palestrantes, palestras no início e data travada (migrações academy_100 a academy_106)
-- Palestrantes ficam num cadastro reaproveitado entre palestras (nome e "quem é");
-- a palestra guarda os ids na ordem. "palestrante" (texto) continua com os nomes
-- juntos ("A, B e C"). O início do site lista as palestras abertas junto das
-- turmas (academy_palestras_vitrine). Palestra que já aconteceu fica como registro:
-- data, hora e duração não mudam mais.

-- academy_100_palestrantes
create table public.academy_palestrantes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  sobre text check (sobre is null or length(btrim(sobre)) between 2 and 300),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index academy_palestrantes_nome_unico on public.academy_palestrantes (lower(btrim(nome)));

alter table public.academy_palestrantes enable row level security;
create policy "academy: equipe gerencia palestrantes" on public.academy_palestrantes
  for all to authenticated
  using ((select public.academy_eh_equipe()))
  with check ((select public.academy_eh_equipe()));

revoke all on public.academy_palestrantes from anon, authenticated;
grant select, insert, update, delete on public.academy_palestrantes to authenticated;

-- academy_101_palestras_palestrantes
alter table public.academy_palestras
  add column palestrantes uuid[] not null default '{}'::uuid[];
alter table public.academy_palestras
  add constraint academy_palestras_palestrantes_check check (cardinality(palestrantes) <= 12);

-- Leva para o cadastro os palestrantes que já estavam escritos nas palestras.
insert into public.academy_palestrantes (nome)
select distinct on (lower(btrim(p.palestrante))) btrim(p.palestrante)
from public.academy_palestras p
where p.palestrante is not null and length(btrim(p.palestrante)) between 2 and 120
on conflict do nothing;

update public.academy_palestras p
set palestrantes = array[s.id]
from public.academy_palestrantes s
where p.palestrante is not null
  and cardinality(p.palestrantes) = 0
  and lower(btrim(s.nome)) = lower(btrim(p.palestrante));

-- academy_102_palestras_painel_palestrantes
-- Painel: a lista de palestras também traz os ids dos palestrantes (no fim).
create or replace view public.academy_palestras_painel with (security_invoker = true) as
 SELECT p.id,
    p.codigo,
    p.titulo,
    p.descricao,
    p.palestrante,
    p.data_hora,
    p.duracao_min,
    p.local,
    p.endereco,
    p.link_mapa,
    p.vagas,
    p.campos,
    p.aparencia,
    p.ativo,
    p.criado_em,
    p.atualizado_em,
    (COALESCE(c.concluidas, (0)::bigint))::integer AS concluidas,
    (COALESCE(c.iniciadas, (0)::bigint))::integer AS iniciadas,
    (COALESCE(c.desistiram, (0)::bigint))::integer AS desistiram,
    (COALESCE(c.presentes, (0)::bigint))::integer AS presentes,
    p.link_grupo,
    p.valor,
    (COALESCE(c.aguardando_pagamento, (0)::bigint))::integer AS aguardando_pagamento,
    (COALESCE(c.pagas, (0)::bigint))::integer AS pagas,
    (COALESCE(c.arrecadado, (0)::numeric))::numeric(12,2) AS arrecadado,
    p.palestrantes
   FROM (public.academy_palestras p
     LEFT JOIN LATERAL ( SELECT count(*) FILTER (WHERE (i.status = 'concluida'::text)) AS concluidas,
            count(*) FILTER (WHERE (i.status = 'iniciada'::text)) AS iniciadas,
            count(*) FILTER (WHERE ((i.status = 'iniciada'::text) AND (i.atualizado_em < (now() - '00:30:00'::interval)))) AS desistiram,
            count(*) FILTER (WHERE (i.presente_em IS NOT NULL)) AS presentes,
            count(*) FILTER (WHERE (i.status = 'aguardando_pagamento'::text)) AS aguardando_pagamento,
            count(*) FILTER (WHERE (i.pago_em IS NOT NULL)) AS pagas,
            sum(i.valor) FILTER (WHERE (i.pago_em IS NOT NULL)) AS arrecadado
           FROM public.academy_palestra_inscricoes i
          WHERE (i.palestra_id = p.id)) c ON (true));

-- academy_103_palestrantes_da_palestra
-- Nome e "quem é" dos palestrantes, na ordem da palestra (para as funções
-- públicas, que rodam como dono; quem chamar direto só vê o que a RLS deixa).
create or replace function public.academy_palestrantes_da_palestra(ids uuid[])
returns jsonb
language sql
stable
set search_path to ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('nome', s.nome, 'sobre', s.sobre) order by array_position(ids, s.id)), '[]'::jsonb)
  from public.academy_palestrantes s
  where s.id = any(coalesce(ids, '{}'::uuid[]));
$$;

-- academy_104_palestra_publica_palestrantes
-- Página da palestra: também devolve os palestrantes (nome e "quem é").
CREATE OR REPLACE FUNCTION public.academy_palestra_publica(dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_p public.academy_palestras;
  v_concluidas integer;
  v_situacao text;
  v_proxima jsonb;
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select * into v_p from public.academy_palestras p where p.codigo = lower(btrim(coalesce(dados ->> 'codigo', '')));
  if not found then
    return null;
  end if;
  select count(*) into v_concluidas from public.academy_palestra_inscricoes i
  where i.palestra_id = v_p.id and i.status = 'concluida';
  v_situacao := case
    when not v_p.ativo then 'fechada'
    when now() >= v_p.data_hora + make_interval(mins => coalesce(v_p.duracao_min, 120)) then 'encerrada'
    when v_p.vagas is not null and v_concluidas >= v_p.vagas then 'lotada'
    else 'aberta'
  end;
  if v_situacao <> 'aberta' then
    select jsonb_build_object(
      'codigo', o.codigo, 'titulo', o.titulo, 'palestrante', o.palestrante,
      'data_hora', o.data_hora, 'duracao_min', o.duracao_min, 'local', o.local, 'valor', o.valor)
    into v_proxima
    from public.academy_palestras o
    where o.id <> v_p.id
      and o.ativo
      and now() < o.data_hora + make_interval(mins => coalesce(o.duracao_min, 120))
      and (o.vagas is null or o.vagas > (
        select count(*) from public.academy_palestra_inscricoes i2
        where i2.palestra_id = o.id and i2.status = 'concluida'))
    order by o.data_hora
    limit 1;
  end if;
  return jsonb_build_object(
    'id', v_p.id, 'codigo', v_p.codigo, 'titulo', v_p.titulo, 'descricao', v_p.descricao,
    'palestrante', v_p.palestrante, 'data_hora', v_p.data_hora, 'duracao_min', v_p.duracao_min,
    'local', v_p.local, 'endereco', v_p.endereco, 'link_mapa', v_p.link_mapa,
    'campos', case when v_situacao = 'aberta' then v_p.campos else '[]'::jsonb end,
    'aparencia', v_p.aparencia,
    'vagas_restantes', case when v_p.vagas is null then null else greatest(v_p.vagas - v_concluidas, 0) end,
    'situacao', v_situacao,
    'proxima', v_proxima,
    'valor', v_p.valor,
    'palestrantes', public.academy_palestrantes_da_palestra(v_p.palestrantes));
end;
$function$;

-- academy_105_palestras_vitrine
-- Site (início, "Turmas abertas"): palestras ativas que ainda não acabaram,
-- da mais próxima para a mais distante (lotadas também, com a situação).
create or replace function public.academy_palestras_vitrine(dados jsonb)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $$
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(x.item order by x.data_hora)
    from (
      select p.data_hora, jsonb_build_object(
        'codigo', p.codigo,
        'titulo', p.titulo,
        'descricao', p.descricao,
        'palestrante', p.palestrante,
        'palestrantes', public.academy_palestrantes_da_palestra(p.palestrantes),
        'data_hora', p.data_hora,
        'duracao_min', p.duracao_min,
        'local', p.local,
        'valor', p.valor,
        'vagas_restantes', case when p.vagas is null then null else greatest(p.vagas - c.n, 0) end,
        'situacao', case when p.vagas is not null and c.n >= p.vagas then 'lotada' else 'aberta' end
      ) as item
      from public.academy_palestras p
      cross join lateral (
        select count(*)::integer as n from public.academy_palestra_inscricoes i
        where i.palestra_id = p.id and i.status = 'concluida'
      ) c
      where p.ativo
        and now() < p.data_hora + make_interval(mins => coalesce(p.duracao_min, 120))
      order by p.data_hora
      limit 12
    ) x
  ), '[]'::jsonb);
end;
$$;

-- academy_106_palestra_trava_data
-- Palestra que já aconteceu fica como registro: a data, a hora e a duração não
-- mudam mais (para uma nova data, cria-se uma nova palestra).
create or replace function public.academy_palestra_trava_data()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if old.data_hora + make_interval(mins => coalesce(old.duracao_min, 120)) <= now()
     and (new.data_hora is distinct from old.data_hora or new.duracao_min is distinct from old.duracao_min) then
    raise exception 'palestra_encerrada' using hint = 'A palestra já aconteceu: crie uma nova palestra.';
  end if;
  return new;
end;
$$;

create trigger academy_palestras_trava_data
  before update of data_hora, duracao_min on public.academy_palestras
  for each row execute function public.academy_palestra_trava_data();

-- academy_107_palestras_vitrine_endereco
-- Início do site: o card "Ver informações" também mostra o endereço e o mapa
-- (academy_palestras_vitrine passa a devolver 'endereco' e 'link_mapa'; o resto
-- é igual à academy_105).
create or replace function public.academy_palestras_vitrine(dados jsonb)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $$
begin
  if not public.academy_segredo_ok(dados ->> 'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(x.item order by x.data_hora)
    from (
      select p.data_hora, jsonb_build_object(
        'codigo', p.codigo,
        'titulo', p.titulo,
        'descricao', p.descricao,
        'palestrante', p.palestrante,
        'palestrantes', public.academy_palestrantes_da_palestra(p.palestrantes),
        'data_hora', p.data_hora,
        'duracao_min', p.duracao_min,
        'local', p.local,
        'endereco', p.endereco,
        'link_mapa', p.link_mapa,
        'valor', p.valor,
        'vagas_restantes', case when p.vagas is null then null else greatest(p.vagas - c.n, 0) end,
        'situacao', case when p.vagas is not null and c.n >= p.vagas then 'lotada' else 'aberta' end
      ) as item
      from public.academy_palestras p
      cross join lateral (
        select count(*)::integer as n from public.academy_palestra_inscricoes i
        where i.palestra_id = p.id and i.status = 'concluida'
      ) c
      where p.ativo
        and now() < p.data_hora + make_interval(mins => coalesce(p.duracao_min, 120))
      order by p.data_hora
      limit 12
    ) x
  ), '[]'::jsonb);
end;
$$;


-- =====================================================================
-- 32. Cursos: "Ocultar do site" e "Matrículas encerradas" (academy_108)
-- =====================================================================
-- oculto = true: o curso some das listas públicas e a inscrição recusa.
-- matricula_aberta = false (sem ocultar): segue no site com "Matrículas encerradas".
alter table public.academy_cursos add column if not exists oculto boolean not null default false;

-- Curso novo sem matrícula e sem pré-matrícula nasce oculto (rascunho).
create or replace function public.academy_cursos_nasce_oculto()
returns trigger language plpgsql set search_path to '' as $$
begin
  if not new.matricula_aberta and not new.mostrar_na_pre_matricula then
    new.oculto := true;
  end if;
  return new;
end;
$$;
revoke all on function public.academy_cursos_nasce_oculto() from public, anon, authenticated;
create trigger academy_cursos_nasce_oculto before insert on public.academy_cursos
  for each row execute function public.academy_cursos_nasce_oculto();

-- Cursos visíveis com a matrícula fechada pela equipe.
create or replace function public.academy_cursos_encerrados()
 returns table(id uuid)
 language sql stable security definer set search_path to ''
as $$
  select c.id from public.academy_cursos c where not c.oculto and not c.matricula_aberta;
$$;
revoke all on function public.academy_cursos_encerrados() from public;
grant execute on function public.academy_cursos_encerrados() to anon, authenticated, service_role;

-- academy_cursos_site: "where not c.oculto and (c.mostrar_na_pre_matricula or
--   not c.matricula_aberta or c.valor is not null)".
-- academy_cursos_publicos, academy_cursos_cartao e academy_cursos_grades: "and not c.oculto".
-- academy_enviar_inscricao: "not c.oculto and" nas duas buscas do curso
--   (matrícula e pré-matrícula): curso oculto devolve curso_indisponivel.

-- 33. Prospecção: mensagens de WhatsApp enviadas pela API do Agzap (academy_109)
-- O servidor (POST /api/prospeccao/enviar-mensagem) grava aqui, com o login da
-- pessoa, depois que o Agzap confirma o envio. Aparecem no histórico do contato.
create table public.academy_prospeccao_mensagens (
  id uuid primary key default gen_random_uuid(),
  contato_id uuid not null references public.academy_prospeccao_contatos (id) on delete cascade,
  texto text not null check (length(texto) between 1 and 1500),
  atendente_id uuid references public.academy_prospeccao_atendentes (id) on delete set null,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
comment on table public.academy_prospeccao_mensagens is 'Agzap Academy: mensagens de WhatsApp enviadas pela Prospecção (API do Agzap). Aparecem no histórico do contato.';
create index academy_prospeccao_mensagens_contato_idx on public.academy_prospeccao_mensagens (contato_id, criado_em desc);
create index academy_prospeccao_mensagens_atendente_idx on public.academy_prospeccao_mensagens (atendente_id);

alter table public.academy_prospeccao_mensagens enable row level security;
revoke all on public.academy_prospeccao_mensagens from anon, authenticated;
grant select on public.academy_prospeccao_mensagens to authenticated;
grant insert (contato_id, texto, atendente_id) on public.academy_prospeccao_mensagens to authenticated;
create policy "academy: equipe lê mensagens da prospecção" on public.academy_prospeccao_mensagens
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe registra mensagem da prospecção" on public.academy_prospeccao_mensagens
  for insert to authenticated with check ((select public.academy_eh_equipe()));

-- 34. Palestras: "Ocultar do site" separado de "Inscrições encerradas" (academy_110 e academy_111)
-- ativo = false: inscrições encerradas (a palestra continua no início do site,
-- com o selo, sem aceitar inscrição). oculto = true: some do site e o link
-- também não inscreve.
alter table public.academy_palestras add column if not exists oculto boolean not null default false;
comment on column public.academy_palestras.oculto is 'Ocultar do site: some da página de inscrição (início). ativo = false é "inscrições encerradas": continua no site, sem aceitar inscrição.';
update public.academy_palestras set oculto = true where not ativo and not oculto;
-- View academy_palestras_painel: ganhou a coluna p.oculto no fim.
-- academy_palestras_vitrine: "where not p.oculto and now() < fim" e situacao
--   'encerrada' quando not p.ativo (antes: só as ativas apareciam).
-- academy_palestra_publica: 'fechada' quando "not v_p.ativo or v_p.oculto";
--   a próxima palestra oferecida exige "o.ativo and not o.oculto".
-- academy_palestra_iniciar e academy_palestra_concluir: recusam também quando v_p.oculto.

-- ============================================================================
-- 35. Site público em tempo real (academy_112 e academy_113)
-- Toda mudança em academy_cursos ou academy_palestras manda o aviso "mudou"
-- no canal privado `academy-vitrine` (Realtime broadcast). O site ouve e busca
-- a lista de novo. O aviso não leva dado do curso nem da palestra.
-- ============================================================================
create or replace function public.academy_avisar_vitrine()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform realtime.send(jsonb_build_object('tabela', tg_table_name), 'mudou', 'academy-vitrine', true);
  exception when others then
    null; -- o aviso nunca impede de salvar
  end;
  return null;
end;
$$;
revoke all on function public.academy_avisar_vitrine() from public, anon, authenticated;

create trigger academy_cursos_avisa_vitrine
  after insert or update or delete on public.academy_cursos
  for each statement execute function public.academy_avisar_vitrine();

create trigger academy_palestras_avisa_vitrine
  after insert or update or delete on public.academy_palestras
  for each statement execute function public.academy_avisar_vitrine();

-- Visitante (sem login) só pode ouvir este canal; ninguém envia por ele.
create policy academy_vitrine_receber on realtime.messages
  for select to anon, authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'academy-vitrine');

-- ============================================================================
-- 36. E-mail na inscrição e inscrições começadas (academy_114 a academy_117)
-- ============================================================================
alter table public.academy_inscricoes
  add column email text,
  add constraint academy_inscricoes_email_ok
    check (email is null or (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'));

-- Quem começou a inscrição e ainda não enviou. Só contato e curso (sem CPF e
-- sem endereço). O id nasce no navegador da pessoa.
create table public.academy_inscricoes_iniciadas (
  id uuid primary key,
  tipo text not null check (tipo in ('pre_matricula', 'matricula')),
  nome text not null check (length(nome) between 1 and 120),
  whatsapp text not null check (whatsapp ~ '^[0-9]{10,11}$'),
  email text check (email is null or (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$')),
  curso_id uuid references public.academy_cursos(id) on delete set null,
  curso_nome text,
  etapa text,
  visitante uuid,
  inscricao_id uuid references public.academy_inscricoes(id) on delete set null,
  concluida_em timestamptz,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);
create index academy_inscricoes_iniciadas_abertas
  on public.academy_inscricoes_iniciadas (atualizada_em desc) where concluida_em is null;
create index academy_inscricoes_iniciadas_curso on public.academy_inscricoes_iniciadas (curso_id);
create index academy_inscricoes_iniciadas_inscricao on public.academy_inscricoes_iniciadas (inscricao_id);
alter table public.academy_inscricoes_iniciadas enable row level security;
revoke all on public.academy_inscricoes_iniciadas from anon, authenticated;
grant select on public.academy_inscricoes_iniciadas to authenticated;
create policy "academy: equipe lê inscrições começadas" on public.academy_inscricoes_iniciadas
  for select to authenticated using ((select public.academy_eh_equipe()));

-- academy_salvar_inscricao_iniciada(dados): pede o segredo do servidor; cria
-- ou atualiza a linha pelo id enquanto não foi concluída (ver academy_116).
-- academy_enviar_inscricao(dados): passou a aceitar `email` (opcional, valida
-- o formato, detail 'email') e `rascunho_id` (dá baixa na inscrição começada:
-- concluida_em e inscricao_id). Alterada no lugar em academy_117.

-- ============================================================================
-- 37. E-mail marketing: descadastro, fluxos e envios (academy_118 a academy_120)
-- ============================================================================
-- academy_email_descadastros (email pk): quem pediu para não receber.
-- academy_email_fluxos (fluxo pk, ligado): liga/desliga de cada fluxo; nasce
--   desligado; a equipe muda pelo painel.
-- academy_email_envios: um registro por pessoa e passo (unique rascunho_id,
--   fluxo, passo), com status enviando/enviado/falhou e até 3 tentativas.
-- Todas com RLS: a equipe só lê (e liga/desliga os fluxos).
--
-- Funções (pedem o segredo do servidor):
--   academy_email_descadastrar(dados)          -> grava o e-mail em descadastros
--   academy_email_recuperacao_reservar(dados)  -> reserva os e-mails vencidos do
--     fluxo "inscrição não concluída" (1 h, 1 dia e 3 dias depois da última
--     vez que a pessoa mexeu no formulário); pula quem concluiu, quem se
--     inscreveu por outro caminho e quem se descadastrou; nunca dois e-mails
--     para a mesma pessoa em menos de 20 horas
--   academy_email_marcar_envio(dados)          -> marca enviado ou falhou
--
-- Agendador (pg_cron + pg_net), a cada 10 minutos:
--   select cron.schedule('academy-email-fluxos', '*/10 * * * *', $$
--     select net.http_post(
--       url := 'https://inscricao.agzapacademy.com.br/api/email/disparar',
--       headers := '{"content-type":"application/json"}'::jsonb,
--       body := '{}'::jsonb,
--       timeout_milliseconds := 30000)
--   $$);

-- ============================================================================
-- 38. Fluxos de boas-vindas e pagamento pendente; e-mail obrigatório
--     (academy_121 a academy_123)
-- ============================================================================
-- academy_121: academy_email_envios ganhou inscricao_id (fk academy_inscricoes,
--   on delete cascade) e unique (inscricao_id, fluxo, passo); academy_email_fluxos
--   ganhou as linhas 'boas_vindas' e 'pagamento_pendente' (desligadas).
-- academy_122: academy_email_inscricoes_reservar(dados) reserva os e-mails
--   vencidos desses dois fluxos (pede o segredo do servidor):
--     boas_vindas 1: pagamento confirmado nas últimas 48 horas
--     boas_vindas 2: de 2 dias antes até o dia da primeira aula (curso.inicio)
--     pagamento_pendente 1: aguardando pagamento há 1 a 5 dias, curso aberto
--     pagamento_pendente 2: 3 a 10 dias, e o passo 1 saiu há mais de 40 horas
--   Pula quem se descadastrou; nunca dois e-mails do mesmo fluxo em 20 horas.
-- academy_123: academy_enviar_inscricao passou a exigir e-mail (vazio ou com
--   formato errado -> 'dados_invalidos', detail 'email'). Trocada no lugar:
do $do$
declare
  v_def text := pg_get_functiondef('public.academy_enviar_inscricao(jsonb)'::regprocedure);
  v_antes text := $a$if v_email is not null and (length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$') then$a$;
  v_depois text := $a$if v_email is null or length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then$a$;
begin
  if position(v_antes in v_def) > 0 then
    execute replace(v_def, v_antes, v_depois);
  end if;
end;
$do$;


-- =====================================================================
-- 39. Listas importadas e campanhas de e-mail (academy_124 a academy_126)
-- =====================================================================

-- academy_124_email_imagens_bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('academy-emails', 'academy-emails', true, 2097152, array['image/jpeg', 'image/png', 'image/gif'])
on conflict (id) do nothing;

create policy "academy: equipe envia imagens de e-mail" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'academy-emails' and (select public.academy_eh_equipe()));
create policy "academy: equipe vê imagens de e-mail" on storage.objects
  for select to authenticated
  using (bucket_id = 'academy-emails' and (select public.academy_eh_equipe()));
create policy "academy: equipe apaga imagens de e-mail" on storage.objects
  for delete to authenticated
  using (bucket_id = 'academy-emails' and (select public.academy_eh_equipe()));

-- academy_125_email_listas_campanhas
-- Listas de e-mails importadas pela equipe.
create table public.academy_email_listas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 80),
  criada_em timestamptz not null default now(),
  criada_por uuid default auth.uid()
);
create table public.academy_email_contatos (
  id uuid primary key default gen_random_uuid(),
  lista_id uuid not null references public.academy_email_listas(id) on delete cascade,
  email text not null check (email = lower(email) and length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  nome text check (nome is null or length(nome) <= 120),
  criado_em timestamptz not null default now(),
  unique (lista_id, email)
);

-- Campanha: um e-mail escrito pela equipe para uma lista ou um público do sistema.
create table public.academy_email_campanhas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 80),
  assunto text not null default '' check (length(assunto) <= 150),
  previa text not null default '' check (length(previa) <= 150),
  titulo text not null default '' check (length(titulo) <= 120),
  texto text not null default '' check (length(texto) <= 5000),
  imagem_url text check (imagem_url is null or length(imagem_url) <= 500),
  botao_rotulo text check (botao_rotulo is null or length(botao_rotulo) <= 40),
  botao_link text check (botao_link is null or (length(botao_link) <= 500 and botao_link ~ '^https://')),
  -- Para quem vai: uma lista importada ou um público do sistema.
  publico text not null default 'lista' check (publico in ('lista', 'inscritos', 'alunos', 'nao_concluidas')),
  lista_id uuid references public.academy_email_listas(id) on delete set null,
  status text not null default 'rascunho' check (status in ('rascunho', 'enviando', 'pausada', 'enviada')),
  total int not null default 0,
  enviados int not null default 0,
  falhas int not null default 0,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  iniciada_em timestamptz,
  concluida_em timestamptz,
  criada_por uuid default auth.uid()
);
create index academy_email_campanhas_lista on public.academy_email_campanhas (lista_id);

create table public.academy_email_campanha_envios (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.academy_email_campanhas(id) on delete cascade,
  email text not null,
  nome text,
  status text not null default 'pendente' check (status in ('pendente', 'enviando', 'enviado', 'falhou')),
  tentativas int not null default 0,
  brevo_id text,
  erro text,
  atualizado_em timestamptz not null default now(),
  enviado_em timestamptz,
  unique (campanha_id, email)
);
create index academy_email_campanha_envios_fila on public.academy_email_campanha_envios (campanha_id, status);
create index academy_email_campanha_envios_dia on public.academy_email_campanha_envios (enviado_em) where status = 'enviado';

alter table public.academy_email_listas enable row level security;
alter table public.academy_email_contatos enable row level security;
alter table public.academy_email_campanhas enable row level security;
alter table public.academy_email_campanha_envios enable row level security;
revoke all on public.academy_email_listas, public.academy_email_contatos, public.academy_email_campanhas, public.academy_email_campanha_envios from anon, authenticated;
grant select, insert, update, delete on public.academy_email_listas, public.academy_email_contatos to authenticated;
grant select, insert, delete on public.academy_email_campanhas to authenticated;
grant update (nome, assunto, previa, titulo, texto, imagem_url, botao_rotulo, botao_link, publico, lista_id, atualizada_em) on public.academy_email_campanhas to authenticated;
grant select on public.academy_email_campanha_envios to authenticated;

create policy "academy: equipe cuida das listas de e-mail" on public.academy_email_listas
  for all to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));
create policy "academy: equipe cuida dos contatos de e-mail" on public.academy_email_contatos
  for all to authenticated using ((select public.academy_eh_equipe())) with check ((select public.academy_eh_equipe()));
create policy "academy: equipe lê campanhas" on public.academy_email_campanhas
  for select to authenticated using ((select public.academy_eh_equipe()));
create policy "academy: equipe cria campanhas" on public.academy_email_campanhas
  for insert to authenticated with check ((select public.academy_eh_equipe()) and status = 'rascunho');
-- Só o rascunho pode ser editado ou apagado pela tela; o envio muda pelas funções.
create policy "academy: equipe edita rascunhos de campanha" on public.academy_email_campanhas
  for update to authenticated using ((select public.academy_eh_equipe()) and status = 'rascunho')
  with check ((select public.academy_eh_equipe()) and status = 'rascunho');
create policy "academy: equipe apaga rascunhos de campanha" on public.academy_email_campanhas
  for delete to authenticated using ((select public.academy_eh_equipe()) and status = 'rascunho');
create policy "academy: equipe lê envios de campanha" on public.academy_email_campanha_envios
  for select to authenticated using ((select public.academy_eh_equipe()));

-- academy_126_email_campanha_funcoes
-- Começa o envio: monta a lista de destinatários (sem repetidos e sem quem
-- pediu para não receber) e põe a campanha na fila. Só a equipe, pelo painel.
create or replace function public.academy_email_campanha_iniciar(p_campanha uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.academy_email_campanhas;
  v_total int;
begin
  if not public.academy_eh_equipe() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select * into v_c from public.academy_email_campanhas c where c.id = p_campanha for update;
  if not found or v_c.status <> 'rascunho' then
    raise exception 'campanha_indisponivel' using errcode = 'P0001';
  end if;
  if btrim(v_c.assunto) = '' or btrim(v_c.titulo) = '' or btrim(v_c.texto) = '' then
    raise exception 'campanha_incompleta' using errcode = 'P0001';
  end if;
  if v_c.publico = 'lista' and v_c.lista_id is null then
    raise exception 'campanha_sem_lista' using errcode = 'P0001';
  end if;

  insert into public.academy_email_campanha_envios (campanha_id, email, nome)
  select distinct on (p.email) p_campanha, p.email, p.nome
  from (
    select k.email, k.nome, k.criado_em as quando from public.academy_email_contatos k
      where v_c.publico = 'lista' and k.lista_id = v_c.lista_id
    union all
    select lower(i.email), i.nome, i.criada_em from public.academy_inscricoes i
      where v_c.publico = 'inscritos' and i.email is not null
    union all
    select lower(i.email), i.nome, i.criada_em from public.academy_inscricoes i
      where v_c.publico = 'alunos' and i.email is not null and i.status = 'pagamento_confirmado'
    union all
    select r.email, r.nome, r.criada_em from public.academy_inscricoes_iniciadas r
      where v_c.publico = 'nao_concluidas' and r.email is not null and r.concluida_em is null
  ) p
  where not exists (select 1 from public.academy_email_descadastros d where d.email = p.email)
  order by p.email, p.quando desc
  on conflict (campanha_id, email) do nothing;

  select count(*) into v_total from public.academy_email_campanha_envios e where e.campanha_id = p_campanha;
  if v_total = 0 then
    raise exception 'campanha_sem_destinatarios' using errcode = 'P0001';
  end if;

  update public.academy_email_campanhas
     set status = 'enviando', total = v_total, iniciada_em = now(), atualizada_em = now()
   where id = p_campanha;
  return v_total;
end;
$$;

-- Pausa ou retoma uma campanha que está na fila.
create or replace function public.academy_email_campanha_pausar(p_campanha uuid, p_pausar boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not public.academy_eh_equipe() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  update public.academy_email_campanhas
     set status = case when p_pausar then 'pausada' else 'enviando' end, atualizada_em = now()
   where id = p_campanha and status = case when p_pausar then 'enviando' else 'pausada' end
  returning status into v_status;
  if v_status is null then
    raise exception 'campanha_indisponivel' using errcode = 'P0001';
  end if;
  return v_status;
end;
$$;

-- Reserva os próximos e-mails de campanha, respeitando o limite de envios do dia.
create or replace function public.academy_email_campanha_reservar(dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite int := least(greatest(coalesce(nullif(dados->>'limite', '')::int, 20), 1), 50);
  v_por_dia int := greatest(coalesce(nullif(dados->>'limite_diario', '')::int, 250), 0);
  v_inicio_do_dia timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  v_hoje int;
  v_saida jsonb;
begin
  if not public.academy_segredo_ok(dados->>'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;

  -- Quem pediu para sair depois que a campanha começou não recebe.
  update public.academy_email_campanha_envios e
     set status = 'falhou', tentativas = 3, erro = 'pediu para não receber', atualizado_em = now()
    from public.academy_email_campanhas c
   where c.id = e.campanha_id and c.status in ('enviando', 'pausada') and e.status = 'pendente'
     and exists (select 1 from public.academy_email_descadastros d where d.email = e.email);

  -- Campanha sem mais nada para enviar fica como enviada.
  update public.academy_email_campanhas c
     set status = 'enviada', concluida_em = now(), atualizada_em = now(),
         enviados = (select count(*) from public.academy_email_campanha_envios e where e.campanha_id = c.id and e.status = 'enviado'),
         falhas = (select count(*) from public.academy_email_campanha_envios e where e.campanha_id = c.id and e.status = 'falhou')
   where c.status = 'enviando'
     and not exists (
       select 1 from public.academy_email_campanha_envios e
       where e.campanha_id = c.id
         and (e.status in ('pendente', 'enviando') or (e.status = 'falhou' and e.tentativas < 3)));

  select (select count(*) from public.academy_email_campanha_envios e where e.status = 'enviado' and e.enviado_em >= v_inicio_do_dia)
       + (select count(*) from public.academy_email_envios e where e.status = 'enviado' and e.enviado_em >= v_inicio_do_dia)
    into v_hoje;
  if v_hoje >= v_por_dia then
    return '[]'::jsonb;
  end if;

  with escolhidos as (
    select e.id
    from public.academy_email_campanha_envios e
    join public.academy_email_campanhas c on c.id = e.campanha_id
    where c.status = 'enviando'
      and (e.status = 'pendente'
        or (e.status = 'falhou' and e.tentativas < 3 and e.atualizado_em < now() - interval '30 minutes')
        or (e.status = 'enviando' and e.tentativas < 3 and e.atualizado_em < now() - interval '15 minutes'))
    order by c.iniciada_em, e.id
    limit least(v_limite, v_por_dia - v_hoje)
    for update of e skip locked
  ),
  reservados as (
    update public.academy_email_campanha_envios e
       set status = 'enviando', tentativas = e.tentativas + 1, atualizado_em = now(), erro = null
      from escolhidos x
     where e.id = x.id
    returning e.id, e.campanha_id, e.email, e.nome
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'envio_id', r.id, 'campanha_id', c.id, 'email', r.email, 'nome', r.nome,
    'assunto', c.assunto, 'previa', c.previa, 'titulo', c.titulo, 'texto', c.texto,
    'imagem_url', c.imagem_url, 'botao_rotulo', c.botao_rotulo, 'botao_link', c.botao_link)), '[]'::jsonb)
  into v_saida
  from reservados r join public.academy_email_campanhas c on c.id = r.campanha_id;

  return v_saida;
end;
$$;

create or replace function public.academy_email_campanha_marcar(dados jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := coalesce((dados->>'ok')::boolean, false);
  v_campanha uuid;
begin
  if not public.academy_segredo_ok(dados->>'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  update public.academy_email_campanha_envios e
     set status = case when v_ok then 'enviado' else 'falhou' end,
         brevo_id = left(nullif(dados->>'brevo_id', ''), 200),
         erro = case when v_ok then null else left(nullif(dados->>'erro', ''), 300) end,
         enviado_em = case when v_ok then now() end,
         atualizado_em = now()
   where e.id = (dados->>'envio_id')::uuid and e.status = 'enviando'
  returning e.campanha_id into v_campanha;
  if v_campanha is null then return; end if;

  update public.academy_email_campanhas c
     set enviados = (select count(*) from public.academy_email_campanha_envios e where e.campanha_id = c.id and e.status = 'enviado'),
         falhas = (select count(*) from public.academy_email_campanha_envios e where e.campanha_id = c.id and e.status = 'falhou' and e.tentativas >= 3),
         atualizada_em = now()
   where c.id = v_campanha;
end;
$$;

revoke all on function public.academy_email_campanha_iniciar(uuid) from public, anon;
revoke all on function public.academy_email_campanha_pausar(uuid, boolean) from public, anon;
revoke all on function public.academy_email_campanha_reservar(jsonb) from public;
revoke all on function public.academy_email_campanha_marcar(jsonb) from public;
grant execute on function public.academy_email_campanha_iniciar(uuid) to authenticated;
grant execute on function public.academy_email_campanha_pausar(uuid, boolean) to authenticated;
grant execute on function public.academy_email_campanha_reservar(jsonb) to anon, authenticated;
grant execute on function public.academy_email_campanha_marcar(jsonb) to anon, authenticated;


-- =====================================================================================
-- 40. E-mail marketing: tempos dos fluxos configuráveis e saída do fluxo ao pagar
--     (migrations academy_127 a academy_130)
-- =====================================================================================

-- academy_127: tempo de espera de cada passo, por fluxo.
create table if not exists public.academy_email_fluxo_passos (
  fluxo text not null references public.academy_email_fluxos(fluxo),
  passo int not null check (passo between 1 and 5),
  -- Minutos de espera. recuperacao: depois que a pessoa parou; pagamento_pendente: depois de
  -- chegar ao pagamento; boas_vindas 1: depois do pagamento confirmado; boas_vindas 2:
  -- antecedência em relação ao primeiro dia de aula (múltiplo de 1 dia).
  espera_minutos int not null check (espera_minutos between 0 and 86400),
  atualizado_em timestamptz not null default now(),
  primary key (fluxo, passo)
);
alter table public.academy_email_fluxo_passos enable row level security;
create policy academy_email_fluxo_passos_ler on public.academy_email_fluxo_passos
  for select to authenticated using (public.academy_eh_equipe());
revoke all on public.academy_email_fluxo_passos from anon;
revoke insert, update, delete, truncate on public.academy_email_fluxo_passos from authenticated;
insert into public.academy_email_fluxo_passos (fluxo, passo, espera_minutos) values
  ('recuperacao', 1, 60), ('recuperacao', 2, 1440), ('recuperacao', 3, 4320),
  ('pagamento_pendente', 1, 1440), ('pagamento_pendente', 2, 4320),
  ('boas_vindas', 1, 0), ('boas_vindas', 2, 2880)
on conflict do nothing;

-- academy_128: a equipe altera os tempos de um fluxo de uma vez (um valor por passo, em minutos).
create or replace function public.academy_email_fluxo_tempos(p_fluxo text, p_minutos int[])
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_n int;
  i int;
begin
  if not public.academy_eh_equipe() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select count(*) into v_n from public.academy_email_fluxo_passos p where p.fluxo = p_fluxo;
  if v_n = 0 then
    raise exception 'fluxo_invalido';
  end if;
  if p_minutos is null or coalesce(array_length(p_minutos, 1), 0) <> v_n or array_position(p_minutos, null) is not null then
    raise exception 'tempo_invalido';
  end if;

  if p_fluxo = 'boas_vindas' then
    -- 1: espera depois do pagamento (pode ser na hora); 2: dias inteiros antes da primeira aula.
    if p_minutos[1] < 0 or p_minutos[1] > 86400
       or p_minutos[2] < 1440 or p_minutos[2] > 43200 or p_minutos[2] % 1440 <> 0 then
      raise exception 'tempo_invalido';
    end if;
  else
    -- O agendador roda a cada 10 minutos; no máximo 60 dias.
    for i in 1..v_n loop
      if p_minutos[i] < 10 or p_minutos[i] > 86400 then
        raise exception 'tempo_invalido';
      end if;
      if i > 1 and p_minutos[i] < p_minutos[i - 1] + 30 then
        raise exception 'tempo_fora_de_ordem';
      end if;
    end loop;
  end if;

  for i in 1..v_n loop
    update public.academy_email_fluxo_passos p
       set espera_minutos = p_minutos[i], atualizado_em = now()
     where p.fluxo = p_fluxo and p.passo = i and p.espera_minutos is distinct from p_minutos[i];
  end loop;
end;
$$;
revoke all on function public.academy_email_fluxo_tempos(text, int[]) from public, anon;
grant execute on function public.academy_email_fluxo_tempos(text, int[]) to authenticated;

-- academy_129: recuperação lê os tempos do painel e para quando a pessoa paga.
create or replace function public.academy_email_recuperacao_reservar(dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_limite int := least(greatest(coalesce(nullif(dados->>'limite', '')::int, 20), 1), 50);
  v_m int[];
  v_e1 interval;
  v_e2 interval;
  v_e3 interval;
  v_folga interval;
  v_saida jsonb;
begin
  if not public.academy_segredo_ok(dados->>'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academy_email_fluxos f where f.fluxo = 'recuperacao' and f.ligado) then
    return '[]'::jsonb;
  end if;

  -- Tempos de espera escolhidos pela equipe no painel (academy_email_fluxo_passos).
  select array_agg(p.espera_minutos order by p.passo) into v_m
    from public.academy_email_fluxo_passos p where p.fluxo = 'recuperacao';
  v_e1 := make_interval(mins => coalesce(v_m[1], 60));
  v_e2 := make_interval(mins => coalesce(v_m[2], 1440));
  v_e3 := make_interval(mins => coalesce(v_m[3], 4320));
  -- Folga mínima entre dois e-mails do fluxo para a mesma pessoa.
  v_folga := least(interval '20 hours', least(v_e2 - v_e1, v_e3 - v_e2) / 2);

  with abertas as (
    -- Uma linha por e-mail: a tentativa mais recente da pessoa.
    select distinct on (r.email) r.*
    from public.academy_inscricoes_iniciadas r
    where r.concluida_em is null and r.email is not null
    order by r.email, r.atualizada_em desc
  ),
  candidatas as (
    select a.id, a.email,
      case
        when p1.status is distinct from 'enviado'
          and a.atualizada_em <= now() - v_e1 and a.atualizada_em > now() - v_e1 - interval '2 days' then 1
        when p1.status = 'enviado' and p2.status is distinct from 'enviado'
          and a.atualizada_em <= now() - v_e2 and a.atualizada_em > now() - v_e2 - interval '7 days'
          and p1.enviado_em <= now() - (v_e2 - v_e1) / 2 then 2
        when p2.status = 'enviado' and p3.status is distinct from 'enviado'
          and a.atualizada_em <= now() - v_e3 and a.atualizada_em > now() - v_e3 - interval '7 days'
          and p2.enviado_em <= now() - (v_e3 - v_e2) / 2 then 3
      end as passo
    from abertas a
    left join public.academy_email_envios p1 on p1.rascunho_id = a.id and p1.fluxo = 'recuperacao' and p1.passo = 1
    left join public.academy_email_envios p2 on p2.rascunho_id = a.id and p2.fluxo = 'recuperacao' and p2.passo = 2
    left join public.academy_email_envios p3 on p3.rascunho_id = a.id and p3.fluxo = 'recuperacao' and p3.passo = 3
    where not exists (select 1 from public.academy_email_descadastros d where d.email = a.email)
      -- Já se inscreveu por outro caminho (outro aparelho, outra tentativa).
      and not exists (
        select 1 from public.academy_inscricoes i
        where (i.whatsapp = a.whatsapp or lower(i.email) = a.email)
          and i.criada_em >= a.criada_em - interval '1 hour')
      -- Já pagou: sai do fluxo. Vale para matrícula paga do mesmo curso (ou rascunho sem
      -- curso escolhido) e para qualquer pagamento confirmado depois que o rascunho começou.
      and not exists (
        select 1 from public.academy_inscricoes i
        where (i.whatsapp = a.whatsapp or lower(i.email) = a.email)
          and i.status = 'pagamento_confirmado'
          and (a.curso_id is null or i.curso_id = a.curso_id
            or coalesce(i.pagamento_confirmado_em, i.atualizada_em) >= a.criada_em))
      -- Nunca dois e-mails do fluxo para a mesma pessoa em menos que a folga.
      and not exists (
        select 1 from public.academy_email_envios e
        where e.email = a.email and e.fluxo = 'recuperacao'
          and ((e.status = 'enviado' and e.enviado_em > now() - v_folga)
            or (e.status = 'enviando' and e.atualizado_em > now() - interval '15 minutes')))
  ),
  reservadas as (
    insert into public.academy_email_envios as e (fluxo, passo, rascunho_id, email)
    select 'recuperacao', c.passo, c.id, c.email from candidatas c where c.passo is not null
    order by c.passo, c.id
    limit v_limite
    on conflict (rascunho_id, fluxo, passo) do update
      set status = 'enviando', tentativas = e.tentativas + 1, atualizado_em = now(), erro = null
      where e.tentativas < 3
        and (e.status = 'falhou' or (e.status = 'enviando' and e.atualizado_em < now() - interval '15 minutes'))
    returning e.id, e.rascunho_id, e.passo
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'envio_id', x.id, 'passo', x.passo, 'nome', r.nome, 'email', r.email,
    'tipo', r.tipo, 'curso_id', r.curso_id, 'curso_nome', r.curso_nome)), '[]'::jsonb)
  into v_saida
  from reservadas x join public.academy_inscricoes_iniciadas r on r.id = x.rascunho_id;

  return v_saida;
end;
$function$;

-- academy_130: boas-vindas e pagamento pendente leem os tempos do painel; pagamento
-- pendente para no instante em que o pagamento é confirmado (nesta ou em outra inscrição
-- da mesma pessoa no mesmo curso).
create or replace function public.academy_email_inscricoes_reservar(dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_limite int := least(greatest(coalesce(nullif(dados->>'limite', '')::int, 20), 1), 50);
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_bv boolean;
  v_pp boolean;
  v_m int[];
  v_b1 interval;
  v_bdias int;
  v_q1 interval;
  v_q2 interval;
  v_folga_pp interval;
  v_saida jsonb;
begin
  if not public.academy_segredo_ok(dados->>'segredo') then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  select coalesce(bool_or(f.ligado) filter (where f.fluxo = 'boas_vindas'), false),
         coalesce(bool_or(f.ligado) filter (where f.fluxo = 'pagamento_pendente'), false)
    into v_bv, v_pp
    from public.academy_email_fluxos f;
  if not v_bv and not v_pp then
    return '[]'::jsonb;
  end if;

  -- Tempos escolhidos pela equipe no painel (academy_email_fluxo_passos).
  select array_agg(p.espera_minutos order by p.passo) into v_m
    from public.academy_email_fluxo_passos p where p.fluxo = 'boas_vindas';
  v_b1 := make_interval(mins => coalesce(v_m[1], 0));
  v_bdias := greatest(coalesce(v_m[2], 2880) / 1440, 1);
  select array_agg(p.espera_minutos order by p.passo) into v_m
    from public.academy_email_fluxo_passos p where p.fluxo = 'pagamento_pendente';
  v_q1 := make_interval(mins => coalesce(v_m[1], 1440));
  v_q2 := make_interval(mins => coalesce(v_m[2], 4320));
  v_folga_pp := least(interval '20 hours', (v_q2 - v_q1) / 2);

  with base as (
    select i.id, lower(i.email) as email, i.whatsapp, i.curso_id, i.status, i.criada_em,
           coalesce(i.pagamento_confirmado_em, i.atualizada_em) as confirmada_em,
           c.inicio, coalesce(not c.oculto and c.matricula_aberta, false) as curso_aberto
    from public.academy_inscricoes i
    left join public.academy_cursos c on c.id = i.curso_id
    where i.email is not null and i.tipo = 'matricula'
      and not exists (select 1 from public.academy_email_descadastros d where d.email = lower(i.email))
  ),
  candidatas as (
    select b.id, b.email, 'boas_vindas'::text as fluxo,
      case
        when e1.status is distinct from 'enviado'
          and b.confirmada_em <= now() - v_b1 and b.confirmada_em > now() - v_b1 - interval '48 hours' then 1
        when e2.status is distinct from 'enviado' and b.inicio is not null
          and b.inicio >= v_hoje and b.inicio <= v_hoje + v_bdias
          and (e1.enviado_em is null or e1.enviado_em <= now() - interval '20 hours') then 2
      end as passo
    from base b
    left join public.academy_email_envios e1 on e1.inscricao_id = b.id and e1.fluxo = 'boas_vindas' and e1.passo = 1
    left join public.academy_email_envios e2 on e2.inscricao_id = b.id and e2.fluxo = 'boas_vindas' and e2.passo = 2
    where v_bv and b.status = 'pagamento_confirmado'
    union all
    select b.id, b.email, 'pagamento_pendente'::text,
      case
        when e1.status is distinct from 'enviado'
          and b.criada_em <= now() - v_q1 and b.criada_em > now() - v_q1 - interval '4 days' then 1
        when e1.status = 'enviado' and e2.status is distinct from 'enviado'
          and b.criada_em <= now() - v_q2 and b.criada_em > now() - v_q2 - interval '7 days'
          and e1.enviado_em <= now() - (v_q2 - v_q1) / 2 then 2
      end
    from base b
    left join public.academy_email_envios e1 on e1.inscricao_id = b.id and e1.fluxo = 'pagamento_pendente' and e1.passo = 1
    left join public.academy_email_envios e2 on e2.inscricao_id = b.id and e2.fluxo = 'pagamento_pendente' and e2.passo = 2
    -- Só enquanto está aguardando: no instante em que o pagamento é confirmado, sai do fluxo.
    where v_pp and b.status = 'aguardando_pagamento' and b.curso_aberto
      -- A mesma pessoa já pagou este curso por outra inscrição (fez duas): também sai.
      and not exists (
        select 1 from public.academy_inscricoes o
        where o.id <> b.id and o.status = 'pagamento_confirmado'
          and o.curso_id is not distinct from b.curso_id
          and (o.whatsapp = b.whatsapp or lower(o.email) = b.email))
  ),
  livres as (
    select c.* from candidatas c
    where c.passo is not null
      -- Nunca dois e-mails do mesmo fluxo para a mesma pessoa em menos que a folga.
      and not exists (
        select 1 from public.academy_email_envios e
        where e.email = c.email and e.fluxo = c.fluxo
          and ((e.status = 'enviado' and e.enviado_em > now()
                  - case when c.fluxo = 'pagamento_pendente' then v_folga_pp else interval '20 hours' end)
            or (e.status = 'enviando' and e.atualizado_em > now() - interval '15 minutes')))
    order by c.fluxo, c.passo, c.id
    limit v_limite
  ),
  reservadas as (
    insert into public.academy_email_envios as e (fluxo, passo, inscricao_id, email)
    select l.fluxo, l.passo, l.id, l.email from livres l
    on conflict (inscricao_id, fluxo, passo) do update
      set status = 'enviando', tentativas = e.tentativas + 1, atualizado_em = now(), erro = null
      where e.tentativas < 3
        and (e.status = 'falhou' or (e.status = 'enviando' and e.atualizado_em < now() - interval '15 minutes'))
    returning e.id, e.inscricao_id, e.fluxo, e.passo
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'envio_id', x.id, 'fluxo', x.fluxo, 'passo', x.passo, 'inscricao_id', i.id,
    'nome', i.nome, 'email', lower(i.email), 'curso_nome', i.curso_nome, 'valor', i.valor,
    'inicio', c.inicio, 'horario', c.horario, 'agenda', c.agenda)), '[]'::jsonb)
  into v_saida
  from reservadas x
  join public.academy_inscricoes i on i.id = x.inscricao_id
  left join public.academy_cursos c on c.id = i.curso_id;

  return v_saida;
end;
$function$;
