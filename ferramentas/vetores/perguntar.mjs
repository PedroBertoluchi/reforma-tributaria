import { Agent, request } from "node:http";
import { rota } from "../casos/contexto.mjs";
import { serializar } from "../casos/numeros.mjs";
import { normalizar } from "./normalizar.mjs";

const PEDIDOS_SIMULTANEOS = 6;
const agente = new Agent({ keepAlive: true, maxSockets: 8 });

function cabecalhos(corpo) {
  return {
    host: "localhost",
    "content-type": "application/json",
    "accept-language": "pt-BR",
    "content-length": Buffer.byteLength(corpo),
  };
}

function enviar(caminho, corpo, enderecos) {
  const endereco = caminho.startsWith(rota.simples) ? enderecos.simples : enderecos.geral;
  const { hostname, port } = new URL(endereco);
  const opcoes = {
    hostname,
    port,
    path: caminho,
    method: "POST",
    agent: agente,
    timeout: 60000,
    headers: cabecalhos(corpo),
  };
  return new Promise((aceitar, recusar) => {
    const pedido = request(opcoes, (resposta) => {
      const pedacos = [];
      resposta.on("data", (pedaco) => pedacos.push(pedaco));
      resposta.on("end", () => {
        const texto = Buffer.concat(pedacos).toString("utf8");
        aceitar({ status: resposta.statusCode, saida: texto ? normalizar(caminho, texto) : "null" });
      });
    });
    pedido.on("timeout", () => pedido.destroy(new Error(`tempo esgotado em ${caminho}`)));
    pedido.on("error", recusar);
    pedido.end(corpo);
  });
}

async function resolverCaso(caso, enderecos) {
  let primeiro;
  for (const entrada of caso.entradas) {
    const texto = typeof entrada === "string" ? entrada : serializar(entrada);
    const resolvido = { ...caso, entrada: texto, ...(await enviar(caso.caminho, texto, enderecos)) };
    if (resolvido.status === 200) return resolvido;
    primeiro ??= resolvido;
  }
  return primeiro;
}

async function emParalelo(itens, limite, fazer) {
  const saida = new Array(itens.length);
  let proximo = 0;
  await Promise.all(
    Array.from({ length: limite }, async () => {
      while (proximo < itens.length) {
        const i = proximo++;
        saida[i] = await fazer(itens[i]);
      }
    }),
  );
  return saida;
}

export function resolverCasos(casos, enderecos) {
  return emParalelo(casos, PEDIDOS_SIMULTANEOS, (caso) => resolverCaso(caso, enderecos));
}

export function encerrarConexoes() {
  agente.destroy();
}
