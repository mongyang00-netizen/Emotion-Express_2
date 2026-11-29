export type CoreEmotionId = 'worried' | 'upset' | 'surprised' | 'excited';
export type ReadingMode = 'mission' | 'free';

export interface CoreEmotionInfo {
  id: CoreEmotionId;
  word: string;
  koreanMeaning: string;
  pronunciationGuide: string;
  explanation: string;
  exampleSentence: string;
  exampleKorean: string;
  color: string;
  badgeBg: string;
  stampIcon: string;
  stampColor: string;
  image?: string;
  imageAlt?: string;
  imageCaption?: string;
}

export interface WordBankItem {
  id: CoreEmotionId;
  word: string;
  koreanMeaning: string;
  exampleSentence: string;
  exampleKorean: string;
  audioUrl: string;
}

export interface StoryPageData {
  pageNumber: number;
  text: string;
  sentences: string[];
  koreanTranslation: string;
  image: string;
  imageAlt: string;
  coreEmotionId?: CoreEmotionId;
  hasQuestionAfter: boolean;
  questionId?: number;
}

export interface QuestionData {
  id: number;
  pageAfter: number; // Page after which this question appears (2, 4, 6, 8)
  stageTitle: string;
  coreEmotionId: CoreEmotionId;
  questionText: string;
  questionKorean: string;
  options: {
    text: string;
    korean: string;
    isCorrect: boolean;
    emotionId?: CoreEmotionId;
  }[];
  hint: string;
  explanation: string;
}

export interface SpeakingMissionData {
  id: number;
  pageAfter: number;
  stageTitle: string;
  coreEmotionId: CoreEmotionId;
  scaffoldLevel: 'full' | 'frame' | 'open';
  targetSentence: string;
  sentenceFrame?: string;
  contextPromptKo: string;
  koreanMeaning: string;
  firstLetterHint: string;
  chunks: [string, string];
  audioUrl: string;
}

export interface SpeakingAttempt {
  missionId: number;
  stageTitle: string;
  coreEmotionId: CoreEmotionId;
  targetSentence: string;
  attempted: boolean; // True only when genuine spoken speech was recognized
  succeeded: boolean;
  attemptsCount: number;
  lastTranscript: string;
}

export interface ReflectionScene {
  id: string;
  title: string;
  koreanTitle: string;
  description: string;
  hintPhrase: string;
  image: string;
  pageNumber: number;
}

export interface WritingFeedback {
  praiseEn: string;
  praiseKo: string;
  hintEn: string;
  hintKo: string;
  usedFallback: boolean;
}

export interface QuizAttempt {
  questionId: number;
  stageTitle: string;
  coreEmotionId: CoreEmotionId;
  questionText: string;
  questionKorean: string;
  firstTryCorrect: boolean;
  attemptsCount: number;
  wrongAnswersChosen: string[];
  correctAnswer: string;
}

export interface UserPassData {
  studentName: string;
  date: string;
  ticketNumber: string;
  stampsCollected: CoreEmotionId[];
  selectedSceneId: string;
  reflectionSentence: string;
  quizAttempts?: QuizAttempt[];
  speakingAttempts?: SpeakingAttempt[];
}
