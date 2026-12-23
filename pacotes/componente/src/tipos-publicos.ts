export interface Resumo {
  total: string;
  percentual: string;
  cbs: string;
  ibsEstado: string;
  ibsMunicipio: string;
  seletivo: string;
  simulacao: boolean;
}

/** Detalhe do evento `calculo`. `entrada` e `saida` são nulos enquanto não há valor a mostrar. */
export interface DetalheCalculo {
  entrada: object | null;
  saida: unknown;
  resumo: Resumo;
}

/** Venda em edição, no formato que `definirEstado` aceita de volta. */
export interface EstadoCalculadora {
  /** Nome popular escolhido na busca; vazio quando o item veio do catálogo ou do código. */
  produto: string;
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
