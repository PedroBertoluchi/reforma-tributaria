const PALAVRAS = "import|from|export|default|function|return|const|let|var|using|new|public|private|class|struct|fn|use|mut|pub|if|else|await|async|void|type|true|false";
const MARCACAO = new Set(["react", "blazor", "html", "xml"]);
const escapar = (texto: string): string => texto.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

export function realcar(texto: string, linguagem: string): string {
  const regras: [string, string][] = linguagem === "comando"
    ? [["k", "(?<=^|&& )(?:npm|cargo|dotnet|curl)\\b|</?script\\b"], ["s", "\"[^\"]*\"|https://[^\\s\"<>]+"], ["a", "(?<= )--?[A-Za-z][\\w-]*"]]
    : [
        ["c", "\\/\\/[^\\n]*|<!--[\\s\\S]*?-->"],
        ["s", "\"(?:\\\\.|[^\"\\\\\\n])*\""],
        ...(MARCACAO.has(linguagem) ? ([["k", "</?[A-Za-z][\\w.-]*|/?>"], ["a", "\\b[A-Za-z][\\w-]*(?==)"]] as [string, string][]) : []),
        ["k", "@[a-z]+|\\b(?:" + PALAVRAS + ")\\b"],
        ["n", "\\b\\d[\\d_.]*(?:m\\b|\\b)"],
      ];
  const busca = new RegExp(regras.map(([, forma]) => "(" + forma + ")").join("|"), "gm");
  let saida = "";
  let fim = 0;
  for (const achado of texto.matchAll(busca)) {
    const classe = regras[achado.slice(1).findIndex((g) => g !== undefined)]![0];
    saida += escapar(texto.slice(fim, achado.index)) + `<span class="r-${classe}">${escapar(achado[0])}</span>`;
    fim = achado.index + achado[0].length;
  }
  return saida + escapar(texto.slice(fim));
}
