export const SIGLAS_DE_DOCUMENTO: Readonly<Record<string, string>> = {
  NFEABI: "NFe ABI",
  NFE: "NFe",
  NFCE: "NFCe",
  CTE: "CTe",
  CTEOS: "CTe OS",
  CTESIMPLIFICADO: "CT-e Simplificado",
  BPE: "BPe",
  BPETA: "BPe TA",
  BPETM: "BPe TM",
  NF3E: "NF3e",
  NFSE: "NFSe",
  NFSEVIA: "NFSe Via",
  NFCOM: "NFCom",
  DERE: "DERE",
  DIR: "DIR",
  DUIMP: "Duimp",
  NFAG: "NFAg",
  NFGAS: "NFGas",
};

export const normalizarSigla = (sigla: string): string => sigla.toUpperCase().replace(/[\s\-_]/g, "");

export const ehNotaDeMercadoria = (documento: string): boolean => documento === "NFE" || documento === "NFCE";

export const ehNotaDeServico = (documento: string): boolean => documento === "NFSE";
