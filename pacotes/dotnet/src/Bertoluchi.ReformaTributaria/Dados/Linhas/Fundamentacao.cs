using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record Fundamentacao : LinhaVigente
{
    public required string Classificacao { get; init; }

    public required string TextoCurto { get; init; }

    public static Func<JsonElement[], Fundamentacao> Leitor(Cabecalho cabecalho)
    {
        var classificacao = cabecalho.Texto("classificacao");
        var textoCurto = cabecalho.Texto("textoCurto");
        var periodo = cabecalho.Periodo();
        return celulas => new Fundamentacao
        {
            Classificacao = classificacao(celulas),
            TextoCurto = textoCurto(celulas),
            Periodo = periodo(celulas),
        };
    }
}
