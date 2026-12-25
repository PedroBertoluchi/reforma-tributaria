import { aparado, paraInteiro } from "../nucleo/entrada.js";
import {
  ErroDeLeitura,
  LIMITE_DE_LISTA,
  Numero,
  quantidadeNaChave,
  repetidos,
  type Json,
  type ObjetoJson,
} from "../nucleo/json.js";

export const ANEXOS = ["I", "II", "III", "IV", "V"] as const;
export type Anexo = (typeof ANEXOS)[number];
export const ANEXOS_COM_ISS: ReadonlySet<string> = new Set(["III", "IV", "V"]);

export interface Item {
  numero?: number | undefined;
  atividade?: string | undefined;
  classificacao?: string | undefined;
  baseCalculo?: string | undefined;
  seletivo?: string | undefined;
  ncm?: string | undefined;
  nbs?: string | undefined;
  pIbs?: string | undefined;
  pCbs?: string | undefined;
  tribIssqn?: string | undefined;
  tpRetIssqn?: string | undefined;
  tpBm?: string | undefined;
}

export interface ParLido {
  pCbs: string | undefined;
  pIbs: string | undefined;
}

export interface AnexoLido {
  par: ParLido;
  semRedistribuicao: ParLido | undefined;
}

export interface Efetivas {
  fatorR: boolean | undefined;
  impedimento: boolean;
  anexos: Partial<Record<Anexo, AnexoLido>>;
}

export interface Operacao {
  id: string | undefined;
  versao: string | undefined;
  data: string | undefined;
  tpDoc: string | undefined;
  crt: string | undefined;
  tpRegime: string | undefined;
  opSimpNac: string | undefined;
  regApIbsCbs: string | undefined;
  regApTrib: string | undefined;
  tpEnteGov: string | undefined;
  efetivas: Efetivas | undefined;
  itens: (Item | null)[] | undefined;
}

const ehObjeto = (valor: Json): valor is ObjetoJson =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor) && !(valor instanceof Numero);

const invalido = (tipo: string, nome: string): ErroDeLeitura =>
  new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\` (${nome})`);

const lerCampo = (objeto: ObjetoJson, nome: string): Json | undefined =>
  Object.hasOwn(objeto, nome) ? (objeto[nome] ?? undefined) : undefined;

function lerTexto(objeto: ObjetoJson, nome: string): string | undefined {
  const valor = lerCampo(objeto, nome);
  if (valor === undefined) return undefined;
  if (typeof valor === "string") return valor;
  if (valor instanceof Numero) return valor.texto;
  if (typeof valor === "boolean") return String(valor);
  throw invalido("java.lang.String", nome);
}

function lerObjeto(objeto: ObjetoJson, nome: string): ObjetoJson | undefined {
  const valor = lerCampo(objeto, nome);
  if (valor === undefined) return undefined;
  if (ehObjeto(valor)) return valor;
  throw invalido("java.lang.Object", nome);
}

function lerLogico(objeto: ObjetoJson, nome: string): boolean | undefined {
  const valor = lerCampo(objeto, nome);
  if (valor === undefined || typeof valor === "boolean") return valor;
  if (valor instanceof Numero && !/[.eE]/.test(valor.texto)) return /[1-9]/.test(valor.texto);
  if (typeof valor === "string") {
    const texto = aparado(valor);
    if (texto === "" || texto === "null") return undefined;
    if (texto === "true" || texto === "True" || texto === "TRUE") return true;
    if (texto === "false" || texto === "False" || texto === "FALSE") return false;
  }
  throw invalido("java.lang.Boolean", nome);
}

function conferirRepetidos(objeto: ObjetoJson, ler: (repetido: ObjetoJson) => unknown): void {
  for (const [nome, anterior] of repetidos.get(objeto) ?? []) ler({ [nome]: anterior });
}

function lerApelido(objeto: ObjetoJson, apelidos: string[]): string | undefined {
  const nome = Object.keys(objeto)
    .reverse()
    .find((campo) => apelidos.includes(campo));
  return nome === undefined ? undefined : lerTexto(objeto, nome);
}

function lerNumeroDoItem(objeto: ObjetoJson): number | undefined {
  const valor = lerCampo(objeto, "numero");
  if (valor === undefined || (typeof valor === "string" && ["", "null"].includes(aparado(valor)))) return undefined;
  return paraInteiro(valor, "java.lang.Integer", 31);
}

function lerItem(objeto: ObjetoJson): Item {
  conferirRepetidos(objeto, lerItem);
  return {
    numero: lerNumeroDoItem(objeto),
    atividade: lerTexto(objeto, "cAtivSN"),
    classificacao: lerTexto(objeto, "cClassTrib"),
    baseCalculo: lerTexto(objeto, "baseCalculo"),
    seletivo: lerTexto(objeto, "valorImpostoSeletivo"),
    ncm: lerApelido(objeto, ["ncm", "NCM"]),
    nbs: lerApelido(objeto, ["nbs", "NBS"]),
    pIbs: lerTexto(objeto, "pIBSSN"),
    pCbs: lerTexto(objeto, "pCBSSN"),
    tribIssqn: lerTexto(objeto, "tribISSQN"),
    tpRetIssqn: lerTexto(objeto, "tpRetISSQN"),
    tpBm: lerTexto(objeto, "tpBM"),
  };
}

const lerPar = (objeto: ObjetoJson): ParLido => ({
  pCbs: lerTexto(objeto, "pCBSSN"),
  pIbs: lerTexto(objeto, "pIBSSN"),
});

function lerAnexo(efetivas: ObjetoJson, sigla: string): AnexoLido | undefined {
  const anexo = lerObjeto(efetivas, `anexo${sigla}`);
  if (!anexo) return undefined;
  const semIss = ANEXOS_COM_ISS.has(sigla) ? lerObjeto(anexo, "semRedistribuicaoISS") : undefined;
  const semRedistribuicao = semIss && lerPar(semIss);
  return { par: lerPar(anexo), semRedistribuicao };
}

function lerAnexos(efetivas: ObjetoJson): Efetivas["anexos"] {
  const anexos: Efetivas["anexos"] = {};
  for (const sigla of ANEXOS) {
    const anexo = lerAnexo(efetivas, sigla);
    if (anexo) anexos[sigla] = anexo;
  }
  return anexos;
}

function lerEfetivas(objeto: ObjetoJson): Efetivas {
  return {
    fatorR: lerLogico(objeto, "fatorR"),
    impedimento: lerLogico(objeto, "impedimentoSublimite") === true,
    anexos: lerAnexos(objeto),
  };
}

function lerRaiz(json: Json, tipo: string): ObjetoJson {
  if (ehObjeto(json)) return json;
  if (Array.isArray(json)) {
    const origem = "from Array value (token `JsonToken.START_ARRAY`)";
    throw new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\` ${origem}`);
  }
  if (typeof json === "string") {
    throw new ErroDeLeitura(
      `Cannot construct instance of \`${tipo}\` (although at least one Creator exists): ` +
        `no String-argument constructor/factory method to deserialize from String value ('${json}')`,
    );
  }
  throw new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\``);
}

function lerItens(objeto: ObjetoJson): (Item | null)[] | undefined {
  const lista = lerCampo(objeto, "itens");
  if (lista === undefined) return undefined;
  if (!Array.isArray(lista)) throw invalido("java.util.ArrayList", "itens");
  return lista.map((elemento) => {
    if (elemento === null) return null;
    if (ehObjeto(elemento)) return lerItem(elemento);
    throw invalido("java.lang.Object", "itens");
  });
}

export function lerOperacao(json: Json, tipo: string, assistido: boolean): Operacao {
  const raiz = lerRaiz(json, tipo);
  if (quantidadeNaChave(raiz, "itens") > LIMITE_DE_LISTA) {
    throw new ErroDeLeitura("Quantidade de itens acima do limite");
  }
  conferirRepetidos(raiz, (repetido) => lerOperacao(repetido, tipo, assistido));
  const itens = lerItens(raiz);
  const aliquotas = assistido ? undefined : lerObjeto(raiz, "aliquotasEfetivas");
  const efetivas = aliquotas && lerEfetivas(aliquotas);
  return {
    id: lerTexto(raiz, "id"),
    versao: lerTexto(raiz, "versao"),
    data: lerTexto(raiz, "data"),
    tpDoc: lerTexto(raiz, "tpDoc"),
    crt: lerTexto(raiz, "CRT"),
    tpRegime: lerTexto(raiz, "tpRegimeIBSCBS"),
    opSimpNac: lerTexto(raiz, "opSimpNac"),
    regApIbsCbs: lerTexto(raiz, "regApIBSCBSSN"),
    regApTrib: lerTexto(raiz, "regApTribSN"),
    tpEnteGov: lerTexto(raiz, "tpEnteGov"),
    efetivas,
    itens,
  };
}
