import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useMe } from "@/components/admin/auth-context";
import { ImagePicker } from "@/components/admin/image-picker";
import {
  BusyButton,
  Empty,
  Loading,
  nativeSelect,
  Notice,
  PageHeader,
  Panel,
  QueryError,
  useAction,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { aiStatusQuery, callApi, removeFiles, settingsQuery, upload } from "@/lib/admin";
import { formatDateTime, instagramHandle, isHexColor, whatsappNumber } from "@/lib/format";
import { downloadBlob } from "@/lib/images";
import { db, publicUrl } from "@/lib/supabase";
import type { AdminSettings, Permission, Profile, StoreColors } from "@/lib/types";
import { brandColors, FIORENZZA_COLORS } from "@/lib/branding";
import brandAsset from "@/assets/fiorenzza-logo-lisa.png.asset.json";

export const Route = createFileRoute("/admin/configuracoes")({ component: SettingsPage });

function SettingsPage() {
  const { isAdmin } = useMe();
  const { data, isPending, error, refetch } = useQuery(settingsQuery);
  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isPending) return <Loading />;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Configurações" />
      <Tabs defaultValue={isAdmin ? "loja" : "qrcode"}>
        <TabsList className="mb-6 h-auto w-full justify-start gap-1 overflow-x-auto rounded-none border-b bg-transparent p-0 scrollbar-none">
          {[
            ...(isAdmin
              ? [
                  ["loja", "Loja"],
                  ["aparencia", "Aparência"],
                ]
              : []),
            ["qrcode", "QR Code"],
            ...(isAdmin
              ? [
                  ["equipe", "Equipe"],
                  ["ia", "IA"],
                  ["auditoria", "Auditoria"],
                ]
              : []),
            ["conta", "Minha conta"],
          ].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value!}
              className="h-11 rounded-none border-b-2 border-transparent px-4 shadow-none! data-[state=active]:border-gold data-[state=active]:bg-transparent"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {isAdmin && (
          <>
            <TabsContent value="loja">
              <StoreForm settings={data} />
            </TabsContent>
            <TabsContent value="aparencia">
              <LookForm settings={data} />
            </TabsContent>
            <TabsContent value="equipe">
              <Team />
            </TabsContent>
            <TabsContent value="ia">
              <AiTab settings={data} />
            </TabsContent>
            <TabsContent value="auditoria">
              <Audit />
            </TabsContent>
          </>
        )}
        <TabsContent value="qrcode">
          <QrCode />
        </TabsContent>
        <TabsContent value="conta">
          <Account />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const useSave = (settings: AdminSettings) =>
  useAction(
    async (values: Partial<AdminSettings>) => {
      const { data } = await db()
        .from("store_settings")
        .update(values)
        .eq("id", settings.id)
        .select("id")
        .throwOnError();
      if (!data?.length) throw new Error("Só administradores podem alterar as configurações.");
    },
    { success: "Configurações salvas.", keys: ["settings"] },
  );

function TextField({
  label,
  value,
  onChange,
  hint,
  error,
  multiline,
  ...props
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: ReactNode;
  error?: string | false | undefined;
  multiline?: boolean;
  className?: string;
  inputMode?: "tel";
  required?: boolean;
}) {
  const id = `f-${label}`;
  const { className, ...rest } = props;
  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <Textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      )}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

function StoreForm({ settings }: { settings: AdminSettings }) {
  const [f, setF] = useState({
    store_name: settings.store_name,
    tagline: settings.tagline,
    phone: settings.phone ?? "",
    whatsapp: settings.whatsapp ?? "",
    instagram: settings.instagram ?? "",
    address: settings.address ?? "",
    opening_hours: settings.opening_hours ?? "",
    whatsapp_message: settings.whatsapp_message,
    show_prices: settings.show_prices,
    show_unavailable: settings.show_unavailable,
  });
  const save = useSave(settings);
  const text = (key: Exclude<keyof typeof f, "show_prices" | "show_unavailable">) => ({
    value: f[key],
    onChange: (v: string) => setF((s) => ({ ...s, [key]: v })),
  });
  const whatsappBad = !!f.whatsapp.trim() && !whatsappNumber(f.whatsapp);
  const instagramBad = !!f.instagram.trim() && !instagramHandle(f.instagram);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const empty = (v: string) => v.trim() || null;
    save.mutate({
      ...f,
      store_name: f.store_name.trim(),
      tagline: f.tagline.trim(),
      phone: empty(f.phone),
      whatsapp: empty(f.whatsapp),
      instagram: instagramHandle(f.instagram),
      address: empty(f.address),
      opening_hours: empty(f.opening_hours),
    });
  };
  return (
    <form onSubmit={submit} className="space-y-6">
      <Panel>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Nome da loja" required {...text("store_name")} />
          <TextField
            label="Frase de apresentação"
            hint="Usada na página inicial e nos buscadores."
            {...text("tagline")}
          />
          <TextField
            label="WhatsApp"
            inputMode="tel"
            hint="Com DDD. Ativa os botões de WhatsApp do catálogo."
            error={whatsappBad && "Informe DDD e número."}
            {...text("whatsapp")}
          />
          <TextField label="Telefone" inputMode="tel" {...text("phone")} />
          <TextField
            label="Instagram"
            hint="Nome de usuário ou link do perfil."
            error={instagramBad && "Perfil inválido."}
            {...text("instagram")}
          />
          <TextField label="Endereço" multiline {...text("address")} />
          <TextField label="Horário de atendimento" multiline {...text("opening_hours")} />
          <TextField
            label="Mensagem padrão do WhatsApp"
            multiline
            hint="[nome] e [link do produto] são substituídos automaticamente."
            {...text("whatsapp_message")}
          />
        </div>
      </Panel>
      <Panel>
        <div className="divide-y">
          {(
            [
              [
                "show_prices",
                "Exibir preços no catálogo",
                "Sem preços, o cliente vê “Consulte o preço”.",
              ],
              [
                "show_unavailable",
                "Exibir produtos indisponíveis",
                "Eles aparecem identificados como indisponíveis.",
              ],
            ] as const
          ).map(([key, label, hint]) => (
            <label key={key} className="flex items-center justify-between gap-4 py-3">
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">{hint}</span>
              </span>
              <Switch checked={f[key]} onCheckedChange={(v) => setF((s) => ({ ...s, [key]: v }))} />
            </label>
          ))}
        </div>
      </Panel>
      <BusyButton
        type="submit"
        busy={save.isPending}
        disabled={!f.store_name.trim() || whatsappBad || instagramBad}
      >
        Salvar configurações
      </BusyButton>
    </form>
  );
}

const DEFAULT_COLORS = FIORENZZA_COLORS;
const COLOR_LABEL: Record<keyof StoreColors, string> = {
  ivory: "Marfim (fundo)",
  beige: "Bege (linhas)",
  gold: "Dourado (detalhes)",
  black: "Preto (texto)",
  white: "Branco (cartões)",
};

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

function LookForm({ settings }: { settings: AdminSettings }) {
  const [colors, setColors] = useState<StoreColors>(brandColors(settings.colors));
  const [logo, setLogo] = useState<File | null>(null);
  const [favicon, setFavicon] = useState<File | null>(null);
  const save = useSave(settings);
  const valid = Object.values(colors).every(isHexColor);
  const legible =
    valid &&
    contrast(colors.black, colors.ivory) >= 4.5 &&
    contrast(colors.black, colors.white) >= 4.5;
  const uploadAll = useAction(async () => {
    const [logoPath, faviconPath] = await Promise.all([
      logo ? upload("brand-identity", "logo", logo) : null,
      favicon ? upload("brand-identity", "favicon", favicon) : null,
    ]);
    await save.mutateAsync({
      colors,
      ...(logoPath ? { logo_path: logoPath } : {}),
      ...(faviconPath ? { favicon_path: faviconPath } : {}),
    });
    await removeFiles("brand-identity", [
      logoPath && settings.logo_path,
      faviconPath && settings.favicon_path,
    ]);
    setLogo(null);
    setFavicon(null);
  });
  const removeLogo = useAction(async () => {
    await save.mutateAsync({ logo_path: null });
    await removeFiles("brand-identity", [settings.logo_path]);
  });
  return (
    <div className="space-y-6">
      <Panel title="Logotipo e favicon">
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <ImagePicker
              label="Logotipo"
              hint="Logo oficial Fiorenzza Beauty. Você pode substituí-la por outra imagem de até 2 MB."
              currentUrl={publicUrl("brand-identity", settings.logo_path) || brandAsset.url}
              file={logo}
              onPick={setLogo}
              className="h-32 p-4"
            />
            {settings.logo_path && !logo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-1 h-9"
                onClick={() => removeLogo.mutate()}
              >
                Remover logotipo
              </Button>
            )}
          </div>
          <ImagePicker
            label="Favicon"
            hint="Imagem quadrada, PNG ou ICO."
            accept="image/png,image/x-icon,image/vnd.microsoft.icon"
            currentUrl={publicUrl("brand-identity", settings.favicon_path)}
            file={favicon}
            onPick={setFavicon}
            className="size-32 p-4"
          />
        </div>
      </Panel>
      <Panel
        title="Cores do catálogo"
        aside={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9"
            onClick={() => setColors(DEFAULT_COLORS)}
          >
            Restaurar paleta original
          </Button>
        }
      >
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
          {(Object.keys(COLOR_LABEL) as (keyof StoreColors)[]).map((key) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={`c-${key}`}>{COLOR_LABEL[key]}</Label>
              <div className="flex gap-2">
                <input
                  type="color"
                  aria-label={`Selecionar ${COLOR_LABEL[key]}`}
                  value={isHexColor(colors[key]) ? colors[key] : "#000000"}
                  onChange={(e) =>
                    setColors((c) => ({ ...c, [key]: e.target.value.toUpperCase() }))
                  }
                  className="h-10 w-12 border border-input bg-card p-1"
                />
                <Input
                  id={`c-${key}`}
                  maxLength={7}
                  value={colors[key]}
                  aria-invalid={!isHexColor(colors[key])}
                  onChange={(e) => setColors((c) => ({ ...c, [key]: e.target.value }))}
                />
              </div>
            </div>
          ))}
        </div>
        {valid && !legible && (
          <div className="mt-5">
            <Notice>
              O texto ficaria difícil de ler nesta combinação. Escureça a cor do texto ou clareie os
              fundos.
            </Notice>
          </div>
        )}
      </Panel>
      <BusyButton busy={uploadAll.isPending} disabled={!legible} onClick={() => uploadAll.mutate()}>
        Salvar aparência
      </BusyButton>
    </div>
  );
}

function QrCode() {
  const url = `${window.location.origin}/`;
  const [image, setImage] = useState<string | null>(null);
  const options = {
    margin: 3,
    errorCorrectionLevel: "Q" as const,
    color: { dark: "#221F20", light: "#FFFFFF" },
  };
  useEffect(() => {
    void QRCode.toDataURL(url, {
      margin: 3,
      errorCorrectionLevel: "Q",
      width: 480,
      color: { dark: "#221F20", light: "#FFFFFF" },
    }).then(setImage);
  }, [url]);
  const png = useAction(async () => {
    const data = await QRCode.toDataURL(url, { ...options, width: 2000 });
    downloadBlob(await (await fetch(data)).blob(), "qrcode-catalogo.png");
  });
  const svg = useAction(async () => {
    const text = await QRCode.toString(url, { ...options, type: "svg" });
    downloadBlob(new Blob([text], { type: "image/svg+xml" }), "qrcode-catalogo.svg");
  });
  return (
    <Panel title="QR Code do catálogo">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        {image && (
          <img
            src={image}
            alt={`QR Code para ${url}`}
            width={240}
            height={240}
            className="border"
          />
        )}
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Abre <span className="break-all text-foreground">{url}</span>. Baixe estando no endereço
            definitivo da loja: o código aponta para o endereço em que o painel está aberto.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => png.mutate()}>
              <Download /> Baixar PNG
            </Button>
            <Button variant="outline" onClick={() => svg.mutate()}>
              <Download /> Baixar SVG para impressão
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

const PERMISSION_LABEL: Record<Permission, string> = {
  publish: "Publicar e alterar itens publicados",
  catalog: "Gerenciar categorias e marcas",
  marketing: "Gerenciar promoções e banners",
};
const PERMISSIONS = Object.keys(PERMISSION_LABEL) as Permission[];

function PermissionList({
  value,
  onChange,
}: {
  value: Permission[];
  onChange: (v: Permission[]) => void;
}) {
  return (
    <div className="space-y-1">
      {PERMISSIONS.map((p) => (
        <label key={p} className="flex min-h-9 items-center gap-3 text-sm">
          <Checkbox
            checked={value.includes(p)}
            onCheckedChange={(on) =>
              onChange(on === true ? [...value, p] : value.filter((x) => x !== p))
            }
          />
          {PERMISSION_LABEL[p]}
        </label>
      ))}
    </div>
  );
}

function Team() {
  const { profile: me } = useMe();
  const ai = useQuery(aiStatusQuery);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["team"],
    queryFn: async () => {
      const { data: rows } = await db()
        .from("staff_profiles")
        .select("*")
        .order("created_at")
        .throwOnError();
      return rows as Profile[];
    },
  });
  const update = useAction(
    ({ id, ...values }: Partial<Profile> & { id: string }) =>
      Promise.resolve(db().rpc("set_staff_access", {
        p_id: id,
        ...(values.role !== undefined ? { p_role: values.role } : {}),
        ...(values.is_active !== undefined ? { p_is_active: values.is_active } : {}),
        ...(values.permissions !== undefined ? { p_permissions: values.permissions } : {}),
        ...(values.full_name !== undefined ? { p_full_name: values.full_name } : {}),
      }).throwOnError()),
    { success: "Acesso atualizado.", keys: ["team", "profile"] },
  );
  const blank = {
    full_name: "",
    email: "",
    password: "",
    role: "operator" as Profile["role"],
    permissions: [] as Permission[],
  };
  const [draft, setDraft] = useState(blank);
  const create = useAction(() => callApi("team", draft), {
    success: "Conta criada.",
    keys: ["team"],
    onSuccess: () => setDraft(blank),
  });
  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isPending) return <Loading />;
  return (
    <div className="space-y-6">
      <Panel title="Equipe">
        <ul className="divide-y">
          {data.map((p) => (
            <li key={p.id} className="py-4 first:pt-0">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="truncate font-medium">{p.full_name || p.email}</p>
                  <p className="truncate text-sm text-muted-foreground">{p.email}</p>
                </div>
                <select
                  aria-label={`Função de ${p.email}`}
                  className={`${nativeSelect} w-40`}
                  disabled={p.id === me.id}
                  value={p.role}
                  onChange={(e) =>
                    update.mutate({ id: p.id, role: e.target.value as Profile["role"] })
                  }
                >
                  <option value="admin">Administrador</option>
                  <option value="operator">Operador</option>
                </select>
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={p.is_active}
                    disabled={p.id === me.id}
                    onCheckedChange={(is_active) => update.mutate({ id: p.id, is_active })}
                  />
                  {p.is_active ? "Ativo" : "Sem acesso"}
                </label>
              </div>
              {p.role === "operator" && p.is_active && (
                <div className="mt-2">
                  <PermissionList
                    value={p.permissions}
                    onChange={(permissions) => update.mutate({ id: p.id, permissions })}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Nova conta">
        {ai.data && !ai.data.canCreateUsers ? (
          <Notice title="Criação de contas pelo painel indisponível">
            Falta o secret <code>SUPABASE_SERVICE_ROLE_KEY</code> no backend. Você ainda pode criar
            o usuário na autenticação do Lovable Cloud e ativá-lo aqui.
          </Notice>
        ) : (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="t-name">Nome</Label>
                <Input
                  id="t-name"
                  required
                  minLength={2}
                  value={draft.full_name}
                  onChange={(e) => setDraft({ ...draft, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="t-email">E-mail</Label>
                <Input
                  id="t-email"
                  type="email"
                  required
                  autoComplete="off"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="t-pass">Senha provisória</Label>
                <Input
                  id="t-pass"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={draft.password}
                  onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Mínimo de 10 caracteres. A pessoa pode trocá-la em Minha conta.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="t-role">Função</Label>
                <select
                  id="t-role"
                  className={nativeSelect}
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value as Profile["role"] })}
                >
                  <option value="operator">Operador</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
            </div>
            {draft.role === "operator" && (
              <div>
                <p className="mb-1 text-sm font-medium">
                  Além de cadastrar e editar rascunhos, pode
                </p>
                <PermissionList
                  value={draft.permissions}
                  onChange={(permissions) => setDraft({ ...draft, permissions })}
                />
              </div>
            )}
            <BusyButton type="submit" busy={create.isPending}>
              Criar conta
            </BusyButton>
          </form>
        )}
      </Panel>
    </div>
  );
}

const JOB_LABEL = {
  analyze_product: "Análise de fotos",
  enhance_image: "Tratamento de foto",
  generate_description: "Geração de textos",
};
const JOB_STATUS = { processing: "Em andamento", succeeded: "Concluído", failed: "Falhou" };
interface Job {
  id: string;
  type: keyof typeof JOB_LABEL;
  status: keyof typeof JOB_STATUS;
  model: string;
  error_message: string | null;
  created_at: string;
  products: { name: string } | null;
}

function AiTab({ settings }: { settings: AdminSettings }) {
  const status = useQuery(aiStatusQuery);
  const [hourly, setHourly] = useState(String(settings.ai_hourly_limit_per_user));
  const [daily, setDaily] = useState(String(settings.ai_daily_limit));
  const save = useSave(settings);
  const jobs = useQuery({
    queryKey: ["ai-jobs"],
    queryFn: async () => {
      const { data } = await db()
        .from("ai_processing_jobs")
        .select("id,type,status,model,error_message,created_at,products(name)")
        .order("created_at", { ascending: false })
        .limit(30)
        .throwOnError();
      return data as unknown as Job[];
    },
  });
  const valid = (v: string, max: number) => /^\d+$/.test(v) && Number(v) <= max;
  return (
    <div className="space-y-6">
      <Panel title="Conexão">
        {status.isError ? (
          <QueryError error={status.error} retry={() => void status.refetch()} />
        ) : status.isPending ? (
          <Loading />
        ) : (
          <dl className="divide-y text-sm">
            <div className="flex justify-between gap-4 py-3">
              <dt>Análise de fotos e textos</dt>
              <dd className={status.data.analysis ? "" : "text-destructive"}>
                {status.data.analysis ? "Lovable AI conectado" : "Não configurada"}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt>Tratamento de fotos</dt>
              <dd className={status.data.enhancement ? "" : "text-destructive"}>
                {status.data.enhancementProvider ?? "Não configurado"}
              </dd>
            </div>
          </dl>
        )}
      </Panel>
      <Panel title="Limites de uso">
        <form
          className="flex flex-wrap items-end gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({
              ai_hourly_limit_per_user: Number(hourly),
              ai_daily_limit: Number(daily),
            });
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="l-hour">Por pessoa, por hora</Label>
            <Input
              id="l-hour"
              inputMode="numeric"
              className="w-40"
              value={hourly}
              onChange={(e) => setHourly(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="l-day">Total da loja, em 24 horas</Label>
            <Input
              id="l-day"
              inputMode="numeric"
              className="w-40"
              value={daily}
              onChange={(e) => setDaily(e.target.value)}
            />
          </div>
          <BusyButton
            type="submit"
            busy={save.isPending}
            disabled={!valid(hourly, 1000) || !valid(daily, 10000)}
          >
            Salvar limites
          </BusyButton>
        </form>
      </Panel>
      <Panel title="Processamentos recentes">
        {jobs.isError ? (
          <QueryError error={jobs.error} retry={() => void jobs.refetch()} />
        ) : jobs.isPending ? (
          <Loading />
        ) : !jobs.data.length ? (
          <Empty title="Nenhum processamento ainda" />
        ) : (
          <ul className="divide-y text-sm">
            {jobs.data.map((j) => (
              <li key={j.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
                <span className="min-w-0 flex-1 basis-60">
                  {JOB_LABEL[j.type]}
                  <span className="block truncate text-muted-foreground">
                    {j.products?.name ?? "Produto descartado"}
                  </span>
                  {j.error_message && (
                    <span className="block text-destructive">{j.error_message}</span>
                  )}
                </span>
                <span className="text-right text-muted-foreground">
                  {JOB_STATUS[j.status]}
                  <span className="block text-xs">{formatDateTime(j.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

const ENTITY: Record<string, string> = {
  products: "Produto",
  categories: "Categoria",
  brands: "Marca",
  promotions: "Promoção",
  banners: "Banner",
  store_settings: "Configurações",
  profiles: "Acesso",
};
const ACTION: Record<string, string> = { insert: "criou", update: "alterou", delete: "excluiu" };

function Audit() {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["audit"],
    queryFn: async () => {
      const { data: rows } = await db()
        .from("audit_logs")
        .select("id,action,entity,label,changes,created_at,profiles(full_name,email)")
        .order("created_at", { ascending: false })
        .limit(50)
        .throwOnError();
      return rows as unknown as {
        id: string;
        action: string;
        entity: string;
        label: string | null;
        changes: Record<string, unknown>;
        created_at: string;
        profiles: { full_name: string; email: string } | null;
      }[];
    },
  });
  if (error) return <QueryError error={error} retry={() => void refetch()} />;
  if (isPending) return <Loading />;
  return (
    <Panel title="Últimas 50 alterações">
      <ul className="divide-y text-sm">
        {data.map((l) => (
          <li key={l.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
            <span className="min-w-0 flex-1 basis-60">
              {l.profiles?.full_name || l.profiles?.email || "Sistema"}{" "}
              {ACTION[l.action] ?? l.action}{" "}
              <span className="font-medium">
                {ENTITY[l.entity] ?? l.entity}
                {l.label ? `: ${l.label}` : ""}
              </span>
              {l.action === "update" && (
                <span className="block break-words text-xs text-muted-foreground">
                  Campos: {Object.keys(l.changes).join(", ")}
                </span>
              )}
            </span>
            <span className="text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Account() {
  const { profile } = useMe();
  const [password, setPassword] = useState("");
  const change = useAction(
    async () => {
      const { error } = await db().auth.updateUser({ password });
      if (error) throw error;
    },
    { success: "Senha alterada.", onSuccess: () => setPassword("") },
  );
  return (
    <Panel title={profile.full_name || profile.email}>
      <p className="mb-5 text-sm text-muted-foreground">
        {profile.email}, {profile.role === "admin" ? "administrador" : "operador"}
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="new-pass">Nova senha</Label>
          <Input
            id="new-pass"
            type="password"
            autoComplete="new-password"
            minLength={10}
            required
            className="w-64"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <BusyButton type="submit" busy={change.isPending}>
          Alterar senha
        </BusyButton>
      </form>
    </Panel>
  );
}
