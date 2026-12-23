import { comparar } from "../ordem.mjs";
import { vigente } from "../tabelas.mjs";
import { CBS, SELETIVO } from "./tributos.mjs";

export const TRIBUTACAO_INTEGRAL = { cst: "000", cClassTrib: "000001" };

const TENTATIVAS_DE_VINCULO = 8;

export const porCodigoCrescente = (a, b) => comparar(a.codigo, b.codigo);

function memorizador() {
  const memoria = new Map();
  return (chave, criar) => memoria.get(chave) ?? memoria.set(chave, criar()).get(chave);
}

function tributosPorSituacao(tributosSituacoes) {
  const tributos = new Map();
  for (const { situacao, tributo } of tributosSituacoes) {
    if (!tributos.has(situacao)) tributos.set(situacao, new Set());
    tributos.get(situacao).add(tributo);
  }
  return tributos;
}

function consultasDeClassificacao(tabelas, memorizar) {
  const tributos = tributosPorSituacao(tabelas.tributosSituacoes);
  const situacoes = new Map(tabelas.situacoesTributarias.map((situacao) => [situacao.id, situacao]));
  const tratamentos = new Map(tabelas.tratamentos.map((tratamento) => [tratamento.id, tratamento]));
  const doSeletivo = (classificacao) => tributos.get(classificacao.situacao)?.has(SELETIVO) === true;
  const doGeral = (classificacao) => tributos.get(classificacao.situacao)?.has(CBS) === true;

  const classificacoesEm = (data, filtro = doGeral) =>
    memorizar(`cl${filtro.name}${data}`, () =>
      tabelas.classificacoes.filter(filtro).filter(vigente(data)).sort(porCodigoCrescente),
    );
  const porCodigo = (codigo, data) => classificacoesEm(data).find((classificacao) => classificacao.codigo === codigo);
  const tributacaoIntegralEm = (data) => porCodigo(TRIBUTACAO_INTEGRAL.cClassTrib, data);

  function tratamentoDe(classificacao, data) {
    const ligacao = tabelas.tratamentosClassificacoes
      .filter((outra) => outra.classificacao === classificacao.id)
      .find(vigente(data));
    return ligacao ? tratamentos.get(ligacao.tratamento) : null;
  }

  const cstDe = (classificacao) => situacoes.get(classificacao.situacao).cst;

  return { doGeral, doSeletivo, classificacoesEm, porCodigo, tributacaoIntegralEm, tratamentoDe, cstDe };
}

function consultasDeNomenclatura(tabelas, memorizar) {
  const ncms = tabelas.ncm.filter((ncm) => ncm.codigo.length === 8);
  const nbss = tabelas.nbs.filter((nbs) => nbs.codigo.length === 9);
  const ncmsEm = (data) => memorizar(`ncm${data}`, () => ncms.filter(vigente(data)));
  const nbssEm = (data) => memorizar(`nbs${data}`, () => nbss.filter(vigente(data)));
  const porNomenclatura = {
    ncm: { aplicaveis: tabelas.ncmAplicavel, excecoes: tabelas.excecoesNcmAplicavel, codigosEm: ncmsEm },
    nbs: { aplicaveis: tabelas.nbsAplicavel, excecoes: tabelas.excecoesNbsAplicavel, codigosEm: nbssEm },
  };

  function codigoVinculado(sorteio, classificacao, data, nomenclatura) {
    const { aplicaveis, excecoes, codigosEm } = porNomenclatura[nomenclatura];
    const vinculos = memorizar(`${nomenclatura}|${classificacao.id}|${data}`, () =>
      aplicaveis.filter((vinculo) => vinculo.classificacao === classificacao.id).filter(vigente(data)),
    );
    if (!vinculos.length) return null;
    for (let i = 0; i < TENTATIVAS_DE_VINCULO; i++) {
      const vinculo = sorteio.um(vinculos);
      const fora = excecoes.filter((excecao) => excecao.vinculo === vinculo.id).filter(vigente(data));
      const cabem = codigosEm(data).filter(
        ({ codigo }) =>
          codigo.startsWith(vinculo[nomenclatura]) && !fora.some((excecao) => codigo.startsWith(excecao[nomenclatura])),
      );
      if (cabem.length) return sorteio.um(cabem).codigo;
    }
    return null;
  }

  const prefixosSeletivo = (data) =>
    [...tabelas.aliquotasAdValoremProduto, ...tabelas.aliquotasAdRemProduto]
      .filter(vigente(data))
      .map((produto) => produto.ncm);

  return { ncmsEm, nbssEm, codigoVinculado, prefixosSeletivo };
}

function consultasDeMunicipio(tabelas) {
  const siglaPorUf = new Map(tabelas.ufs.map((uf) => [uf.codigo, uf.sigla]));
  const municipios = tabelas.municipios
    .filter((municipio) => municipio.codigo <= 9999999)
    .map((municipio) => ({ codigo: municipio.codigo, uf: siglaPorUf.get(municipio.uf) }));
  const municipiosPorUf = Map.groupBy(municipios, (municipio) => municipio.uf);
  const siglas = [...municipiosPorUf.keys()].sort();
  const municipio = (sorteio, uf) => sorteio.um(municipiosPorUf.get(uf ?? sorteio.um(siglas)));
  return { siglas, municipio };
}

export function consultas(tabelas) {
  const memorizar = memorizador();
  return {
    ...consultasDeClassificacao(tabelas, memorizar),
    ...consultasDeNomenclatura(tabelas, memorizar),
    ...consultasDeMunicipio(tabelas),
  };
}
