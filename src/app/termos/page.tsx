import { InfoPage } from "@/components/InfoPage";
import { SparkleIcon } from "@/components/MimiIcons";

export default function TermosPage() {
  return (
    <InfoPage
      title={
        <span className="inline-icon-text">
          Termos de Uso <SparkleIcon size={20} />
        </span>
      }
      subtitle="Condições básicas para usar o mimi."
      icon={<SparkleIcon size={22} />}
      sections={[
        {
          heading: "Seu conteúdo é seu",
          body: "Você mantém a titularidade sobre textos e fotos que publica, concedendo ao serviço apenas a licença técnica necessária para exibi-los aos usuários da plataforma.",
        },
        {
          heading: "Responsabilidade da conta",
          body: "Você é responsável pelas atividades realizadas com a sua conta e concorda em seguir as Diretrizes da Comunidade.",
        },
      ]}
    />
  );
}
