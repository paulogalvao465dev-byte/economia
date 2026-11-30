using System.Security.Cryptography;

namespace Economia.Domain.Services;

/// <summary>PBKDF2-SHA256 com salt por senha. Formato: v1.iterações.salt.hash (base64).</summary>
public static class PasswordService
{
    public const int MinLength = 10;
    private const int Iterations = 600_000, SaltBytes = 16, HashBytes = 32;

    public static string? Validate(string senha) =>
        senha.Length < MinLength ? $"A senha precisa ter pelo menos {MinLength} caracteres." : null;

    public static string Hash(string senha, int iterations = Iterations)
    {
        var salt = RandomNumberGenerator.GetBytes(SaltBytes);
        var hash = Rfc2898DeriveBytes.Pbkdf2(senha, salt, iterations, HashAlgorithmName.SHA256, HashBytes);
        return $"v1.{iterations}.{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
    }

    public static bool Verify(string senha, string armazenado)
    {
        var p = armazenado.Split('.');
        if (p.Length != 4 || p[0] != "v1" || !int.TryParse(p[1], out var it) || it < 1) return false;
        try
        {
            var salt = Convert.FromBase64String(p[2]);
            var esperado = Convert.FromBase64String(p[3]);
            var hash = Rfc2898DeriveBytes.Pbkdf2(senha, salt, it, HashAlgorithmName.SHA256, esperado.Length);
            return CryptographicOperations.FixedTimeEquals(hash, esperado);
        }
        catch (FormatException) { return false; }
    }

    /// <summary>Comparação em tempo constante (código de instalação, chaves).</summary>
    public static bool SecureEquals(string? a, string? b) =>
        a is not null && b is not null && CryptographicOperations.FixedTimeEquals(
            System.Text.Encoding.UTF8.GetBytes(a), System.Text.Encoding.UTF8.GetBytes(b));
}
