using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record SituacaoTributaria : LinhaVigente
{
    public required string Id { get; init; }

    public required string Cst { get; init; }

    public required bool ExigeGrupoIbsCbs { get; init; }

    public required bool ExigeMonofasia { get; init; }

    public required bool TemReducao { get; init; }

    public required bool TemDiferimento { get; init; }

    public required bool TransfereCredito { get; init; }

    public required bool TemCreditoPresumidoZfm { get; init; }

    public required bool TemAjusteDeCompetencia { get; init; }

    public static Func<JsonElement[], SituacaoTributaria> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Texto("id");
        var cst = cabecalho.Texto("cst");
        var exigeGrupoIbsCbs = cabecalho.Logico("gIBSCBS");
        var exigeMonofasia = cabecalho.Logico("gIBSCBSMono");
        var temReducao = cabecalho.Logico("gRed");
        var temDiferimento = cabecalho.Logico("gDif");
        var transfereCredito = cabecalho.Logico("gTransfCred");
        var temCreditoPresumidoZfm = cabecalho.Logico("gCredPresIBSZFM");
        var temAjusteDeCompetencia = cabecalho.Logico("gAjusteCompet");
        var periodo = cabecalho.Periodo();
        return celulas => new SituacaoTributaria
        {
            Id = id(celulas),
            Cst = cst(celulas),
            ExigeGrupoIbsCbs = exigeGrupoIbsCbs(celulas),
            ExigeMonofasia = exigeMonofasia(celulas),
            TemReducao = temReducao(celulas),
            TemDiferimento = temDiferimento(celulas),
            TransfereCredito = transfereCredito(celulas),
            TemCreditoPresumidoZfm = temCreditoPresumidoZfm(celulas),
            TemAjusteDeCompetencia = temAjusteDeCompetencia(celulas),
            Periodo = periodo(celulas),
        };
    }
}
