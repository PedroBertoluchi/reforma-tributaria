import type { Json } from "./json.js";
import type { TabelasDoMotor } from "./tabelas.js";

export const PACOTE = "br.gov.serpro.rtc.api.";
export const PACOTE_DE_ENTRADA = `${PACOTE}model.input.`;

export interface Resposta {
  status: number;
  corpo: unknown;
}

export interface Rota {
  assinatura: string;
  receber(json: Json): unknown;
  executar(tabelas: TabelasDoMotor, entrada: never): unknown;
  respondeComoSimples?: boolean;
}

export const assinaturaJava = (retorno: string, metodo: string, entrada: string): string =>
  `org.springframework.http.ResponseEntity<${retorno}> ${metodo}(${entrada})`;

export const instancia = (rota: string): string => `/api/calculadora/${rota}`;
