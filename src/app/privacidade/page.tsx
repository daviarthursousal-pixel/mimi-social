import { InfoPage } from "@/components/InfoPage";
import { CloudIcon } from "@/components/MimiIcons";

export default function PrivacidadePage() {
  return (
    <InfoPage
      title={
        <span className="inline-icon-text">
          Privacidade <CloudIcon size={20} />
        </span>
      }
      subtitle="Como cuidamos dos seus dados no mimi."
      icon={<CloudIcon size={22} />}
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
