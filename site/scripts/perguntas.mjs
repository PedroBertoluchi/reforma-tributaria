import { dataBr, escapar, numeroBr } from "./html.mjs";

const LEI = { texto: "LC 214/2025", endereco: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm" };
const EXEMPLOS_DO_SELETIVO = [
  { nome: "cerveja", ncm: "2203" },
  { nome: "refrigerante", ncm: "22021000" },
  { nome: "vinho", ncm: "2204" },
  { nome: "cigarro", ncm: "24022000" },
];

function quandoComeca({ inicio, situacao, fonte }) {
  const certeza =
    situacao === "confirmada"
      ? "A data está confirmada."
      : "A data é provisória e ainda depende de confirmação do Plenário do STF.";
  return `Em ${dataBr(inicio)}. ${certeza} Fonte: ${fonte.titulo}, ${dataBr(fonte.data)}.`;
}

const vigenteNoAno = ({ inicio, fim }, ano) => inicio.slice(0, 4) <= ano && (!fim || fim.slice(0, 4) >= ano);

function percentuaisDoSeletivo(seletivo, ano) {
  const exemplos = EXEMPLOS_DO_SELETIVO.flatMap(({ nome, ncm }) => {
    const regra = seletivo.find((linha) => linha.ncm === ncm && vigenteNoAno(linha, ano));
    return regra && !regra.adRem ? [`${nome} paga ${numeroBr(Number(regra.adValorem))}%`] : [];
  });
  return new Intl.ListFormat("pt-BR").format(exemplos);
}

function quantoESeletivo(seletivo, ano) {
  return (
    `Depende do produto. Em ${ano}, ${percentuaisDoSeletivo(seletivo, ano)}. ` +
    "Produto importado ou de pequeno produtor pode ter outro percentual. " +
    "A Lei 15.588/2026 também fixa o de outras bebidas, fumo, aeronaves, embarcações e apostas. " +
    "Veículo não tem percentual único: depende da potência, do peso e das emissões de cada modelo. " +
    "Caminhão não paga (art. 21)."
  );
}

export function listarPerguntas({ cobranca, seletivo }) {
  return [
    {
      pergunta: "Quando a CBS, o IBS e o Imposto Seletivo começam a ser cobrados?",
      resposta: quandoComeca(cobranca),
      fonte: { texto: cobranca.fonte.titulo, endereco: cobranca.fonte.url },
    },
    {
      pergunta: "Quanto é o Imposto Seletivo?",
      resposta: quantoESeletivo(seletivo, cobranca.inicio.slice(0, 4)),
    },
    {
      pergunta: "Qual é a alíquota da CBS em 2027?",
      resposta:
        "A CBS cobrada é de 10,4%. A Resolução do Senado 61/2026 fixou a referência em 10,5%. " +
        "Em 2027 e 2028, a LC 214/2025 tira 0,1 ponto (art. 347). " +
        "Combustíveis do regime específico ficam fora dessa redução. " +
        "As reduções por produto ou serviço são calculadas sobre os 10,4%.",
    },
    {
      pergunta: "Qual é a alíquota do IBS em 2027?",
      resposta: "0,1% no total: 0,05% estadual e 0,05% municipal, em 2027 e 2028 (LC 214/2025, art. 344).",
    },
    {
      pergunta: "Quais são as alíquotas em 2026?",
      resposta: "2026 é o ano de teste: CBS de 0,9% e IBS de 0,1% (LC 214/2025, arts. 343 e 346).",
    },
    {
      pergunta: "Cesta básica paga CBS e IBS?",
      resposta:
        "Não. Os produtos da Cesta Básica Nacional de Alimentos, listados no Anexo I da LC 214/2025, " +
        "têm alíquota zero de CBS e de IBS (art. 125).",
    },
  ];
}

const comLinks = (texto, links) =>
  links.reduce(
    (html, link) => html.replace(escapar(link.texto), `<a href="${escapar(link.endereco)}">${escapar(link.texto)}</a>`),
    escapar(texto),
  );

function htmlDaPergunta({ pergunta, resposta, fonte }) {
  const links = fonte ? [LEI, fonte] : [LEI];
  return `<div><dt>${pergunta}</dt><dd>${comLinks(resposta, links)}</dd></div>`;
}

export const htmlDasPerguntas = (perguntas) => perguntas.map(htmlDaPergunta).join("\n    ");
