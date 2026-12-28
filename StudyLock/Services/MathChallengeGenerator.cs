namespace StudyLock.Services;

public sealed record MathChallenge(int A, int B, int C, int CorrectAnswer)
{
    public string Expression => $"({A} × {B}) + {C}";
}

public static class MathChallengeGenerator
{
    public static MathChallenge Generate()
    {
        int a = Random.Shared.Next(12, 90);   // عدد من خانتين
        int b = Random.Shared.Next(11, 50);   // عدد من خانتين
        int c = Random.Shared.Next(105, 900); // عدد من 3 خانات
        int answer = (a * b) + c;

        return new MathChallenge(a, b, c, answer);
    }
}
