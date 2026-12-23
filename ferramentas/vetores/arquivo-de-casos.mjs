import { gravar, tentarJson } from "../arquivos.mjs";

const comoJson = (texto) => (tentarJson(texto) === undefined ? JSON.stringify(texto) : texto);

function linhaDoCaso({ nome, entrada, status, saida }, rotaGravada) {
  const inicio = JSON.stringify({ nome, ...rotaGravada }).slice(0, -1);
  return `${inicio},"entrada":${comoJson(entrada)},"status":${status},"saida":${comoJson(saida)}}`;
}

export function gravarArquivoDeCasos(caminho, casos, rotaGravadaDe) {
  const linhas = casos.map((caso) => linhaDoCaso(caso, rotaGravadaDe(caso)));
  gravar(caminho, `[\n${linhas.join(",\n")}\n]\n`);
}
