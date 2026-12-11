import { InfoPage } from "@/components/InfoPage";

export default function SobrePage() {
  return (
    <InfoPage
      title="Sobre o mimi 🌷"
      subtitle="Um cantinho gentil na internet para compartilhar momentos, fotos e ideias."
      icon="✿"
      sections={[
        {
          heading: "Nossa proposta",
          body: "O mimi nasceu para ser um microblog acolhedor, leve e visualmente agradável — sem algorítmos agressivos, focado em conexões reais, diários visuais, arte e conversas gentis.",
        },
        {
          heading: "O que você encontra aqui",
          body: "Publicações com até 4 fotos, enquetes interativas, hashtags organizadas por interesse, rascunhos salvos na nuvem e notificações em tempo real.",
        },
      ]}
    />
  );
}
