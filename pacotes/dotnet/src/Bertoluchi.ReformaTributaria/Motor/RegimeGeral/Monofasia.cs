using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class Calculo
{
    private sealed record Etapa(JsonObject Grupo, DecimalExato Ibs, DecimalExato Cbs);

    private static Etapa? MontarEtapa(
        (DecimalExato Quantidade, DecimalExato Taxa, DecimalExato Valor)? cbs,
        (DecimalExato Quantidade, DecimalExato Taxa, DecimalExato Valor)? ibs,
        string sufixo,
        bool cbsJunto)
    {
        if (cbs is null && ibs is null)
        {
            return null;
        }

        var c = cbs ?? default;
        var u = ibs ?? default;
        var quantidade = ($"qBCMono{sufixo}", Saida.Quantidade(ibs is null ? c.Quantidade : u.Quantidade));
        var taxaIbs = ($"adRemIBS{sufixo}", Saida.Aliquota(u.Taxa));
        var valorIbs = ($"vIBSMono{sufixo}", Saida.Moeda(u.Valor));
        var taxaCbs = ($"adRemCBS{sufixo}", Saida.Aliquota(c.Taxa));
        var valorCbs = ($"vCBSMono{sufixo}", Saida.Moeda(c.Valor));
        var grupo = cbsJunto
            ? Saida.Objeto(quantidade, taxaIbs, taxaCbs, valorIbs, valorCbs)
            : Saida.Objeto(quantidade, taxaIbs, valorIbs, taxaCbs, valorCbs);
        return new Etapa(grupo, u.Valor, c.Valor);
    }

    private JsonObject? Monofasia(Parcela?[] parcelas)
    {
        var a = parcelas[0]?.Mono ?? new Mono();
        var b = parcelas[1]?.Mono ?? new Mono();
        var padrao = MontarEtapa(a.Padrao, b.Padrao, "", true);
        var reten = MontarEtapa(a.Reten, b.Reten, "Reten", false);
        var retido = MontarEtapa(a.Retido, b.Retido, "Ret", false);
        Etapa? diferido = null;
        if (a.Diferido is not null || b.Diferido is not null)
        {
            var c = a.Diferido ?? default;
            var u = b.Diferido ?? default;
            diferido = new Etapa(
                Saida.Objeto(
                    ("pDifIBS", Saida.Aliquota(u.Percentual)),
                    ("vIBSMonoDif", Saida.Moeda(u.Valor)),
                    ("pDifCBS", Saida.Aliquota(c.Percentual)),
                    ("vCBSMonoDif", Saida.Moeda(c.Valor))),
                u.Valor,
                c.Valor);
        }

        if (padrao is null && reten is null && retido is null && diferido is null)
        {
            return null;
        }

        var valores = new[]
        {
            padrao?.Ibs ?? default, padrao?.Cbs ?? default, reten?.Ibs ?? default,
            reten?.Cbs ?? default, retido?.Ibs ?? default, retido?.Cbs ?? default,
        };
        for (var i = 0; i < valores.Length; i++)
        {
            _totais.Monofasico[i] += valores[i];
        }

        return Saida.Objeto(
            ("gMonoPadrao", padrao?.Grupo),
            ("gMonoReten", reten?.Grupo),
            ("gMonoRet", retido?.Grupo),
            ("gMonoDif", diferido?.Grupo),
            ("vTotIBSMonoItem", Saida.Moeda(valores[0] + valores[2] - (diferido?.Ibs ?? default))),
            ("vTotCBSMonoItem", Saida.Moeda(valores[1] + valores[3] - (diferido?.Cbs ?? default))));
    }
}
