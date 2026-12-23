using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record TratamentoTributario : LinhaVigente
{
    public required string Id { get; init; }

    public required string Descricao { get; init; }

    public required bool PossuiAjuste { get; init; }

    public required bool PossuiPercentualReducao { get; init; }

    public required bool PossuiMonofasia { get; init; }

    public required bool ExigeTributacaoRegular { get; init; }

    public required bool IncompativelComSuspensao { get; init; }

    public required string? FormulaDaAliquota { get; init; }

    public required string? FormulaDaAliquotaEfetiva { get; init; }

    public required string FormulaDaBase { get; init; }

    public required string FormulaDoCalculado { get; init; }

    public required string FormulaDoDevido { get; init; }

    public required string? FormulaDoPercentualDeDiferimento { get; init; }

    public required string? FormulaDoValorDiferido { get; init; }

    public static Func<JsonElement[], TratamentoTributario> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Texto("id");
        var descricao = cabecalho.Texto("descricao");
        var possuiAjuste = cabecalho.Logico("possuiAjuste");
        var possuiPercentualReducao = cabecalho.Logico("possuiPercentualReducao");
        var possuiMonofasia = cabecalho.Logico("possuiMonofasia");
        var exigeTributacaoRegular = cabecalho.Logico("exigeTributacaoRegular");
        var incompativelComSuspensao = cabecalho.Logico("incompativelComSuspensao");
        var formulaDaAliquota = cabecalho.TextoOpcional("aliquota");
        var formulaDaAliquotaEfetiva = cabecalho.TextoOpcional("aliquotaEfetiva");
        var formulaDaBase = cabecalho.Texto("baseCalculo");
        var formulaDoCalculado = cabecalho.Texto("tributoCalculado");
        var formulaDoDevido = cabecalho.Texto("tributoDevido");
        var formulaDoPercentualDeDiferimento = cabecalho.TextoOpcional("percentualDiferimento");
        var formulaDoValorDiferido = cabecalho.TextoOpcional("valorDiferimento");
        var periodo = cabecalho.Periodo();
        return celulas => new TratamentoTributario
        {
            Id = id(celulas),
            Descricao = descricao(celulas),
            PossuiAjuste = possuiAjuste(celulas),
            PossuiPercentualReducao = possuiPercentualReducao(celulas),
            PossuiMonofasia = possuiMonofasia(celulas),
            ExigeTributacaoRegular = exigeTributacaoRegular(celulas),
            IncompativelComSuspensao = incompativelComSuspensao(celulas),
            FormulaDaAliquota = formulaDaAliquota(celulas),
            FormulaDaAliquotaEfetiva = formulaDaAliquotaEfetiva(celulas),
            FormulaDaBase = formulaDaBase(celulas),
            FormulaDoCalculado = formulaDoCalculado(celulas),
            FormulaDoDevido = formulaDoDevido(celulas),
            FormulaDoPercentualDeDiferimento = formulaDoPercentualDeDiferimento(celulas),
            FormulaDoValorDiferido = formulaDoValorDiferido(celulas),
            Periodo = periodo(celulas),
        };
    }
}
