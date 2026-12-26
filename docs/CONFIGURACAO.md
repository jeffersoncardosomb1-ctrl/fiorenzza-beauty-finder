# Colocar o catálogo no ar

O código está completo, mas o banco e as chaves são gerenciados pelo Lovable e precisam ser ativados por lá. Até isso acontecer, o público vê "Nosso catálogo está quase pronto" e o painel mostra o que falta.

## 1. Banco de dados

1. No editor do Lovable, ative o **Lovable Cloud**.
2. Envie esta mensagem no chat:

   > Aplique o conteúdo de `docs/database/schema.sql` como uma única migração, exatamente como está, sem alterar políticas, permissões, funções ou nomes. Não crie telas nem mude o código do aplicativo.

3. Nas configurações de autenticação, **desative o cadastro público** de usuários. Mesmo que fique ativo, contas novas nascem sem acesso ao painel.
4. Inclua `https://SEU-DOMINIO/admin/nova-senha` nos endereços de redirecionamento, para a recuperação de senha funcionar.

O arquivo foi escrito para um banco vazio e deve ser executado uma vez só. Mudanças posteriores no esquema devem ser pedidas ao Lovable.

## 2. Primeiro administrador

1. Crie seu usuário (e-mail e senha) na área de usuários do Lovable Cloud.
2. Execute no editor SQL, com o seu e-mail:

   ```sql
   select public.promote_admin('seu-email@exemplo.com');
   ```

3. Entre em `/admin`. As demais contas são criadas em **Configurações > Equipe**.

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
