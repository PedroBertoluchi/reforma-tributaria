import { casoGeral, repetir } from "./caso.mjs";
import { decimal, numeroCru } from "./numeros.mjs";

const PONTOS_DE_2026 = [9000, 1000];
const REDUCOES_COM_EMPATE = ["30", "50", "70"];

function maximoDivisorComum(a, b) {
  return b ? maximoDivisorComum(b, a % b) : a;
}

function inversoModular(valor, modulo) {
  let [anterior, atual, resto, divisor] = [0, 1, valor % modulo, modulo];
  while (resto) {
    const quociente = Math.floor(divisor / resto);
    const proximoResto = divisor - quociente * resto;
    const proximo = anterior - quociente * atual;
    divisor = resto;
    resto = proximoResto;
    anterior = atual;
    atual = proximo;
  }
  return ((anterior % modulo) + modulo) % modulo;
}

function baseComEmpate(sorteio, pontos) {
  const comum = maximoDivisorComum(pontos, 1000000);
  if (500000 % comum) return null;
  const modulo = 1000000 / comum;
  const inverso = inversoModular(pontos / comum, modulo);
  const menor = Number((BigInt(500000 / comum) * BigInt(inverso)) % BigInt(modulo));
  return menor + modulo * sorteio.inteiro(0, Math.min(200, Math.floor(5000000 / modulo)));
}

function casoDeEmpate(contexto, sorteio, { nome, data, ...opcoes }) {
  const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data, opcoes);
  return casoGeral(nome, contexto.operacao(sorteio, data, [item]));
}

function casosDeEmpateEm2026(contexto, sorteio) {
  return repetir(30, (i) => {
    const base = numeroCru(decimal(baseComEmpate(sorteio, sorteio.um(PONTOS_DE_2026)), 2));
    return casoDeEmpate(contexto, sorteio, { nome: `empate 2026 ${i}`, data: "2026-10-10", base });
  });
}

function casosDeEmpateNominal(contexto, sorteio) {
  return repetir(90, (i) => {
    const data = `${sorteio.inteiro(2027, 2033)}-10-10`;
    let pontos, base;
    do {
      pontos = sorteio.um([sorteio.inteiro(1, 300000), sorteio.inteiro(1, 400) * 625, sorteio.inteiro(1, 100) * 2500]);
      base = baseComEmpate(sorteio, pontos);
    } while (!base);
    const aliquota = numeroCru(decimal(pontos, 4));
    return casoDeEmpate(contexto, sorteio, {
      nome: `empate nominal ${i}`,
      data,
      base: numeroCru(decimal(base, 2)),
      aliquotas: { cbs: aliquota, ibsEstadual: aliquota, ibsMunicipal: aliquota },
    });
  });
}

function reduzidasEm(contexto, data) {
  const temReducao = (classificacao) =>
    contexto.tabelas.percentuaisReducao.some(
      (reducao) =>
        reducao.classificacao === classificacao.id && REDUCOES_COM_EMPATE.includes(String(Number(reducao.valor))),
    );
  return contexto
    .classificacoesEm(data)
    .filter(
      (classificacao) =>
        contexto.tratamentoDe(classificacao, data)?.possuiPercentualReducao && temReducao(classificacao),
    );
}

function casosDeEmpateNaAliquotaEfetiva(contexto, sorteio) {
  const data = "2027-10-10";
  const reduzidas = reduzidasEm(contexto, data);
  const meio = () => numeroCru(decimal(sorteio.inteiro(0, 3000) * 10 + 5, 4));
  return repetir(reduzidas.length ? 40 : 0, (i) => {
    const classificacao = sorteio.um(reduzidas);
    const centavos = sorteio.um([5, 15, 25, 50, 12345, 999999995]) * sorteio.um([1, 10, 100]);
    const item = contexto.item(sorteio, classificacao, data, {
      base: numeroCru(decimal(centavos, 2)),
      aliquotas: { cbs: meio(), ibsEstadual: meio(), ibsMunicipal: meio() },
    });
    const nome = `empate na aliquota efetiva ${classificacao.codigo} ${i}`;
    return casoGeral(nome, contexto.operacao(sorteio, data, [item]));
  });
}

export function casosDeArredondamento(contexto) {
  const sorteio = contexto.novoSorteio("arredondamento");
  return [
    ...casosDeEmpateEm2026(contexto, sorteio),
    ...casosDeEmpateNominal(contexto, sorteio),
    ...casosDeEmpateNaAliquotaEfetiva(contexto, sorteio),
  ];
}
