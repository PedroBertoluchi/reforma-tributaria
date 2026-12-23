const PASTAS_COM_TRIBUTOS = ["regime-geral", "observabilidade"];

export function contarPorStatus(resultados) {
  const contagem = {};
  for (const { status } of resultados) contagem[status] = (contagem[status] ?? 0) + 1;
  return contagem;
}

function contarPorTipo(resultados) {
  const tipos = {};
  for (const { pasta, arquivo, status } of resultados) {
    const contagem = (tipos[`${pasta}/${arquivo}`] ??= { casos: 0, ok: 0, erro: 0 });
    contagem.casos++;
    contagem[status === 200 ? "ok" : "erro"]++;
  }
  return tipos;
}

function classificacoesDoObjeto({ tribCalc }) {
  return [
    tribCalc?.IBSCBS?.cClassTrib,
    tribCalc?.IS?.cClassTribIS,
    tribCalc?.IBSCBS?.gIBSCBS?.gTribRegular?.cClassTribReg,
  ];
}

function classificacoesCalculadas(resultados) {
  const calculados = resultados.filter(({ pasta, status }) => status === 200 && PASTAS_COM_TRIBUTOS.includes(pasta));
  return new Set(calculados.flatMap(({ saida }) => (JSON.parse(saida).objetos ?? []).flatMap(classificacoesDoObjeto)));
}

function motivosDeFalha(resultados) {
  const motivos = new Map();
  for (const { arquivo, nome, status, saida } of resultados) {
    const codigo = arquivo === "cclasstrib" && nome.match(/(\d{6})/)?.[1];
    if (!codigo || status === 200 || motivos.has(codigo)) continue;
    const { detail, title } = JSON.parse(saida);
    motivos.set(codigo, `${status} ${detail ?? title ?? ""}`);
  }
  return motivos;
}

function classificacoesVigentes(classificacoes) {
  const vigentes = classificacoes.filter(({ inicio, fim }) => (!fim || fim >= "2026-01-01") && inicio <= "2033-12-31");
  return [...new Set(vigentes.map(({ codigo }) => codigo))].sort();
}

export function resumir(resultados, tabelas) {
  const vigentes = classificacoesVigentes(tabelas.classificacoes);
  const calculadas = classificacoesCalculadas(resultados);
  const motivos = motivosDeFalha(resultados);
  const ok = resultados.filter(({ status }) => status === 200).length;
  return {
    total: resultados.length,
    ok,
    erro: resultados.length - ok,
    porStatus: contarPorStatus(resultados),
    tipos: contarPorTipo(resultados),
    classificacoesVigentes: vigentes.length,
    semSucesso: vigentes
      .filter((codigo) => !calculadas.has(codigo))
      .map((codigo) => ({ cClassTrib: codigo, motivo: motivos.get(codigo) ?? "sem caso" })),
  };
}
