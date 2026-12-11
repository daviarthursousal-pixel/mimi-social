import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { SparkleIcon } from "@/components/MimiIcons";

interface EndpointSpec {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  auth: string;
  summary: string;
  details: string;
}

const ENDPOINT_GROUPS: Array<{
  title: string;
  description: string;
  endpoints: EndpointSpec[];
}> = [
  {
    title: "Saúde e Autenticação",
    description:
      "Sessões funcionam por cookies do navegador (@supabase/ssr) ou via cabeçalho Authorization: Bearer <access_token>.",
    endpoints: [
      {
        method: "GET",
        path: "/api/health",
        auth: "Pública",
        summary: "Status da API e configuração do Supabase",
        details: "Retorna versão, timestamp e estado ready/misconfigured.",
      },
      {
        method: "GET",
        path: "/api/auth/session",
        auth: "Opcional",
        summary: "Consulta usuário autenticado e perfil",
        details: "Retorna authenticated, user (id, email) e profile.",
      },
      {
        method: "POST",
        path: "/api/auth/login",
        auth: "Pública",
        summary: "Login por e-mail e senha",
        details: "Body: { email, password }. Retorna perfil e access_token.",
      },
      {
        method: "POST",
        path: "/api/auth/signup",
        auth: "Pública",
        summary: "Cadastro de nova conta",
        details:
          "Body: { email, password, display_name, handle }. Valida handle único.",
      },
      {
        method: "POST",
        path: "/api/auth/logout",
        auth: "Opcional",
        summary: "Encerra a sessão atual",
        details: "Remove sessão ativa no Supabase Auth.",
      },
      {
        method: "POST",
        path: "/api/auth/oauth",
        auth: "Pública",
        summary: "Inicia fluxo OAuth (Google ou Discord)",
        details: "Body: { provider: 'google' | 'discord', next? }. Retorna URL.",
      },
    ],
  },
  {
    title: "Feed e Posts",
    description:
      "Leitura pública respeitando bloqueios via RLS e publicação com texto, imagens, vídeo, quote post ou enquetes.",
    endpoints: [
      {
        method: "GET",
        path: "/api/posts",
        auth: "Pública / Autenticada (following)",
        summary: "Feed paginado (?tab=forYou|following|latest&cursor=...)",
        details: "Retorna items (PostView[]) e nextCursor.",
      },
      {
        method: "POST",
        path: "/api/posts",
        auth: "Obrigatória",
        summary: "Publica novo post",
        details:
          "Body: { content?, image_urls?, video_url?, quoted_post_id?, poll?: { options, duration }, draft_id? }.",
      },
      {
        method: "GET",
        path: "/api/posts/[id]",
        auth: "Pública",
        summary: "Detalhes de um post específico",
        details: "Retorna PostView hidratado com contadores e enquete.",
      },
      {
        method: "PATCH",
        path: "/api/posts/[id]",
        auth: "Obrigatória (autor)",
        summary: "Edita o texto do post",
        details: "Body: { content }. Recalcula #hashtags e atualiza edited_at.",
      },
      {
        method: "DELETE",
        path: "/api/posts/[id]",
        auth: "Obrigatória (autor)",
        summary: "Exclui o post",
        details: "Remove o post e dados dependentes em cascata.",
      },
    ],
  },
  {
    title: "Interações, Comentários, Enquetes e Denúncias",
    description:
      "Todas as ações de escrita validam permissões pelo token/sessão do usuário.",
    endpoints: [
      {
        method: "POST",
        path: "/api/posts/[id]/like",
        auth: "Obrigatória",
        summary: "Curte o post",
        details: "Idempotente via upsert.",
      },
      {
        method: "DELETE",
        path: "/api/posts/[id]/like",
        auth: "Obrigatória",
        summary: "Remove curtida",
        details: "Exclui o registro em post_likes.",
      },
      {
        method: "POST",
        path: "/api/posts/[id]/repost",
        auth: "Obrigatória",
        summary: "Reposta no seu perfil",
        details: "Idempotente via upsert.",
      },
      {
        method: "DELETE",
        path: "/api/posts/[id]/repost",
        auth: "Obrigatória",
        summary: "Remove repost",
        details: "Exclui o registro em post_reposts.",
      },
      {
        method: "POST",
        path: "/api/posts/[id]/save",
        auth: "Obrigatória",
        summary: "Salva o post",
        details: "Adiciona em saved_posts.",
      },
      {
        method: "DELETE",
        path: "/api/posts/[id]/save",
        auth: "Obrigatória",
        summary: "Remove dos salvos",
        details: "Remove de saved_posts.",
      },
      {
        method: "GET",
        path: "/api/posts/[id]/comments",
        auth: "Pública",
        summary: "Lista comentários e respostas do post",
        details: "Retorna lista cronológica com parent_id para threads.",
      },
      {
        method: "POST",
        path: "/api/posts/[id]/comments",
        auth: "Obrigatória",
        summary: "Comenta ou responde comentário",
        details: "Body: { content, parent_id? } (1 a 400 caracteres).",
      },
      {
        method: "DELETE",
        path: "/api/posts/[id]/comments/[commentId]",
        auth: "Obrigatória (autor ou dono do post)",
        summary: "Exclui comentário",
        details: "Respostas filhas são removidas em cascata.",
      },
      {
        method: "POST",
        path: "/api/posts/[id]/poll/vote",
        auth: "Obrigatória",
        summary: "Vota na enquete do post",
        details: "Body: { option_id }. Um voto por usuário por enquete.",
      },
      {
        method: "POST",
        path: "/api/posts/[id]/report",
        auth: "Obrigatória",
        summary: "Denuncia um post",
        details: "Body: { reason } (3 a 300 caracteres).",
      },
    ],
  },
  {
    title: "Salvos, Rascunhos, Explorar e Descoberta",
    description:
      "Gerenciamento da biblioteca pessoal e pesquisa unificada de perfis e hashtags.",
    endpoints: [
      {
        method: "GET",
        path: "/api/saved",
        auth: "Obrigatória",
        summary: "Lista posts salvos (?cursor=...)",
        details: "Paginação por cursor com posts hidratados.",
      },
      {
        method: "GET",
        path: "/api/drafts",
        auth: "Obrigatória",
        summary: "Lista rascunhos salvos",
        details: "Ordenados por updated_at decrescente.",
      },
      {
        method: "POST",
        path: "/api/drafts",
        auth: "Obrigatória",
        summary: "Cria rascunho",
        details:
          "Body: { content?, image_urls?, poll_options?, poll_duration? }.",
      },
      {
        method: "PATCH",
        path: "/api/drafts/[id]",
        auth: "Obrigatória (autor)",
        summary: "Atualiza rascunho",
        details: "Atualiza conteúdo, fotos ou opções da enquete.",
      },
      {
        method: "DELETE",
        path: "/api/drafts/[id]",
        auth: "Obrigatória (autor)",
        summary: "Exclui rascunho",
        details: "Remove o rascunho selecionado.",
      },
      {
        method: "GET",
        path: "/api/explore",
        auth: "Pública",
        summary: "Busca usuários, posts e #hashtags (?q=...&cursor=...)",
        details: "Retorna users, posts, nextCursor e trending.",
      },
      {
        method: "GET",
        path: "/api/discovery",
        auth: "Pública",
        summary: "Recomendações e tags em alta",
        details: "Retorna recommended e trending dos últimos 30 dias.",
      },
    ],
  },
  {
    title: "Perfis, Seguidores, Bloqueios e Notificações",
    description:
      "Consulta de perfis públicos, relacionamentos e central de notificações.",
    endpoints: [
      {
        method: "GET",
        path: "/api/profiles/me",
        auth: "Obrigatória",
        summary: "Retorna o perfil do usuário autenticado",
        details: "Inclui needs_onboarding, bio, avatar e capa.",
      },
      {
        method: "PATCH",
        path: "/api/profiles/me",
        auth: "Obrigatória",
        summary: "Atualiza seu perfil",
        details:
          "Body: { display_name?, handle?, bio?, avatar_url?, cover_url?, needs_onboarding? }.",
      },
      {
        method: "GET",
        path: "/api/profiles/[handle]",
        auth: "Pública",
        summary: "Bundle completo de um perfil",
        details:
          "Retorna profile, stats, isFollowing, isBlocked, posts e reposts.",
      },
      {
        method: "POST",
        path: "/api/profiles/[handle]/follow",
        auth: "Obrigatória",
        summary: "Segue @handle",
        details: "Gera notificação follow automaticamente.",
      },
      {
        method: "DELETE",
        path: "/api/profiles/[handle]/follow",
        auth: "Obrigatória",
        summary: "Deixa de seguir @handle",
        details: "Remove relação em follows.",
      },
      {
        method: "POST",
        path: "/api/profiles/[handle]/block",
        auth: "Obrigatória",
        summary: "Bloqueia @handle",
        details: "Oculta posts/comentários e impede DMs mútuas.",
      },
      {
        method: "DELETE",
        path: "/api/profiles/[handle]/block",
        auth: "Obrigatória",
        summary: "Desbloqueia @handle",
        details: "Remove o registro em blocks.",
      },
      {
        method: "GET",
        path: "/api/notifications",
        auth: "Obrigatória",
        summary: "Lista notificações e unread_count",
        details: "Cobre tipos like, comment, reply, repost, quote, mention e follow.",
      },
      {
        method: "PATCH",
        path: "/api/notifications",
        auth: "Obrigatória",
        summary: "Marca notificações como lidas",
        details: "Body opcional { ids: string[] } ou marca todas.",
      },
    ],
  },
  {
    title: "Mensagens Privadas e Upload de Mídia",
    description:
      "Conversas privadas com texto, imagens, vídeos e upload direto para o bucket media do Supabase Storage.",
    endpoints: [
      {
        method: "GET",
        path: "/api/messages",
        auth: "Obrigatória",
        summary: "Lista conversas ou busca contatos (?search=termo)",
        details:
          "Sem search retorna conversations e unread_count; com search retorna recipients.",
      },
      {
        method: "GET",
        path: "/api/messages/[handle]",
        auth: "Obrigatória",
        summary: "Histórico da conversa com @handle",
        details:
          "Retorna até 500 mensagens recentes e marca recebidas como lidas (?markRead=false para desativar).",
      },
      {
        method: "POST",
        path: "/api/messages/[handle]",
        auth: "Obrigatória",
        summary: "Envia DM de texto, imagem ou vídeo",
        details:
          "Body: { content?, media_url?, media_type?: 'image' | 'video' }.",
      },
      {
        method: "DELETE",
        path: "/api/messages/item/[messageId]",
        auth: "Obrigatória (remetente)",
        summary: "Exclui mensagem enviada",
        details: "Remove a mensagem do banco.",
      },
      {
        method: "POST",
        path: "/api/media/upload",
        auth: "Obrigatória",
        summary: "Upload multipart de imagem ou vídeo",
        details:
          "FormData: file + folder ('posts' | 'avatars' | 'covers' | 'dm'). Imagens até 5 MB; vídeos em posts e DM até 50 MB.",
      },
    ],
  },
];

export default function ApiDocsPage() {
  return (
    <AppShell>
      <div className="card-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1 className="inline-icon-text">
              Documentação da API <SparkleIcon size={20} />
            </h1>
            <p>
              Referência completa de todos os endpoints REST do mimi social,
              autenticação e arquitetura em tempo real.
            </p>
          </div>
          <div className="welcome-iso" aria-hidden="true">
            <div className="iso-layer l1" />
            <div className="iso-layer l2" />
            <div className="iso-layer l3">
              <SparkleIcon size={20} />
            </div>
          </div>
        </div>
      </div>

      <div className="card-slot">
        <article className="card api-doc-intro">
          <h2>Como funciona</h2>
          <p>
            Todas as rotas ficam sob <code>/api/*</code> e respondem no formato{" "}
            <code>{"{ ok: true, data }"}</code> ou{" "}
            <code>{"{ ok: false, error: { code, message } }"}</code>. A
            autenticação aceita cookies da sessão web ou o cabeçalho{" "}
            <code>Authorization: Bearer &lt;access_token&gt;</code> obtido em{" "}
            <code>POST /api/auth/login</code>, respeitando todas as políticas de
            Row Level Security (RLS) do Supabase.
          </p>
          <p>
            As chamadas de voz, vídeo e compartilhamento de tela utilizam
            WebRTC ponto a ponto com sinalização em tempo real via Supabase
            Realtime Broadcast nos canais{" "}
            <code>mimi-call-inbox-&lt;userId&gt;</code> e{" "}
            <code>mimi-call-room-&lt;callId&gt;</code>.
          </p>
          <div className="api-doc-example">
            <div className="api-doc-example-label">Exemplo rápido (curl)</div>
            <pre>
              <code>{`# 1. Login para obter o Bearer token
curl -X POST https://mimi-social.vercel.app/api/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"email":"voce@exemplo.com","password":"sua-senha"}'

# 2. Publicar um post autenticado
curl -X POST https://mimi-social.vercel.app/api/posts \\
  -H "Authorization: Bearer SEU_ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"content":"Primeiro post via API #mimi"}'`}</code>
            </pre>
          </div>
        </article>
      </div>

      {ENDPOINT_GROUPS.map((group) => (
        <div className="card-slot" key={group.title}>
          <section className="card api-doc-group">
            <h2>{group.title}</h2>
            <p className="api-doc-desc">{group.description}</p>
            <div className="api-endpoint-list">
              {group.endpoints.map((ep) => (
                <div
                  className="api-endpoint-item"
                  key={`${ep.method}-${ep.path}`}
                >
                  <div className="api-endpoint-head">
                    <span
                      className={`api-method method-${ep.method.toLowerCase()}`}
                    >
                      {ep.method}
                    </span>
                    <code className="api-path">{ep.path}</code>
                    <span className="api-auth-pill">{ep.auth}</span>
                  </div>
                  <div className="api-endpoint-summary">{ep.summary}</div>
                  <div className="api-endpoint-details">{ep.details}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ))}

      <div style={{ marginTop: 8, marginBottom: 24 }}>
        <Link href="/" className="soft-btn" style={{ display: "inline-block" }}>
          ← Voltar ao início
        </Link>
      </div>
    </AppShell>
  );
}
