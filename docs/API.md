# Documentação da API — mimi social

Esta documentação explica como funciona a API REST do **mimi social**, hospedada nas rotas `/api/*` do Next.js App Router na Vercel e integrada diretamente ao **Supabase** (Auth, PostgreSQL com Row Level Security e Storage).

---

## 1. Arquitetura e funcionamento

1. **Camada de entrada (`/api/*`)**: todas as rotas ficam em `src/app/api/` e utilizam os helpers em `src/lib/api-server.ts`.
2. **Autenticação dupla (Cookies ou Bearer JWT)**:
   - **Sessão no navegador**: lê automaticamente os cookies gerenciados pelo `@supabase/ssr` (`src/lib/supabase/server.ts`).
   - **Clientes externos (`curl`, mobile, scripts)**: aceita o cabeçalho `Authorization: Bearer <access_token>` obtido via `POST /api/auth/login` (ou `POST /api/auth/signup`).
3. **Segurança no banco (RLS)**: todas as consultas rodam com o cliente do usuário autenticado (ou papel `anon` para leitura pública), preservando integralmente as políticas de **Row Level Security (RLS)** do PostgreSQL no Supabase.
4. **Métricas na Vercel**: as rotas emitem métricas de uso e latência via `@vercel/functions` (`mimi.api.requests` e `mimi.api.duration_ms`).

### Formato padrão de resposta

Todas as rotas retornam JSON no mesmo envelope:

Sucesso:

```json
{
  "ok": true,
  "data": { }
}
```

Erro:

```json
{
  "ok": false,
  "error": {
    "code": "validation_error",
    "message": "Descrição legível do erro"
  }
}
```

---

## 2. Saúde do serviço

### `GET /api/health`
Verifica se a API está no ar e se as variáveis de ambiente do Supabase estão configuradas.

- **Autenticação**: não necessária.
- **Resposta `200`**:

```json
{
  "ok": true,
  "data": {
    "service": "mimi-social-api",
    "version": "1.0.0",
    "status": "ready",
    "supabaseConfigured": true,
    "timestamp": "2026-12-11T20:50:00.000Z"
  }
}
```

---

## 3. Autenticação e Sessão

### `GET /api/auth/session`
Retorna se há usuário autenticado, seus dados básicos (`id`, `email`) e o registro de `profiles`.

### `POST /api/auth/login`
Autentica com e-mail e senha no Supabase Auth e retorna `access_token` (para uso com `Authorization: Bearer <token>`), além de definir os cookies quando chamado no navegador.

- **Body**:

```json
{
  "email": "voce@exemplo.com",
  "password": "********"
}
```

- **Exemplo (`curl`)**:

```bash
curl -X POST https://mimi-social.vercel.app/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"voce@exemplo.com","password":"minha-senha-segura"}'
```

### `POST /api/auth/signup`
Cria uma nova conta validando `display_name` (1–50 caracteres), `handle` único (`[a-z0-9._]`, 3–24 caracteres) e `password` (mínimo 8 caracteres).

- **Body**:

```json
{
  "email": "voce@exemplo.com",
  "password": "minha-senha-segura",
  "display_name": "Mimi",
  "handle": "mimi.oficial"
}
```

### `POST /api/auth/logout`
Encerra a sessão atual no Supabase Auth.

### `POST /api/auth/oauth`
Gera a URL de redirecionamento OAuth para `google` ou `discord`, apontando o retorno para `/auth/callback`.

- **Body**:

```json
{
  "provider": "google",
  "next": "/"
}
```

---

## 4. Feed e Posts

### `GET /api/posts`
Lista o feed paginado por cursor (20 itens por página).

- **Query params**:
  - `tab`: `forYou` (padrão), `following` (exige autenticação) ou `latest`.
  - `cursor`: cursor retornado em `nextCursor` na página anterior.
- **Exemplo**:

```bash
curl "https://mimi-social.vercel.app/api/posts?tab=latest"
```

### `POST /api/posts`
Cria um novo post (exige autenticação).

- **Regras**:
  - `content`: até 600 caracteres (hashtags `#tag` e menções `@handle` são detectadas automaticamente).
  - `image_urls`: até 4 URLs válidas.
  - `video_url`: URL de vídeo enviada via `/api/media/upload` (`folder="posts"`, até 50 MB).
  - `quoted_post_id` (opcional): UUID de um post existente citado como resposta no próprio perfil.
  - `poll`: objeto `{ "options": ["Sim", "Não"], "duration": "24h" | "3d" | "7d" | "none" }` (2 a 4 opções, até 60 chars cada).
  - **Restrição**: um post aceita **ou** `image_urls`, **ou** `video_url`, **ou** `poll`, nunca combinados entre si.
  - `draft_id` (opcional): UUID de um rascunho a ser removido após a publicação.

```bash
curl -X POST https://mimi-social.vercel.app/api/posts \
  -H "Authorization: Bearer SEU_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"content":"Olá mundo #mimi"}'
```

### `GET /api/posts/[id]`
Retorna um único post hidratado com contadores, enquete e status de curtida/repost/salvo do usuário autenticado.

### `PATCH /api/posts/[id]`
Edita o texto de um post existente do próprio usuário (`edited_at` é atualizado e `#hashtags` são recalculadas).

- **Body**: `{ "content": "Texto atualizado #novatag" }`

### `DELETE /api/posts/[id]`
Exclui um post do próprio usuário.

---

## 5. Interações em Posts (Curtidas, Reposts, Salvos, Comentários, Enquetes, Denúncias)

Todas as rotas de escrita abaixo exigem autenticação.

- **`POST /api/posts/[id]/like`** e **`DELETE /api/posts/[id]/like`**: curte ou descurte o post.
- **`POST /api/posts/[id]/repost`** e **`DELETE /api/posts/[id]/repost`**: reposta ou remove o repost.
- **`POST /api/posts/[id]/save`** e **`DELETE /api/posts/[id]/save`**: salva ou remove dos salvos.

### Comentários e Respostas
- **`GET /api/posts/[id]/comments`**: lista os comentários do post em ordem cronológica, incluindo `parent_id` para threads.
- **`POST /api/posts/[id]/comments`**: cria um comentário ou resposta a outro comentário.
  - **Body**:
    - `content` (obrigatório, 1–400 caracteres)
    - `parent_id` (opcional, UUID de outro comentário do mesmo post)
- **`DELETE /api/posts/[id]/comments/[commentId]`**: remove um comentário (permitido para o autor do comentário ou dono do post).

### Enquetes e Denúncias
- **`POST /api/posts/[id]/poll/vote`**: registra voto único na enquete do post.
  - **Body**: `{ "option_id": "uuid-da-opcao" }`
- **`POST /api/posts/[id]/report`**: envia denúncia do post.
  - **Body**: `{ "reason": "Motivo entre 3 e 300 caracteres" }`

---

## 6. Salvos e Rascunhos

Todas exigem autenticação.

- **`GET /api/saved`**: lista posts salvos pelo usuário autenticado (aceita `?cursor=...`).
- **`GET /api/drafts`**: lista todos os rascunhos do usuário.
- **`POST /api/drafts`**: salva um novo rascunho (`content`, `image_urls`, `poll_options`, `poll_duration`).
- **`PATCH /api/drafts/[id]`**: atualiza um rascunho existente.
- **`DELETE /api/drafts/[id]`**: exclui um rascunho.

---

## 7. Explorar e Descoberta

- **`GET /api/explore?q=termo&cursor=...`**: busca usuários por nome/`@handle`, posts por conteúdo ou `#hashtag` e retorna também as hashtags em alta.
- **`GET /api/discovery`**: retorna perfis recomendados (`get_recommended_profiles`) e hashtags em alta nos últimos 30 dias (`get_trending_hashtags`).

---

## 8. Perfis, Seguidores e Bloqueios

- **`GET /api/profiles/me`** (autenticado): retorna o perfil completo do usuário atual.
- **`PATCH /api/profiles/me`** (autenticado): atualiza `display_name`, `handle` (validando unicidade), `bio` (até 160 chars), `avatar_url`, `cover_url` e `needs_onboarding`.
- **`GET /api/profiles/[handle]`**: retorna perfil público, estatísticas (`posts_count`, `followers_count`, `following_count`, `likes_received_count`), `isFollowing`, `isBlocked`, `posts` e `reposts`.
- **`POST /api/profiles/[handle]/follow`** e **`DELETE /api/profiles/[handle]/follow`** (autenticado): segue ou deixa de seguir `@handle`.
- **`POST /api/profiles/[handle]/block`** e **`DELETE /api/profiles/[handle]/block`** (autenticado): bloqueia ou desbloqueia `@handle`.

---

## 9. Notificações

Exigem autenticação.

- **`GET /api/notifications`**: lista as últimas 50 notificações (`like`, `comment`, `reply`, `repost`, `quote`, `mention`, `follow`) e retorna `unread_count`.
- **`PATCH /api/notifications`**: marca todas as notificações não lidas como lidas (ou apenas os UUIDs enviados em `{ "ids": ["..."] }`).

---

## 10. Mensagens Privadas (DMs)

Exigem autenticação e dependem das migrações `0003_replies_and_dm.sql` e `0004_dm_media.sql` aplicadas no Supabase.

- **`GET /api/messages`**:
  - Sem `?search`: retorna `conversations` (ordenadas pela última mensagem, com `unread_count` por contato) e o total `unread_count`.
  - Com `?search=termo`: busca destinatários elegíveis por nome ou `@handle`.
- **`GET /api/messages/[handle]`**:
  - Retorna `partner` e até 500 mensagens da conversa com `@handle` em ordem cronológica.
  - Marca mensagens recebidas do contato como lidas por padrão (use `?markRead=false` para apenas consultar).
- **`POST /api/messages/[handle]`**:
  - Envia mensagem privada para `@handle` (bloqueios mútuos são barrados pelo RLS).
  - **Body**: `{ "content": "Oi!", "media_url": "https://...", "media_type": "image" | "video" }` (é obrigatório enviar `content` ou o par `media_url` + `media_type`).
- **`DELETE /api/messages/item/[messageId]`**:
  - Exclui uma mensagem enviada pelo próprio usuário.

---

## 11. Upload de Mídia

### `POST /api/media/upload`
Envia arquivos para o bucket público `media` do Supabase Storage (exige autenticação).

- **Content-Type**: `multipart/form-data`
- **Campos**:
  - `file`: arquivo binário.
  - `folder`: `posts` (padrão), `avatars`, `covers` ou `dm`.
- **Limites**:
  - Imagens (`JPG`, `PNG`, `WebP`, `GIF`): até 5 MB em todas as pastas.
  - Vídeos (`MP4`, `WebM`, `MOV`): até 50 MB nas pastas `posts` e `dm` (após executar `0004_dm_media.sql` e `0005_social_v2.sql`).
- **Resposta `201`**:

```json
{
  "ok": true,
  "data": {
    "url": "https://...supabase.co/storage/v1/object/public/media/...",
    "mediaType": "image",
    "folder": "posts"
  }
}
```

---

## 12. Chamadas de Voz, Vídeo e Compartilhamento de Tela (Tempo Real)

As chamadas em tempo real não passam por HTTP stateless: elas operam ponto a ponto (**WebRTC**) com sinalização via **Supabase Realtime Broadcast**:

- **Canal de entrada por usuário**: `mimi-call-inbox-<userId>` recebe eventos `call:invite` em qualquer página do app.
- **Canal da sala da chamada**: `mimi-call-room-<callId>` troca `call:accept`, `call:reject`, `call:busy`, `call:hangup`, `call:media-state`, `webrtc:offer`, `webrtc:answer` e `webrtc:ice`.
- **Áudio e tela**: o compartilhamento de tela captura apenas vídeo (`audio: false`, com exclusão da aba do site e áudio do sistema quando suportado pelo navegador), inclui fallback automático para navegadores móveis, troca de câmera frontal/traseira e suporta tela cheia, janela flutuante (`PiP`) e execução em segundo plano.
