-- FIORENZZA BEAUTY — esquema do catálogo digital
--
-- Este projeto tem o banco gerenciado pelo Lovable (ver AGENTS.md): este arquivo é a
-- especificação a ser aplicada POR ELE. Passo a passo em docs/CONFIGURACAO.md.
-- Foi escrito para um banco vazio e deve ser executado uma única vez, por inteiro.

create extension if not exists pg_trgm with schema extensions;

-- ============================================================ Tipos
create type public.app_role as enum ('admin', 'operator');
create type public.product_status as enum ('draft', 'pending_review', 'published', 'archived');
create type public.promotion_status as enum ('draft', 'active', 'paused');
create type public.image_kind as enum ('front', 'back', 'barcode', 'other');
create type public.ai_job_type as enum ('analyze_product', 'enhance_image', 'generate_description');
create type public.ai_job_status as enum ('processing', 'succeeded', 'failed');

-- ============================================================ Texto e slugs
create function public.normalize_text(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select trim(regexp_replace(
    translate(lower(coalesce(t, '')),
      'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ',
      'aaaaaaeeeeiiiiooooouuuucnyy'),
    '[^a-z0-9]+', ' ', 'g'));
$$;

-- "Joop! Homme 125 ml" -> "joop-homme-125ml"
create function public.slugify(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select replace(regexp_replace(public.normalize_text(t),
    '([0-9]) (ml|l|g|kg|mg|un)( |$)', '\1\2\3', 'g'), ' ', '-');
$$;

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ============================================================ Perfis e permissões
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  is_active boolean not null default false,
  permissions text[] not null default '{}' check (permissions <@ array['publish', 'catalog', 'marketing']),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Permissões de função nunca ficam em campos de perfil editáveis.
create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'operator'
);
alter table public.user_roles enable row level security;

-- Reserva consumida uma única vez; sem acesso pelo navegador e sem FK que a reabra ao excluir conta.
create table public.initial_admin_setup (
  singleton boolean primary key default true check (singleton),
  email text not null unique,
  claimed_user_id uuid,
  claimed_at timestamptz
);
alter table public.initial_admin_setup enable row level security;
insert into public.initial_admin_setup (email) values ('jeffersoncardosomb@gmail.com');

create function public.has_role(_user_id uuid, _role public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = _user_id and r.role = _role and p.is_active);
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active);
$$;
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role((select auth.uid()), 'admin');
$$;
create function public.has_permission(p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active
    and (public.has_role(p.id, 'admin') or p_permission = any(p.permissions)));
$$;

create view public.staff_profiles with (security_invoker = on) as
  select p.*, r.role from public.profiles p join public.user_roles r on r.user_id = p.id;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_setup public.initial_admin_setup;
begin
  if tg_op = 'INSERT' then
    insert into public.profiles (id, email) values (new.id, coalesce(new.email, '')) on conflict (id) do nothing;
    insert into public.user_roles (user_id) values (new.id) on conflict (user_id) do nothing;
  end if;
  -- Somente conta confirmada criada pela área privada; metadados nunca concedem funções.
  if new.email_confirmed_at is not null then
    perform pg_advisory_xact_lock(hashtext('fiorenzza:staff_access'));
    select * into v_setup from public.initial_admin_setup where singleton for update;
    if v_setup.claimed_user_id is null and lower(new.email) = v_setup.email
       and not exists (select 1 from public.user_roles r where r.role = 'admin') then
      update public.user_roles set role = 'admin' where user_id = new.id;
      update public.profiles set is_active = true where id = new.id;
      update public.initial_admin_setup set claimed_user_id = new.id, claimed_at = now() where singleton;
    end if;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert or update of email_confirmed_at on auth.users
  for each row execute function public.handle_new_user();

create function public.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('fiorenzza:staff_access'));
  if old.is_active and public.has_role(old.id, 'admin')
    and (tg_op = 'DELETE' or not new.is_active)
    and not exists (select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
      where r.user_id <> old.id and r.role = 'admin' and p.is_active) then
    raise exception 'A loja precisa de ao menos um administrador ativo.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger profiles_protect_last_admin before update or delete on public.profiles
  for each row execute function public.protect_last_admin();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create function public.protect_last_admin_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('fiorenzza:staff_access'));
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin')
    and exists (select 1 from public.profiles p where p.id = old.user_id and p.is_active)
    and not exists (select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
      where r.user_id <> old.user_id and r.role = 'admin' and p.is_active) then
    raise exception 'A loja precisa de ao menos um administrador ativo.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger roles_protect_last_admin before update or delete on public.user_roles
  for each row execute function public.protect_last_admin_role();

-- Alterações da equipe são atômicas e verificadas no banco, não pela tela.
create function public.set_staff_access(p_id uuid, p_role public.app_role default null,
  p_is_active boolean default null, p_permissions text[] default null, p_full_name text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('fiorenzza:staff_access'));
  if not public.is_admin() then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'Conta não encontrada.'; end if;
  update public.user_roles set role = coalesce(p_role, role) where user_id = p_id;
  update public.profiles set is_active = coalesce(p_is_active, is_active),
    permissions = coalesce(p_permissions, permissions), full_name = coalesce(p_full_name, full_name) where id = p_id;
end $$;

-- ============================================================ Configurações (linha única)
create table public.store_settings (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true unique check (singleton),
  store_name text not null default 'Fiorenzza Beauty',
  tagline text not null default 'Perfumes, maquiagem e cuidados selecionados.',
  logo_path text,
  favicon_path text,
  phone text,
  whatsapp text,
  instagram text,
  address text,
  opening_hours text,
  colors jsonb not null default
    '{"ivory":"#FAF7F2","beige":"#D8C8B5","gold":"#B89A5E","black":"#221F20","white":"#FFFFFF"}',
  whatsapp_message text not null default
    E'Olá, Fiorenzza Beauty! Gostaria de saber mais informações sobre o produto [nome].\n[link do produto]',
  show_prices boolean not null default true,
  show_unavailable boolean not null default true,
  -- Internas: não concedidas ao público.
  ai_hourly_limit_per_user integer not null default 60 check (ai_hourly_limit_per_user between 0 and 1000),
  ai_daily_limit integer not null default 300 check (ai_daily_limit between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.store_settings default values;
create trigger store_settings_updated_at before update on public.store_settings
  for each row execute function public.set_updated_at();

create function public.shows_unavailable() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.show_unavailable from public.store_settings s limit 1), true);
$$;

-- ============================================================ Categorias e marcas
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 80),
  slug text not null unique,
  -- Define quais campos específicos o cadastro exibe.
  attribute_set text not null default 'generic'
    check (attribute_set in ('perfume', 'makeup', 'skincare', 'hair', 'body', 'generic')),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);
create unique index categories_unique_name on public.categories
  (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), public.normalize_text(name))
  where deleted_at is null;

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  slug text not null unique,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index brands_unique_name on public.brands (public.normalize_text(name))
  where deleted_at is null;

-- ============================================================ Produtos
create sequence public.product_code_seq;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  internal_code text not null unique
    default 'FB-' || lpad(nextval('public.product_code_seq')::text, 5, '0'),
  barcode text check (barcode ~ '^[0-9]{8,14}$'),
  -- Chave do item no futuro sistema de vendas. Não é usada pelo catálogo.
  external_ref text unique,
  name text not null check (length(trim(name)) between 1 and 200),
  slug text not null unique,
  brand_id uuid references public.brands (id) on delete restrict,
  category_id uuid references public.categories (id) on delete restrict,
  subcategory_id uuid references public.categories (id) on delete restrict,
  short_description text not null default '',
  description text not null default '',
  size_value numeric(10, 2) check (size_value > 0),
  size_unit text check (size_unit in ('ml', 'L', 'g', 'kg', 'mg', 'un')),
  audience text,
  features text[] not null default '{}',
  benefits text[] not null default '{}',
  usage_instructions text not null default '',
  keywords text[] not null default '{}',
  attributes jsonb not null default '{}' check (jsonb_typeof(attributes) = 'object'),
  price numeric(12, 2) check (price > 0),
  promo_price numeric(12, 2) check (promo_price > 0),
  promo_ends_at timestamptz,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  is_new boolean not null default false,
  status public.product_status not null default 'draft',
  published_at timestamptz,
  view_count bigint not null default 0,
  ai_confidence numeric(4, 3) check (ai_confidence between 0 and 1),
  -- Campos que a IA marcou como incertos e ninguém confirmou ainda.
  review_fields text[] not null default '{}',
  ai_metadata jsonb not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_promo_below_price
    check (promo_price is null or (price is not null and promo_price < price))
);
create index products_status_idx on public.products (status, published_at desc);
create index products_brand_idx on public.products (brand_id);
create index products_category_idx on public.products (category_id);
create index products_subcategory_idx on public.products (subcategory_id);
create index products_barcode_idx on public.products (barcode) where barcode is not null;
create index products_name_trgm_idx on public.products
  using gin (public.normalize_text(name) extensions.gin_trgm_ops);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  kind public.image_kind not null default 'front',
  -- Bucket privado product-originals: arquivo intacto e cópia de trabalho reduzida.
  original_path text not null,
  work_path text not null,
  -- Bucket público product-images: preenchidos só quando alguém aceita a imagem.
  public_path text,
  thumb_path text,
  vertical_path text,
  is_enhanced boolean not null default false,
  alt text not null default '',
  is_primary boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);
create unique index product_images_one_primary on public.product_images (product_id) where is_primary;
create trigger product_images_updated_at before update on public.product_images
  for each row execute function public.set_updated_at();

-- ------------------------------------------------ Regras de categoria e marca
create function public.unique_slug(p_table text, p_base text, p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_base text := coalesce(nullif(p_base, ''), 'item');
  v_slug text := v_base;
  v_n integer := 1;
  v_taken boolean;
begin
  if p_table not in ('products', 'categories', 'brands') then
    raise exception 'tabela inválida';
  end if;
  -- Serializa a geração do mesmo slug entre transações concorrentes.
  perform pg_advisory_xact_lock(hashtext(p_table || ':' || v_base));
  loop
    execute format('select exists (select 1 from public.%I where slug = $1 and id <> $2)', p_table)
      into v_taken using v_slug, p_id;
    exit when not v_taken;
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;
  return v_slug;
end $$;

create function public.categories_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_parent public.categories;
begin
  new.name := trim(new.name);
  if new.parent_id is not null then
    select * into v_parent from public.categories where id = new.parent_id;
    if v_parent.parent_id is not null then
      raise exception 'Subcategorias não podem ter subcategorias.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.categories where parent_id = new.id and deleted_at is null) then
      raise exception 'Uma categoria com subcategorias não pode virar subcategoria.' using errcode = 'P0001';
    end if;
    if new.deleted_at is null and v_parent.deleted_at is not null then
      raise exception 'A categoria principal foi excluída.' using errcode = 'P0001';
    end if;
    new.attribute_set := v_parent.attribute_set;
  end if;
  if tg_op = 'INSERT' then
    new.slug := public.unique_slug('categories',
      public.slugify(coalesce(v_parent.name || ' ', '') || new.name), new.id);
  else
    new.slug := old.slug; -- links compartilhados continuam válidos após renomear
    if new.parent_id is distinct from old.parent_id and exists (
      select 1 from public.products p where p.category_id = new.id or p.subcategory_id = new.id) then
      raise exception 'Esta categoria tem produtos: mova-os antes de mudar o nível dela.' using errcode = 'P0001';
    end if;
    if new.deleted_at is not null and old.deleted_at is null then
      if exists (select 1 from public.categories where parent_id = new.id and deleted_at is null) then
        raise exception 'Exclua ou mova as subcategorias primeiro.' using errcode = 'P0001';
      end if;
      if exists (select 1 from public.products p where p.status <> 'archived'
                 and (p.category_id = new.id or p.subcategory_id = new.id)) then
        raise exception 'Existem produtos nesta categoria. Mova-os antes de excluir.' using errcode = 'P0001';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger categories_before_write before insert or update on public.categories
  for each row execute function public.categories_before_write();

create function public.categories_sync_children() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.attribute_set is distinct from old.attribute_set then
    update public.categories set attribute_set = new.attribute_set where parent_id = new.id;
  end if;
  return null;
end $$;
create trigger categories_sync_children after update on public.categories
  for each row execute function public.categories_sync_children();

create function public.brands_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.name := trim(new.name);
  if tg_op = 'INSERT' then
    new.slug := public.unique_slug('brands', public.slugify(new.name), new.id);
  else
    new.slug := old.slug;
    if new.deleted_at is not null and old.deleted_at is null and exists (
      select 1 from public.products p where p.brand_id = new.id and p.status <> 'archived') then
      raise exception 'Existem produtos desta marca. Altere-os antes de excluir.' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger brands_before_write before insert or update on public.brands
  for each row execute function public.brands_before_write();

-- Localiza a marca pelo nome normalizado ou a cria, sem duplicar.
create function public.ensure_brand(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if public.normalize_text(p_name) = '' then return null; end if;
  select id into v_id from public.brands
    where public.normalize_text(name) = public.normalize_text(p_name) and deleted_at is null;
  if v_id is null then
    insert into public.brands (name) values (p_name)
      on conflict do nothing returning id into v_id;
    if v_id is null then
      select id into v_id from public.brands
        where public.normalize_text(name) = public.normalize_text(p_name) and deleted_at is null;
    end if;
  end if;
  return v_id;
end $$;

-- ------------------------------------------------ Regras de produto
create function public.products_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_base text;
  v_size text;
begin
  -- Contagem de visualizações não é edição.
  if tg_op = 'UPDATE' and new.view_count is distinct from old.view_count
     and to_jsonb(new) - 'view_count' = to_jsonb(old) - 'view_count' then
    return new;
  end if;

  new.name := trim(new.name);
  new.barcode := nullif(trim(new.barcode), '');

  if auth.uid() is not null and not public.has_permission('publish') then
    if new.status = 'published' or (tg_op = 'UPDATE' and old.status = 'published') then
      raise exception 'Seu perfil não tem permissão para publicar ou alterar itens publicados.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.view_count := 0;
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.view_count := old.view_count;
    new.internal_code := coalesce(new.internal_code, old.internal_code);
  end if;

  if new.subcategory_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.subcategory_id and c.parent_id = new.category_id) then
    raise exception 'A subcategoria não pertence à categoria escolhida.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.categories c
             where c.id = new.category_id and c.parent_id is not null) then
    raise exception 'Escolha uma categoria principal.' using errcode = 'P0001';
  end if;

  if new.status = 'published' then
    if new.price is null then
      raise exception 'Informe o preço antes de publicar.' using errcode = 'P0001';
    end if;
    if new.category_id is null then
      raise exception 'Escolha a categoria antes de publicar.' using errcode = 'P0001';
    end if;
    if cardinality(new.review_fields) > 0 then
      raise exception 'Confirme os campos pendentes de revisão antes de publicar.' using errcode = 'P0001';
    end if;
    if (tg_op = 'INSERT' or old.status <> 'published') and not exists (
      select 1 from public.product_images i
      where i.product_id = new.id and i.public_path is not null) then
      raise exception 'Aceite ao menos uma imagem antes de publicar.' using errcode = 'P0001';
    end if;
  end if;

  -- O link acompanha o nome só até a primeira publicação; depois disso é permanente.
  if tg_op = 'INSERT' or (old.published_at is null
     and (new.name, new.size_value, new.size_unit)
         is distinct from (old.name, old.size_value, old.size_unit)) then
    v_base := public.slugify(new.name);
    if new.size_value is not null and new.size_unit is not null then
      v_size := public.slugify(trim_scale(new.size_value)::text || ' ' || new.size_unit);
      if position(v_size in v_base) = 0 then v_base := v_base || '-' || v_size; end if;
    end if;
    new.slug := public.unique_slug('products', v_base, new.id);
  else
    new.slug := old.slug;
  end if;

  if tg_op = 'INSERT' then
    new.published_at := null;
  else
    new.published_at := old.published_at;
  end if;
  if new.status = 'published' then
    new.published_at := coalesce(new.published_at, now());
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger products_before_write before insert or update on public.products
  for each row execute function public.products_before_write();

-- Itens publicados só podem ser alterados por quem publica, inclusive as fotos.
create function public.can_edit_product(p_product_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_staff() and (public.has_permission('publish') or not exists (
    select 1 from public.products p where p.id = p_product_id and p.status = 'published'));
$$;

-- Arquivos ficam em "{id do produto}/...": aplica a mesma regra ao armazenamento.
create function public.can_edit_product_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_staff() and (public.has_permission('publish') or not exists (
    select 1 from public.products p
    where p.id::text = split_part(p_path, '/', 1) and p.status = 'published'));
$$;

create function public.set_primary_image(p_image_id uuid) returns void
language plpgsql set search_path = '' as $$
declare v_product uuid;
begin
  select product_id into v_product from public.product_images where id = p_image_id;
  update public.product_images set is_primary = false where product_id = v_product and is_primary;
  update public.product_images set is_primary = true where id = p_image_id;
end $$;

-- ============================================================ Promoções e banners
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status public.promotion_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promotions_valid_period check (ends_at > starts_at)
);
create trigger promotions_updated_at before update on public.promotions
  for each row execute function public.set_updated_at();

create table public.promotion_products (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references public.promotions (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  promo_price numeric(12, 2) not null check (promo_price > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (promotion_id, product_id)
);
create index promotion_products_product_idx on public.promotion_products (product_id);

-- Grava a campanha e a lista de participantes em uma única transação.
create function public.save_promotion(
  p_id uuid, p_name text, p_starts_at timestamptz, p_ends_at timestamptz,
  p_status public.promotion_status, p_items jsonb
) returns uuid language plpgsql set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_bad text;
begin
  if v_id is null then
    insert into public.promotions (name, starts_at, ends_at, status)
      values (trim(p_name), p_starts_at, p_ends_at, p_status) returning id into v_id;
  else
    update public.promotions set name = trim(p_name), starts_at = p_starts_at,
      ends_at = p_ends_at, status = p_status where id = v_id;
    if not found then
      raise exception 'Promoção não encontrada ou sem permissão.' using errcode = 'P0001';
    end if;
  end if;
  select p.name into v_bad
    from jsonb_to_recordset(p_items) as i (product_id uuid, promo_price numeric)
    join public.products p on p.id = i.product_id
    where p.price is null or i.promo_price is null or i.promo_price >= p.price limit 1;
  if v_bad is not null then
    raise exception 'O preço promocional de "%" deve ser menor que o preço normal.', v_bad
      using errcode = 'P0001';
  end if;
  delete from public.promotion_products where promotion_id = v_id;
  insert into public.promotion_products (promotion_id, product_id, promo_price)
    select v_id, i.product_id, i.promo_price
    from jsonb_to_recordset(p_items) as i (product_id uuid, promo_price numeric);
  return v_id;
end $$;

create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text,
  desktop_path text not null,
  mobile_path text,
  -- Só caminhos internos ou https, para não aceitar javascript: e afins.
  link_url text check (link_url ~ '^(/([^/]|$)|https://)'),
  starts_at timestamptz,
  ends_at timestamptz,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint banners_valid_period check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create trigger banners_updated_at before update on public.banners
  for each row execute function public.set_updated_at();

-- ============================================================ Preço vigente
-- Única porta de saída de preços para o público: respeita publicação, datas e "ocultar preços".
create function public.product_pricing(p_product_id uuid)
returns table (price numeric, sale_price numeric, sale_ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.price, s.sale_price, s.ends_at
  from public.products p
  left join lateral (
    select o.sale_price, o.ends_at from (
      select p.promo_price as sale_price, p.promo_ends_at as ends_at
        where p.promo_price is not null and (p.promo_ends_at is null or p.promo_ends_at > now())
      union all
      select pp.promo_price, pr.ends_at
        from public.promotion_products pp
        join public.promotions pr on pr.id = pp.promotion_id
        where pp.product_id = p.id and pr.status = 'active' and now() >= pr.starts_at and now() < pr.ends_at
    ) o where o.sale_price < p.price order by o.sale_price limit 1
  ) s on true
  where p.id = p_product_id
    and (public.is_staff() or (p.status = 'published'
      and (select st.show_prices from public.store_settings st limit 1)));
$$;

-- ============================================================ Visualizações, IA e auditoria
create table public.product_views (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  session_id uuid not null,
  viewed_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, session_id, viewed_on)
);

-- Uma visita por produto, sessão e dia.
create function public.register_product_view(p_product_id uuid, p_session_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.product_views (product_id, session_id)
    select p.id, p_session_id from public.products p
    where p.id = p_product_id and p.status = 'published'
    on conflict do nothing;
  if found then
    update public.products set view_count = view_count + 1 where id = p_product_id;
  end if;
end $$;

create table public.ai_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  type public.ai_job_type not null,
  status public.ai_job_status not null default 'processing',
  product_id uuid references public.products (id) on delete set null,
  provider text not null default '',
  model text not null default '',
  input jsonb not null default '{}',
  output jsonb,
  error_message text,
  created_by uuid references public.profiles (id) on delete set null,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_jobs_created_idx on public.ai_processing_jobs (created_at desc);
create index ai_jobs_user_idx on public.ai_processing_jobs (created_by, created_at desc);
create trigger ai_jobs_updated_at before update on public.ai_processing_jobs
  for each row execute function public.set_updated_at();

-- Verifica acesso e limites e abre o registro na mesma transação.
create function public.start_ai_job(
  p_type public.ai_job_type, p_product_id uuid, p_provider text, p_model text, p_input jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_settings public.store_settings;
  v_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('fiorenzza:ai_jobs'));
  select * into v_settings from public.store_settings limit 1;
  update public.ai_processing_jobs
    set status = 'failed', error_message = 'Processamento interrompido.', finished_at = now()
    where status = 'processing' and created_at < now() - interval '10 minutes';
  if (select count(*) from public.ai_processing_jobs
      where created_by = auth.uid() and created_at > now() - interval '1 hour')
     >= v_settings.ai_hourly_limit_per_user then
    raise exception 'Limite de uso da IA por hora atingido. Tente novamente mais tarde.' using errcode = 'P0429';
  end if;
  if (select count(*) from public.ai_processing_jobs where created_at > now() - interval '1 day')
     >= v_settings.ai_daily_limit then
    raise exception 'Limite diário de uso da IA atingido.' using errcode = 'P0429';
  end if;
  insert into public.ai_processing_jobs (type, product_id, provider, model, input, created_by)
    values (p_type, p_product_id, p_provider, p_model, coalesce(p_input, '{}'), auth.uid())
    returning id into v_id;
  return v_id;
end $$;

create function public.finish_ai_job(p_id uuid, p_ok boolean, p_output jsonb, p_error text) returns void
language sql security definer set search_path = '' as $$
  update public.ai_processing_jobs
  set status = (case when p_ok then 'succeeded' else 'failed' end)::public.ai_job_status,
      output = p_output, error_message = left(p_error, 1000), finished_at = now()
  where id = p_id and created_by = auth.uid() and status = 'processing';
$$;

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  label text,
  changes jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create function public.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  v_new jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  v_changes jsonb := '{}';
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('de', v_old -> n.key, 'para', n.value)), '{}')
      into v_changes from jsonb_each(v_new) n
      where n.value is distinct from v_old -> n.key and n.key not in ('updated_at', 'view_count');
    if v_changes = '{}' then return null; end if;
  end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, label, changes)
  values ((select p.id from public.profiles p where p.id = auth.uid()), lower(tg_op), tg_table_name,
    (v_row ->> 'id')::uuid,
    coalesce(v_row ->> 'name', v_row ->> 'title', v_row ->> 'email', v_row ->> 'store_name'), v_changes);
  return null;
end $$;

create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.write_audit();
create trigger audit_categories after insert or update or delete on public.categories
  for each row execute function public.write_audit();
create trigger audit_brands after insert or update or delete on public.brands
  for each row execute function public.write_audit();
create trigger audit_promotions after insert or update or delete on public.promotions
  for each row execute function public.write_audit();
create trigger audit_banners after insert or update or delete on public.banners
  for each row execute function public.write_audit();
create trigger audit_settings after update on public.store_settings
  for each row execute function public.write_audit();
create trigger audit_profiles after insert or update or delete on public.profiles
  for each row execute function public.write_audit();

-- ============================================================ Visões e consultas
create view public.catalog_products with (security_invoker = on) as
select p.id, p.slug, p.name, p.short_description, p.description, p.size_value, p.size_unit,
  p.audience, p.features, p.benefits, p.usage_instructions, p.attributes,
  p.is_available, p.is_featured, p.is_new, p.view_count, p.published_at, p.updated_at,
  p.brand_id, b.name as brand_name, b.slug as brand_slug,
  p.category_id, c.name as category_name, c.slug as category_slug, c.attribute_set,
  p.subcategory_id, sc.name as subcategory_name, sc.slug as subcategory_slug,
  pr.price, pr.sale_price, coalesce(pr.sale_price, pr.price) as effective_price, pr.sale_ends_at,
  i.public_path as image_path, i.thumb_path,
  public.normalize_text(concat_ws(' ', p.name, b.name, c.name, sc.name, p.short_description,
    p.audience, array_to_string(p.keywords, ' '),
    trim_scale(p.size_value)::text || lower(p.size_unit))) as search_doc
from public.products p
left join public.brands b on b.id = p.brand_id
left join public.categories c on c.id = p.category_id
left join public.categories sc on sc.id = p.subcategory_id
left join lateral public.product_pricing(p.id) pr on true
left join lateral (
  select pi.public_path, pi.thumb_path from public.product_images pi
  where pi.product_id = p.id and pi.public_path is not null
  order by pi.is_primary desc, pi.sort_order, pi.created_at limit 1
) i on true
where p.status = 'published';

create view public.admin_products with (security_invoker = on) as
select p.*, b.name as brand_name, c.name as category_name, sc.name as subcategory_name,
  pr.sale_price, coalesce(pr.sale_price, pr.price) as effective_price,
  i.thumb_path, i.public_path as image_path,
  public.normalize_text(concat_ws(' ', p.name, b.name, p.internal_code, p.barcode)) as search_doc
from public.products p
left join public.brands b on b.id = p.brand_id
left join public.categories c on c.id = p.category_id
left join public.categories sc on sc.id = p.subcategory_id
left join lateral public.product_pricing(p.id) pr on true
left join lateral (
  select pi.public_path, pi.thumb_path from public.product_images pi
  where pi.product_id = p.id and pi.public_path is not null
  order by pi.is_primary desc, pi.sort_order, pi.created_at limit 1
) i on true;

create function public.dashboard_stats() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'total', count(*) filter (where p.status <> 'archived'),
    'published', count(*) filter (where p.status = 'published'),
    'pending', count(*) filter (where p.status = 'pending_review'),
    'on_sale', count(*) filter (where p.status = 'published' and p.sale_price is not null),
    'unavailable', count(*) filter (where p.status <> 'archived' and not p.is_available),
    'categories', (select count(*) from public.categories c where c.deleted_at is null and c.parent_id is null),
    'subcategories', (select count(*) from public.categories c where c.deleted_at is null and c.parent_id is not null))
  from public.admin_products p;
$$;

create function public.find_duplicate_products(
  p_name text, p_brand_id uuid, p_size_value numeric, p_size_unit text, p_barcode text, p_exclude uuid
) returns table (id uuid, name text, internal_code text, status public.product_status, reason text)
language sql stable set search_path = '' as $$
  select p.id, p.name, p.internal_code, p.status,
    case when p.barcode = nullif(p_barcode, '') then 'Mesmo código de barras'
         else 'Nome, marca e volume semelhantes' end
  from public.products p
  where p.id is distinct from p_exclude and p.status <> 'archived' and (
    p.barcode = nullif(p_barcode, '')
    or (extensions.similarity(public.normalize_text(p.name), public.normalize_text(p_name)) >= 0.55
        and (p.brand_id is null or p_brand_id is null or p.brand_id = p_brand_id)
        and (p.size_value is null or p_size_value is null
             or (p.size_value = p_size_value and p.size_unit is not distinct from p_size_unit))))
  order by (p.barcode = nullif(p_barcode, '')) desc nulls last,
    extensions.similarity(public.normalize_text(p.name), public.normalize_text(p_name)) desc
  limit 5;
$$;

-- ============================================================ Row Level Security
alter table public.profiles enable row level security;
alter table public.store_settings enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.promotions enable row level security;
alter table public.promotion_products enable row level security;
alter table public.banners enable row level security;
alter table public.product_views enable row level security;
alter table public.ai_processing_jobs enable row level security;
alter table public.audit_logs enable row level security;

create policy "perfil próprio ou admin" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "função própria ou admin" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "público lê configurações" on public.store_settings for select to anon using (true);
create policy "equipe lê configurações" on public.store_settings for select to authenticated using (public.is_staff());
create policy "admin altera configurações" on public.store_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "público lê categorias ativas" on public.categories for select to anon
  using (is_active and deleted_at is null);
create policy "equipe lê categorias" on public.categories for select to authenticated using (public.is_staff());
create policy "cria categorias" on public.categories for insert to authenticated
  with check (public.has_permission('catalog'));
create policy "altera categorias" on public.categories for update to authenticated
  using (public.has_permission('catalog')) with check (public.has_permission('catalog'));

create policy "público lê marcas ativas" on public.brands for select to anon
  using (is_active and deleted_at is null);
create policy "equipe lê marcas" on public.brands for select to authenticated using (public.is_staff());
create policy "cria marcas" on public.brands for insert to authenticated
  with check (public.has_permission('catalog'));
create policy "altera marcas" on public.brands for update to authenticated
  using (public.has_permission('catalog')) with check (public.has_permission('catalog'));

create policy "público lê publicados" on public.products for select to anon
  using (status = 'published' and (is_available or public.shows_unavailable()));
create policy "equipe lê produtos" on public.products for select to authenticated using (public.is_staff());
create policy "equipe cria produtos" on public.products for insert to authenticated with check (public.is_staff());
create policy "equipe altera produtos" on public.products for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "equipe descarta rascunhos nunca publicados" on public.products for delete to authenticated
  using (public.is_staff() and status in ('draft', 'pending_review') and published_at is null);

create policy "público lê imagens aceitas" on public.product_images for select to anon
  using (public_path is not null and exists (select 1 from public.products p where p.id = product_id));
create policy "equipe lê imagens" on public.product_images for select to authenticated using (public.is_staff());
create policy "equipe cria imagens" on public.product_images for insert to authenticated
  with check (public.can_edit_product(product_id));
create policy "equipe altera imagens" on public.product_images for update to authenticated
  using (public.can_edit_product(product_id)) with check (public.can_edit_product(product_id));
create policy "equipe remove imagens" on public.product_images for delete to authenticated
  using (public.can_edit_product(product_id));

create policy "equipe lê promoções" on public.promotions for select to authenticated using (public.is_staff());
create policy "gerencia promoções" on public.promotions for all to authenticated
  using (public.has_permission('marketing')) with check (public.has_permission('marketing'));
create policy "equipe lê participantes" on public.promotion_products for select to authenticated using (public.is_staff());
create policy "gerencia participantes" on public.promotion_products for all to authenticated
  using (public.has_permission('marketing')) with check (public.has_permission('marketing'));

create policy "público lê banners vigentes" on public.banners for select to anon
  using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy "equipe lê banners" on public.banners for select to authenticated using (public.is_staff());
create policy "gerencia banners" on public.banners for all to authenticated
  using (public.has_permission('marketing')) with check (public.has_permission('marketing'));

create policy "equipe lê visualizações" on public.product_views for select to authenticated using (public.is_staff());
create policy "lê os próprios processamentos ou admin" on public.ai_processing_jobs for select to authenticated
  using (public.is_admin() or (public.is_staff() and created_by = auth.uid()));
create policy "admin lê auditoria" on public.audit_logs for select to authenticated using (public.is_admin());

-- ============================================================ Privilégios
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Público: só colunas públicas. Preço, código interno, código de barras e dados de IA ficam fora.
grant select on public.catalog_products to anon;
grant select (id, slug, name, short_description, description, size_value, size_unit, audience,
  features, benefits, usage_instructions, keywords, attributes, is_available, is_featured, is_new,
  status, view_count, published_at, updated_at, brand_id, category_id, subcategory_id)
  on public.products to anon;
grant select (id, product_id, public_path, thumb_path, alt, is_primary, sort_order, created_at)
  on public.product_images to anon;
grant select (id, parent_id, name, slug, attribute_set, sort_order, is_active, deleted_at)
  on public.categories to anon;
grant select (id, name, slug, is_active, deleted_at) on public.brands to anon;
grant select on public.banners to anon;
grant select (id, store_name, tagline, logo_path, favicon_path, phone, whatsapp, instagram, address,
  opening_hours, colors, whatsapp_message, show_prices, show_unavailable, updated_at)
  on public.store_settings to anon;

-- Equipe: o RLS acima decide quem faz o quê.
grant select on public.admin_products, public.product_views, public.ai_processing_jobs,
  public.audit_logs to authenticated;
grant select on public.profiles, public.user_roles, public.staff_profiles to authenticated;
grant select, update on public.store_settings to authenticated;
grant execute on function public.has_role(uuid, public.app_role),
  public.set_staff_access(uuid, public.app_role, boolean, text[], text) to authenticated;
grant select, insert, update on public.categories, public.brands to authenticated;
grant select, insert, update, delete on public.products, public.product_images,
  public.promotions, public.promotion_products, public.banners to authenticated;
grant usage on sequence public.product_code_seq to authenticated;

grant execute on function public.normalize_text(text), public.product_pricing(uuid),
  public.shows_unavailable(), public.is_staff(), public.register_product_view(uuid, uuid)
  to anon, authenticated;
grant execute on function public.slugify(text), public.is_admin(), public.has_permission(text),
  public.can_edit_product(uuid), public.can_edit_product_file(text), public.ensure_brand(text), public.set_primary_image(uuid),
  public.save_promotion(uuid, text, timestamptz, timestamptz, public.promotion_status, jsonb),
  public.start_ai_job(public.ai_job_type, uuid, text, text, jsonb),
  public.finish_ai_job(uuid, boolean, jsonb, text), public.dashboard_stats(),
  public.find_duplicate_products(text, uuid, numeric, text, text, uuid)
  to authenticated;

-- ============================================================ Armazenamento
-- Buckets são configurados pelas ferramentas de armazenamento do Lovable Cloud.

create policy "equipe lê arquivos do catálogo" on storage.objects for select to authenticated
  using (bucket_id in ('product-originals', 'product-images', 'banners', 'brand-identity') and public.is_staff());
create policy "equipe envia fotos" on storage.objects for insert to authenticated
  with check (bucket_id in ('product-originals', 'product-images') and public.can_edit_product_file(name));
create policy "equipe remove fotos" on storage.objects for delete to authenticated
  using (bucket_id in ('product-originals', 'product-images') and public.can_edit_product_file(name));
create policy "marketing envia banners" on storage.objects for insert to authenticated
  with check (bucket_id = 'banners' and public.has_permission('marketing'));
create policy "marketing remove banners" on storage.objects for delete to authenticated
  using (bucket_id = 'banners' and public.has_permission('marketing'));
create policy "admin envia identidade" on storage.objects for insert to authenticated
  with check (bucket_id = 'brand-identity' and public.is_admin());
create policy "admin remove identidade" on storage.objects for delete to authenticated
  using (bucket_id = 'brand-identity' and public.is_admin());

-- ============================================================ Categorias iniciais
with roots as (
  insert into public.categories (name, attribute_set, sort_order) values
    ('Perfumes', 'perfume', 1), ('Maquiagens', 'makeup', 2), ('Skincare', 'skincare', 3),
    ('Cuidados capilares', 'hair', 4), ('Cuidados corporais', 'body', 5),
    ('Kits e presentes', 'generic', 6), ('Acessórios', 'generic', 7), ('Outros', 'generic', 8)
  returning id
) select count(*) from roots;

insert into public.categories (parent_id, name, sort_order)
select c.id, s.name, s.ord
from (values
  ('Perfumes', array['Masculinos', 'Femininos', 'Unissex', 'Body splash', 'Kits de perfumes']),
  ('Maquiagens', array['Rosto', 'Olhos', 'Lábios', 'Sobrancelhas', 'Pincéis e acessórios']),
  ('Skincare', array['Limpeza facial', 'Hidratantes', 'Séruns', 'Protetores solares', 'Máscaras faciais']),
  ('Cuidados capilares', array['Shampoo', 'Condicionador', 'Máscaras', 'Finalizadores', 'Óleos capilares']),
  ('Cuidados corporais', array['Hidratantes', 'Sabonetes', 'Óleos corporais', 'Esfoliantes'])
) as v (root, subs)
join public.categories c on c.name = v.root and c.parent_id is null
cross join lateral unnest(v.subs) with ordinality as s (name, ord);

notify pgrst, 'reload schema';
