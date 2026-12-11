import { InfoPage } from "@/components/InfoPage";

export default function DiretrizesPage() {
  return (
    <InfoPage
      title="Diretrizes da Comunidade 🎀"
      subtitle="Regras simples para manter este espaço seguro e gentil para todo mundo."
      icon="♡"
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
