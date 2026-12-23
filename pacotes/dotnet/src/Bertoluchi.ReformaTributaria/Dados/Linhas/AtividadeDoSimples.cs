using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record AtividadeDoSimples : LinhaVigente
{
    public required string Id { get; init; }

    public required string Codigo { get; init; }

    public required string? AnexoComFatorR { get; init; }

    public required string? AnexoSemFatorR { get; init; }

    public required bool IssNoSimples { get; init; }

    public required bool NaoTributavel { get; init; }

    public required bool AdmiteBeneficioMunicipal { get; init; }

    public static Func<JsonElement[], AtividadeDoSimples> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Texto("id");
        var codigo = cabecalho.Texto("cativsn");
        var anexoComFatorR = cabecalho.TextoOpcional("anexoComFatorR");
        var anexoSemFatorR = cabecalho.TextoOpcional("anexoSemFatorR");
        var issNoSimples = cabecalho.Logico("inIssNoSimples");
        var naoTributavel = cabecalho.Logico("inNaoTributavel");
        var admiteBeneficioMunicipal = cabecalho.Logico("inAdmiteBeneficioMunicipal");
        var periodo = cabecalho.Periodo();
        return celulas => new AtividadeDoSimples
        {
            Id = id(celulas),
            Codigo = codigo(celulas),
            AnexoComFatorR = anexoComFatorR(celulas),
            AnexoSemFatorR = anexoSemFatorR(celulas),
            IssNoSimples = issNoSimples(celulas),
            NaoTributavel = naoTributavel(celulas),
            AdmiteBeneficioMunicipal = admiteBeneficioMunicipal(celulas),
            Periodo = periodo(celulas),
        };
    }
}
