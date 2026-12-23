import { readFile } from "node:fs/promises";

export const NOMES = { react: "React", blazor: "Blazor", html: "HTML", dotnet: ".NET", rust: "Rust", typescript: "TypeScript" };

export function blocoDoReadme(texto, linguagem) {
  const achado = texto.replace(/\r/g, "").match(new RegExp("^```" + linguagem + "\\n([\\s\\S]*?)^```$", "m"));
  if (!achado) throw new Error("README sem bloco " + linguagem);
  return achado[1].trimEnd();
}

export async function lerExemplos(raiz, instalacao) {
  const ler = async (caminho) => (await readFile(raiz + caminho, "utf8")).replace(/\r/g, "").trimEnd();
  const pagina = await ler("exemplos/html/index.html");
  if (!pagina.includes(instalacao.html)) throw new Error("o exemplo HTML não usa o endereço de instalacao.json");
  const tag = pagina.match(/^<calculadora-reforma-tributaria[^\n]*$/m);
  if (!tag) throw new Error("o exemplo HTML não tem a tag");

  const exemplos = [
    { id: "react", estilo: "kebab", usar: await ler("exemplos/react/src/Pagina.tsx"), documentacao: "pacotes/react/README.md" },
    { id: "blazor", estilo: "pascal", usar: await ler("exemplos/blazor/Pages/Inicio.razor"), documentacao: "pacotes/dotnet/src/Bertoluchi.ReformaTributaria.Blazor/README.md" },
    { id: "html", estilo: "kebab", usar: tag[0], documentacao: "exemplos/html/index.html" },
    { id: "dotnet", usar: blocoDoReadme(await ler("pacotes/dotnet/README.md"), "csharp"), documentacao: "pacotes/dotnet/README.md" },
    { id: "rust", usar: blocoDoReadme(await ler("pacotes/rust/README.md"), "rust"), documentacao: "pacotes/rust/README.md" },
    { id: "typescript", usar: blocoDoReadme(await ler("pacotes/typescript/README.md"), "ts"), documentacao: "pacotes/typescript/README.md" },
  ];
  for (const e of exemplos) {
    e.instalar = instalacao[e.id];
    if (!e.instalar) throw new Error("instalacao.json sem " + e.id);
    if (e.estilo && !e.usar.includes(e.estilo === "pascal" ? 'Tema="auto"' : 'tema="auto"')) throw new Error("exemplo " + e.id + " sem o tema que a prévia troca");
  }
  return exemplos;
}
