using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor;

internal static class Leitura
{
    private const int ItensMaximos = 2000;

    private static readonly string[] Componentes =
    [
        "vProd", "vFrete", "vSeg", "vOutro", "vII", "vIS", "vDesc", "vPIS", "vCOFINS", "vICMS", "vICMSUFDest", "vFCP",
        "vFCPUFDest", "vICMSMono", "vISSQN",
    ];

    public static Lida Ler(Objeto e)
    {
        var emissao = e.DataHora("dhFatoGerador");
        var alternativa = e.DataHora("dataHoraEmissao");
        e.Obrigatorio("id", e.Texto("id"));
        e.Obrigatorio("versao", e.Texto("versao"));
        var municipio = TiposLidos.Inteiro(e, "municipio", "Long");
        e.Faixa("municipio", municipio, 0, 9_999_999);
        e.Obrigatorio("municipio", municipio);
        var uf = e.Texto("uf");
        if (uf is not null && uf.Length != 2)
        {
            e.Violar("uf", "tamanho deve ser entre 2 e 2");
        }

        var documento = TiposLidos.Inteiro(e, "tpDoc", "Integer");
        e.Faixa("tpDoc", documento, 1, 999);
        byte? ente = null;
        byte? tipoOperacao = null;
        var compra = e.Filho("gCompraGov");
        if (compra is { } g)
        {
            ente = Enumeracao(g, "tpEnteGov", "TipoEnteGovernamental", 6);
            if (ente is null)
            {
                e.Violar("gCompraGov.tpEnteGov", "não deve ser nulo");
            }

            tipoOperacao = Enumeracao(g, "tpOperGov", "TipoOperacaoGovernamental", 5);
        }

        if (e.Total("itens") > ItensMaximos)
        {
            throw ErroDeCalculo.NaoPrevisto("JSON parse error: Quantidade de itens acima do limite");
        }

        var brutos = e.Lista("itens");
        var itens = new List<Item>();
        var lidos = new List<ItemLido>();
        if (brutos is null || brutos.Count == 0)
        {
            e.Violar("itens", "não deve estar vazio");
        }
        else
        {
            foreach (var bruto in brutos)
            {
                var proprio = bruto with { Prefixo = "", Validacao = new Validacao() };
                itens.Add(bruto.Nulo ? new Item { Selecao = new Selecao("", ""), Nulo = true } : LerItem(proprio));
                lidos.Add(new ItemLido(bruto.Elemento, proprio.Validacao.Violacoes));
            }
        }

        var data = (emissao ?? alternativa)?.Data.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var operacao = new Operacao(data, municipio ?? 0, uf, documento, ente, tipoOperacao, compra is not null, itens);
        return new Lida(operacao, e.Validacao, lidos);
    }

    private static byte? Enumeracao(Objeto g, string nome, string classe, byte maximo)
    {
        var enumeracao = "br.gov.serpro.rtc.api.model.input.calculadora.enumeration." + classe;
        return g.Convertido<byte?>(nome, v =>
        {
            var texto = v.ValueKind switch
            {
                JsonValueKind.String => v.GetString()!.Trim(),
                JsonValueKind.Number when v.GetRawText().AsSpan().IndexOfAny('.', 'e', 'E') < 0 => v.GetRawText(),
                _ => throw ErroDeCalculo.NaoPrevisto($"JSON parse error: Cannot deserialize value of type `{enumeracao}`"),
            };
            for (byte n = 1; n <= maximo; n++)
            {
                if (n.ToString(CultureInfo.InvariantCulture) == texto)
                {
                    return n;
                }
            }

            var aceitos = string.Join(", ", Enumerable.Range(1, maximo).Select(i => i.ToString(CultureInfo.InvariantCulture)));
            throw ErroDeCalculo.NaoPrevisto(
                $"JSON parse error: Cannot deserialize value of type `{enumeracao}` from String \"{texto}\": not one of the values accepted for Enum class: [{aceitos}]");
        });
    }

    private static Item LerItem(Objeto o)
    {
        var numero = TiposLidos.Inteiro(o, "numero", "Integer");
        o.Faixa("numero", numero, 1, 9_999_999);
        o.Obrigatorio("numero", numero);
        var seletivo = o.Filho("impostoSeletivo") is { } s ? LerSeletivo(s) : null;
        var regular = o.Filho("tributacaoRegular") is { } r ? LerSelecao(r) : null;
        var aliquotas = o.Filho("aliquotasNominais") is { } a ? LerAliquotas(a) : null;
        var componentes = o.Filho("gComponentesBC") is { } c ? LerComponentes(c) : null;
        var quantidade = TiposLidos.Numero(o, "quantidade");
        o.Digitos("quantidade", quantidade, 11, 4);
        return new Item
        {
            Numero = Math.Max(numero ?? 0, 0),
            Ncm = o.Texto("ncm"),
            Nbs = o.Texto("nbs"),
            Selecao = LerSelecao(o),
            BaseCalculo = Valor(o, "baseCalculo", 13, 2),
            Quantidade = quantidade,
            Unidade = o.Texto("unidade"),
            Seletivo = seletivo,
            Regular = regular,
            Componentes = componentes,
            Aliquotas = aliquotas,
        };
    }

    private static Seletivo LerSeletivo(Objeto s)
    {
        var baseCalculo = Valor(s, "baseCalculo", 13, 2);
        s.Obrigatorio("baseCalculo", baseCalculo);
        return new Seletivo(
            LerSelecao(s),
            baseCalculo,
            Valor(s, "quantidade", 11, 4),
            s.Texto("unidade"),
            Valor(s, "impostoInformado", 13, 2));
    }

    private static Selecao LerSelecao(Objeto o) => new(Codigo(o, "cst", 3), Codigo(o, "cClassTrib", 6));

    private static string Codigo(Objeto o, string nome, int tamanho)
    {
        var v = o.Texto(nome);
        o.Obrigatorio(nome, v);
        if (v is not null)
        {
            if (v.Length == 0 || v.AsSpan().IndexOfAnyExceptInRange('0', '9') >= 0)
            {
                o.Violar(nome, "Informar somente dígitos");
            }

            o.Tamanho(nome, v, tamanho);
        }

        return v ?? "";
    }

    private static DecimalExato? NaoNegativo(Objeto o, string nome)
    {
        TiposLidos.Numero(o, nome);
        return o.NaoNegativo(nome);
    }

    private static DecimalExato? Valor(Objeto o, string nome, int inteiros, int casas)
    {
        var v = NaoNegativo(o, nome);
        o.Digitos(nome, v, inteiros, casas);
        return v;
    }

    private static DecimalExato? Aliquota(Objeto o, string nome)
    {
        var v = Valor(o, nome, 3, 4);
        if (v is { } d && d.CompareTo(Decimais.Inteiro(100)) > 0)
        {
            o.Violar(nome, "deve ser menor que ou igual a 100.00");
        }

        return v;
    }

    private static Aliquotas LerAliquotas(Objeto a)
    {
        var cbs = Aliquota(a, "cbs");
        var estadual = Aliquota(a, "ibsEstadual");
        var municipal = Aliquota(a, "ibsMunicipal");
        var seletivo = a.Filho("impostoSeletivo");
        return new Aliquotas(
            cbs,
            estadual,
            municipal,
            seletivo is { } s ? Aliquota(s, "adValorem") : null,
            seletivo is { } r ? NaoNegativo(r, "adRem") : null);
    }

    private static List<(string, DecimalExato)>? LerComponentes(Objeto c)
    {
        var informados = new List<(string, DecimalExato)>();
        foreach (var nome in Componentes)
        {
            if (NaoNegativo(c, nome) is { } v)
            {
                informados.Add((nome, v));
            }
        }

        return informados.Count > 0 ? informados : null;
    }
}
