using System.Globalization;
using System.Text.Json;
using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;
using Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

namespace Bertoluchi.ReformaTributaria;

public sealed partial class Calculadora
{
    private sealed record EnteConsultado(string Uf, string Municipio);

    private const int TamanhoMaximoDoCodigo = 20;

    private static readonly Tributo[] TributosDoConsumo = [Tributo.Cbs, Tributo.IbsUf, Tributo.IbsMun];

    private static readonly Lazy<VersaoDosDados> VersaoLida = new(LerVersao);

    private BaseDeDados Tabelas => _nucleo.Base;

    /// <summary>Municípios da UF, em ordem alfabética.</summary>
    /// <param name="uf">Sigla da UF.</param>
    /// <exception cref="ErroDeCalculo">UF não encontrada.</exception>
    public IReadOnlyList<Municipio> Municipios(string uf)
    {
        ArgumentNullException.ThrowIfNull(uf);
        var tabelas = Tabelas;
        var codigo = CodigoDaUf(tabelas, uf);
        return tabelas.Municipios.Todas
            .Where(municipio => municipio.Uf == codigo)
            .Select(municipio => int.Parse(municipio.Codigo, CultureInfo.InvariantCulture))
            .Select(ibge => new Municipio(ibge, ConsultaCatalogo.Embutido.NomeDoMunicipio(ibge)))
            .OrderBy(municipio => ConsultaCatalogo.ChaveDeOrdem(municipio.Nome), StringComparer.Ordinal)
            .ThenBy(municipio => municipio.Codigo)
            .ToList();
    }

    /// <summary>Classificações tributárias vigentes na data.</summary>
    /// <param name="data">Data da consulta.</param>
    public IReadOnlyList<Classificacao> Classificacoes(DateOnly data)
    {
        var dia = DataIso.Texto(data);
        var tabelas = Tabelas;
        return tabelas.Classificacoes.Todas
            .Vigentes(dia)
            .Select(classificacao => new Classificacao(
                classificacao.Codigo,
                CstDa(tabelas, classificacao),
                ConsultaCatalogo.Embutido.DescricaoDaClassificacao(classificacao.Id),
                classificacao.TipoDeAliquota,
                classificacao.Nomenclatura,
                DataIso.Ler(classificacao.Periodo.Inicio),
                DataIso.Opcional(classificacao.Periodo.Fim)))
            .OrderBy(classificacao => classificacao.Codigo, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>Situações tributárias vigentes na data.</summary>
    /// <param name="data">Data da consulta.</param>
    public IReadOnlyList<Situacao> Situacoes(DateOnly data)
    {
        var dia = DataIso.Texto(data);
        return Tabelas.SituacoesTributarias.Todas
            .Vigentes(dia)
            .Select(situacao => new Situacao(
                situacao.Cst,
                ConsultaCatalogo.Embutido.DescricaoDaSituacao(situacao.Id),
                situacao.ExigeGrupoIbsCbs,
                situacao.ExigeMonofasia,
                situacao.TemReducao,
                situacao.TemDiferimento,
                situacao.TransfereCredito,
                situacao.TemCreditoPresumidoZfm,
                situacao.TemAjusteDeCompetencia,
                DataIso.Ler(situacao.Periodo.Inicio),
                DataIso.Opcional(situacao.Periodo.Fim)))
            .OrderBy(situacao => situacao.Cst, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>
    /// Alíquotas de CBS, IBS estadual e municipal na data, com a alíquota própria do ente informado.
    /// </summary>
    /// <param name="data">Data da consulta.</param>
    /// <param name="uf">Sigla da UF.</param>
    /// <param name="municipio">Código IBGE do município.</param>
    /// <exception cref="ErroDeCalculo">UF ou município não encontrado, ou município de outra UF.</exception>
    public IReadOnlyList<AliquotaVigente> AliquotasVigentes(DateOnly data, string? uf = null, int? municipio = null)
    {
        var dia = DataIso.Texto(data);
        var tabelas = Tabelas;
        var estado = uf is null ? null : CodigoDaUf(tabelas, uf);
        var codigoDoMunicipio = municipio?.ToString(CultureInfo.InvariantCulture);
        if (codigoDoMunicipio is not null)
        {
            _nucleo.ValidarMunicipio(codigoDoMunicipio, uf, estado);
        }

        return TributosDoConsumo.Select(tributo =>
        {
            var oficial = Ente(tributo, estado, codigoDoMunicipio) is { } ente
                ? tabelas.AliquotaAplicavel(tributo.Id(), dia, ente.Uf, ente.Municipio)
                : tabelas.AliquotaDeReferencia(tributo.Id(), dia);
            return AliquotaNaData(tributo, oficial, dia);
        }).ToList();
    }

    /// <summary>Indica se o local muda o valor calculado na data.</summary>
    /// <param name="data">Data da consulta.</param>
    public bool LocalMudaValor(DateOnly data)
    {
        var dia = DataIso.Texto(data);
        return Tabelas.AliquotasPadrao.Todas
            .Vigentes(dia)
            .Any(propria => propria.Uf is not null || propria.Municipio is not null);
    }

    /// <summary>Classificações que a base vincula a um NCM ou NBS, do prefixo mais longo ao mais curto.</summary>
    /// <param name="codigo">NCM ou NBS, com ou sem ponto.</param>
    /// <param name="data">Data da consulta.</param>
    /// <exception cref="ErroDeCalculo">Código inválido ou não encontrado na data.</exception>
    public IReadOnlyList<TratamentoDoItem> TratamentosDoItem(string codigo, DateOnly data)
    {
        ArgumentNullException.ThrowIfNull(codigo);
        var dia = DataIso.Texto(data);
        var limpo = NcmOuNbs(codigo)
            ?? throw _nucleo.CampoInvalido("Código NCM ou NBS inválido: " + codigo[..Math.Min(codigo.Length, 40)]);
        var tabelas = Tabelas;
        var tipos = new[] { NomenclaturaDoSimples.Ncm, NomenclaturaDoSimples.Nbs }
            .Where(tipo => tipo.Nomenclatura.Codigos(tabelas).Vigente(limpo, dia) is not null)
            .ToList();
        if (tipos.Count == 0)
        {
            var erro = limpo.Length == TipoDeNomenclatura.DigitosDaNbs ? "NbsNaoEncontrada" : "NcmNaoEncontrada";
            throw tabelas.Erro(erro, limpo, dia);
        }

        return tipos
            .SelectMany(tipo =>
            {
                TratamentoDoItem? Admitido(NomenclaturaAplicavel vinculo) =>
                    ClassificacaoPorId(tabelas, vinculo.Classificacao, dia) is { } classificacao
                    && NomenclaturaDoSimples.Criticar(tabelas, tipo, limpo, classificacao, dia) is null
                        ? new TratamentoDoItem(
                            classificacao.Codigo,
                            CstDa(tabelas, classificacao),
                            tipo.Campo,
                            vinculo.Codigo)
                        : null;

                return tipo.Nomenclatura.Aplicaveis(tabelas).Todas
                    .Vigentes(dia)
                    .Where(vinculo => vinculo.Codigo.Length > 0
                        && limpo.StartsWith(vinculo.Codigo, StringComparison.Ordinal))
                    .OrderByDescending(vinculo => vinculo.Codigo.Length)
                    .Select(Admitido)
                    .OfType<TratamentoDoItem>()
                    .DistinctBy(tratamento => tratamento.CClassTrib);
            })
            .OrderByDescending(tratamento => tratamento.Prefixo.Length)
            .ThenBy(tratamento => tratamento.CClassTrib, StringComparer.Ordinal)
            .ToList();
    }

    /// <summary>
    /// Versão dos motores oficiais e da base embutidos no pacote; não muda com o nucleo.json informado.
    /// </summary>
    public static VersaoDosDados VersaoEmbutida => VersaoLida.Value;

    private static VersaoDosDados LerVersao()
    {
        using var documento = JsonDocument.Parse(Recurso.Ler("versao.json"));
        var raiz = documento.RootElement;
        string Texto(string nome) => raiz.GetProperty(nome).GetString() ?? throw BaseInvalida.SemEstrutura();
        return new VersaoDosDados(Texto("motor"), Texto("motorSimples"), Texto("base"), Texto("dataBase"));
    }

    private static EnteConsultado? Ente(Tributo tributo, string? estado, string? municipio) => tributo switch
    {
        Tributo.IbsUf => estado is null ? null : new(estado, ""),
        Tributo.IbsMun => municipio is null ? null : new("", municipio),
        _ => new("", ""),
    };

    private static string? NcmOuNbs(string codigo)
    {
        if (codigo.Length > TamanhoMaximoDoCodigo)
        {
            return null;
        }

        var limpo = string.Concat(codigo.Where(caractere => caractere != '.' && !char.IsWhiteSpace(caractere)));
        return limpo.Length is >= 2 and <= TipoDeNomenclatura.DigitosDaNbs
            && limpo.AsSpan().IndexOfAnyExceptInRange('0', '9') < 0
                ? limpo
                : null;
    }

    private static ClassificacaoTributaria? ClassificacaoPorId(BaseDeDados tabelas, string id, string dia) =>
        tabelas.Classificacoes.Todas.Vigentes(dia).FirstOrDefault(classificacao => classificacao.Id == id);

    private static string CstDa(BaseDeDados tabelas, ClassificacaoTributaria classificacao) =>
        tabelas.SituacoesTributarias.Primeira(classificacao.Situacao)?.Cst
        ?? throw BaseInvalida.NaTabela(
            BaseDeDados.TabelaDeSituacoes, $"não tem a situação da classificação {classificacao.Codigo}");

    private static string CodigoDaUf(BaseDeDados tabelas, string uf) =>
        tabelas.Ufs.Primeira(uf.ToUpperInvariant())?.Codigo
        ?? throw tabelas.Erro("UfNaoEncontrada", uf[..Math.Min(uf.Length, 40)]);

    private AliquotaVigente AliquotaNaData(Tributo tributo, DecimalExato? oficial, string dia)
    {
        if (oficial is { } valor)
        {
            return new AliquotaVigente(tributo, OrigemDaAliquota.Oficial, valor.EmAliquota(), null);
        }

        var complementar = _complementos.Aliquotas.FirstOrDefault(
            aliquota => aliquota.Tributo == tributo && Vigencia.Contem(aliquota.Inicio, aliquota.Fim, dia));
        if (complementar is null)
        {
            return new AliquotaVigente(tributo, OrigemDaAliquota.Indefinida, null, null);
        }

        var fonte = complementar.Fonte;
        return new AliquotaVigente(
            tributo,
            OrigemDaAliquota.Complemento,
            complementar.Valor.EmAliquota(),
            new FonteDaAliquota(fonte.Titulo, fonte.Data, fonte.Url));
    }
}
