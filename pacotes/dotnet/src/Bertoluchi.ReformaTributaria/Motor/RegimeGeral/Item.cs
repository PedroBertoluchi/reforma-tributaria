using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class Calculo
{
    private JsonObject CalcularItem(Item informado)
    {
        var item = PrepararItem(informado);
        var grupo = ConferirSituacaoEAliquotas(item);
        var tr = LerTratamentos(item);
        if (_semRedutor)
        {
            throw ErroDeCalculo.NaoPrevisto("Redutor de compra governamental não encontrada.", 500);
        }

        JsonObject? campoSeletivo = null;
        DecimalExato valorSeletivo = default;
        if (tr.Seletivo is { } doSeletivo && item.Seletivo is { } s)
        {
            (campoSeletivo, valorSeletivo) = MontarSeletivo(s, doSeletivo);
        }

        var parcelas = new Parcela?[3];
        int[] tributos = [Cbs, IbsUf, IbsMun];
        for (var i = 0; i < tributos.Length; i++)
        {
            var p = CalcularParcela(tributos[i], item, tr.Classificacao, tr.Tratamento, valorSeletivo, tr.Desoneracao is not null);
            parcelas[i] = grupo ? p : null;
        }

        var (classeMemoria, tratamentoMemoria) = tr.Desoneracao ?? (tr.Classificacao, tr.Tratamento);
        var textos = new JsonNode[3];
        for (var i = 0; i < textos.Length; i++)
        {
            textos[i] = Saida.Texto(MemoriaDoTributo(classeMemoria, tratamentoMemoria, parcelas[i], item));
        }

        var mono = Monofasia(parcelas);
        var grupoIbsCbs = mono is null && parcelas.Any(p => p is not null) ? MontarIbsCbs(item, parcelas) : null;
        return Saida.Objeto(
            ("IS", campoSeletivo),
            ("IBSCBS", Saida.Objeto(
                ("CST", Saida.Texto(item.Selecao.Cst)),
                ("cClassTrib", Saida.Texto(item.Selecao.Classificacao)),
                ("gIBSCBS", grupoIbsCbs),
                ("gIBSCBSMono", mono),
                ("memoriaCalculo", Saida.Objeto(("cbs", textos[0]), ("ibsUF", textos[1]), ("ibsMun", textos[2]))))));
    }

    private Item PrepararItem(Item informado)
    {
        var item = _documento is { NcmZero: true } && informado.Ncm is "00" or "00000000"
            ? informado with { Ncm = null }
            : informado;
        item = item.Componentes is { } componentes ? AplicarComponentes(componentes, item) : BaseLegada(item);
        if (!Vazio(item.Ncm) && !Vazio(item.Nbs))
        {
            throw _base.Erro("NcmNbsSimultaneas", "MESSAGE");
        }

        if (!Vazio(item.Ncm) && _base.Vigente("ncm", item.Ncm!, _data) is null)
        {
            throw _base.Erro("NcmNaoEncontrada", "MESSAGE", item.Ncm!, _data);
        }

        if (!Vazio(item.Nbs) && _base.Vigente("nbs", item.Nbs!, _data) is null)
        {
            throw _base.Erro("NbsNaoEncontrada", "MESSAGE", item.Nbs!, _data);
        }

        return item;
    }

    private bool ConferirSituacaoEAliquotas(Item item)
    {
        var cst = item.Selecao.Cst;
        var situacao = Situacao(cst, Cbs)
            ?? throw _base.Erro("SituacaoTributariaNaoEncontrada", "MESSAGE", cst, _data, "CBS e IBS");
        var grupo = situacao.B("gIBSCBS");
        var a = item.Aliquotas;
        if (string.CompareOrdinal(_data, "2027") < 0)
        {
            if (a is not null && (a.Cbs is not null || a.IbsEstadual is not null || a.IbsMunicipal is not null
                || a.SeletivoAdValorem is not null || a.SeletivoAdRem is not null))
            {
                throw _base.Erro("AliquotasNominaisInformadasIndevidamente", "MESSAGE");
            }
        }
        else if (grupo && (a?.Cbs is null || a.IbsEstadual is null || a.IbsMunicipal is null))
        {
            throw _base.Erro("AliquotasNominaisNaoInformadas", "MESSAGE");
        }

        return grupo;
    }

    private (JsonObject, DecimalExato) MontarSeletivo(Seletivo s, DoSeletivo doSeletivo)
    {
        var r = CalcularSeletivo(s, doSeletivo.Tratamento, doSeletivo.Taxa);
        var texto = MemoriaDoSeletivo(s, doSeletivo, r);
        _totais.Seletivo = (_totais.Seletivo ?? default) + r.Valor;
        var campo = Saida.Objeto(
            ("CSTIS", Saida.Texto(s.Selecao.Cst)),
            ("cClassTribIS", Saida.Texto(s.Selecao.Classificacao)),
            ("vBCIS", Saida.Moeda(r.Base)),
            ("pIS", r.AdValorem is { } av ? Saida.Aliquota(av.Percentual()) : null),
            ("pISEspec", r.AdRem is { } espec ? Saida.Aliquota(espec) : null),
            ("adRemIS", r.AdRem is { } adRem ? Saida.Aliquota(adRem) : null),
            ("uTrib", s.Unidade is { } u ? Saida.Texto(u) : null),
            ("qTrib", s.Quantidade is { } q ? Saida.Quantidade(q) : null),
            ("vIS", Saida.Moeda(r.Valor)),
            ("memoriaCalculo", Saida.Texto(texto)));
        return (campo, r.Valor);
    }

    private static JsonObject GrupoTributo(Parcela p, string nomeAliquota, string nomeValor) => Saida.Objeto(
        (nomeAliquota, Saida.Aliquota(p.Aliquota)),
        ("gDif", p.Diferimento is { } d
            ? Saida.Objeto(("pDif", Saida.Aliquota(d.Percentual)), ("vDif", Saida.Moeda(d.Valor)))
            : null),
        ("gRed", p.Reducao is { } r
            ? Saida.Objeto(
                ("pRedAliq", Saida.Aliquota(r.Reducao)),
                ("pAliqEfet", r.Efetiva is { } e ? Saida.Aliquota(e) : null))
            : null),
        (nomeValor, Saida.Moeda(p.Devido)));

    private JsonObject MontarIbsCbs(Item item, Parcela?[] parcelas)
    {
        var vbc = parcelas.First(p => p is not null)!.Base;
        var efetiva = CompraEfetiva(parcelas, vbc);
        if (efetiva is not null)
        {
            for (var i = 0; i < parcelas.Length; i++)
            {
                parcelas[i] = AplicarCompra(parcelas[i]!, efetiva[i], vbc);
            }
        }

        var (cbs, uf, mun) = (parcelas[0], parcelas[1], parcelas[2]);
        JsonObject? regular = null;
        if (item.Regular is { } s && cbs?.Regular is { } c && uf?.Regular is { } u && mun?.Regular is { } m)
        {
            regular = Saida.Objeto(
                ("CSTReg", Saida.Texto(s.Cst)),
                ("cClassTribReg", Saida.Texto(s.Classificacao)),
                ("pAliqEfetRegIBSUF", Saida.Aliquota(u.Aliquota)),
                ("vTribRegIBSUF", Saida.Moeda(u.Valor)),
                ("pAliqEfetRegIBSMun", Saida.Aliquota(m.Aliquota)),
                ("vTribRegIBSMun", Saida.Moeda(m.Valor)),
                ("pAliqEfetRegCBS", Saida.Aliquota(c.Aliquota)),
                ("vTribRegCBS", Saida.Moeda(c.Valor)));
        }

        var compra = efetiva is null ? null : MontarCompra(parcelas, regular is not null);
        var vibs = (uf?.Devido ?? default) + (mun?.Devido ?? default);
        _totais.Base += vbc;
        _totais.Ibs += vibs;
        for (var i = 0; i < parcelas.Length; i++)
        {
            if (parcelas[i] is { } p)
            {
                _totais.Diferido[i] += p.Diferimento?.Valor ?? default;
                _totais.Valor[i] += p.Devido;
            }
        }

        return Saida.Objeto(
            ("vBC", Saida.Moeda(vbc)),
            ("gIBSUF", uf is null ? null : GrupoTributo(uf, "pIBSUF", "vIBSUF")),
            ("gIBSMun", mun is null ? null : GrupoTributo(mun, "pIBSMun", "vIBSMun")),
            ("vIBS", Saida.Moeda(vibs)),
            ("gCBS", cbs is null ? null : GrupoTributo(cbs, "pCBS", "vCBS")),
            ("gTribRegular", regular),
            ("gTribCompraGov", compra));
    }

    private static JsonObject MontarCompra(Parcela?[] parcelas, bool zerada)
    {
        (DecimalExato Aliquota, DecimalExato Valor) Original(int i) => zerada ? default : parcelas[i]?.Compra ?? default;
        var (c, u, m) = (Original(0), Original(1), Original(2));
        return Saida.Objeto(
            ("pAliqIBSUF", Saida.Aliquota(u.Aliquota)),
            ("vTribIBSUF", Saida.Moeda(u.Valor)),
            ("pAliqIBSMun", Saida.Aliquota(m.Aliquota)),
            ("vTribIBSMun", Saida.Moeda(m.Valor)),
            ("pAliqCBS", Saida.Aliquota(c.Aliquota)),
            ("vTribCBS", Saida.Moeda(c.Valor)));
    }
}
