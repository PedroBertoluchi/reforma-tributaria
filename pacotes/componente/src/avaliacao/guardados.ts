import type { Guardado } from "../estado.js";
import type { Contexto, Pedido } from "../motor.js";
import { lerTaxa, moedaBr } from "../numeros.js";
import { dataCalculavel } from "../datas.js";
import type { Cena } from "./cena.js";
import { seletivoDoPedido } from "./seletivo.js";
import { erroDaTaxa } from "./validacao.js";

export interface GuardadosAvaliados {
  pedidos: Pedido[];
  pedemTaxa: Set<Guardado>;
  semTaxa: string[];
  invalido: boolean;
  simulacao: boolean;
}

export interface LinhaDeItem {
  guardado: Guardado;
  nome: string;
  valor: string;
  tratamento: string;
  taxa: { digitada: string; erro: string } | null;
}

export interface ItensDaVenda {
  linhas: LinhaDeItem[];
  removido: boolean;
}

export const avisoDeItemAdicionado = (nome: string, quantos: number): string =>
  "Adicionado: " + nome + " (" + quantos + (quantos === 1 ? " item)" : " itens)");

export function avaliarGuardados({ venda, motor, ano }: Cena, contexto: Contexto): GuardadosAvaliados {
  const avaliados: GuardadosAvaliados = {
    pedidos: [],
    pedemTaxa: new Set(),
    semTaxa: [],
    invalido: false,
    simulacao: false,
  };
  for (const guardado of venda.guardados) {
    const { pedido, cobrado } = seletivoDoPedido(motor, contexto, guardado.pedido, guardado.ajustes, ano);
    avaliados.pedidos.push(pedido);
    if (!cobrado) continue;
    const digitada = guardado.ajustes.taxas[ano];
    if (cobrado.falta || digitada !== undefined) avaliados.pedemTaxa.add(guardado);
    if (cobrado.falta) avaliados.semTaxa.push(guardado.nome);
    avaliados.invalido ||= digitada !== undefined && lerTaxa(digitada) === null;
    avaliados.simulacao ||= cobrado.simulacao;
  }
  return avaliados;
}

export function itensDaVenda(cena: Cena, pedemTaxa: Set<Guardado>): ItensDaVenda {
  const { venda, motor, ano, hoje, data } = cena;
  const dia = dataCalculavel(data) ? data : hoje;
  const linhas = venda.guardados.map((guardado) => {
    const digitada = guardado.ajustes.taxas[ano] ?? "";
    return {
      guardado,
      nome: guardado.nome,
      valor: moedaBr(guardado.pedido.valor),
      tratamento: motor.nomeDoTratamento(guardado.pedido.cClassTrib, dia),
      taxa: pedemTaxa.has(guardado) ? { digitada, erro: erroDaTaxa(digitada) } : null,
    };
  });
  return { linhas, removido: venda.removido !== null };
}
