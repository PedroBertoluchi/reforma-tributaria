const TABELAS_COM_VIGENCIA = [
  "aliquotasReferencia",
  "aliquotasPadrao",
  "aliquotasAdValorem",
  "aliquotasAdValoremProduto",
  "aliquotasAdRem",
  "percentuaisReducao",
  "redutoresCompraGovernamental",
  "transferenciasCbs",
  "classificacoes",
  "tratamentos",
  "tratamentosClassificacoes",
];

function vizinho(data, dias) {
  return new Date(Date.parse(`${data}T00:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);
}

export function datasDeVirada(tabelas) {
  const marcos = new Set();
  for (const { inicio, fim } of TABELAS_COM_VIGENCIA.flatMap((nome) => tabelas[nome])) {
    if (inicio) marcos.add(inicio).add(vizinho(inicio, -1));
    if (fim && fim < "2034") marcos.add(fim).add(vizinho(fim, 1));
  }
  for (let ano = 2026; ano <= 2033; ano++) marcos.add(`${ano}-01-01`).add(`${ano}-12-31`);
  return [...marcos].filter((data) => data >= "2025-12-31" && data <= "2034-01-01").sort();
}
