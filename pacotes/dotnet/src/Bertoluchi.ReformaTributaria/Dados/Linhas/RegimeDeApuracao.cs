using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record RegimeDeApuracao : LinhaVigente
{
    public required string Id { get; init; }

    public required string Codigo { get; init; }

    public required bool CalculaTributos { get; init; }

    public required bool GeraIbs { get; init; }

    public required string? DestinoDevido { get; init; }

    public required string? DestinoPendenteSuspenso { get; init; }

    public static Func<JsonElement[], RegimeDeApuracao> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Texto("id");
        var codigo = cabecalho.Texto("cd");
        var calculaTributos = cabecalho.Logico("inCalculaTributos");
        var geraIbs = cabecalho.LogicoOpcional("inGeraIbs");
        var destinoDevido = cabecalho.TextoOpcional("destinoDevido");
        var destinoPendenteSuspenso = cabecalho.TextoOpcional("destinoPendenteSuspenso");
        var periodo = cabecalho.Periodo();
        return celulas => new RegimeDeApuracao
        {
            Id = id(celulas),
            Codigo = codigo(celulas),
            CalculaTributos = calculaTributos(celulas),
            GeraIbs = geraIbs(celulas) is true,
            DestinoDevido = destinoDevido(celulas),
            DestinoPendenteSuspenso = destinoPendenteSuspenso(celulas),
            Periodo = periodo(celulas),
        };
    }
}
