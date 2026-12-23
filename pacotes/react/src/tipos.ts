import type { DetalheCalculo, EstadoCalculadora, Resumo } from "@bertoluchi/reforma-tributaria-componente";

export type Tema = "auto" | "claro" | "escuro";

export type Modo = "simples" | "completo";

export type CalculoRealizado = DetalheCalculo;

export type ResumoDoCalculo = Resumo;

export type { EstadoCalculadora };

export interface PropriedadesDaCalculadora {
  tema?: Tema;
  modo?: Modo;
  codigo?: string;
  valor?: string;
  data?: string;
  corDestaque?: string;
  exemplos?: boolean;
  aoCalcular?: (calculo: CalculoRealizado) => void;
  className?: string;
  style?: import("react").CSSProperties;
}
