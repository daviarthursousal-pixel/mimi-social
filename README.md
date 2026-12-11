# mimi social 🌸

Rede social / microblog full-stack em `pt-BR` com estética pastel *cozycore* e *glassmorphism* 3D espacial (GSAP + ScrollTrigger), construída com **Next.js (App Router + TypeScript)** e **Supabase** (Postgres, Auth, Storage e Realtime).

## Recursos implementados (v1)

- **Autenticação real**: E-mail/senha, Google e Discord OAuth, validação de `@handle` único (`[a-z0-9._]`, 3–24 chars) e onboarding rápido para primeiro acesso via OAuth.
- **Feed multi-usuário**: Abas **Para você** (engajamento + recência), **Seguindo** e **Recentes**, com paginação por cursor (20 posts/página) e leitura pública para visitantes.
- **Compositor completo**: Até 600 caracteres, seletor de emojis, **até 4 imagens** por post (máx. 5 MB cada no Supabase Storage, grade inteligente 1–4 + lightbox) **ou** **1 enquete** (2 a 4 opções, duração configurável, 1 voto por usuário com barras em tempo real).
- **Interações & Biblioteca**: Curtidas, comentários planos persistidos (com exclusão pelo autor do comentário ou dono do post), reposts por referência, posts salvos, edição de texto (`(editado)`), exclusão com confirmação e **Rascunhos** salvos no Postgres.
- **Notificações em tempo real**: Alertas via Supabase Realtime para curtidas, comentários, reposts e novos seguidores, com contador de não lidas e "Marcar todas como lidas".
- **Perfis & Descoberta**: Rotas públicas `/u/[handle]` com upload direto de avatar e capa, abas `Posts` e `Reposts`, estatísticas reais, busca unificada de pessoas e `#hashtags`, e vitrine isométrica 3D com tags em alta reais.
- **Moderação & Segurança**: `Bloquear usuário`, `Denunciar post` (`reports`), validação de MIME/tamanho e Row Level Security (RLS) em todas as tabelas.
- *(Mensagens diretas ficam reservadas para a v2.)*

---

## Como configurar e rodar

### 1. Pré-requisitos
Instale o **Node.js 20+ (LTS)** (que inclui `npm`) em [nodejs.org](https://nodejs.org/).

### 2. Criar projeto no Supabase
1. Crie um projeto gratuito em [supabase.com](https://supabase.com/).
2. Abra o **SQL Editor** do projeto e execute todo o conteúdo de:
   `supabase/migrations/0001_initial_schema.sql`
   *(Isso cria todas as tabelas, triggers, RPCs, políticas RLS, publicação Realtime de `notifications` e o bucket público `media` com regras de upload.)*
3. Em **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3000`
   - **Redirect URLs**: adicione `http://localhost:3000/auth/callback`
4. Em **Authentication → Providers**:
   - Ative **Email** (e ajuste confirmação por e-mail conforme desejar).
   - Ative **Google** e **Discord** informando seus respectivos Client ID / Client Secret.

### 3. Variáveis de ambiente
Copie `.env.example` para `.env.local` e preencha com a URL e a `anon key` do seu projeto Supabase:

```bash
cp .env.example .env.local
```

### 4. Instalar dependências e iniciar
No diretório `mimi-social`:

```bash
npm install
npm run typecheck
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).
