namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record TaxaSeletivo(DecimalExato? AdValorem, DecimalExato? AdRem);

internal sealed record DoSeletivo(Linha Classificacao, Linha Tratamento, TaxaSeletivo Taxa);

internal sealed record Tratamentos(
    Linha Classificacao,
    Linha Tratamento,
    (Linha Classificacao, Linha Tratamento)? Desoneracao,
    DoSeletivo? Seletivo);

internal sealed partial class Calculo
{
    private void VerificarCst(Classificacao c, string cst, Item item, string tributo)
    {
        var livre = tributo != "Imposto Seletivo" && Vazio(item.Ncm) && Vazio(item.Nbs);
        if (!livre && c.Situacao.S("cst") != cst)
        {
            throw _base.Erro("ClassificacaoTributariaNaoVinculadaSituacaoTributaria", "MESSAGE", c.Linha.S("codigo"), cst, tributo);
        }
    }

    private Classificacao ClassificarCbsIbs(Selecao selecao, Item item)
    {
        var c = Classificar(selecao.Classificacao, Cbs);
        VerificarCst(c, selecao.Cst, item, "CBS e IBS");
        if (_documento is not null)
        {
            Vinculado(_documento, c.Linha);
        }

        return c;
    }

    private Tratamentos LerTratamentos(Item item)
    {
        var c = ClassificarCbsIbs(item.Selecao, item);
        var t = Tratamento(c.Linha);
        (Linha, Linha)? desoneracao = null;
        if (t.B("exigeTributacaoRegular"))
        {
            var r = item.Regular
                ?? throw _base.Erro("TributacaoRegularNaoInformada", "MESSAGE", item.Selecao.Classificacao, item.Selecao.Cst);
            desoneracao = (c.Linha, t);
            c = ClassificarCbsIbs(r, item);
            t = Tratamento(c.Linha);
            if (t.B("incompativelComSuspensao"))
            {
                throw _base.Erro("IncompatibilidadeSuspensao", "MESSAGE", r.Classificacao, r.Cst);
            }
        }
        else if (item.Regular is { } r && _documento is not null)
        {
            Vinculado(_documento, Classificar(r.Classificacao, Cbs).Linha);
        }

        ConferirNomenclatura(item, c.Linha);
        var doSeletivo = ClassificarSeletivo(item);
        return new Tratamentos(c.Linha, t, desoneracao, TratarSeletivo(item, doSeletivo));
    }

    private void ConferirNomenclatura(Item item, Linha c)
    {
        if (_documento is not null)
        {
            Nomenclatura(_documento, c, item);
        }
        else if (Vazio(item.Ncm) && Vazio(item.Nbs))
        {
            ValidarAplicavel("ncm", "", c);
            ValidarAplicavel("nbs", "", c);
        }
        else if (item.Ncm is { } n && Vazio(item.Nbs))
        {
            ValidarAplicavel("ncm", n, c);
        }
        else if (item.Nbs is { } s && Vazio(item.Ncm))
        {
            ValidarAplicavel("nbs", s, c);
        }
    }

    private Classificacao? ClassificarSeletivo(Item item)
    {
        if (item.Seletivo is not { } s)
        {
            return null;
        }

        if (Situacao(s.Selecao.Cst, Is) is null)
        {
            throw _base.Erro("SituacaoTributariaNaoEncontrada", "MESSAGE", s.Selecao.Cst, _data, "Imposto Seletivo");
        }

        var c = Classificar(s.Selecao.Classificacao, Is);
        VerificarCst(c, s.Selecao.Cst, item, "Imposto Seletivo");
        return c;
    }

    private TaxaSeletivo? AliquotaSeletivo(Item item)
    {
        var informadas = item.Seletivo is null ? null : item.Aliquotas;
        var adValorem = informadas?.SeletivoAdValorem;
        var adRem = informadas?.SeletivoAdRem;
        if (adRem is not null && item.Seletivo is { } s && Vazio(s.Unidade))
        {
            throw _base.Erro(
                "ErroGenericoValidacao",
                "A unidade de medida do Imposto Seletivo deve ser informada quando a alíquota ad rem é informada pelo usuário");
        }

        if (item.Ncm is { Length: 8 } ncm)
        {
            adValorem ??= AliquotaProduto(AdValorem, ncm, Is)?.D("valor");
            adRem ??= AliquotaProduto(AdRem, ncm, Is)?.D("valor");
        }
        else if (item.Nbs is { Length: 9 } nbs)
        {
            adValorem ??= DoServico(nbs, Is, null)?.D("valor");
        }

        return adValorem is null && adRem is null ? null : new TaxaSeletivo(adValorem, adRem);
    }

    private bool IncideSeletivo(Item item) =>
        item.Ncm is { Length: 8 } n
            ? AliquotaProduto(AdValorem, n, Is) is not null || AliquotaProduto(AdRem, n, Is) is not null
            : item.Nbs is { Length: 9 } s && AliquotaProduto(Servico, s, Is) is not null;

    private DoSeletivo? TratarSeletivo(Item item, Classificacao? doSeletivo)
    {
        var taxa = AliquotaSeletivo(item);
        var (tipo, codigo) = Vazio(item.Ncm) ? ("NBS", item.Nbs ?? "null") : ("NCM", item.Ncm!);
        if (taxa is not null && _documento is { Normalizada: not ("NFE" or "NFCE") } d)
        {
            throw _base.Erro("ImpostoSeletivoNaoAdmitidoTipoDfe", "MESSAGE", d.Tipo, tipo, codigo);
        }

        ErroDeCalculo NaoInformado() => _base.Erro("ImpostoSeletivoNaoInformado", "MESSAGE", tipo, codigo, _data);
        var incide = IncideSeletivo(item);
        if (taxa is null)
        {
            if (string.CompareOrdinal(_data, "2027") >= 0 && incide)
            {
                throw item.Seletivo is null
                    ? NaoInformado()
                    : _base.Erro("AliquotaImpostoSeletivoNaoInformada", "MESSAGE", tipo, codigo, _data);
            }

            return null;
        }

        if (item.Seletivo is not { } s || doSeletivo is not { } ci)
        {
            throw NaoInformado();
        }

        ConferirQuantidades(item, s, taxa);
        return new DoSeletivo(ci.Linha, Tratamento(ci.Linha), taxa);
    }

    private void ConferirQuantidades(Item item, Seletivo s, TaxaSeletivo taxa)
    {
        ErroDeCalculo Generico(string m) => _base.Erro("ErroGenericoValidacao", m);
        if (taxa.AdRem is not null)
        {
            if (s.Quantidade is not { } q)
            {
                throw Generico("A quantidade do Imposto Seletivo deve ser informada para alíquota ad rem");
            }

            if (q.Sinal <= 0)
            {
                throw Generico("A quantidade do Imposto Seletivo deve ser maior do que zero para alíquota ad rem");
            }

            if (s.Unidade is null)
            {
                throw Generico("A unidade de medida do Imposto Seletivo deve ser informada para alíquota ad rem");
            }
        }

        if (item.Quantidade is { Sinal: <= 0 })
        {
            throw Generico("A quantidade do item deve ser maior do que zero");
        }
    }
}
