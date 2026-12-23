using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record TransicaoDeCompraGovernamental : LinhaVigente
{
    public required DecimalExato Fator { get; init; }

    public static Func<JsonElement[], TransicaoDeCompraGovernamental> Leitor(Cabecalho cabecalho)
    {
        var fator = cabecalho.Numero("fator");
        var periodo = cabecalho.Periodo();
        return celulas => new TransicaoDeCompraGovernamental
        {
            Fator = fator(celulas),
            Periodo = periodo(celulas),
        };
    }
}
