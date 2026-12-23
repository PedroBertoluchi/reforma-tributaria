export const REPOSITORIO = "https://github.com/PedroBertoluchi/reforma-tributaria";

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function limparDescricao(texto: string): string {
  return texto.replace(/<[^>]*>/g, "").replace(/^[\s\-\u2013]+/, "").replace(/[\s.:;]+$/, "").trim();
}

const agrupar = (inteiro: string): string => inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export function mascararValor(digitado: string): string {
  let t = digitado.replace(/[^\d,.]/g, "");
  const virgula = t.lastIndexOf(",");
  if (virgula >= 0 && t.lastIndexOf(".") > virgula) t = t.replace(/,/g, "").replace(/\.(?=.*\.)/g, "").replace(".", ",");
  else if (virgula < 0 && /^\d+\.\d{1,2}$/.test(t)) t = t.replace(".", ",");
  t = t.replace(/\./g, "");
  const i = t.indexOf(",");
  const inteiro = (i < 0 ? t : t.slice(0, i)).replace(/^0+(?=\d)/, "").slice(0, 13);
  if (i < 0) return agrupar(inteiro);
  return agrupar(inteiro || "0") + "," + t.slice(i + 1).replace(/,/g, "").slice(0, 2);
}

export interface ValorDigitado {
  texto: string;
  virgulaDePonto: boolean;
}

export function digitarValor(anterior: ValorDigitado, texto: string, cursor: number, colado: boolean): ValorDigitado {
  const fim = texto.slice(cursor);
  const cabe = (inicio: string): boolean => inicio.length + fim.length <= anterior.texto.length && anterior.texto.startsWith(inicio) && anterior.texto.endsWith(fim);
  const inicio = texto.slice(0, Math.max(0, cursor - 1));
  const tecla = !colado && cursor > 0 && cabe(inicio) && !cabe(texto.slice(0, cursor)) ? texto[cursor - 1] : null;
  if (tecla === null && (colado || !cabe(texto.slice(0, cursor)))) return { texto: mascararValor(texto), virgulaDePonto: false };
  const semMilhar = texto.replace(/\./g, "");
  if (tecla === ".") {
    if (semMilhar.includes(",")) return { texto: mascararValor(semMilhar), virgulaDePonto: anterior.virgulaDePonto };
    return { texto: mascararValor(inicio.replace(/\./g, "") + "," + fim.replace(/\./g, "")), virgulaDePonto: true };
  }
  if (tecla !== null && anterior.virgulaDePonto && /^\d+,\d{3}$/.test(semMilhar)) return { texto: mascararValor(semMilhar.replace(",", "")), virgulaDePonto: false };
  return { texto: mascararValor(semMilhar), virgulaDePonto: anterior.virgulaDePonto && semMilhar.includes(",") };
}

export function lerQuantidade(digitado: string): string | null {
  const t = digitado.trim();
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d{1,4})?$/.test(t)) return t.replace(/\./g, "").replace(",", ".");
  return /^\d+([.,]\d{1,4})?$/.test(t) ? t.replace(",", ".") : null;
}

export const dinheiroValido = (digitado: string): boolean => /^(R\$\s*)?(\d{1,3}(\.\d{3})+|\d+)([.,]\d{1,2})?$/.test(digitado.trim());

export function lerValor(digitado: string): string | null {
  const t = mascararValor(digitado).replace(/\./g, "");
  if (!t) return null;
  const [inteiro = "0", fracao = ""] = t.split(",");
  return inteiro + "." + (fracao + "00").slice(0, 2);
}

export function lerTaxa(digitado: string): string | null {
  const t = digitado.trim().replace("%", "").replace(",", ".").trim();
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(t)) return null;
  return Number(t) <= 100 ? t : null;
}

export function decimalBr(texto: string): string {
  const [inteiro = "0", fracao] = texto.split(".");
  return agrupar(inteiro) + (fracao === undefined ? "" : "," + fracao);
}

export const moedaBr = (texto: string): string => "R$ " + decimalBr(deCentavos(centavos(texto)));

export function percentualBr(texto: string): string {
  const limpo = texto.includes(".") ? texto.replace(/0+$/, "").replace(/\.$/, "") : texto;
  return decimalBr(limpo || "0") + "%";
}

export function centavos(texto: string): bigint {
  const [inteiro = "0", fracao = ""] = texto.split(".");
  return BigInt(inteiro || "0") * 100n + BigInt((fracao + "00").slice(0, 2));
}

export function deCentavos(v: bigint): string {
  const s = v.toString().padStart(3, "0");
  return s.slice(0, -2) + "." + s.slice(-2);
}

export const somar = (...valores: string[]): string => deCentavos(valores.reduce((s, v) => s + centavos(v), 0n));

export function percentualDe(parte: string, todo: string): string {
  const base = centavos(todo);
  if (base === 0n) return "0.00";
  return deCentavos((centavos(parte) * 10000n + base / 2n) / base);
}

export function falar(valor: string): string {
  const v = centavos(valor);
  const reais = v / 100n;
  const resto = v % 100n;
  const r = reais + (reais === 1n ? " real" : " reais");
  return resto === 0n ? r : r + " e " + resto + (resto === 1n ? " centavo" : " centavos");
}

export function hojeEmSaoPaulo(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

export function dataValida(data: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const d = new Date(data + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === data;
}

export const dataBr = (data: string): string => data.split("-").reverse().join("/");

export function formatarCodigo(tipo: "ncm" | "nbs" | null, codigo: string): string {
  if (tipo === "ncm" && codigo.length === 8) return codigo.slice(0, 4) + "." + codigo.slice(4, 6) + "." + codigo.slice(6);
  if (tipo === "nbs" && codigo.length === 9) return codigo[0] + "." + codigo.slice(1, 5) + "." + codigo.slice(5, 7) + "." + codigo.slice(7);
  return codigo;
}

export interface Candidato {
  cClassTrib: string;
  prefixo: string;
}

export interface Nome {
  condicional: boolean;
  direto?: string[];
}

export type Escolha = { tipo: "comum" } | { tipo: "aplicar"; cClassTrib: string } | { tipo: "perguntar"; opcoes: string[] };

export function escolherTratamento(codigo: string, candidatos: Candidato[], nomes: (cClassTrib: string) => Nome | undefined): Escolha {
  const reais = candidatos.filter((c) => c.cClassTrib !== "000001");
  if (!reais.length) return { tipo: "comum" };
  const maior = Math.max(...reais.map((c) => c.prefixo.length));
  const topo = reais.filter((c) => c.prefixo.length === maior);
  const unico = topo.length === 1 ? topo[0]!.cClassTrib : undefined;
  if (unico) {
    const n = nomes(unico);
    if (n && (!n.condicional || n.direto?.some((p) => codigo.startsWith(p)))) return { tipo: "aplicar", cClassTrib: unico };
  }
  return { tipo: "perguntar", opcoes: topo.slice(0, 3).map((c) => c.cClassTrib) };
}

export interface Traducao {
  codigo: string;
  texto: string;
  tecnico: boolean;
}

const COMBINACAO = "Essa combinação de CST e classificação não vale nessa data. Escolha outra na lista.";
const TRATAMENTO = "Esse tratamento não vale para esse produto. Toque em Trocar para ver os que valem.";
const REGULAR = "O grupo de tributação regular não combina com esse tratamento.";
const COMPLETAR = "Falta completar o código. Escolha um item mais específico na lista.";
const LOCAL = "Escolha o município na lista do estado.";
const CONFERIR = "Confira o valor: ele precisa ser informado e não pode ser menor que a base do Imposto Seletivo.";
const CODIGO = "Esse código não existe na tabela para essa data. Busque pelo nome.";
const SEM_ALIQUOTA = "Não há alíquota definida para essa data. Informe a que quer testar.";

const ERROS: Record<string, [string, string]> = {
  "ncm-nbs-simultaneas": ["REG-001", "Escolha um produto ou um serviço, não os dois."],
  "ncm-nao-encontrada": ["REG-002", CODIGO],
  "nbs-nao-encontrada": ["REG-003", CODIGO],
  "situacao-tributaria-nao-encontrada": ["REG-004", COMBINACAO],
  "classificacao-tributaria-nao-encontrada": ["REG-005", COMBINACAO],
  "classificacao-tributaria-nao-vinculada-situacao-tributaria": ["REG-006", COMBINACAO],
  "erro-nomenclatura": ["REG-007", TRATAMENTO],
  "tratamento-classificacao-nao-encontrado": ["REG-008", COMBINACAO],
  "grupo-tributacao-regular-nao-informado": ["REG-009", REGULAR],
  "incompatibilidade-suspensao": ["REG-010", "Esse tratamento não aceita suspensão. Escolha outro."],
  "ncm-nao-vinculada": ["REG-011", TRATAMENTO],
  "nbs-nao-vinculada": ["REG-012", TRATAMENTO],
  "dados-imposto-seletivo-nao-informados": ["REG-013", "Este produto paga Imposto Seletivo. Informe os dados dele."],
  "dados-imposto-seletivo-informados-indevidamente": ["REG-014", "Este item não paga Imposto Seletivo. Remova os dados dele."],
  "ncm-completo-nao-informado": ["REG-015", COMPLETAR],
  "nbs-completo-nao-informado": ["REG-016", COMPLETAR],
  "municipio-nao-pertencente-uf": ["REG-018", LOCAL],
  "municipio-nao-encontrado": ["REG-019", LOCAL],
  "uf-nao-encontrada": ["REG-020", LOCAL],
  "fato-gerador-nao-informada": ["REG-021", "Informe a data da venda."],
  "grupo-tributacao-regular-informado-indevidamente": ["REG-022", REGULAR],
  "base-calculo-nao-informada": ["REG-025", CONFERIR],
  "base-calculo-inconsistente": ["REG-026", CONFERIR],
  "base-calculo-menor-base-calculo-imposto-seletivo": ["REG-027", CONFERIR],
  "aliquota-imposto-seletivo-nao-informada": ["REG-035", "Este produto paga Imposto Seletivo. Informe os dados dele."],
  "aliquotas-nominais-informadas-indevidamente": ["REG-036", "Nessa data a alíquota é a oficial. Remova a que foi digitada."],
  "aliquotas-nominais-nao-informadas": ["REG-037", SEM_ALIQUOTA],
  "aliquota-nao-encontrada": ["CAL-001", SEM_ALIQUOTA],
  "aliquota-padrao-nao-encontrada": ["CAL-002", SEM_ALIQUOTA],
  "aliquota-referencia-nao-encontrada": ["CAL-003", SEM_ALIQUOTA],
  "aliquota-ad-rem-nao-encontrada": ["CAL-004", SEM_ALIQUOTA],
  "erro-falta-implementacao": ["CAL-007", "Esse tipo de operação ainda não é calculado por esta calculadora. Não mostramos um número aproximado."],
};

export const FALHA_TECNICA = "Algo deu errado na nossa conta. O número não foi calculado.";

export function traduzirErro(tipo: string, detalhe = ""): Traducao {
  const chave = tipo.slice(tipo.lastIndexOf("/") + 1);
  const achado = Object.hasOwn(ERROS, chave) ? ERROS[chave] : undefined;
  if (achado) return { codigo: achado[0], texto: achado[1], tecnico: false };
  if (chave === "erro-generico-validacao" && /quantidade/i.test(detalhe)) return { codigo: "REG-023", texto: "Informe a quantidade e a unidade.", tecnico: false };
  return { codigo: chave || "desconhecido", texto: FALHA_TECNICA, tecnico: true };
}

export interface Resumo {
  total: string;
  percentual: string;
  cbs: string;
  ibsEstado: string;
  ibsMunicipio: string;
  seletivo: string;
  simulacao: boolean;
}

export const resumoVazio = (): Resumo => ({ total: "", percentual: "", cbs: "", ibsEstado: "", ibsMunicipio: "", seletivo: "", simulacao: false });

export function resumir(saida: unknown, base: string, simulacao: boolean): Resumo {
  const t = (saida as any)?.total?.tribCalc ?? {};
  const grupo = t.IBSCBSTot ?? {};
  const mono = grupo.gMono ?? {};
  const cbs = somar(grupo.gCBS?.vCBS ?? "0", mono.vCBSMono ?? "0", mono.vCBSMonoReten ?? "0");
  const ibsEstado = somar(grupo.gIBS?.gIBSUF?.vIBSUF ?? "0", mono.vIBSMono ?? "0", mono.vIBSMonoReten ?? "0");
  const ibsMunicipio = somar(grupo.gIBS?.gIBSMun?.vIBSMun ?? "0");
  const seletivo = somar(t.ISTot?.vIS ?? "0");
  const total = somar(cbs, ibsEstado, ibsMunicipio, seletivo);
  return { total, percentual: percentualDe(total, base), cbs, ibsEstado, ibsMunicipio, seletivo, simulacao };
}

export function contraste(a: string, b: string): number {
  const luz = (hex: string): number => {
    const h = hex.length === 4 ? hex.slice(1).replace(/./g, "$&$&") : hex.slice(1);
    const [r, g, bl] = [0, 2, 4].map((i) => {
      const c = parseInt(h.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
