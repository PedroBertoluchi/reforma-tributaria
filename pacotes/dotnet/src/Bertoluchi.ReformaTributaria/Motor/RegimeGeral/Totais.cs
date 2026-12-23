using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed class Totais
{
    public DecimalExato Base { get; set; }

    public DecimalExato? Seletivo { get; set; }

    public DecimalExato[] Diferido { get; private init; } = new DecimalExato[3];

    public DecimalExato[] Valor { get; private init; } = new DecimalExato[3];

    public DecimalExato Ibs { get; set; }

    public DecimalExato[] Monofasico { get; private init; } = new DecimalExato[6];

    public Totais Copiar() => new()
    {
        Base = Base,
        Seletivo = Seletivo,
        Diferido = [.. Diferido],
        Valor = [.. Valor],
        Ibs = Ibs,
        Monofasico = [.. Monofasico],
    };
}

internal sealed partial class Calculo
{
    public JsonNode Total()
    {
        JsonObject Parcial(int i, string nome) => Saida.Objeto(
            ("vDif", Saida.Moeda(_totais.Diferido[i])),
            ("vDevTrib", Saida.Moeda(default)),
            (nome, Saida.Moeda(_totais.Valor[i])));
        var mono = _totais.Monofasico;
        return Saida.Objeto(
            ("ISTot", _totais.Seletivo is { } s ? Saida.Objeto(("vIS", Saida.Moeda(s))) : null),
            ("IBSCBSTot", Saida.Objeto(
                ("vBCIBSCBS", Saida.Moeda(_totais.Base)),
                ("gIBS", Saida.Objeto(
                    ("gIBSUF", Parcial(1, "vIBSUF")),
                    ("gIBSMun", Parcial(2, "vIBSMun")),
                    ("vIBS", Saida.Moeda(_totais.Ibs)),
                    ("vCredPres", Saida.Moeda(default)),
                    ("vCredPresCondSus", Saida.Moeda(default)))),
                ("gCBS", Saida.Objeto(
                    ("vDif", Saida.Moeda(_totais.Diferido[0])),
                    ("vDevTrib", Saida.Moeda(default)),
                    ("vCBS", Saida.Moeda(_totais.Valor[0])),
                    ("vCredPres", Saida.Moeda(default)),
                    ("vCredPresCondSus", Saida.Moeda(default)))),
                ("gMono", Saida.Objeto(
                    ("vIBSMono", Saida.Moeda(mono[0])),
                    ("vCBSMono", Saida.Moeda(mono[1])),
                    ("vIBSMonoReten", Saida.Moeda(mono[2])),
                    ("vCBSMonoReten", Saida.Moeda(mono[3])),
                    ("vIBSMonoRet", Saida.Moeda(mono[4])),
                    ("vCBSMonoRet", Saida.Moeda(mono[5])))))));
    }
}
