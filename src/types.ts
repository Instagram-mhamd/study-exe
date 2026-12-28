export interface StudySession {
  id: string;
  subject: string;
  startedAt: string;
  endedAt: string;
  initialMinutes: number;
  extendedMinutes: number;
  durationMinutes: number;
  completedNormally: boolean;
  exitReason: 'مكتملة' | 'فك قفل طارئ';
}

export interface ProjectFile {
  path: string;
  name: string;
  group: string;
  language: string;
  description: string;
  content: string;
}

export interface MathChallenge {
  a: number;
  b: number;
  c: number;
  correctAnswer: number;
  expression: string;
}
