using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal static class NomenclaturaDoSimples
{
    public static TipoDeCodigo Ncm { get; } = new(
        TipoDeNomenclatura.Ncm,
        FalhasDoSimples.NcmIncompleto,
        FalhasDoSimples.NcmNaoAplicavel,
        FalhasDoSimples.NcmNaoEncontrado);

    public static TipoDeCodigo Nbs { get; } = new(
        TipoDeNomenclatura.Nbs,
        FalhasDoSimples.NbsIncompleto,
        FalhasDoSimples.NbsNaoAplicavel,
        FalhasDoSimples.NbsNaoEncontrado);

    public static FalhaDeNomenclatura? Criticar(
        BaseDeDados tabelas,
        TipoDeCodigo tipo,
        string codigo,
        ClassificacaoTributaria classificacao,
        string data) =>
        RegraDeNomenclatura.Aplicavel(tabelas, tipo.Nomenclatura, codigo, classificacao.Id, data)
            ? null
            : new FalhaDeNomenclatura(tipo.NaoAplicavel, tipo.Campo,
                $"{tipo.Nome} de código {codigo} não vinculada à Classificação Tributária de código "
                    + $"{classificacao.Codigo} (CBS e IBS)");
}
