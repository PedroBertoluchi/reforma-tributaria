import type { TabelasDoMotor } from "../nucleo/tabelas.js";

export function ufPorSigla(tabelas: TabelasDoMotor, sigla: string): number | undefined {
  return tabelas.um("ufs", "sigla", sigla.toUpperCase())?.codigo;
}

function siglaDaUfDoMunicipio(tabelas: TabelasDoMotor, codigo: number): string {
  const municipio = tabelas.um("municipios", "codigo", codigo);
  if (!municipio) throw tabelas.erro("MunicipioNaoEncontrado", codigo);
  return tabelas.um("ufs", "codigo", municipio.uf)!.sigla;
}

export function validarLocal(tabelas: TabelasDoMotor, uf: string | undefined, codigoMunicipio: number): number {
  const sigla = uf ?? siglaDaUfDoMunicipio(tabelas, codigoMunicipio);
  const codigoUf = ufPorSigla(tabelas, sigla);
  if (codigoUf === undefined) throw tabelas.erro("UfNaoEncontrada", sigla);
  const municipio = tabelas.um("municipios", "codigo", codigoMunicipio);
  if (!municipio) throw tabelas.erro("MunicipioNaoEncontrado", codigoMunicipio);
  if (municipio.uf !== codigoUf) throw tabelas.erro("MunicipioNaoPertencente", codigoMunicipio, sigla);
  return codigoUf;
}
