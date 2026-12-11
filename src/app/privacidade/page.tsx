import { InfoPage } from "@/components/InfoPage";

export default function PrivacidadePage() {
  return (
    <InfoPage
      title="Privacidade ☁️"
      subtitle="Como cuidamos dos seus dados no mimi."
      icon="☁"
      sections={[
        {
          heading: "Dados armazenados",
          body: "Guardamos apenas o necessário para sua conta funcionar: e-mail de autenticação, perfil (@handle, nome, bio, avatar e capa), suas publicações, interações, rascunhos e notificações.",
        },
        {
          heading: "Controle e visibilidade",
          body: "Posts e perfis públicos podem ser lidos por visitantes. Rascunhos, salvos, bloqueios e notificações são privados e protegidos por Row Level Security (RLS) no Supabase.",
        },
      ]}
    />
  );
}
