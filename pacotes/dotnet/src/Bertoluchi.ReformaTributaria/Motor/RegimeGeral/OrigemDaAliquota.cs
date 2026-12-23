namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record Origem
{
    public DecimalExato? Valor { get; init; }

    public bool NominalAplicada { get; init; }

    public bool PorCem { get; init; } = true;

    public DecimalExato Principal { get; init; }

    public DecimalExato Secundaria { get; init; }

    public DecimalExato Bio { get; init; }

    public DecimalExato Diferido { get; init; }

    public DecimalExato Variacao { get; init; }
}

internal sealed partial class Calculo
{
    private DecimalExato? Referencia(int tributo) =>
        _base.Vigente("aliquotasReferencia", Numero(tributo), _data)?.D("valor");

    private DecimalExato? PorClassificacao(int tributo, Linha c)
    {
        var numero = Numero(tributo);
        var achadas = _base.Todas("aliquotasAdValorem")
            .Where(a => a.S("tributo") == numero && a.S("classificacao") == c.S("id") && a.Vigente(_data))
            .Take(2)
            .ToList();
        if (achadas.Count > 1)
        {
            throw Multiplos();
        }

        return achadas.Count == 0 ? null : achadas[0].D("valor");
    }

    private Origem OrigemDaAliquota(int tributo, Item item, Linha c, Linha t)
    {
        var tipo = c.S("codigo") == "510001" ? "Padrão" : c.S("tipoAliquota");
        var nominal = tributo switch
        {
            Cbs => item.Aliquotas?.Cbs,
            IbsUf => item.Aliquotas?.IbsEstadual,
            _ => item.Aliquotas?.IbsMunicipal,
        };
        var origem = new Origem { Valor = nominal?.Fracao(), NominalAplicada = nominal is not null };
        switch (tipo)
        {
            case "Padrão":
                return nominal is not null ? origem : origem with { Valor = Padrao(tributo).Fracao() };
            case "Uniforme nacional (referência)":
                return nominal is not null ? origem : origem with
                {
                    Valor = (Referencia(tributo)
                        ?? throw _base.Erro("AliquotaReferenciaNaoEncontrada", "MESSAGE", Numero(tributo), _data)).Fracao(),
                };
            case "Uniforme setorial" when t.B("possuiMonofasia"):
                return new Origem
                {
                    PorCem = false,
                    Principal = DecimalExato.Ler("0.7925"),
                    Secundaria = DecimalExato.Ler("0.1922"),
                    Bio = Decimais.Inteiro(30).Fracao(),
                    Diferido = Decimais.Um,
                    Variacao = Decimais.Inteiro(5),
                };
            case "Uniforme setorial":
                return nominal is not null ? origem : origem with { Valor = Setorial(tributo, item, c).Fracao() };
            case "Fixa":
                return nominal is not null ? origem : origem with
                {
                    Valor = (PorClassificacao(tributo, c)
                        ?? throw _base.Erro("ErroGenericoValidacao", $"Alíquota fixa não encontrada em {_data}")).Fracao(),
                };
            case "Sem alíquota":
                return nominal is not null ? origem : origem with { Valor = DecimalExato.Zero, PorCem = false };
            case "Alíquotas Combinadas (Ad Valorem e Ad Rem)":
                return origem with { PorCem = false, NominalAplicada = false };
            default:
                throw _base.Erro("TipoAliquotaDesconhecido", "MESSAGE", tipo, "null", "null");
        }
    }

    private DecimalExato Padrao(int tributo)
    {
        var uf = tributo == IbsUf ? _uf : "";
        var municipio = tributo == IbsMun ? _municipio : "";
        return _base.AliquotaAplicavel(Numero(tributo), _data, uf, municipio)
            ?? throw _base.Erro(
                "AliquotaNaoEncontrada",
                "MESSAGE",
                Numero(tributo),
                tributo == IbsUf ? _uf : "null",
                tributo == IbsMun ? _municipio : "null",
                _data);
    }

    private DecimalExato Setorial(int tributo, Item item, Linha c)
    {
        var doServico = item.Nbs is { } nbs ? DoServico(nbs, tributo, c.S("id"))?.D("valor") : null;
        return doServico
            ?? PorClassificacao(tributo, c)
            ?? throw _base.Erro("ErroGenericoValidacao", $"Alíquota uniforme setorial não encontrada em {_data}");
    }
}
