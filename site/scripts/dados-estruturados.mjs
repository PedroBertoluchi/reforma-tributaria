export function dadosEstruturados(endereco, perguntas) {
  const programa = {
    "@type": "SoftwareApplication",
    name: "Calculadora da Reforma Tributária",
    description: "Simulador da reforma tributária: calculadora de CBS, IBS e Imposto Seletivo no navegador.",
    url: endereco,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    inLanguage: "pt-BR",
    isAccessibleForFree: true,
    license: "https://opensource.org/licenses/MIT",
    offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
    author: { "@type": "Organization", name: "Bertoluchi Software", url: "https://bertoluchi.dev" },
  };
  const paginaDePerguntas = {
    "@type": "FAQPage",
    mainEntity: perguntas.map(({ pergunta, resposta }) => ({
      "@type": "Question",
      name: pergunta,
      acceptedAnswer: { "@type": "Answer", text: resposta },
    })),
  };
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [programa, paginaDePerguntas] }).replace(
    /</g,
    "\\u003c",
  );
}
