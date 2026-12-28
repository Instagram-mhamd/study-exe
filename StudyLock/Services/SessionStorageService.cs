using System.IO;
using System.Text.Encodings.Web;
using System.Text.Json;
using StudyLock.Models;

namespace StudyLock.Services;

public sealed class SessionStorageService
{
    private static readonly object FileLock = new();

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    /// <summary>
    /// Saves study_sessions.json right next to StudyLock.exe.
    /// AppContext.BaseDirectory is required for .NET 8 PublishSingleFile apps
    /// because Assembly.Location returns an empty string.
    /// </summary>
    public string FilePath => Path.Combine(AppContext.BaseDirectory, "study_sessions.json");

    public List<StudySession> LoadSessions()
    {
        lock (FileLock)
        {
            try
            {
                if (!File.Exists(FilePath))
                {
                    return new List<StudySession>();
                }

                string json = File.ReadAllText(FilePath);
                if (string.IsNullOrWhiteSpace(json))
                {
                    return new List<StudySession>();
                }

                var sessions = JsonSerializer.Deserialize<List<StudySession>>(json, JsonOptions);
                return sessions?
                    .OrderByDescending(s => s.StartedAt)
                    .ToList() ?? new List<StudySession>();
            }
            catch
            {
                return new List<StudySession>();
            }
        }
    }

    public void AddSession(StudySession session)
    {
        lock (FileLock)
        {
            var sessions = LoadSessions();
            sessions.Insert(0, session);
            SaveSessionsInternal(sessions);
        }
    }

    public void SaveSessions(IEnumerable<StudySession> sessions)
    {
        lock (FileLock)
        {
            SaveSessionsInternal(sessions.OrderByDescending(s => s.StartedAt).ToList());
        }
    }

    private void SaveSessionsInternal(List<StudySession> sessions)
    {
        string directory = Path.GetDirectoryName(FilePath) ?? AppContext.BaseDirectory;
        Directory.CreateDirectory(directory);

        string tempPath = FilePath + ".tmp";
        string json = JsonSerializer.Serialize(sessions, JsonOptions);

        File.WriteAllText(tempPath, json);
        File.Move(tempPath, FilePath, overwrite: true);
    }
}
