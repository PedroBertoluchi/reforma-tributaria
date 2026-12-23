using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record DocumentoDaClassificacao : LinhaVigente
{
    public required string Classificacao { get; init; }

    public required string TipoDeDocumentoId { get; init; }

    public static Func<JsonElement[], DocumentoDaClassificacao> Leitor(Cabecalho cabecalho)
    {
        var classificacao = cabecalho.Texto("classificacao");
        var tipoDeDocumentoId = cabecalho.Texto("tipoDfe");
        var periodo = cabecalho.Periodo();
        return celulas => new DocumentoDaClassificacao
        {
            Classificacao = classificacao(celulas),
            TipoDeDocumentoId = tipoDeDocumentoId(celulas),
            Periodo = periodo(celulas),
        };
    }
}
