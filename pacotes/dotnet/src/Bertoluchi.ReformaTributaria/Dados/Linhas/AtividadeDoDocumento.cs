using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record AtividadeDoDocumento : LinhaVigente
{
    public required string AtividadeId { get; init; }

    public required string TipoDeDocumentoId { get; init; }

    public static Func<JsonElement[], AtividadeDoDocumento> Leitor(Cabecalho cabecalho)
    {
        var atividadeId = cabecalho.Texto("atsnId");
        var tipoDeDocumentoId = cabecalho.Texto("tpdfId");
        var periodo = cabecalho.Periodo();
        return celulas => new AtividadeDoDocumento
        {
            AtividadeId = atividadeId(celulas),
            TipoDeDocumentoId = tipoDeDocumentoId(celulas),
            Periodo = periodo(celulas),
        };
    }
}
