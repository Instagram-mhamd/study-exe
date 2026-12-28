using System.Text.Json.Serialization;

namespace StudyLock.Models;

public sealed class StudySession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Subject { get; set; } = string.Empty;
    public DateTime StartedAt { get; set; } = DateTime.Now;
    public DateTime? EndedAt { get; set; }
    public int InitialMinutes { get; set; }
    public int ExtendedMinutes { get; set; }
    public int DurationMinutes { get; set; }
    public bool CompletedNormally { get; set; } = true;
    public string ExitReason { get; set; } = "مكتملة";

    [JsonIgnore]
    public string FormattedDateTime => StartedAt.ToString("yyyy/MM/dd  HH:mm");

    [JsonIgnore]
    public string FormattedDuration => ExtendedMinutes > 0
        ? $"{DurationMinutes} دقيقة (+{ExtendedMinutes} تمديد)"
        : $"{DurationMinutes} دقيقة";
}
