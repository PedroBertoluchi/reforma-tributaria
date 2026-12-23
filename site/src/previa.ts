import { porId } from "./pagina";
import { realcar } from "./realce";

type Escolhas = Record<"tema" | "modo" | "codigo", string>;

const LINHA_DO_TEMA = {
  kebab: /^( *)tema="auto"/m,
  pascal: /^( *)Tema="TemaDaCalculadora\.Auto"/m,
} as const;
const ENUMS_DO_BLAZOR: Record<string, string> = { tema: "TemaDaCalculadora", modo: "ModoDaCalculadora" };

const emPascal = (nome: string): string => nome.charAt(0).toUpperCase() + nome.slice(1);

function atributoDoBlazor(nome: string, valor: string): string {
  const tipo = ENUMS_DO_BLAZOR[nome];
  return `${emPascal(nome)}="${tipo ? `${tipo}.${emPascal(valor)}` : valor}"`;
}

function atributosEscritos({ tema, modo, codigo }: Escolhas, estilo: keyof typeof LINHA_DO_TEMA): string[] {
  const atributos = { tema, modo: modo === "simples" ? "" : modo, codigo };
  return Object.entries(atributos)
    .filter(([, valor]) => valor)
    .map(([nome, valor]) => (estilo === "pascal" ? atributoDoBlazor(nome, valor) : `${nome}="${valor}"`));
}

export function ligarPrevia(): void {
  const previa = porId("previa");
  const campos = {
    tema: porId<HTMLSelectElement>("previa-tema"),
    modo: porId<HTMLSelectElement>("previa-modo"),
    codigo: porId<HTMLSelectElement>("previa-codigo"),
  };
  const blocos = document.querySelectorAll<HTMLElement>("code[data-modelo]");
  let produtoNoCodigo = false;

  const atualizar = (): void => {
    const escolhas: Escolhas = { tema: campos.tema.value, modo: campos.modo.value, codigo: campos.codigo.value };
    for (const [nome, valor] of Object.entries(escolhas)) previa.setAttribute(nome, valor);
    for (const bloco of blocos) {
      const estilo = bloco.dataset["atributos"] === "pascal" ? "pascal" : "kebab";
      const escritas = produtoNoCodigo ? escolhas : { ...escolhas, codigo: "" };
      const texto = (bloco.dataset["modelo"] ?? "").replace(LINHA_DO_TEMA[estilo], (_, recuo: string) =>
        atributosEscritos(escritas, estilo)
          .map((atributo) => recuo + atributo)
          .join("\n"),
      );
      bloco.innerHTML = realcar(texto, bloco.dataset["linguagem"] ?? "");
    }
  };

  campos.codigo.addEventListener("change", () => (produtoNoCodigo = true));
  for (const campo of Object.values(campos)) campo.addEventListener("change", atualizar);
  atualizar();
}

export function mostrarPreviaDe(painel: HTMLElement): void {
  porId("area-previa").hidden = !("comTela" in painel.dataset);
}
