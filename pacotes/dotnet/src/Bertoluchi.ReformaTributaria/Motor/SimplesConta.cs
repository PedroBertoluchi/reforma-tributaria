using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record SimplesCompra(int Ente, DecimalExato Fator);

internal sealed record SimplesInsumo(
    Linha Regime,
    Linha Receita,
    DecimalExato BaseCalculo,
    DecimalExato? Seletivo,
    DecimalExato? PIbs,
    DecimalExato? PCbs,
    SimplesCompra? Compra,
    int? Casas);

internal sealed record SimplesValor(DecimalExato Devido, DecimalExato Pendente);

internal sealed record SimplesTributos(DecimalExato VRbsn, DecimalExato? VBc, SimplesValor? Ibs, SimplesValor? Cbs, DecimalExato? Seletivo);

internal static class SimplesConta
{
    private static readonly DecimalExato Um = new(1, 0);

    private static DecimalExato ReceitaBruta(SimplesInsumo i)
    {
        if (!i.Receita.B("inCompoeReceita"))
        {
            return DecimalExato.Zero;
        }

        var total = i.Seletivo is { } s && i.Receita.B("inIsCompoeReceita") ? i.BaseCalculo + s : i.BaseCalculo;
        return total.ComEscala(2);
    }

    private static (DecimalExato? Ibs, DecimalExato? Cbs) Aliquotas(SimplesInsumo i)
    {
        var (pIbs, pCbs) = (i.PIbs, i.PCbs);
        if (i.Compra is { } compra && (pIbs is not null || pCbs is not null))
        {
            var ibs = pIbs ?? DecimalExato.Zero;
            var cbs = pCbs ?? DecimalExato.Zero;
            if (compra.Ente == 1)
            {
                (pIbs, pCbs) = (DecimalExato.Zero, cbs + ibs);
            }
            else
            {
                (pIbs, pCbs) = (ibs + (compra.Fator * cbs), (Um - compra.Fator) * cbs);
            }
        }

        DecimalExato? Arredondar(DecimalExato? a) => a is { } v && i.Casas is { } casas ? v.ComEscala(casas) : a;
        return (Arredondar(pIbs), Arredondar(pCbs));
    }

    private static SimplesValor Repartir(Linha regime, DecimalExato valor, bool pendente) =>
        regime.S(pendente ? "destinoPendenteSuspenso" : "destinoDevido") switch
        {
            "DEVIDO" => new SimplesValor(valor, DecimalExato.Zero),
            "PENDENTE_SUSPENSO" => new SimplesValor(DecimalExato.Zero, valor),
            _ => new SimplesValor(DecimalExato.Zero, DecimalExato.Zero),
        };

    private static string Memoria(string descricao, DecimalExato vRbsn, DecimalExato vBc, DecimalExato? percentual, SimplesValor valor)
    {
        static string Dinheiro(DecimalExato v) => ConsultaFormato.Brasileiro(v, 2, 2);
        var aliquota = ConsultaFormato.Brasileiro(percentual ?? DecimalExato.Zero, 2, 4);
        return $"Receita bruta do Simples Nacional de R$ {Dinheiro(vRbsn)} ({descricao}). A base de cálculo utilizada é de R$ {Dinheiro(vBc)}, com alíquota efetiva de {aliquota}%. Valor devido de R$ {Dinheiro(valor.Devido)} e pendente/suspenso de R$ {Dinheiro(valor.Pendente)}.";
    }

    private static JsonObject Inicio(Linha receita, DecimalExato vRbsn) => new()
    {
        ["vRBSNitem"] = ConsultaFormato.Moeda(vRbsn),
        ["tpRBSN"] = JsonNode.Parse(receita.S("cd")),
        ["tpRBSNDescricao"] = receita.S("descricao"),
    };

    public static (JsonObject Json, SimplesTributos Tributos) SemCalculo(SimplesInsumo i)
    {
        var vRbsn = ReceitaBruta(i);
        return (Inicio(i.Receita, vRbsn), new SimplesTributos(vRbsn, null, null, null, null));
    }

    public static (JsonObject Json, SimplesTributos Tributos) Calcular(SimplesInsumo i)
    {
        var vRbsn = ReceitaBruta(i);
        var (pIbs, pCbs) = Aliquotas(i);
        var fator = i.Receita.D("fatorReceita") ?? DecimalExato.Zero;
        var pendente = i.Receita.B("inPendenteSuspenso");
        var proporcional = vRbsn * fator;
        var vBc = proporcional.ComEscala(2);
        DecimalExato Tributo(DecimalExato? p) =>
            (p is { } v && fator.Sinal != 0 ? proporcional * v.MoverPontoEsquerda(2) : DecimalExato.Zero).ComEscala(2);
        var geraIbs = i.Regime.B("inGeraIbs");
        var ibs = geraIbs ? Repartir(i.Regime, Tributo(pIbs), pendente) : null;
        var cbs = Repartir(i.Regime, Tributo(pCbs), pendente);
        var total = cbs.Devido;
        if (ibs is not null)
        {
            total += ibs.Devido;
        }

        if (i.Seletivo is { } seletivo)
        {
            total += seletivo;
        }

        var descricao = i.Receita.S("descricao");
        var json = Inicio(i.Receita, vRbsn);
        json["vBC"] = ConsultaFormato.Moeda(vBc);
        if (geraIbs && pIbs is { } aliquotaIbs)
        {
            json["pIBSSN"] = ConsultaFormato.Aliquota(aliquotaIbs);
        }

        if (ibs is not null)
        {
            json["vIBSSN"] = ConsultaFormato.Moeda(ibs.Devido);
            json["vIBSPendSusp"] = ConsultaFormato.Moeda(ibs.Pendente);
        }

        if (pCbs is { } aliquotaCbs)
        {
            json["pCBSSN"] = ConsultaFormato.Aliquota(aliquotaCbs);
        }

        json["vCBSSN"] = ConsultaFormato.Moeda(cbs.Devido);
        json["vCBSPendSusp"] = ConsultaFormato.Moeda(cbs.Pendente);
        if (i.Seletivo is { } imposto)
        {
            json["IS"] = new JsonObject { ["valor"] = ConsultaFormato.Moeda(imposto) };
        }

        json["totalItem"] = ConsultaFormato.Moeda(total);
        var memoria = new JsonObject { ["cbs"] = Memoria(descricao, vRbsn, vBc, pCbs, cbs) };
        if (ibs is not null)
        {
            memoria["ibs"] = Memoria(descricao, vRbsn, vBc, pIbs, ibs);
        }

        json["memoriaCalculo"] = memoria;
        return (json, new SimplesTributos(vRbsn, vBc, ibs, cbs, i.Seletivo));
    }

    private static DecimalExato? Somar(IEnumerable<DecimalExato?> valores)
    {
        DecimalExato? soma = null;
        foreach (var valor in valores)
        {
            if (valor is { } v)
            {
                soma = soma is { } s ? s + v : v;
            }
        }

        return soma;
    }

    public static JsonObject? Totalizar(IReadOnlyList<SimplesTributos> itens)
    {
        if (itens.Count == 0)
        {
            return null;
        }

        var ibs = Somar(itens.Select(t => t.Ibs?.Devido));
        var cbs = Somar(itens.Select(t => t.Cbs?.Devido));
        var seletivo = Somar(itens.Select(t => t.Seletivo));
        var json = new JsonObject();
        foreach (var (nome, valor) in new (string, DecimalExato?)[]
        {
            ("vRBSNtot", Somar(itens.Select(t => (DecimalExato?)t.VRbsn))),
            ("vBC", Somar(itens.Select(t => t.VBc))),
            ("vIBSSNtot", ibs),
            ("vIBSSNtotPendSusp", Somar(itens.Select(t => t.Ibs?.Pendente))),
            ("vCBSSNtot", cbs),
            ("vCBSSNtotPendSusp", Somar(itens.Select(t => t.Cbs?.Pendente))),
            ("totalIs", seletivo),
            ("totalTributos", Somar([ibs, cbs, seletivo])),
        })
        {
            if (valor is { } v)
            {
                json[nome] = ConsultaFormato.Moeda(v);
            }
        }

        return json;
    }
}
