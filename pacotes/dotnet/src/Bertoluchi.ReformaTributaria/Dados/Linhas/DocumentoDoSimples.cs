using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record DocumentoDoSimples : LinhaVigente
{
    public required string TipoDeDocumentoId { get; init; }

    public required string Vocabulario { get; init; }

    public required int? CasasDaAliquota { get; init; }

    public required int? MaximoDeItens { get; init; }

    public required bool AdmiteSeletivo { get; init; }

    public static Func<JsonElement[], DocumentoDoSimples> Leitor(Cabecalho cabecalho)
    {
        var tipoDeDocumentoId = cabecalho.Texto("tpdfId");
        var vocabulario = cabecalho.Texto("vocabularioRegime");
        var casasDaAliquota = cabecalho.InteiroOpcional("casasAliquotaCalculo");
        var maximoDeItens = cabecalho.InteiroOpcional("maximoItens");
        var admiteSeletivo = cabecalho.Logico("inAdmiteIs");
        var periodo = cabecalho.Periodo();
        return celulas => new DocumentoDoSimples
        {
            TipoDeDocumentoId = tipoDeDocumentoId(celulas),
            Vocabulario = vocabulario(celulas),
            CasasDaAliquota = casasDaAliquota(celulas),
            MaximoDeItens = maximoDeItens(celulas),
            AdmiteSeletivo = admiteSeletivo(celulas),
            Periodo = periodo(celulas),
        };
    }
}
