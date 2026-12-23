using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record TransferenciaDeCbs : LinhaVigente
{
    public required DecimalExato Valor { get; init; }

    public static Func<JsonElement[], TransferenciaDeCbs> Leitor(Cabecalho cabecalho)
    {
        var valor = cabecalho.Numero("valor");
        var periodo = cabecalho.Periodo();
        return celulas => new TransferenciaDeCbs
        {
            Valor = valor(celulas),
            Periodo = periodo(celulas),
        };
    }
}
