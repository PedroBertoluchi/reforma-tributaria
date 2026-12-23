import { casoGeral, repetir } from "./caso.mjs";
import { TRIBUTACAO_INTEGRAL } from "./consultas.mjs";
import { sortearAliquotasNominais } from "./montagem.mjs";
import { numeroCru } from "./numeros.mjs";
import { aliquota, dinheiro } from "./sorteio.mjs";

const DATA_COM_SELETIVO = "2027-04-01";
const CASOS_DE_SELETIVO_POR_DATA = { [DATA_COM_SELETIVO]: 60, "2029-04-01": 12, "2033-04-01": 12, "2026-04-01": 12 };

const GRUPOS_SELETIVOS_INCOMPLETOS = {
  6: (item) => {
    item.impostoSeletivo.quantidade = undefined;
  },
  7: (item) => {
    item.impostoSeletivo.unidade = undefined;
  },
  8: (item) => {
    item.impostoSeletivo = undefined;
  },
  9: (item) => {
    item.impostoSeletivo.quantidade = numeroCru(0);
  },
};

const ALIQUOTAS_NOMINAIS_NOS_LIMITES = {
  zeradas: { cbs: numeroCru("0"), ibsEstadual: numeroCru("0.0"), ibsMunicipal: numeroCru("0.0000") },
  cem: { cbs: numeroCru("100"), ibsEstadual: numeroCru("100.00"), ibsMunicipal: numeroCru("100.0000") },
  "acima de cem": { cbs: numeroCru("100.0001"), ibsEstadual: numeroCru("1"), ibsMunicipal: numeroCru("1") },
  "cinco casas": { cbs: numeroCru("8.80001"), ibsEstadual: numeroCru("1"), ibsMunicipal: numeroCru("1") },
  negativa: { cbs: numeroCru("-1"), ibsEstadual: numeroCru("1"), ibsMunicipal: numeroCru("1") },
  "sem cbs": { ibsEstadual: numeroCru("1"), ibsMunicipal: numeroCru("1") },
  "sem ibs municipal": { cbs: numeroCru("8.8"), ibsEstadual: numeroCru("1") },
  vazias: {},
  "como texto": { cbs: "8.80", ibsEstadual: "17.7", ibsMunicipal: "0" },
};

function classificacoesCom(contexto, data, filtro) {
  return contexto
    .classificacoesEm(data)
    .filter((classificacao) => filtro(classificacao, contexto.tratamentoDe(classificacao, data)));
}

function casosDeDiferimento(contexto, sorteio, data) {
  const diferidas = classificacoesCom(contexto, data, (_, tratamento) => tratamento?.valorDiferimento);
  return diferidas.flatMap((classificacao) =>
    repetir(6, (i) => {
      const item = contexto.item(sorteio, classificacao, data);
      const compra = i === 5 ? { tpEnteGov: sorteio.inteiro(1, 4) } : undefined;
      const nome = `diferimento ${classificacao.codigo} em ${data} ${i}`;
      return casoGeral(nome, contexto.operacao(sorteio, data, [item], { compra }));
    }),
  );
}

function casosDeMonofasia(contexto, sorteio, data) {
  const monofasicas = classificacoesCom(
    contexto,
    data,
    (classificacao) =>
      classificacao.gMonoPadrao || classificacao.gMonoReten || classificacao.gMonoRet || classificacao.gMonoDif,
  );
  return monofasicas.flatMap((classificacao) =>
    ["1", "7", "1000", "0.3333", "12345.6789"].map((quantidade, i) => {
      const item = contexto.item(sorteio, classificacao, data);
      item.quantidade = numeroCru(quantidade);
      item.unidade = sorteio.um(["LT", "KG", "UN"]);
      const nome = `monofasia ${classificacao.codigo} em ${data} ${i}`;
      return casoGeral(nome, contexto.operacao(sorteio, data, [item]));
    }),
  );
}

function sortearAliquotaDoSeletivo(sorteio) {
  return sorteio.um([
    { adValorem: aliquota(sorteio, 40) },
    { adRem: aliquota(sorteio, 5) },
    { adValorem: aliquota(sorteio, 40), adRem: aliquota(sorteio, 5) },
    undefined,
  ]);
}

function itemComSeletivo(contexto, sorteio, { data, ncms, variacao }) {
  const integral = contexto.tributacaoIntegralEm(data);
  const item = contexto.item(sorteio, integral, data, { nomenclatura: "ausente" });
  item.ncm = sorteio.um(ncms).codigo;
  item.impostoSeletivo = contexto.seletivo(sorteio, data, { base: item.baseCalculo });
  item.baseCalculo = sorteio.talvez(0.2) ? dinheiro(sorteio) : undefined;
  const nominal = sortearAliquotaDoSeletivo(sorteio);
  if (item.aliquotasNominais) item.aliquotasNominais.impostoSeletivo = nominal;
  GRUPOS_SELETIVOS_INCOMPLETOS[variacao]?.(item);
  return item;
}

function casosDeSeletivoEm(contexto, sorteio, data) {
  const daData = [...new Set(contexto.prefixosSeletivo(data))].sort();
  const prefixos = daData.length ? daData : contexto.prefixosSeletivo(DATA_COM_SELETIVO).sort();
  return repetir(CASOS_DE_SELETIVO_POR_DATA[data], (i) => {
    const prefixo = sorteio.um(prefixos);
    const ncms = contexto.ncmsEm(data).filter(({ codigo }) => codigo.startsWith(prefixo));
    if (!ncms.length) return [];
    const item = itemComSeletivo(contexto, sorteio, { data, ncms, variacao: i % 10 });
    const tpDoc = sorteio.um([undefined, undefined, 55, 65, 57]);
    return [casoGeral(`seletivo ${item.ncm} em ${data} ${i}`, contexto.operacao(sorteio, data, [item], { tpDoc }))];
  }).flat();
}

const grupoRegular = (contexto, classificacao) => ({
  cst: contexto.cstDe(classificacao),
  cClassTrib: classificacao.codigo,
});

function casosDeRegularPorSuspensa(contexto, sorteio, { data, suspensas, alvos }) {
  const operacaoSuspensa = (classificacao) => {
    const regular = grupoRegular(contexto, sorteio.um(alvos));
    return contexto.operacao(sorteio, data, [contexto.item(sorteio, classificacao, data, { regular })]);
  };
  return suspensas.flatMap((classificacao) =>
    repetir(2, (i) => {
      const tentativas = repetir(6, () => operacaoSuspensa(classificacao));
      return casoGeral(`regular ${classificacao.codigo} em ${data} ${i}`, ...tentativas);
    }),
  );
}

function casosDeRegularVariado(contexto, sorteio, { data, suspensas, alvos }) {
  return repetir(20, (i) => {
    const classificacao = sorteio.um(suspensas);
    const alvo = sorteio.um(alvos);
    const item = contexto.item(sorteio, classificacao, data, {
      regular: sorteio.um([
        grupoRegular(contexto, alvo),
        { cst: "000", cClassTrib: "999999" },
        { cst: "200", cClassTrib: TRIBUTACAO_INTEGRAL.cClassTrib },
      ]),
    });
    if (i % 5 === 0) item.tributacaoRegular = undefined;
    if (i % 5 === 1) item.cClassTrib = TRIBUTACAO_INTEGRAL.cClassTrib;
    const compra = i % 4 === 3 ? { tpEnteGov: sorteio.inteiro(1, 6) } : undefined;
    return casoGeral(`regular variado ${data} ${i}`, contexto.operacao(sorteio, data, [item], { compra }));
  });
}

function casosDeTributacaoRegular(contexto, sorteio) {
  return ["2026-04-01", "2027-04-01"].flatMap((data) => {
    const suspensas = classificacoesCom(contexto, data, (_, tratamento) => tratamento?.exigeTributacaoRegular);
    const grupo = { data, suspensas, alvos: contexto.classificacoesEm(data) };
    return [...casosDeRegularPorSuspensa(contexto, sorteio, grupo), ...casosDeRegularVariado(contexto, sorteio, grupo)];
  });
}

function casosDeAliquotaNominal(contexto, sorteio) {
  const data = "2027-08-08";
  const anterior = "2026-08-08";
  const nosLimites = Object.entries(ALIQUOTAS_NOMINAIS_NOS_LIMITES).map(([nome, aliquotas]) => {
    const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data, { aliquotas });
    return casoGeral(`nominais ${nome}`, contexto.operacao(sorteio, data, [item]));
  });
  const antesDaVigencia = repetir(8, (i) => {
    const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(anterior), anterior);
    item.aliquotasNominais =
      i % 2 ? sortearAliquotasNominais(sorteio) : { impostoSeletivo: { adValorem: aliquota(sorteio) } };
    return casoGeral(`nominais antes de 2027 ${i}`, contexto.operacao(sorteio, anterior, [item]));
  });
  return [...nosLimites, ...antesDaVigencia];
}

function casosDeCreditoEEstorno(contexto, sorteio) {
  return ["2026-04-01", "2027-04-01"].flatMap((data) => {
    const comCredito = classificacoesCom(
      contexto,
      data,
      (classificacao) => classificacao.gCredPresOper || classificacao.gEstornoCred,
    );
    return comCredito
      .filter((_, i) => i % 2 === 0)
      .map((classificacao) => {
        const item = contexto.item(sorteio, classificacao, data);
        const nome = `credito presumido ou estorno ${classificacao.codigo} em ${data}`;
        return casoGeral(nome, contexto.operacao(sorteio, data, [item]));
      });
  });
}

export function casosDeTributacao(contexto) {
  const sorteio = contexto.novoSorteio("tributacao");
  const porData = ["2026-04-01", "2027-04-01", "2030-04-01"].flatMap((data) => [
    ...casosDeDiferimento(contexto, sorteio, data),
    ...casosDeMonofasia(contexto, sorteio, data),
  ]);
  return [
    ...porData,
    ...Object.keys(CASOS_DE_SELETIVO_POR_DATA).flatMap((data) => casosDeSeletivoEm(contexto, sorteio, data)),
    ...casosDeTributacaoRegular(contexto, sorteio),
    ...casosDeAliquotaNominal(contexto, sorteio),
    ...casosDeCreditoEEstorno(contexto, sorteio),
  ];
}
