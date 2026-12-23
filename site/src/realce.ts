type Classe = "k" | "a" | "s" | "n" | "c";
type Regra = readonly [classe: Classe, forma: string];

const PALAVRAS = [
  "import",
  "from",
  "export",
  "default",
  "function",
  "return",
  "const",
  "let",
  "var",
  "using",
  "new",
  "public",
  "private",
  "class",
  "struct",
  "fn",
  "use",
  "mut",
  "pub",
  "if",
  "else",
  "await",
  "async",
  "void",
  "type",
  "true",
  "false",
].join("|");

const COMANDO: readonly Regra[] = [
  ["k", "(?<=^|&& )(?:npm|cargo|dotnet|curl)\\b|</?script\\b"],
  ["s", '"[^"]*"|https://[^\\s"<>]+'],
  ["a", "(?<= )--?[A-Za-z][\\w-]*"],
];
const MARCACAO: readonly Regra[] = [
  ["k", "</?[A-Za-z][\\w.-]*|/?>"],
  ["a", "\\b[A-Za-z][\\w-]*(?==)"],
];
const PROGRAMA: readonly Regra[] = [
  ["k", "@[a-z]+|\\b(?:" + PALAVRAS + ")\\b"],
  ["n", "\\b\\d[\\d_.]*(?:m\\b|\\b)"],
];
const COMENTARIO_E_TEXTO: readonly Regra[] = [
  ["c", "//[^\\n]*|<!--[\\s\\S]*?-->"],
  ["s", '"(?:\\\\.|[^"\\\\\\n])*"'],
];
const COM_MARCACAO = new Set(["react", "blazor", "html", "xml"]);
const ENTIDADES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

const escapar = (texto: string): string => texto.replace(/[&<>"]/g, (caractere) => ENTIDADES[caractere] ?? caractere);

function regrasDe(linguagem: string): readonly Regra[] {
  if (linguagem === "comando") return COMANDO;
  return [...COMENTARIO_E_TEXTO, ...(COM_MARCACAO.has(linguagem) ? MARCACAO : []), ...PROGRAMA];
}

export function realcar(texto: string, linguagem: string): string {
  const regras = regrasDe(linguagem);
  const busca = new RegExp(regras.map(([, forma]) => "(" + forma + ")").join("|"), "gm");
  let saida = "";
  let fim = 0;
  for (const achado of texto.matchAll(busca)) {
    const regra = regras[achado.slice(1).findIndex((grupo) => grupo !== undefined)];
    saida += escapar(texto.slice(fim, achado.index)) + `<span class="r-${regra?.[0]}">${escapar(achado[0])}</span>`;
    fim = achado.index + achado[0].length;
  }
  return saida + escapar(texto.slice(fim));
}
