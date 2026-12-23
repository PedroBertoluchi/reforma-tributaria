export interface Resumo {
  total: string;
  percentual: string;
  cbs: string;
  ibsEstado: string;
  ibsMunicipio: string;
  seletivo: string;
  simulacao: boolean;
}

export interface DetalheCalculo {
  entrada: object | null;
  saida: unknown;
  resumo: Resumo;
}

export interface EstadoCalculadora {
  codigo: string;
  tratamento: string;
  valor: string;
  data: string;
  uf: string;
  municipio: string;
  seletivo: string;
  quantidade: string;
  cbs: string;
  ibsEstadual: string;
  ibsMunicipal: string;
}

export declare class ElementoCalculadora extends HTMLElement {
  tema: string;
  modo: string;
  codigo: string;
  valor: string;
  data: string;
  corDestaque: string;
  exemplos: boolean;
  focoInicial: boolean;
  estado(): EstadoCalculadora;
  cabeNoLink(): boolean;
  definirEstado(estado: Partial<EstadoCalculadora>): void;
  ultimoCalculo(): DetalheCalculo;
  addEventListener(tipo: "calculo", ouvinte: (evento: CustomEvent<DetalheCalculo>) => void, opcoes?: boolean | AddEventListenerOptions): void;
  addEventListener(tipo: string, ouvinte: EventListenerOrEventListenerObject, opcoes?: boolean | AddEventListenerOptions): void;
}

declare global {
  interface HTMLElementTagNameMap {
    "calculadora-reforma-tributaria": ElementoCalculadora;
  }
}
