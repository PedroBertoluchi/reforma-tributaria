using System.Reflection;

namespace Bertoluchi.ReformaTributaria.Testes;

public class ExemplosDoReadme
{
    private static string Metadado(string chave) => typeof(ExemplosDoReadme).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>().Single(a => a.Key == chave).Value!;

    private static string SemEspacos(string texto) => string.Concat(texto.Where(c => !char.IsWhiteSpace(c)));

    [Fact]
    public void Todo_exemplo_do_readme_roda_aqui()
    {
        var fonte = SemEspacos(File.ReadAllText(Path.Combine(Metadado("Testes"), "ExemplosDoReadme.cs")));
        var caminho = Path.Combine(Metadado("Testes"), "..", "..", "README.md");
        var readme = File.ReadAllText(caminho).ReplaceLineEndings("\n");
        var blocos = readme.Split("```csharp\n")
            .Skip(1)
            .Select(b => b[..b.IndexOf("```", StringComparison.Ordinal)])
            .ToList();
        Assert.NotEmpty(blocos);
        Assert.All(blocos, b => Assert.Contains(
            SemEspacos(b.Replace("using Bertoluchi.ReformaTributaria;", "", StringComparison.Ordinal)),
            fonte,
            StringComparison.Ordinal));
    }

    [Fact]
    public void Regime_geral_observabilidade_e_erro()
    {
        var calculadora = new Calculadora();
        var operacao = new Operacao
        {
            Id = "1",
            Versao = "1.0.0",
            DhFatoGerador = "2026-05-05T10:00:00-03:00",
            Municipio = 4314902,
            Uf = "RS",
            Itens = [new ItemDaOperacao { Numero = 1, Cst = "000", CClassTrib = "000001", BaseCalculo = 1000.00m }],
        };
        var roc = calculadora.Calcular(operacao);
        var grupo = roc.Objetos[0].TribCalc.IBSCBS.GIBSCBS!;
        Console.WriteLine($"{grupo.GCBS.VCBS} {grupo.VIBS}");

        var observacao = calculadora.Observar(operacao);
        Console.WriteLine(observacao.Objetos[0].EstadoItem);

        try
        {
            calculadora.Calcular(operacao with { Uf = "SP" });
        }
        catch (ErroDeCalculo erro)
        {
            Console.WriteLine($"{erro.Status} {erro.Titulo}: {erro.Message}");
        }

        Assert.Equal("9.00", grupo.GCBS.VCBS.ToString());
        Assert.Equal("1.00", grupo.VIBS.ToString());
        Assert.Equal(EstadoDoItem.Calculado, observacao.Objetos[0].EstadoItem);
        var recusa = Assert.Throws<ErroDeCalculo>(() => calculadora.Calcular(operacao with { Uf = "SP" }));
        Assert.Equal(
            "422 Município não pertencente à UF: Município de código 4314902 não pertence à UF de sigla SP",
            $"{recusa.Status} {recusa.Titulo}: {recusa.Message}");
    }

    [Fact]
    public void Pedagio_e_base_de_calculo()
    {
        var calculadora = new Calculadora();
        var pedagio = calculadora.CalcularPedagio(new OperacaoDePedagio
        {
            DataHoraEmissao = "2026-05-05T10:00:00-03:00",
            CodigoMunicipioOrigem = 4314902,
            UfMunicipioOrigem = "RS",
            Cst = "000",
            CClassTrib = "000001",
            BaseCalculo = 100.00m,
            Trechos = [new TrechoDePedagio { Numero = 1, Municipio = 4314902, Uf = "RS", Extensao = 10 }],
        });
        Console.WriteLine(pedagio.Total.CbsTotal.ValorTributo);

        var bases = calculadora.CalcularBase(new EntradaBaseUnificada
        {
            AnoFatoGerador = 2026,
            TipoDocumento = 55,
            Natureza = "BEM",
            VProd = 1000.00m,
            VFrete = 10.00m,
            VPIS = 9.25m,
            VCOFINS = 46.25m,
        });
        Console.WriteLine(bases.BaseRG);

        Assert.Equal("0.90", pedagio.Total.CbsTotal.ValorTributo.ToString());
        Assert.Equal("954.50", bases.BaseRG.ToString());
    }

    [Fact]
    public void Simples_nacional()
    {
        var calculadora = new Calculadora();
        var simples = calculadora.CalcularSimplesNacional(new OperacaoDoSimples
        {
            Id = "1",
            Versao = "2.0.0",
            Data = "2027-03-15",
            TpDoc = 55,
            CRT = 1,
            Itens =
            [
                new ItemDoSimples
                {
                    Numero = 1,
                    CAtivSN = "01",
                    CClassTrib = "000001",
                    BaseCalculo = 1000.00m,
                    PIBSSN = 1.25m,
                    PCBSSN = 2.75m,
                    ValorImpostoSeletivo = 0.00m,
                    Ncm = "22030000",
                },
            ],
        });
        var tributos = simples.Objetos[0].TribCalc!;
        Console.WriteLine($"{tributos.VCBSSN} {tributos.VIBSSN}");

        Assert.Equal("27.50", tributos.VCBSSN.ToString());
        Assert.Equal("12.50", tributos.VIBSSN.ToString());
    }

    [Fact]
    public void Consultas()
    {
        var calculadora = new Calculadora();
        var dia = new DateOnly(2026, 5, 5);
        foreach (var aliquota in calculadora.AliquotasVigentes(dia, "RS", 4314902))
        {
            Console.WriteLine($"{aliquota.Tributo} {aliquota.Valor} {aliquota.Origem}");
        }

        var municipios = calculadora.Municipios("RS");
        var classificacoes = calculadora.Classificacoes(dia);
        var itens = calculadora.BuscarNcm("cerveja", dia);
        var tratamentos = calculadora.TratamentosDoItem("22030000", dia);
        var versao = Calculadora.VersaoEmbutida;
        Console.WriteLine($"{municipios.Count} {classificacoes.Count} {itens.Count} {tratamentos.Count}");
        Console.WriteLine($"{versao.Motor} {versao.MotorSimples} {versao.Base} {versao.DataBase}");

        Assert.Equal(
            ["Cbs 0.90 Oficial", "IbsUf 0.10 Oficial", "IbsMun 0.00 Oficial"],
            calculadora.AliquotasVigentes(dia, "RS", 4314902).Select(a => $"{a.Tributo} {a.Valor} {a.Origem}"));
        Assert.Equal(497, municipios.Count);
        Assert.NotEmpty(itens);

        var cobranca = calculadora.Cobranca;
        var ate = new DateOnly(2027, 12, 15);
        Console.WriteLine(cobranca.Inicio <= ate);

        if (calculadora.Seletivo("2203.00.00", ate) is AliquotaDoSeletivo cerveja)
        {
            Console.WriteLine(cerveja.AdValorem);
        }

        var doTexto = Assert.IsType<AliquotaDoSeletivo>(calculadora.Seletivo("2203.00.00", ate));
        Assert.Equal("True 4.2", $"{cobranca.Inicio <= ate} {doTexto.AdValorem}");
    }

    [Fact]
    public void Numeros()
    {
        var exato = DecimalExato.Ler("954.50");
        Console.WriteLine($"{exato} {exato == 954.5m}");
        decimal valor = exato.ParaDecimal();

        Assert.Equal("954.50 True", $"{exato} {exato == 954.5m}");
        Assert.Equal(954.50m, valor);
    }

    [Fact]
    public void Modo_compativel()
    {
        var resposta = new Calculadora().Executar(
            "/api/calculadora/base-calculo/base-calculo-unificada",
            """
            {"anoFatoGerador":2026,"tipoDocumento":55,"natureza":"BEM",
            "vProd":1000.0,"vFrete":10.0,"vDesc":0.0,"vPIS":9.25,"vCOFINS":46.25}
            """);
        Console.WriteLine(resposta.Corpo);

        Assert.Equal(200, resposta.Status);
        Assert.Equal("""{"avisos":[],"baseIS":954.50,"baseRG":954.50,"baseSN":1010.00}""", resposta.Corpo);
    }
}
