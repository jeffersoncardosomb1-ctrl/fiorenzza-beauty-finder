# Colocar o catálogo no ar

O Lovable Cloud está conectado e a estrutura do catálogo foi aplicada. O cadastro público está bloqueado e a entrada por e-mail e senha está habilitada. Não reaplique o esquema inicial.

## 1. Banco de dados

As tabelas, permissões e regras do catálogo já foram preparadas. A reserva do primeiro administrador é privada: visitantes não podem lê-la, alterá-la ou conceder funções a si mesmos.

Os endereços do Lovable são gerenciados automaticamente. Se usar outro domínio, confira os endereços de redirecionamento em **Mais → Usuários → Configurações → Avançado**, incluindo o caminho `/admin/nova-senha`.

O arquivo foi escrito para um banco vazio e deve ser executado uma vez só. Mudanças posteriores no esquema devem ser pedidas ao Lovable.

## 2. Primeiro administrador

1. No editor, abra **Mais → Usuários → Adicionar usuário → Criar novo usuário**.
2. Use **jeffersoncardosomb@gmail.com** e defina uma senha forte com pelo menos 10 caracteres. Não envie a senha pelo chat.
3. A conta confirmada desse e-mail recebe automaticamente o primeiro acesso administrativo. A reserva só pode ser consumida uma vez; outras contas permanecem sem acesso.
4. Entre em `/admin/entrar` usando o e-mail e a senha criados. Não é necessário executar `promote_admin` ou qualquer comando de promoção.

As funções administrativas ficam separadas dos dados pessoais. As mudanças de acesso são verificadas pelo banco e o último administrador ativo não pode ser removido.

### Armazenamento pendente

`product-originals` foi criado como privado, com limite de 15 MB. A configuração do workspace bloqueou a criação de `product-images`, `banners` e `brand-identity` como públicos. Um proprietário ou administrador do workspace precisa permitir buckets públicos em **Settings → Data**; depois, solicite novamente a criação dos três buckets. Não foram criados como privados e as políticas existentes não foram alteradas por essa configuração de armazenamento.

## 3. Inteligência artificial

| Secret | Para quê | Obrigatório |
| --- | --- | --- |
| `LOVABLE_API_KEY` | Análise de fotos, textos e recorte. O Lovable cria ao ativar o Lovable AI. | Sim, para usar IA |
| `REMOVE_BG_API_KEY` | Recorte pelo remove.bg, mais preciso em vidro e contornos finos. Tem custo próprio. | Não |
| `SUPABASE_SERVICE_ROLE_KEY` | Criar contas da equipe pelo painel. | Só para isso |

Opcionais: `AI_VISION_MODEL` (padrão `google/gemini-3.7-flash`) e `AI_IMAGE_MODEL` (padrão `google/gemini-3.1-flash-image`).

Os secrets ficam somente no backend. Nunca use o prefixo `VITE_` neles.

## 4. Antes de divulgar

- **Configurações > Loja**: WhatsApp (ativa os botões), Instagram, endereço e horário.
- Teste a análise e o recorte com três ou quatro produtos reais.
- Baixe o QR Code já no domínio definitivo: ele aponta para o endereço em que o painel está aberto.

## Como funciona

**Fotos.** A embalagem publicada é sempre feita dos pixels da fotografia. A IA só indica o que é fundo; recorte, luz, nitidez, sombra e enquadramento são feitos no navegador. A original fica em um bucket privado.

**Campos pendentes.** Todo fato que a IA não declarou ter lido na embalagem fica destacado e bloqueia a publicação até alguém confirmar ou corrigir. O banco impõe a mesma regra.

**Permissões.** Operadores cadastram e editam rascunhos. Publicar, gerenciar categorias e marcas, e gerenciar promoções e banners são permissões concedidas uma a uma.

**Integração futura.** `products.external_ref` guarda a chave do item no sistema de vendas. Nada a utiliza hoje.

## Funções de backend

| Rota | Função |
| --- | --- |
| `POST /api/analyze-product` | Lê as fotos e devolve os dados estruturados |
| `POST /api/enhance-product-image` | Separa o produto do fundo |
| `POST /api/generate-product-description` | Escreve os textos a partir dos dados do cadastro |
| `POST /api/team` | Cria contas (só administradores) |
| `GET /api/ai-status` | Informa ao painel o que está configurado |

Todas exigem sessão ativa da equipe. As três de IA aplicam os limites de uso e registram cada chamada em `ai_processing_jobs`.
