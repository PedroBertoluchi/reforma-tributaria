import { readFile } from "node:fs/promises";

const TECNOLOGIAS = [
  {
    id: "react",
    nome: "React",
    requisito: "React 18 ou mais novo.",
    atributos: "kebab",
    exemplo: { arquivo: "exemplos/react/src/Pagina.tsx" },
    documentacao: "pacotes/react/README.md",
  },
  {
    id: "blazor",
    nome: "Blazor",
    requisito: ".NET 10 ou 11, em Blazor Server ou WebAssembly. A conta roda no navegador nos dois.",
    atributos: "pascal",
    exemplo: { arquivo: "exemplos/blazor/Pages/Inicio.razor" },
    documentacao: "pacotes/dotnet/src/Bertoluchi.ReformaTributaria.Blazor/README.md",
  },
  {
    id: "html",
    nome: "HTML",
    requisito: "Um navegador atual. Não há o que compilar.",
    atributos: "kebab",
    exemplo: {
      arquivo: "exemplos/html/index.html",
      trecho: /^<calculadora-reforma-tributaria[^<]*<\/calculadora-reforma-tributaria>$/m,
    },
    documentacao: "exemplos/html/index.html",
  },
  {
    id: "dotnet",
    nome: ".NET",
    requisito: ".NET 10 ou 11. O pacote não traz dependência.",
    metodos: (nome) => nome[0].toUpperCase() + nome.slice(1),
    exemplo: { leiame: "csharp" },
    documentacao: "pacotes/dotnet/README.md",
  },
  {
    id: "rust",
    nome: "Rust",
    requisito: "Rust 1.88 ou mais novo. O crate não traz dependência nem usa unsafe.",
    metodos: (nome) => nome.replace(/[A-Z]/g, (letra) => "_" + letra.toLowerCase()),
    exemplo: { leiame: "rust" },
    documentacao: "pacotes/rust/README.md",
  },
  {
    id: "typescript",
    nome: "TypeScript",
    requisito: "Node 22 ou mais novo, ou o navegador. O pacote não traz dependência.",
    metodos: (nome) => nome,
    exemplo: { leiame: "ts" },
    documentacao: "pacotes/typescript/README.md",
  },
];

const CALCULOS = [
  ["Regime geral", "calcular"],
  ["Item a item, com os erros de cada um", "observar"],
  ["Pedágio", "calcularPedagio"],
  ["Base de cálculo da nota", "calcularBase"],
  ["Simples Nacional", "calcularSimplesNacional"],
  ["Mesmo JSON do serviço oficial", "executar"],
];

export const ATRIBUTO_DA_PREVIA = { kebab: 'tema="auto"', pascal: 'Tema="TemaDaCalculadora.Auto"' };

export function blocoDoLeiame(texto, linguagem) {
  const achado = texto.match(new RegExp("^```" + linguagem + "\\n([\\s\\S]*?)^```$", "m"));
  if (!achado) throw new Error("README sem bloco " + linguagem);
  return achado[1].trimEnd();
}

function trechoDoExemplo({ id, exemplo }, texto) {
  if (exemplo.leiame) return blocoDoLeiame(texto, exemplo.leiame);
  if (!exemplo.trecho) return texto;
  const achado = texto.match(exemplo.trecho);
  if (!achado) throw new Error("exemplo de " + id + " sem o trecho esperado");
  return achado[0];
}

function metodosDocumentados({ id, metodos }, leiame) {
  if (!metodos) return [];
  return CALCULOS.map(([calculo, nome]) => {
    const metodo = metodos(nome);
    if (!leiame.includes(metodo)) throw new Error(`README de ${id} não documenta ${metodo}`);
    return { calculo, metodo };
  });
}

export async function lerExemplos(raiz, instalacao) {
  const ler = async (caminho) => (await readFile(raiz + caminho, "utf8")).replace(/\r/g, "").trimEnd();
  return Promise.all(
    TECNOLOGIAS.map(async (tecnologia) => {
      const { id, nome, requisito, atributos, documentacao, exemplo } = tecnologia;
      const texto = await ler(exemplo.arquivo ?? documentacao);
      const usar = trechoDoExemplo(tecnologia, texto);
      const instalar = instalacao[id];
      if (!instalar) throw new Error("instalacao.json sem " + id);
      if (id === "html" && !texto.includes(instalar))
        throw new Error("o exemplo HTML não usa o endereço de instalacao.json");
      if (atributos && !usar.includes(ATRIBUTO_DA_PREVIA[atributos]))
        throw new Error("exemplo de " + id + " sem o tema que a prévia troca");
      return {
        id,
        nome,
        requisito,
        atributos,
        documentacao,
        instalar,
        usar,
        metodos: metodosDocumentados(tecnologia, texto),
      };
    }),
  );
}
