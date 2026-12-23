namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record Mono
{
    public (DecimalExato Quantidade, DecimalExato Taxa, DecimalExato Valor)? Padrao { get; init; }

    public (DecimalExato Quantidade, DecimalExato Taxa, DecimalExato Valor)? Reten { get; init; }

    public (DecimalExato Quantidade, DecimalExato Taxa, DecimalExato Valor)? Retido { get; init; }

    public (DecimalExato Percentual, DecimalExato Valor)? Diferido { get; init; }
}

internal sealed record Parcela
{
    public DecimalExato Base { get; init; }

    public DecimalExato Aliquota { get; init; }

    public DecimalExato Devido { get; init; }

    public (DecimalExato Reducao, DecimalExato? Efetiva)? Reducao { get; init; }

    public (DecimalExato Percentual, DecimalExato Valor)? Diferimento { get; init; }

    public (DecimalExato Aliquota, DecimalExato Valor)? Regular { get; init; }

    public (DecimalExato Aliquota, DecimalExato Valor)? Compra { get; init; }

    public Mono Mono { get; init; } = new();
}

internal sealed partial class Calculo
{
    private Parcela CalcularParcela(int tributo, Item item, Linha c, Linha t, DecimalExato seletivoCalculado, bool desonerado)
    {
        if (t.B("possuiAjuste"))
        {
            throw _base.Erro("ErroFaltaImplementacao", "MESSAGE", c.S("codigo"));
        }

        var quantidade = item.Quantidade ?? Decimais.Um;
        var reducao = t.B("possuiPercentualReducao") ? PercentualDeReducao(c, tributo) : (DecimalExato?)null;
        var origem = OrigemDaAliquota(tributo, item, c, t);
        var valor = origem.Valor;
        var porCem = origem.PorCem;
        var reducaoValor = reducao ?? default;
        var v = new Variaveis
        {
            ["quantidade"] = quantidade,
            ["aliquota"] = valor ?? default,
            ["percentualReducao"] = reducaoValor,
            ["pRedutorCompraGov"] = _redutor,
            ["aliquotaAdRemPrincipal"] = origem.Principal,
            ["aliquotaAdRemSecundaria"] = origem.Secundaria,
            ["pBio"] = origem.Bio,
            ["percentualDiferimento"] = origem.Diferido,
            ["baseCalculoInformada"] = item.BaseCalculo ?? default,
            ["impostoSeletivoInformado"] = item.Seletivo?.ImpostoInformado ?? default,
            ["impostoSeletivoCalculado"] = seletivoCalculado,
            ["variacaoPontoPercentual"] = origem.Variacao,
        };
        var expressaoDaAliquota = t.S("aliquota");
        DecimalExato? nominal =
            origem.NominalAplicada && !UsaAliquota(expressaoDaAliquota) ? valor
            : Vazio(expressaoDaAliquota) ? null
            : v.Avaliar(expressaoDaAliquota);
        if (porCem)
        {
            nominal = nominal?.Publicar();
        }

        var nominalValor = nominal ?? default;
        v["aliquota"] = nominalValor;
        DecimalExato? efetiva = null;
        if (!Vazio(t.S("aliquotaEfetiva")))
        {
            var avaliada = v.Avaliar(t.S("aliquotaEfetiva"));
            efetiva = porCem ? avaliada.Publicar() : avaliada;
        }

        var efetivaValor = efetiva ?? default;
        v["aliquotaEfetiva"] = efetivaValor;
        var baseCalculo = v.Avaliar(t.S("baseCalculo"));
        if (!t.B("possuiMonofasia"))
        {
            baseCalculo = baseCalculo.Fiscal();
        }

        if (baseCalculo.Sinal < 0)
        {
            baseCalculo = default;
        }

        v["baseCalculo"] = baseCalculo;
        var exato = v.Avaliar(t.S("tributoCalculado"));
        var calculado = exato.Fiscal();
        v["tributoCalculado"] = calculado;
        var expressaoDoDevido = t.S("tributoDevido");
        var devido = Vazio(expressaoDoDevido) ? default : v.Avaliar(expressaoDoDevido).Fiscal();
        (DecimalExato, DecimalExato)? diferimento = null;
        var (pd, vd) = (t.S("percentualDiferimento"), t.S("valorDiferimento"));
        if (!Vazio(pd) && !Vazio(vd))
        {
            var p = v.Avaliar(pd).Publicar();
            v["percentualDiferimento"] = p;
            v["tributoCalculado"] = exato;
            var diferido = v.Avaliar(vd).Fiscal();
            devido = calculado - diferido;
            if (devido.Sinal < 0)
            {
                devido = default;
            }

            diferimento = (p.Percentual(), diferido);
        }

        DecimalExato EmPercentual(DecimalExato x) => porCem ? x.Percentual() : x;
        (DecimalExato, DecimalExato?)? grupoReducao = null;
        if (TemReducao(c) && !(desonerado && _ente is null) && reducao is { } r && efetiva is { } e)
        {
            grupoReducao = (r.Percentual(), EmPercentual(e));
        }

        return new Parcela
        {
            Base = baseCalculo,
            Aliquota = nominal is { } n && !desonerado ? EmPercentual(n) : default,
            Devido = desonerado ? default : devido,
            Reducao = grupoReducao,
            Diferimento = diferimento,
            Regular = desonerado ? Regular(t, nominalValor, reducaoValor, baseCalculo, porCem) : null,
            Compra = _ente is null ? null : (efetivaValor.Percentual(), devido),
            Mono = Monofasico(c, quantidade, origem.Variacao, nominalValor, efetivaValor, calculado, devido),
        };
    }

    private static (DecimalExato, DecimalExato) Regular(
        Linha t, DecimalExato nominal, DecimalExato reducao, DecimalExato baseCalculo, bool porCem)
    {
        var e = nominal;
        if (t.B("possuiPercentualReducao"))
        {
            e *= Decimais.Um - reducao;
        }

        if (porCem)
        {
            e = e.Publicar();
        }

        var devido = (baseCalculo * e).Fiscal();
        return (porCem ? e.Percentual() : e, devido);
    }

    private static Mono Monofasico(
        Linha c,
        DecimalExato quantidade,
        DecimalExato variacao,
        DecimalExato nominal,
        DecimalExato efetiva,
        DecimalExato calculado,
        DecimalExato devido)
    {
        var mono = new Mono();
        if (c.B("gMonoPadrao"))
        {
            var retido = c.B("gMonoRet");
            var q = retido ? (quantidade * variacao).Fracao() : quantidade;
            mono = mono with { Padrao = (q, (retido ? efetiva : nominal).ComEscala(4), calculado) };
        }

        if (c.B("gMonoReten"))
        {
            var fator = Decimais.Inteiro(30) / Decimais.Inteiro(70);
            mono = mono with { Reten = (quantidade * fator, efetiva.ComEscala(4), devido) };
        }

        if (c.B("gMonoRet"))
        {
            mono = mono with { Retido = (quantidade, nominal.ComEscala(4), devido) };
        }

        if (c.B("gMonoDif"))
        {
            var diferenca = calculado - devido;
            var p = diferenca / calculado;
            mono = mono with { Diferido = (p.Percentual().ComEscala(4), diferenca) };
        }

        return mono;
    }

    private static bool UsaAliquota(string expressao)
    {
        var inicio = 0;
        for (var i = 0; i <= expressao.Length; i++)
        {
            if (i == expressao.Length || !char.IsAsciiLetterOrDigit(expressao[i]))
            {
                if (expressao.AsSpan(inicio, i - inicio).SequenceEqual("aliquota"))
                {
                    return true;
                }

                inicio = i + 1;
            }
        }

        return false;
    }

    private bool TemReducao(Linha c) =>
        _base.Vigente("situacoesTributarias", c.S("situacao"), _data) is { } s && s.B("gRed");

    private DecimalExato PercentualDeReducao(Linha c, int tributo)
    {
        var id = c.S("id");
        var numero = Numero(tributo);
        foreach (var p in _base.Por("percentuaisReducao", id))
        {
            if (p.S("tributo") == numero && p.Vigente(_data))
            {
                if (p.D("valor") is { } valor)
                {
                    return valor.Fracao();
                }

                break;
            }
        }

        throw _base.Erro("PercentualReducaoNaoEncontrado", "MESSAGE", id, _data);
    }
}
