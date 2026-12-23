using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record RedutorDeCompraGovernamental : LinhaVigente
{
    public required DecimalExato Valor { get; init; }

    public static Func<JsonElement[], RedutorDeCompraGovernamental> Leitor(Cabecalho cabecalho)
    {
        var valor = cabecalho.Numero("valor");
        var periodo = cabecalho.Periodo();
        return celulas => new RedutorDeCompraGovernamental
        {
            Valor = valor(celulas),
            Periodo = periodo(celulas),
        };
    }
}
