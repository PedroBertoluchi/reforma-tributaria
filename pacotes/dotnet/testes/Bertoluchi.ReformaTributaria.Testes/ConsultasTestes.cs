using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Testes;

public class ConsultasTestes
{
    private static readonly DateOnly Em2026 = new(2026, 3, 1);
    private static readonly string[] Ufs =
    [
        "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA",
        "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
    ];

    private readonly Calculadora _calculadora = new();

    private static JsonElement Dado(string nome)
    {
        var arquivo = Path.Combine(Conformidade.Pasta, "..", "dados", nome);
        using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
        return documento.RootElement.Clone();
    }

    [Fact]
    public void Municipios_vem_com_nome_na_ordem_do_portugues()
    {
        var comparador = CultureInfo.GetCultureInfo("pt-BR").CompareInfo;
        Assert.Equal(22, _calculadora.Municipios("ac").Count);
        Assert.All(Ufs, uf =>
        {
            var lista = _calculadora.Municipios(uf);
            Assert.All(lista, m => Assert.NotEmpty(m.Nome));
            var porNome = Comparer<string>.Create(comparador.Compare);
            var esperado = lista.OrderBy(m => m.Nome, porNome).ThenBy(m => m.Codigo);
            Assert.Equal(esperado.Select(m => m.Nome), lista.Select(m => m.Nome));
        });
    }

    [Fact]
    public void Uf_desconhecida_vira_erro_404()
    {
        var erro = Assert.Throws<ErroDeCalculo>(() => _calculadora.Municipios("XX"));
        Assert.Equal(404, erro.Status);
    }

    [Fact]
    public void Classificacoes_e_situacoes_vigentes_com_descricao()
    {
        var classificacoes = _calculadora.Classificacoes(Em2026);
        var situacoes = _calculadora.Situacoes(Em2026);
        Assert.NotEmpty(classificacoes);
        var codigos = classificacoes.Select(c => c.Codigo);
        Assert.Equal(codigos.Order(StringComparer.Ordinal), codigos);
        Assert.All(classificacoes, c => Assert.True(c.Descricao.Length > 0 && c.Cst.Length == 3 && c.Inicio <= Em2026));
        Assert.All(situacoes, s => Assert.NotEmpty(s.Descricao));
        Assert.Contains(situacoes, s => s.Cst == "000" && s.ExigeGrupoIbsCbs);
        Assert.Empty(_calculadora.Classificacoes(new DateOnly(2000, 1, 1)));
    }

    [Fact]
    public void Aliquotas_de_2026_sao_oficiais()
    {
        var lista = _calculadora.AliquotasVigentes(Em2026, "AC");
        Assert.Equal([Tributo.Cbs, Tributo.IbsUf, Tributo.IbsMun], lista.Select(a => a.Tributo));
        Assert.All(lista, a => Assert.Equal(OrigemDaAliquota.Oficial, a.Origem));
        Assert.Equal(["0.90", "0.10", "0.00"], lista.Select(a => a.Valor.ToString()));
    }

    [Fact]
    public void Aliquotas_de_2027_tem_complemento_com_fonte_ou_ficam_indefinidas()
    {
        var virada = new DateOnly(2027, 1, 1);
        if (_calculadora.Cobranca.Inicio > virada)
        {
            Assert.All(
                _calculadora.AliquotasVigentes(virada),
                a => Assert.Equal(OrigemDaAliquota.Indefinida, a.Origem));
        }

        var lista = _calculadora.AliquotasVigentes(new DateOnly(2027, 12, 1));
        Assert.Equal(OrigemDaAliquota.Complemento, lista[0].Origem);
        Assert.Equal("10.40", lista[0].Valor.ToString());
        Assert.Equal("2026-12-10", lista[0].Fonte!.Data);
        Assert.All(lista.Skip(1), aliquota => Assert.True(
            aliquota.Origem == OrigemDaAliquota.Complemento
            && aliquota.Valor.ToString() == "0.05"
            && aliquota.Fonte!.Data == "2023-12-20"));
        Assert.All(_calculadora.AliquotasVigentes(new DateOnly(2029, 1, 1)), aliquota => Assert.True(
            aliquota.Origem == OrigemDaAliquota.Indefinida && aliquota.Valor is null && aliquota.Fonte is null));
    }

    [Fact]
    public void Local_informado_e_conferido()
    {
        var municipio = _calculadora.Municipios("AC")[0].Codigo;
        Assert.Equal(3, _calculadora.AliquotasVigentes(Em2026, municipio: municipio).Count);
        var alheio = () => _calculadora.AliquotasVigentes(Em2026, "SP", municipio);
        Assert.Equal(422, Assert.Throws<ErroDeCalculo>(alheio).Status);
        var inexistente = () => _calculadora.AliquotasVigentes(Em2026, municipio: 1);
        Assert.Equal(404, Assert.Throws<ErroDeCalculo>(inexistente).Status);
        Assert.False(_calculadora.LocalMudaValor(Em2026));
    }

    [Fact]
    public void Tratamentos_do_item_por_ncm()
    {
        var lista = _calculadora.TratamentosDoItem("1006.40.00", Em2026);
        Assert.NotEmpty(lista);
        Assert.All(lista, t => Assert.True(
            t.Nomenclatura == "ncm" && "10064000".StartsWith(t.Prefixo, StringComparison.Ordinal)));
        Assert.Equal(lista, _calculadora.TratamentosDoItem("1006\u00a040 00", Em2026));
        Assert.All(["abc", "1006\u200340 00"], codigo => Assert.Equal(
            400, Assert.Throws<ErroDeCalculo>(() => _calculadora.TratamentosDoItem(codigo, Em2026)).Status));
        var semItem = () => _calculadora.TratamentosDoItem("99999999", Em2026);
        Assert.Equal(404, Assert.Throws<ErroDeCalculo>(semItem).Status);
    }

    [Fact]
    public void Busca_por_codigo_e_por_palavras_sem_acento()
    {
        var porCodigo = _calculadora.BuscarNcm("0101.21", Em2026);
        Assert.NotEmpty(porCodigo);
        Assert.All(porCodigo, i => Assert.StartsWith("010121", i.Codigo, StringComparison.Ordinal));
        var porTexto = _calculadora.BuscarNcm("CAVALOS raca pura");
        Assert.Contains(porTexto, i => i.Codigo == "01012100" && i.Caminho.Count == 4);
        Assert.Empty(_calculadora.BuscarNcm("   "));
        Assert.NotEmpty(_calculadora.BuscarNbs("101"));
        Assert.Empty(_calculadora.BuscarNcm(new string('z', 5_000_000)));
    }

    [Fact]
    public void Cobranca_devolve_o_bloco_do_dado()
    {
        var cobranca = _calculadora.Cobranca;
        var dado = Dado("complementos.json").GetProperty("cobranca");
        var fonte = dado.GetProperty("fonte");

        var inicio = cobranca.Inicio.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        Assert.Equal(dado.GetProperty("inicio").GetString(), inicio);
        Assert.Equal(dado.GetProperty("situacao").Deserialize<SituacaoDaCobranca>(), cobranca.Situacao);
        Assert.Equal(dado.GetProperty("texto").GetString(), cobranca.Texto);
        Assert.Equal(dado.GetProperty("antes").GetString(), cobranca.Antes);
        Assert.Equal(fonte.GetProperty("data").GetString(), cobranca.Fonte.Data);
        Assert.Equal(fonte.GetProperty("url").GetString(), cobranca.Fonte.Url);
        Assert.NotNull(cobranca.Fonte.Trecho);
    }

    [Fact]
    public void Seletivo_traz_aliquota_variantes_e_fonte()
    {
        var dia = new DateOnly(2027, 12, 15);
        AliquotaDoSeletivo Ler(string codigo) =>
            Assert.IsType<AliquotaDoSeletivo>(_calculadora.Seletivo(codigo, dia));
        var cerveja = Ler("2203.00.00");
        Assert.Equal("4.2", cerveja.AdValorem.ToString());
        Assert.Null(cerveja.AdRem);
        Assert.NotEmpty(cerveja.Variantes);
        Assert.StartsWith("https://", cerveja.Fonte.Url, StringComparison.Ordinal);
        var cigarro = Ler("24022000");
        Assert.Equal(("3.50", "VN"), (cigarro.AdRem.ToString(), cigarro.Unidade));
        Assert.Equal("0.5", Ler("125080000").AdValorem.ToString());
        Assert.NotEqual(Ler("22084000").AdValorem.ToString(), Ler("22083020").AdValorem.ToString());
    }

    [Theory]
    [InlineData("87032100")]
    [InlineData("87042100")]
    public void Seletivo_sem_percentual_fixo_diz_o_motivo(string codigo)
    {
        var sem = Assert.IsType<SemPercentualFixo>(_calculadora.Seletivo(codigo, new DateOnly(2027, 12, 15)));
        Assert.Contains("Caminhão de carga não paga", sem.Texto, StringComparison.Ordinal);
        Assert.NotEmpty(sem.Fonte.Url);
    }

    [Theory]
    [InlineData("87042200", "2027-12-15")]
    [InlineData("88026000", "2027-12-15")]
    [InlineData("89031200", "2027-12-15")]
    [InlineData("22030000", "2027-02-01")]
    [InlineData("22030000", "2028-01-01")]
    [InlineData("87032100", "2027-02-01")]
    [InlineData("", "2027-12-15")]
    [InlineData("abc", "2027-12-15")]
    [InlineData("10063021", "2027-12-15")]
    [InlineData("2203                 ", "2027-12-15")]
    public void Seletivo_nulo_fora_da_lista_da_vigencia_ou_com_codigo_ruim(string codigo, string data)
    {
        var dia = DateOnly.ParseExact(data, "yyyy-MM-dd", CultureInfo.InvariantCulture);

        Assert.Null(_calculadora.Seletivo(codigo, dia));
    }

    [Fact]
    public void Versao_vem_dos_dados()
    {
        var dado = Dado("versao.json");
        string Campo(string nome) => dado.GetProperty(nome).GetString()!;

        var esperada = new VersaoDosDados(Campo("motor"), Campo("motorSimples"), Campo("base"), Campo("dataBase"));
        Assert.Equal(esperada, Calculadora.VersaoEmbutida);
    }
}
