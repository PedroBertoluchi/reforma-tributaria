import { TRIBUTACAO_INTEGRAL } from "./consultas.mjs";
import { numeroCru } from "./numeros.mjs";
import { aliquota, dinheiro } from "./sorteio.mjs";

const INICIO_DAS_ALIQUOTAS_NOMINAIS = "2028-01-01";
const INICIO_DO_SELETIVO = "2027-01-01";
const DATA_COM_SELETIVO = "2027-03-15";

export function sortearAliquotasNominais(sorteio) {
  return { cbs: aliquota(sorteio, 15), ibsEstadual: aliquota(sorteio, 20), ibsMunicipal: aliquota(sorteio, 10) };
}

function montadorDeSeletivo({ classificacoesEm, doSeletivo, cstDe }) {
  return (sorteio, data, { classificacao, base }) => {
    const vigentes = classificacoesEm(data, doSeletivo);
    const escolhida =
      classificacao ?? sorteio.um(vigentes.length ? vigentes : classificacoesEm(DATA_COM_SELETIVO, doSeletivo));
    return {
      cst: cstDe(escolhida),
      cClassTrib: escolhida.codigo,
      baseCalculo: base,
      quantidade: numeroCru(sorteio.um([1, 2, 12, 100, "1.5000", "0.3333", "1250.0001"])),
      unidade: sorteio.um(["UN", "LT", "KG"]),
      impostoInformado: sorteio.talvez(0.3) ? dinheiro(sorteio) : undefined,
    };
  };
}

function montadorDeItem(consulta, seletivo) {
  const temSeletivo = (ncm, data) => ncm && consulta.prefixosSeletivo(data).some((prefixo) => ncm.startsWith(prefixo));

  function nomenclaturaDoItem(sorteio, classificacao, data, nomenclatura) {
    if (nomenclatura === "vinculada") {
      const ncm = consulta.codigoVinculado(sorteio, classificacao, data, "ncm") ?? undefined;
      const nbs = ncm ? undefined : (consulta.codigoVinculado(sorteio, classificacao, data, "nbs") ?? undefined);
      return { ncm, nbs };
    }
    if (nomenclatura === "ncm") return { ncm: sorteio.um(consulta.ncmsEm(data)).codigo };
    if (nomenclatura === "nbs") return { nbs: sorteio.um(consulta.nbssEm(data)).codigo };
    return {};
  }

  function trocarBasePorSeletivo(sorteio, data, item) {
    item.impostoSeletivo = seletivo(sorteio, data, { base: item.baseCalculo });
    item.baseCalculo = undefined;
    if (!item.aliquotasNominais) return;
    item.aliquotasNominais.impostoSeletivo = {
      adValorem: aliquota(sorteio, 40),
      adRem: sorteio.talvez(0.4) ? aliquota(sorteio, 5) : undefined,
    };
  }

  return (sorteio, classificacao, data, opcoes = {}) => {
    const { ncm, nbs } = nomenclaturaDoItem(sorteio, classificacao, data, opcoes.nomenclatura ?? "vinculada");
    const montado = {
      numero: opcoes.numero ?? 1,
      ncm,
      nbs,
      cst: consulta.cstDe(classificacao),
      cClassTrib: classificacao.codigo,
      baseCalculo: opcoes.base ?? dinheiro(sorteio),
      quantidade: numeroCru(sorteio.um([1, 3, 10, 1000, "2.5000", "0.0001", "123456.7891"])),
      unidade: sorteio.um(["UN", "LT", "KG", "TON"]),
    };
    if (consulta.tratamentoDe(classificacao, data)?.exigeTributacaoRegular) {
      montado.tributacaoRegular = opcoes.regular ?? { ...TRIBUTACAO_INTEGRAL };
    }
    if (data >= INICIO_DAS_ALIQUOTAS_NOMINAIS) {
      montado.aliquotasNominais = opcoes.aliquotas ?? sortearAliquotasNominais(sorteio);
    }
    if (data >= INICIO_DO_SELETIVO && temSeletivo(ncm, data)) trocarBasePorSeletivo(sorteio, data, montado);
    return montado;
  };
}

function montadorDeOperacao({ municipio }) {
  return (sorteio, data, itens, opcoes = {}) => {
    const local = opcoes.local ?? municipio(sorteio);
    return {
      id: "caso",
      versao: "1.0.0",
      dhFatoGerador: `${data}${opcoes.hora ?? "T10:00:00-03:00"}`,
      municipio: local.codigo,
      uf: opcoes.semUf ? undefined : local.uf,
      tpDoc: opcoes.tpDoc,
      gCompraGov: opcoes.compra,
      itens,
    };
  };
}

export function montadores(consulta) {
  const seletivo = montadorDeSeletivo(consulta);
  return { seletivo, item: montadorDeItem(consulta, seletivo), operacao: montadorDeOperacao(consulta) };
}
