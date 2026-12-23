namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record EtapaMonofasica(DecimalExato Quantidade, BaseMonofasica Ibs, BaseMonofasica Cbs)
{
    public IbsECbs Valores => new(Ibs.Valor, Cbs.Valor);
}

internal static class MontagemDaMonofasia
{
    public static ComContribuicao<GrupoMonofasia>? Montar(PorTributo<Parcela> parcelas)
    {
        var cbs = parcelas.Cbs.Monofasica;
        var ibs = parcelas.IbsUf.Monofasica;
        var padrao = Reunir(cbs.Padrao, ibs.Padrao);
        var comRetencao = Reunir(cbs.ComRetencao, ibs.ComRetencao);
        var retida = Reunir(cbs.Retida, ibs.Retida);
        var diferimento = MontarDiferimento(cbs.Diferida, ibs.Diferida);
        if (padrao is null && comRetencao is null && retida is null && diferimento is null)
        {
            return null;
        }

        var doPadrao = padrao?.Valores ?? default;
        var daRetencao = comRetencao?.Valores ?? default;
        var diferidoDoIbs = ibs.Diferida?.Valor ?? default;
        var diferidoDaCbs = cbs.Diferida?.Valor ?? default;
        var grupo = new GrupoMonofasia
        {
            GMonoPadrao = MontarPadrao(padrao),
            GMonoReten = MontarComRetencao(comRetencao),
            GMonoRet = MontarRetida(retida),
            GMonoDif = diferimento,
            VTotIBSMonoItem = (doPadrao.Ibs + daRetencao.Ibs - diferidoDoIbs).EmMoeda(),
            VTotCBSMonoItem = (doPadrao.Cbs + daRetencao.Cbs - diferidoDaCbs).EmMoeda(),
        };
        return new(grupo, Totais.DaMonofasia(doPadrao, daRetencao, retida?.Valores ?? default));
    }

    private static EtapaMonofasica? Reunir(BaseMonofasica? cbs, BaseMonofasica? ibs) =>
        (ibs ?? cbs) is { Quantidade: var quantidade }
            ? new EtapaMonofasica(quantidade, ibs ?? default, cbs ?? default)
            : null;

    private static MonofasiaPadrao? MontarPadrao(EtapaMonofasica? etapa) =>
        etapa is null
            ? null
            : new MonofasiaPadrao
            {
                QBCMono = etapa.Quantidade.EmQuantidade(),
                AdRemIBS = etapa.Ibs.Taxa.EmAliquota(),
                AdRemCBS = etapa.Cbs.Taxa.EmAliquota(),
                VIBSMono = etapa.Ibs.Valor.EmMoeda(),
                VCBSMono = etapa.Cbs.Valor.EmMoeda(),
            };

    private static MonofasiaComRetencao? MontarComRetencao(EtapaMonofasica? etapa) =>
        etapa is null
            ? null
            : new MonofasiaComRetencao
            {
                QBCMonoReten = etapa.Quantidade.EmQuantidade(),
                AdRemIBSReten = etapa.Ibs.Taxa.EmAliquota(),
                VIBSMonoReten = etapa.Ibs.Valor.EmMoeda(),
                AdRemCBSReten = etapa.Cbs.Taxa.EmAliquota(),
                VCBSMonoReten = etapa.Cbs.Valor.EmMoeda(),
            };

    private static MonofasiaRetida? MontarRetida(EtapaMonofasica? etapa) =>
        etapa is null
            ? null
            : new MonofasiaRetida
            {
                QBCMonoRet = etapa.Quantidade.EmQuantidade(),
                AdRemIBSRet = etapa.Ibs.Taxa.EmAliquota(),
                VIBSMonoRet = etapa.Ibs.Valor.EmMoeda(),
                AdRemCBSRet = etapa.Cbs.Taxa.EmAliquota(),
                VCBSMonoRet = etapa.Cbs.Valor.EmMoeda(),
            };

    private static DiferimentoDaMonofasia? MontarDiferimento(DiferimentoAplicado? cbs, DiferimentoAplicado? ibs)
    {
        if (cbs is null && ibs is null)
        {
            return null;
        }

        var daCbs = cbs ?? default;
        var doIbs = ibs ?? default;
        return new DiferimentoDaMonofasia
        {
            PDifIBS = doIbs.Percentual.EmAliquota(),
            VIBSMonoDif = doIbs.Valor.EmMoeda(),
            PDifCBS = daCbs.Percentual.EmAliquota(),
            VCBSMonoDif = daCbs.Valor.EmMoeda(),
        };
    }
}
