import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tentarJson } from "../arquivos.mjs";
import { raizDaBaseDeCalculo, rota } from "../casos/contexto.mjs";
import { pastaFonte, pastaSaida, repositorios } from "../motor-oficial.mjs";
import { comparar } from "../ordem.mjs";

const AMOSTRA_DO_LOTE = 100;
const IDENTIFICADOR_UNICO = /"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"/gi;
const IDENTIFICADOR_FIXO = '"00000000-0000-4000-8000-000000000000"';

const pastaPorRota = new Map([
  [rota.geral, "regime-geral"],
  [rota.observabilidade, "observabilidade"],
  [rota.pedagio, "pedagio"],
]);

function minificar(texto) {
  return texto.replace(/("(?:\\.|[^"\\])*")|\s+/g, (_, cadeia) => cadeia ?? "");
}

function pastaDaRota(caminho) {
  if (caminho.startsWith(raizDaBaseDeCalculo)) return "base-calculo";
  if (caminho.startsWith(rota.simples)) return "simples-nacional";
  return pastaPorRota.get(caminho) ?? null;
}

function rotaDoCorpo(corpo) {
  const temAno = Boolean(corpo.anoFatoGerador);
  if (corpo.trechos) return rota.pedagio;
  if (corpo.situacao !== undefined && temAno) return rota.baseNfse;
  if (corpo.natureza !== undefined && temAno) return rota.baseUnificada;
  if (corpo.itens && corpo.municipio !== undefined && !corpo.objetos) return rota.geral;
  return null;
}

function capturado(linha) {
  const [caminho, corpo = ""] = linha.split(" ");
  return {
    caminho: `/api${caminho.replace(/^\/api(?=\/)/, "")}`,
    texto: Buffer.from(corpo, "base64").toString("utf8"),
  };
}

function corposCapturados() {
  return readdirSync(pastaSaida)
    .filter((arquivo) => arquivo.startsWith("captura-"))
    .sort(comparar)
    .flatMap((arquivo) => readFileSync(join(pastaSaida, arquivo), "utf8").split("\n").filter(Boolean).map(capturado));
}

function arquivosDeTeste({ nome }) {
  const pasta = join(pastaFonte, nome, "src/test/resources");
  return readdirSync(pasta, { recursive: true })
    .filter((arquivo) => arquivo.endsWith(".json"))
    .map((arquivo) => join(pasta, arquivo))
    .sort(comparar);
}

function corposDosTestes() {
  return repositorios.flatMap(arquivosDeTeste).flatMap((arquivo) => {
    const texto = readFileSync(arquivo, "utf8").replace(/^\uFEFF/, "");
    const corpo = tentarJson(texto);
    if (corpo === undefined) return [];
    const caminho = rotaDoCorpo(corpo);
    return caminho ? [{ caminho, texto }] : [];
  });
}

function semRepeticao(corpos) {
  const vistos = new Map();
  for (const { caminho, texto } of corpos) {
    const pasta = pastaDaRota(caminho);
    if (!pasta || tentarJson(texto) === undefined) continue;
    const entrada = minificar(texto).replace(IDENTIFICADOR_UNICO, IDENTIFICADOR_FIXO);
    const semId = `${caminho} ${entrada.replace(/"id":"(?:\\.|[^"\\])*",?/, "")}`;
    const atual = vistos.get(semId);
    if (!atual || comparar(entrada, atual.entrada) < 0) vistos.set(semId, { pasta, caminho, entrada });
  }
  return [...vistos.values()].sort((a, b) => comparar(a.caminho, b.caminho) || comparar(a.entrada, b.entrada));
}

const doLote = ({ entrada }) => /"id":"lote-\d+"/.test(entrada);

function amostraDoLote(casos) {
  const lote = casos.filter(doLote);
  const passo = Math.max(1, Math.floor(lote.length / AMOSTRA_DO_LOTE));
  return lote.filter((_, i) => i % passo === 0).slice(0, AMOSTRA_DO_LOTE);
}

export function casosOficiais() {
  const unicos = semRepeticao([...corposCapturados(), ...corposDosTestes()]);
  return unicos
    .filter((caso) => !doLote(caso))
    .concat(amostraDoLote(unicos))
    .map((caso, i) => ({
      pasta: caso.pasta,
      nome: `${doLote(caso) ? "lote" : "oficial"} ${i}`,
      caminho: caso.caminho,
      entradas: [caso.entrada],
    }));
}
