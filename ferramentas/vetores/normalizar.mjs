import { rota } from "../casos/contexto.mjs";
import { comparar } from "../ordem.mjs";

const CAMPO_INVALIDO = String.raw`\[(?:\\.|\[\d*\]|[^\[\]"\\])*\] `;
const LISTA_DE_CAMPOS = new RegExp(`(Um ou mais campos são inválidos - )((?:${CAMPO_INVALIDO})+)`, "g");
const CADA_CAMPO = new RegExp(CAMPO_INVALIDO, "g");

function ordenarCamposInvalidos(corpo) {
  return corpo.replace(LISTA_DE_CAMPOS, (_, inicio, lista) => inicio + lista.match(CADA_CAMPO).sort(comparar).join(""));
}

function ordenarAvisos(corpo) {
  return corpo.replace(/"avisos":\[((?:"(?:\\.|[^"\\])*",?)+)\]/, (_, lista) => {
    const avisos = lista.match(/"(?:\\.|[^"\\])*"/g).sort(comparar);
    return `"avisos":[${avisos.join(",")}]`;
  });
}

function fimDaLista(corpo, inicio) {
  const partes = /"(?:\\.|[^"\\])*"|[[\]]/g;
  partes.lastIndex = inicio;
  let nivel = 0;
  for (let parte = partes.exec(corpo); parte; parte = partes.exec(corpo)) {
    if (parte[0] === "[") nivel++;
    else if (parte[0] === "]" && --nivel === 0) return parte.index + 1;
  }
  return inicio;
}

const chaveDoErro = (erro) =>
  `${erro.pointer ?? ""}|${erro.code ?? erro.codigo ?? ""}|${erro.detail ?? erro.mensagem ?? ""}`;

export function ordenarErrosDeValidacao(corpo) {
  const marca = /"(?:errors|erros)":\[\{/g;
  let saida = "";
  let copiado = 0;
  for (let achado = marca.exec(corpo); achado; achado = marca.exec(corpo)) {
    const inicio = achado.index + achado[0].length - 2;
    const fim = fimDaLista(corpo, inicio);
    const erros = JSON.parse(corpo.slice(inicio, fim));
    if (!erros.every((erro) => erro.code?.startsWith("VAL-"))) continue;
    erros.sort((a, b) => comparar(chaveDoErro(a), chaveDoErro(b)));
    saida += corpo.slice(copiado, inicio) + JSON.stringify(erros);
    copiado = fim;
  }
  return saida + corpo.slice(copiado);
}

export function normalizar(caminho, corpo) {
  const semCarimbo = corpo.replace(/,"timestamp":"[^"]*"/g, "").replace(/"timestamp":"[^"]*",/g, "");
  const comCamposOrdenados = ordenarCamposInvalidos(semCarimbo);
  const saida = caminho === rota.baseUnificada ? ordenarAvisos(comCamposOrdenados) : comCamposOrdenados;
  return ordenarErrosDeValidacao(saida).replace('"detail":"java.lang.RuntimeException: ', '"detail":"');
}
