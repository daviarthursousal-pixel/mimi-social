import { InfoPage } from "@/components/InfoPage";
import { HeartIcon, RibbonBowIcon } from "@/components/MimiIcons";

export default function DiretrizesPage() {
  return (
    <InfoPage
      title={
        <span className="inline-icon-text">
          Diretrizes da Comunidade <RibbonBowIcon size={20} />
        </span>
      }
      subtitle="Regras simples para manter este espaço seguro e gentil para todo mundo."
      icon={<HeartIcon size={22} filled />}
      sections={[
        {
          heading: "Gentileza em primeiro lugar",
          body: "Trate as outras pessoas com respeito. Assédio, discurso de ódio, intimidação ou ataques pessoais não são tolerados.",
        },
        {
          heading: "Conteúdo e segurança",
          body: "Não publique spam, golpes, informações privadas de terceiros sem consentimento ou conteúdo ilegal. Use as opções de Bloquear e Denunciar sempre que precisar.",
        },
      ]}
    />
  );
}
