export interface StudySession {
  id: string;
  subject: string;
  startedAt: string;
  endedAt: string;
  initialMinutes: number;
  extendedMinutes: number;
  durationMinutes: number;
  completedNormally: boolean;
  exitReason: string;
}

export interface ProjectFile {
  path: string;
  name: string;
  group: string;
  language: string;
  description: string;
  content: string;
}
