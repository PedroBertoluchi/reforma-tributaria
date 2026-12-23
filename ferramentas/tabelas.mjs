export const registros = ({ colunas, linhas }) =>
  linhas.map((linha) => Object.fromEntries(colunas.map((coluna, i) => [coluna, linha[i]])));

export const vigente = (data) => (linha) =>
  (!linha.inicio || linha.inicio <= data) && (!linha.fim || linha.fim >= data);
