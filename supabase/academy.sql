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
