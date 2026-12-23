using System.Globalization;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record SimplesContexto(
    BaseDeDados Nucleo,
    SimplesCatalogo Catalogo,
    string Data,
    int TpDoc,
    Linha Regime,
    SimplesCompra? Compra,
    string? Vocabulario,
    bool AdmiteSeletivo,
    int? Casas,
    string Sigla,
    bool NcmZero)
{
    public bool Informadas { get; init; }

    public SimplesLinhas? Linhas { get; init; }

    public IReadOnlyDictionary<string, int> Fatos { get; init; } = new Dictionary<string, int>();

    public IReadOnlyList<string> Avisos { get; init; } = [];
}

internal static class SimplesTexto
{
    public static bool Branco(string? t) => string.IsNullOrWhiteSpace(t);

    public static string? Informado(string? t) => Branco(t) ? null : t;

    public static string Aparar(string t)
    {
        var inicio = 0;
        var fim = t.Length;
        while (inicio < fim && t[inicio] <= ' ')
        {
            inicio++;
        }

        while (fim > inicio && t[fim - 1] <= ' ')
        {
            fim--;
        }

        return t[inicio..fim];
    }

    public static int? Inteiro(string t) =>
        int.TryParse(Aparar(t), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var v)
            ? v
            : null;

    public static int? Numero(string? t) => Informado(t) is { } v ? Inteiro(v) : null;

    public static string Cru(string? t) => t ?? "null";

    public static string OuNulo(int? v) => v?.ToString(CultureInfo.InvariantCulture) ?? "null";

    public static string Texto(int v) => v.ToString(CultureInfo.InvariantCulture);
}

internal sealed record SimplesRegime(int? Crt, int? TpRegime, int? OpSimpNac, int? RegApIbsCbs)
{
    public string Descrever(string vocabulario)
    {
        if (vocabulario == "NFSE")
        {
            return $"opSimpNac={SimplesTexto.OuNulo(OpSimpNac)}, regApIBSCBSSN={SimplesTexto.OuNulo(RegApIbsCbs)}";
        }

        return TpRegime is null
            ? $"CRT={SimplesTexto.OuNulo(Crt)}"
            : $"CRT={SimplesTexto.OuNulo(Crt)}, tpRegimeIBSCBS={SimplesTexto.OuNulo(TpRegime)}";
    }
}

internal sealed partial class SimplesPreparacao(BaseDeDados nucleo, SimplesCatalogo catalogo, SimplesOperacao o)
{
    public JsonArray Erros { get; } = [];

    public SimplesContexto? Assistido()
    {
        Identificacao();
        var data = DataDaOperacao();
        var documento = Documento(data);
        (string Sigla, bool NcmZero)? sigla = data is null ? null : SiglaEZero(documento?.Linha, data);
        RegimeAssistido();
        Ente();
        Itens();
        if (data is null || sigla is not { } s || documento is not { } d || SimplesTexto.Numero(o.Crt) is not { } crt || Erros.Count > 0)
        {
            return null;
        }

        var pedido = new SimplesRegime(crt, crt == 3 ? 2 : null, null, null);
        if (Regime("CRT", pedido, data) is not { } apuracao)
        {
            Incluir("VSN-026", "CRT",
                $"Não há parametrização de regime de apuração do Simples Nacional vigente para CRT={SimplesTexto.Cru(o.Crt)} e tpRegimeIBSCBS={SimplesTexto.Cru(o.TpRegime)} na data '{data}'.");
            return null;
        }

        return Compra(data, out var compra)
            ? new SimplesContexto(nucleo, catalogo, data, d.TpDoc, apuracao, compra, null, true, null, s.Sigla, s.NcmZero) { Informadas = true }
            : null;
    }

    public SimplesContexto? NaoAssistido()
    {
        Identificacao();
        var data = DataDaOperacao();
        Ente();
        Itens();
        var documento = Documento(data);
        if (documento is { } achado)
        {
            ValidarVocabulario(achado.Linha);
        }

        if (data is null || documento is not { } d || Erros.Count > 0)
        {
            return null;
        }

        var vocabulario = d.Linha.S("vocabularioRegime");
        var (sigla, ncmZero) = SiglaEZero(d.Linha, data);
        var informado = new SimplesRegime(
            SimplesTexto.Numero(o.Crt),
            SimplesTexto.Numero(o.TpRegime),
            SimplesTexto.Numero(o.OpSimpNac),
            SimplesTexto.Numero(o.RegApIbsCbs));
        var regApTrib = SimplesTexto.Numero(o.RegApTrib);
        if (Regime(vocabulario, informado, data) is not { } apuracao)
        {
            ForaDoEscopo(vocabulario, informado, data);
            return null;
        }

        if (!Compra(data, out var compra))
        {
            return null;
        }

        var avisos = new List<string>();
        SimplesLinhas? linhas = null;
        var fatos = new Dictionary<string, int>(StringComparer.Ordinal);
        if (apuracao.B("inCalculaTributos"))
        {
            if (o.Efetivas is not { } efetivas)
            {
                Incluir("VSN-039", "aliquotasEfetivas",
                    "A linha de alíquotas efetivas do contribuinte (aliquotasEfetivas) é obrigatória no cálculo não assistido quando o regime calcula tributos.");
                return null;
            }

            linhas = SimplesLinhas.Ler(catalogo, efetivas, Erros);
            if (linhas is null)
            {
                return null;
            }

            if (apuracao.B("inGeraIbs") == linhas.Impedimento)
            {
                avisos.Add(
                    $"Regime de apuração {apuracao.S("cd")} ({informado.Descrever(vocabulario)}) diverge do indicador de impedimento por sublimite da linha de alíquotas ({(linhas.Impedimento ? "true" : "false")})");
            }

            Fato(fatos, "CRT", informado.Crt);
            Fato(fatos, "regApIBSCBSSN", informado.RegApIbsCbs);
            Fato(fatos, "regApTribSN", regApTrib);
        }

        if (informado.RegApIbsCbs == 2 && regApTrib == 1)
        {
            avisos.Add("regApIBSCBSSN 2 (excesso de sublimite) com regApTribSN 1: incoerente \u2014 quem excede o sublimite tem o ISS fora do Simples Nacional");
        }

        int? casas = SimplesTexto.Inteiro(d.Linha.S("casasAliquotaCalculo"));
        return new SimplesContexto(nucleo, catalogo, data, d.TpDoc, apuracao, compra, vocabulario, d.Linha.B("inAdmiteIs"), casas, sigla, ncmZero)
        {
            Linhas = linhas,
            Fatos = fatos,
            Avisos = avisos,
        };
    }

    private static void Fato(Dictionary<string, int> fatos, string campo, int? valor)
    {
        if (valor is { } v)
        {
            fatos[campo] = v;
        }
    }

    private void ValidarVocabulario(Linha documento)
    {
        if (documento.S("vocabularioRegime") == "NFSE")
        {
            Proibido(o.Crt, "CRT", "NFS-e");
            Proibido(o.TpRegime, "tpRegimeIBSCBS", "NFS-e");
            RegimeNfse();
        }
        else
        {
            Proibido(o.OpSimpNac, "opSimpNac", "documento com CRT");
            Proibido(o.RegApIbsCbs, "regApIBSCBSSN", "documento com CRT");
            Proibido(o.RegApTrib, "regApTribSN", "documento com CRT");
            RegimeCrt();
        }

        var quantidade = o.Itens?.Count ?? 0;
        if (SimplesTexto.Inteiro(documento.S("maximoItens")) is { } maximo && maximo >= 0 && quantidade > maximo)
        {
            var admite = maximo == 1 ? "exatamente 1 item" : $"no máximo {SimplesTexto.Texto(maximo)} itens";
            var tp = SimplesTexto.Aparar(SimplesTexto.Cru(o.TpDoc));
            Incluir("VSN-034", "itens", $"O documento {tp} admite {admite}, recebidos {SimplesTexto.Texto(quantidade)}.");
        }
    }

    private Linha? Regime(string vocabulario, SimplesRegime i, string data)
    {
        static string T(int? v) => v?.ToString(CultureInfo.InvariantCulture) ?? "";
        (string Coluna, string Valor)[] esperado =
        [
            ("crt", T(i.Crt)),
            ("tpregimeibscbs", T(i.TpRegime)),
            ("opsimpnac", T(i.OpSimpNac)),
            ("regapibscbssn", T(i.RegApIbsCbs)),
        ];
        Linha? Apuracao(Linha e) =>
            catalogo.Dados.Todas("regimesApuracao").FirstOrDefault(r => r.S("id") == e.S("rasnId") && r.Vigente(data));
        var enquadramento = SimplesCatalogo.Recente(catalogo.Dados.Todas("enquadramentosRegime").Where(e =>
            e.Vigente(data) && e.S("vocabularioRegime") == vocabulario && esperado.All(c => e.S(c.Coluna) == c.Valor) && Apuracao(e) is not null));
        return enquadramento is null ? null : Apuracao(enquadramento);
    }

    private (string Sigla, bool NcmZero) SiglaEZero(Linha? documento, string data)
    {
        var tipo = documento is null
            ? null
            : nucleo.Todas("tiposDfe").FirstOrDefault(t => t.S("id") == documento.S("tpdfId") && t.Vigente(data));
        return tipo is null ? ("", false) : (tipo.S("sigla"), tipo.B("permiteNcmZero"));
    }

    private bool Compra(string data, out SimplesCompra? compra)
    {
        compra = null;
        if (SimplesTexto.Numero(o.TpEnteGov) is not { } ente)
        {
            return true;
        }

        if (ente == 1)
        {
            compra = new SimplesCompra(ente, DecimalExato.Zero);
            return true;
        }

        if (SimplesCatalogo.Recente(catalogo.Vigentes("transicoesAliquotaCompraGov", data))?.D("fator") is not { } fator)
        {
            Incluir("VSN-025", "tpEnteGov", $"Não há parametrização de transição de compra governamental vigente para a data '{data}'.");
            return false;
        }

        compra = new SimplesCompra(ente, fator);
        return true;
    }
}
