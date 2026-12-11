import type { ExamAccess } from '@/services/exams/types';

export type SkillType = 'NGHE' | 'NOI' | 'DOC' | 'VIET';

export type EducationViewMode = 'main' | 'examList' | 'examTest' | 'examResult' | 'examReview' | 'skillSetup' | 'skillFlashcard' | 'skillPractice' | 'skillPracticeResult' | 'speakingPracticeSetup' | 'speakingPractice' | 'speakingPracticeResult' | 'readingPracticeSetup' | 'readingPractice' | 'readingPracticeResult';

export type QuestionType = 'LISTENING' | 'READING' | 'WRITING';

// =========================================================
// Listening Practice
// =========================================================
export type ListeningQuestionType = 'IMAGE_SELECT' | 'VOCAB_SELECT' | 'TRUE_FALSE' | 'GROUP_SELECT' | 'LISTEN_REPEAT' | 'DICTATION';

export interface ListeningPracticeOption {
  id: string;
  label: string; // A, B, C, D, E, F
  imageUrl?: any;
  text?: string;        // Chinese text e.g. 后天
  pinyin?: string;      // Pinyin e.g. hòutiān
}

export interface ListeningPracticeQuestion {
  id: string;
  index: number;
  type: ListeningQuestionType;
  starred?: boolean;     // True/False type: has ★
  sentence?: string;     // True/False sentence displayed in card
  dialogue?: string;     // Group select: dialogue text
  groupImages?: ListeningPracticeOption[];  // Group select: shared image set A-F
  options: ListeningPracticeOption[];
  correctOptionId: string;
  audioUrl?: string;
  instruction?: string;
  imageUrl?: string;
  sharedAudio?: boolean;
  requiresManualReview?: boolean;
  inputHint?: string;
  referenceAnswer?: string;
}

// =========================================================
// Exam types
// =========================================================
export interface QuestionOption {
  id: string;
  label: string;
  text?: string;
  imageUrl?: any;
}

export interface ExamQuestion {
  id: string;
  type: QuestionType;
  index: number;
  audioUrl?: any;
  sharedAudio?: boolean;
  imageUrl?: any;
  text?: string;
  options: QuestionOption[];
  correctOptionId: string;
  requiresManualReview?: boolean;
  writing?: {
    instruction?: string;
    pinyin?: string;
    hint?: string;
    words: string[];
    keyword?: string;
    correctAnswers: string[];
  };
}

export interface HskExam {
  id: string;
  level: number;
  name: string;
  timeLimit: number;
  totalQuestions?: number;
  access?: ExamAccess;
  listeningCount: number;
  readingCount: number;
  writingCount?: number;
  questions?: ExamQuestion[];
  bestScore?: number;
  lastAttemptDate?: string;
  unsupportedSkills?: string[];
}

export interface ExamResult {
  localAttemptId?: string;
  pendingSync?: boolean;
  durationInSeconds?: number;
  examId: string;
  score: number | null;
  gradedCount?: number;
  manualCount?: number;
  correctCount: number;
  totalCount: number;
  listeningCorrect: number;
  readingCorrect: number;
  writingCorrect?: number;
  date: string;
  answers: Record<string, string>;
  questions?: ExamQuestion[];
}

// =========================================================
// Speaking Practice
// =========================================================
export interface SpeakingPracticeQuestion {
  id: string;
  character: string;
  pinyin: string;
  meaning: string;
  audioUrl?: string;
}

// =========================================================
// Reading Practice
// =========================================================
export type ReadingQuestionType = 'TRUE_FALSE' | 'GROUP_IMAGE' | 'GROUP_VOCAB' | 'MULTIPLE_CHOICE' | 'FILL_BLANK' | 'MATCH_IMAGE' | 'GUIDED_PRACTICE';

export interface ReadingPracticeOption {
  id: string;
  label: string; // A, B, C, D
  text?: string;
  pinyin?: string;
  imageUrl?: any;
}

export interface ReadingPracticeQuestion {
  id: string;
  index: number;
  type: ReadingQuestionType;
  sentence?: string;    // Câu hỏi hoặc đoạn văn
  instruction?: string;
  pinyin?: string;      // Pinyin (đối với True/False hoặc câu lẻ)
  character?: string;   // Chữ Hán to (đối với True/False)
  imageUrl?: any;       // Hình ảnh (đối với True/False)
  imageAspectRatio?: number;
  contextImageUrl?: string;
  requiresManualReview?: boolean;
  options: ReadingPracticeOption[];
  correctOptionId: string;
  groupImages?: ReadingPracticeOption[]; // Danh sách hình A-F cho GROUP_IMAGE
  groupVocabs?: ReadingPracticeOption[]; // Danh sách từ vựng A-F cho GROUP_VOCAB
  example?: {
    sentence: string; // "例如 Wǒ hěn xǐhuan zhè běn shū.\n我很喜欢这本书。"
    pinyin?: string;
    answer: string;   // "E"
  };
}

export interface SpeakingPracticeResult {
  score: number | null;
  recordedCount: number;
  gradedCount: number;
  totalCount: number;
  assessmentStatus: 'ungraded' | 'partial' | 'graded';
  durationInSeconds?: number;
}
