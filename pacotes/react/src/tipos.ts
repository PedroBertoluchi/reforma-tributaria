import type { DetalheCalculo, EstadoCalculadora, Resumo } from "@bertoluchi/reforma-tributaria-componente";
import type { CSSProperties } from "react";

export type Tema = "auto" | "claro" | "escuro";

export type Modo = "simples" | "completo";

export type CalculoRealizado = DetalheCalculo;

export type ResumoDoCalculo = Resumo;

export type { EstadoCalculadora };

export interface PropriedadesDaCalculadora {
  /** Aparência; `auto` segue o sistema. */
  tema?: Tema;
  /** Formulário resumido ou completo. */
  modo?: Modo;
  /** NCM ou NBS inicial. */
  codigo?: string;
  /** Decimal com ponto. */
  valor?: string;
  /** AAAA-MM-DD. */
  data?: string;
  /** Cor em hexadecimal. */
  corDestaque?: string;
  /** Mostra os exemplos prontos. */
  exemplos?: boolean;
  /** Chamada a cada cálculo. */
  aoCalcular?: (calculo: CalculoRealizado) => void;
  /** Vira o atributo `class` da tag. */
  className?: string;
  /** Estilo em linha aplicado à tag. */
  style?: CSSProperties;
}
