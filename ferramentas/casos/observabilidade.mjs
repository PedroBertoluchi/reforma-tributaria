import { casoDaPasta, nomeDaAlteracao, operacaoValida, repetir } from "./caso.mjs";
import { rota } from "./contexto.mjs";
import { numeroCru } from "./numeros.mjs";
import { dataNoAno, dataQualquer, dinheiro } from "./sorteio.mjs";

const ESTRAGOS_DO_ITEM = [
  () => ({ ncm: "99999999", nbs: undefined }),
  () => ({ cClassTrib: "999999" }),
  () => ({ cst: "999" }),
  () => ({ baseCalculo: undefined, impostoSeletivo: undefined }),
  () => ({ cst: "AB" }),
  () => ({ numero: 0 }),
  () => ({ baseCalculo: numeroCru("-5") }),
  () => ({ ncm: "10063021", nbs: "122011200" }),
  (sorteio) => ({ aliquotasNominais: undefined, baseCalculo: dinheiro(sorteio) }),
  () => ({ tributacaoRegular: { cst: "000", cClassTrib: "999999" } }),
  () => ({ nbs: "999999999", ncm: undefined }),
];

const CAMPOS_INVALIDOS_DA_OPERACAO = [
  ["id", undefined],
  ["versao", undefined],
  ["municipio", undefined],
  ["municipio", 10000000],
  ["municipio", 1234567],
  ["uf", "ZZ"],
  ["uf", "SPX"],
  ["itens", []],
  ["tpDoc", 0],
  ["tpDoc", 999],
  ["tpDoc", 56],
  ["dhFatoGerador", undefined],
];

const caso = casoDaPasta("observabilidade");

function itemTalvezEstragado(contexto, sorteio, { data, lista, numero }) {
  const classificacao = sorteio.talvez(0.5) ? contexto.tributacaoIntegralEm(data) : sorteio.um(lista);
  const item = contexto.item(sorteio, classificacao, data, { numero });
  if (sorteio.talvez(0.35)) Object.assign(item, sorteio.um(ESTRAGOS_DO_ITEM)(sorteio));
  return item;
}

function casosDeItens(contexto, sorteio) {
  return repetir(150, (i) => {
    const data = sorteio.talvez(0.6) ? dataNoAno(sorteio, 2026) : dataQualquer(sorteio);
    const lista = contexto.classificacoesEm(data);
    const itens = repetir(sorteio.inteiro(1, 4), (k) =>
      itemTalvezEstragado(contexto, sorteio, { data, lista, numero: k + 1 }),
    );
    const compra = sorteio.talvez(0.1) ? { tpEnteGov: sorteio.inteiro(1, 6) } : undefined;
    const tpDoc = sorteio.um([undefined, undefined, undefined, 55, 65, 57, 62]);
    const operacao = contexto.operacao(sorteio, data, itens, { compra, tpDoc });
    return caso(`itens ${i}`, rota.observabilidade, operacao);
  });
}

function casosDeCampoDaOperacao(contexto, sorteio) {
  return CAMPOS_INVALIDOS_DA_OPERACAO.map(([campo, valor]) => {
    const operacao = Object.assign(operacaoValida(contexto, sorteio), { [campo]: valor });
    return caso(`operacao ${nomeDaAlteracao(campo, valor)}`, rota.observabilidade, operacao);
  });
}

export function casosObservabilidade(contexto) {
  const sorteio = contexto.novoSorteio("observabilidade");
  return [...casosDeItens(contexto, sorteio), ...casosDeCampoDaOperacao(contexto, sorteio)];
}
