using System.Globalization;
using System.Text.Json;
using Bertoluchi.ReformaTributaria.Motor;

namespace Bertoluchi.ReformaTributaria;

internal static class ConsultaData
{
    private const string Formato = "yyyy-MM-dd";

    public static bool Valida(string texto) =>
        DateOnly.TryParseExact(texto, Formato, CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    public static string Texto(DateOnly data) => data.ToString(Formato, CultureInfo.InvariantCulture);

    public static DateOnly Ler(string texto) => DateOnly.ParseExact(texto, Formato, CultureInfo.InvariantCulture);

    public static DateOnly? Opcional(string texto) => texto.Length == 0 ? null : Ler(texto);
}

public sealed partial class Calculadora
{
    private static readonly (string Tributo, string Id)[] Tributos = [("CBS", "2"), ("IBSUF", "3"), ("IBSMun", "4")];

    private VersaoDosDados? _versao;

    private BaseDeDados Tabelas => _nucleo.Base;

    /// <summary>Municípios da UF, em ordem alfabética.</summary>
    /// <param name="uf">Sigla da UF.</param>
    public IReadOnlyList<Municipio> Municipios(string uf)
    {
        ArgumentNullException.ThrowIfNull(uf);
        var tabelas = Tabelas;
        var codigo = CodigoDaUf(tabelas, uf);
        return tabelas.Todas("municipios")
            .Where(m => m.S("uf") == codigo)
            .Select(m => int.Parse(m.S("codigo"), CultureInfo.InvariantCulture))
            .Select(c => new Municipio(c, ConsultaCatalogo.Embutido.NomeDoMunicipio(c)))
            .OrderBy(m => ConsultaCatalogo.ChaveDeOrdem(m.Nome), StringComparer.Ordinal)
            .ThenBy(m => m.Codigo)
            .ToList();
    }

    /// <summary>Classificações tributárias vigentes na data.</summary>
    /// <param name="data">Data da consulta.</param>
    public IReadOnlyList<Classificacao> Classificacoes(DateOnly data)
    {
        var dia = ConsultaData.Texto(data);
        var tabelas = Tabelas;
        return tabelas.Todas("classificacoes")
            .Where(c => c.Vigente(dia))
            .Select(c => new Classificacao(
                c.S("codigo"),
                Cst(tabelas, c),
                ConsultaCatalogo.Embutido.DescricaoDaClassificacao(c.S("id")),
                c.S("tipoAliquota"),
                c.S("nomenclatura") is { Length: > 0 } n ? n : null,
                ConsultaData.Ler(c.S("inicio")),
                ConsultaData.Opcional(c.S("fim"))))
            .OrderBy(c => c.Codigo, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>Situações tributárias vigentes na data.</summary>
    /// <param name="data">Data da consulta.</param>
    public IReadOnlyList<Situacao> Situacoes(DateOnly data)
    {
        var dia = ConsultaData.Texto(data);
        return Tabelas.Todas("situacoesTributarias")
            .Where(s => s.Vigente(dia))
            .Select(s => new Situacao(
                s.S("cst"),
                ConsultaCatalogo.Embutido.DescricaoDaSituacao(s.S("id")),
                s.B("gIBSCBS"),
                s.B("gIBSCBSMono"),
                s.B("gRed"),
                s.B("gDif"),
                s.B("gTransfCred"),
                s.B("gCredPresIBSZFM"),
                s.B("gAjusteCompet"),
                ConsultaData.Ler(s.S("inicio")),
                ConsultaData.Opcional(s.S("fim"))))
            .OrderBy(s => s.Cst, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>Alíquotas de CBS, IBS estadual e municipal na data, com a alíquota própria do ente informado.</summary>
    /// <param name="data">Data da consulta.</param>
    /// <param name="uf">Sigla da UF.</param>
    /// <param name="municipio">Código IBGE do município.</param>
    public IReadOnlyList<AliquotaVigente> AliquotasVigentes(DateOnly data, string? uf = null, int? municipio = null)
    {
        var dia = ConsultaData.Texto(data);
        var tabelas = Tabelas;
        var estado = uf is null ? null : CodigoDaUf(tabelas, uf);
        if (municipio is { } m)
        {
            var codigo = m.ToString(CultureInfo.InvariantCulture);
            var linhas = tabelas.Por("municipios", codigo);
            if (linhas.Count == 0)
            {
                throw tabelas.Erro("MunicipioNaoEncontrado", "MESSAGE", codigo);
            }

            if (estado is not null && linhas[0].S("uf") != estado)
            {
                throw tabelas.Erro("MunicipioNaoPertencente", "MESSAGE", codigo, uf!);
            }
        }

        var codigoDoMunicipio = municipio?.ToString(CultureInfo.InvariantCulture);
        return Tributos.Select(t =>
        {
            (string Uf, string Municipio)? ente = t.Tributo switch
            {
                "IBSUF" => estado is null ? null : (estado, ""),
                "IBSMun" => codigoDoMunicipio is null ? null : ("", codigoDoMunicipio),
                _ => ("", ""),
            };
            var oficial = ente is { } e
                ? tabelas.AliquotaAplicavel(t.Id, dia, e.Uf, e.Municipio)
                : tabelas.Vigente("aliquotasReferencia", t.Id, dia)?.D("valor");
            return Aliquota(t.Tributo, oficial, dia);
        }).ToList();
    }

    /// <summary>Indica se o local muda o valor calculado na data.</summary>
    /// <param name="data">Data da consulta.</param>
    public bool LocalMudaValor(DateOnly data)
    {
        var dia = ConsultaData.Texto(data);
        return Tabelas.Todas("aliquotasPadrao")
            .Any(l => l.Vigente(dia) && (l.S("uf").Length > 0 || l.S("municipio").Length > 0));
    }

    /// <summary>Classificações que a base vincula a um NCM ou NBS, do prefixo mais longo ao mais curto.</summary>
    /// <param name="codigo">NCM ou NBS.</param>
    /// <param name="data">Data da consulta.</param>
    public IReadOnlyList<TratamentoDoItem> TratamentosDoItem(string codigo, DateOnly data)
    {
        ArgumentNullException.ThrowIfNull(codigo);
        var dia = ConsultaData.Texto(data);
        var limpo = string.Concat(codigo.Take(20).Where(c => c != '.' && !char.IsWhiteSpace(c)));
        if (limpo.Length is < 2 or > 9 || limpo.AsSpan().IndexOfAnyExceptInRange('0', '9') >= 0)
        {
            throw _nucleo.CampoInvalido("Código NCM ou NBS inválido: " + codigo[..Math.Min(codigo.Length, 40)]);
        }

        var tabelas = Tabelas;
        var tipos = new[] { SimplesNomenclatura.Ncm, SimplesNomenclatura.Nbs }
            .Where(t => tabelas.Por(t.Campo, limpo).Any(l => l.Vigente(dia)))
            .ToList();
        if (tipos.Count == 0)
        {
            throw tabelas.Erro(limpo.Length == 9 ? "NbsNaoEncontrada" : "NcmNaoEncontrada", "MESSAGE", limpo, dia);
        }

        var lista = new List<TratamentoDoItem>();
        var vistas = new HashSet<(string, string)>();
        foreach (var tipo in tipos)
        {
            var vinculos = tabelas.Todas(tipo.Tabela)
                .Where(l => l.S(tipo.Campo).Length > 0 && limpo.StartsWith(l.S(tipo.Campo), StringComparison.Ordinal) && l.Vigente(dia))
                .OrderByDescending(l => l.S(tipo.Campo).Length);
            foreach (var vinculo in vinculos)
            {
                var id = vinculo.S("classificacao");
                var c = tabelas.Todas("classificacoes").FirstOrDefault(c => c.S("id") == id && c.Vigente(dia));
                if (c is null
                    || vistas.Contains((tipo.Campo, c.S("codigo")))
                    || SimplesNomenclatura.Criticar(tabelas, tipo, limpo, c, dia) is not null)
                {
                    continue;
                }

                vistas.Add((tipo.Campo, c.S("codigo")));
                lista.Add(new TratamentoDoItem(c.S("codigo"), Cst(tabelas, c), tipo.Campo, vinculo.S(tipo.Campo)));
            }
        }

        return lista
            .OrderByDescending(t => t.Prefixo.Length)
            .ThenBy(t => t.CClassTrib, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>Versão dos motores oficiais e da base embutida.</summary>
    public VersaoDosDados Versao() => _versao ??= LerVersao();

    private static VersaoDosDados LerVersao()
    {
        using var documento = JsonDocument.Parse(Recurso.Ler("versao.json"));
        var raiz = documento.RootElement;
        return new VersaoDosDados(
            raiz.GetProperty("motor").GetString()!,
            raiz.GetProperty("motorSimples").GetString()!,
            raiz.GetProperty("base").GetString()!,
            raiz.GetProperty("dataBase").GetString()!);
    }

    private static string Cst(BaseDeDados tabelas, Linha classificacao)
    {
        var situacoes = tabelas.Por("situacoesTributarias", classificacao.S("situacao"));
        return situacoes.Count == 0 ? "" : situacoes[0].S("cst");
    }

    private static string CodigoDaUf(BaseDeDados tabelas, string uf)
    {
        var linhas = tabelas.Por("ufs", uf.ToUpperInvariant());
        return linhas.Count > 0 ? linhas[0].S("codigo") : throw tabelas.Erro("UfNaoEncontrada", "MESSAGE", uf[..Math.Min(uf.Length, 40)]);
    }

    private static AliquotaVigente Aliquota(string tributo, DecimalExato? oficial, string dia)
    {
        if (oficial is { } valor)
        {
            return new AliquotaVigente(tributo, OrigemDaAliquota.Oficial, ConsultaFormato.Aliquota(valor), null);
        }

        using var documento = JsonDocument.Parse(Recurso.Ler("complementos.json"));
        foreach (var c in documento.RootElement.GetProperty("aliquotas").EnumerateArray())
        {
            var fim = c.TryGetProperty("fim", out var f) && f.ValueKind == JsonValueKind.String ? f.GetString()! : "";
            if (c.GetProperty("tributo").GetString() == tributo
                && string.CompareOrdinal(c.GetProperty("inicio").GetString(), dia) <= 0
                && (fim.Length == 0 || string.CompareOrdinal(fim, dia) >= 0))
            {
                var fonte = c.GetProperty("fonte");
                return new AliquotaVigente(
                    tributo,
                    OrigemDaAliquota.Complemento,
                    ConsultaFormato.Aliquota(DecimalExato.Ler(c.GetProperty("valor").GetString()!)),
                    new FonteDaAliquota(
                        fonte.GetProperty("titulo").GetString()!,
                        fonte.GetProperty("data").GetString()!,
                        fonte.GetProperty("url").GetString()!));
            }
        }

        return new AliquotaVigente(tributo, OrigemDaAliquota.Indefinida, null, null);
    }
}
