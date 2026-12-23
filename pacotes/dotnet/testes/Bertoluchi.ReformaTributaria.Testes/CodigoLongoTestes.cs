namespace Bertoluchi.ReformaTributaria.Testes;

public class CodigoLongoTestes
{
    private static readonly DateOnly Em2027 = new(2027, 12, 15);

    public static TheoryData<string> Longos =>
    [
        "22030000" + new string(' ', 12) + "LIXO",
        "22030000" + new string('.', 12) + "99999",
    ];

    [Theory]
    [MemberData(nameof(Longos))]
    public void Tratamentos_recusam_codigo_com_mais_de_20_caracteres(string codigo)
    {
        var erro = Assert.Throws<ErroDeCalculo>(() => new Calculadora().TratamentosDoItem(codigo, Em2027));

        Assert.Equal("REG-024", erro.Codigo);
    }

    [Theory]
    [MemberData(nameof(Longos))]
    public void Seletivo_recusa_codigo_com_mais_de_20_caracteres(string codigo) =>
        Assert.Null(new Calculadora().Seletivo(codigo, Em2027));
}
