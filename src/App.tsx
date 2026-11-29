/**
 * Emotion Express - Interactive English Storybook
 * Integrated Listening, Reading, Speaking & Writing Edition
 */

import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { CoverScreen } from './components/CoverScreen';
import { StoryPage } from './components/StoryPage';
import { WordModal } from './components/WordModal';
import { EmotionQuizModal } from './components/EmotionQuizModal';
import { SpeakingMissionModal } from './components/SpeakingMissionModal';
import { ReflectionScreen } from './components/ReflectionScreen';
import { EmotionExpressPass } from './components/EmotionExpressPass';
import {
  STORY_PAGES,
  EMOTION_QUESTIONS,
  SPEAKING_MISSIONS,
} from './data/storyData';
import {
  CoreEmotionId,
  ReadingMode,
  UserPassData,
  QuizAttempt,
  SpeakingAttempt,
} from './types/story';
import { soundEngine } from './utils/soundEffects';
import { pronunciationPlayer } from './utils/pronunciation';

export default function App() {
  // Page Navigation State
  // 0: Cover, 1..8: Story Pages, 9: Reflection, 10: Express Pass
  const [currentPage, setCurrentPage] = useState<number>(0);
  const totalPages = STORY_PAGES.length;

  // Reading Mode: 'mission' (Quiz & Speaking & Stamps) | 'free' (Read Only)
  const [readingMode, setReadingMode] = useState<ReadingMode>('mission');
  const [freeReadingFinished, setFreeReadingFinished] = useState<boolean>(false);

  // Reading status & Audio controls
  const [listenedPages, setListenedPages] = useState<Record<number, boolean>>({});
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Stamps collected (unlocked via Quiz + >=1 genuine spoken attempt)
  const [stamps, setStamps] = useState<CoreEmotionId[]>([]);

  // Quiz & Speaking Attempts tracking
  const [quizAttempts, setQuizAttempts] = useState<Record<number, QuizAttempt>>({});
  const [speakingAttempts, setSpeakingAttempts] = useState<Record<number, SpeakingAttempt>>({});

  // Active Interactive Modals
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [activeQuizId, setActiveQuizId] = useState<number | null>(null);
  const [activeSpeakingId, setActiveSpeakingId] = useState<number | null>(null);

  // Returning to quiz mission from story review
  const [quizReturnId, setQuizReturnId] = useState<number | null>(null);

  // Completed Pass Data
  const [passData, setPassData] = useState<UserPassData | null>(null);

  // Support opening directly into a Speaking Mission when launched in a new window (?speaking=1..4)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const speakingParam = Number(params.get('speaking'));
    const mission = SPEAKING_MISSIONS[speakingParam];
    if (mission) {
      setReadingMode('mission');
      setCurrentPage(mission.pageAfter);
      setListenedPages({ [mission.pageAfter]: true });
      setActiveSpeakingId(mission.id);
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  const toggleSound = () => {
    const nextVal = !soundEnabled;
    setSoundEnabled(nextVal);
    soundEngine.enabled = nextVal;
  };

  // Start with Stamps, Quiz & Speaking Missions (Recommended)
  const handleStartStory = () => {
    pronunciationPlayer.stop();
    setReadingMode('mission');
    setStamps([]);
    setQuizAttempts({});
    setSpeakingAttempts({});
    setListenedPages({});
    setPassData(null);
    setActiveQuizId(null);
    setActiveSpeakingId(null);
    setQuizReturnId(null);
    setFreeReadingFinished(false);
    setCurrentPage(1);
  };

  // Start in Free Reading Mode (Continuous 1~8 pages, no quizzes)
  const handleStartFreeReading = () => {
    pronunciationPlayer.stop();
    setReadingMode('free');
    setStamps([]);
    setQuizAttempts({});
    setSpeakingAttempts({});
    setListenedPages({});
    setPassData(null);
    setActiveQuizId(null);
    setActiveSpeakingId(null);
    setQuizReturnId(null);
    setFreeReadingFinished(false);
    setCurrentPage(1);
  };

  // Reset all state when clicking "Go Home"
  const handleGoHome = () => {
    pronunciationPlayer.stop();
    setStamps([]);
    setQuizAttempts({});
    setSpeakingAttempts({});
    setListenedPages({});
    setPassData(null);
    setActiveQuizId(null);
    setActiveSpeakingId(null);
    setQuizReturnId(null);
    setSelectedWord(null);
    setFreeReadingFinished(false);
    setCurrentPage(0);
  };

  // Reset all state when clicking "Read Again"
  const handleReadAgain = () => {
    pronunciationPlayer.stop();
    setStamps([]);
    setQuizAttempts({});
    setSpeakingAttempts({});
    setListenedPages({});
    setPassData(null);
    setActiveQuizId(null);
    setActiveSpeakingId(null);
    setQuizReturnId(null);
    setSelectedWord(null);
    setFreeReadingFinished(false);
    setCurrentPage(1);
  };

  const handleMarkListened = (pageNumber: number) => {
    setListenedPages((prev) => ({
      ...prev,
      [pageNumber]: true,
    }));
  };

  const handleNextPage = () => {
    pronunciationPlayer.stop();
    const currentPageData = STORY_PAGES[currentPage - 1];

    // In Mission Mode: Check if this page has a quiz/speaking mission that hasn't earned a stamp yet
    if (
      readingMode === 'mission' &&
      currentPageData &&
      currentPageData.hasQuestionAfter &&
      currentPageData.questionId
    ) {
      const q = EMOTION_QUESTIONS[currentPageData.questionId];
      const alreadyAttemptedSpeaking = speakingAttempts[currentPageData.questionId]?.attempted;
      if (q && !stamps.includes(q.coreEmotionId) && !alreadyAttemptedSpeaking) {
        // If quiz already solved earlier in this session, go straight to Speaking Mission, else Quiz
        if (quizAttempts[currentPageData.questionId]) {
          setActiveSpeakingId(currentPageData.questionId);
        } else {
          setActiveQuizId(currentPageData.questionId);
        }
        return;
      }
    }

    // Proceed to next page or completion (never blocked by stamp count)
    if (currentPage < totalPages) {
      setCurrentPage((prev) => prev + 1);
    } else {
      if (readingMode === 'mission') {
        setCurrentPage(9); // Reflection & Pass creation
      } else {
        setFreeReadingFinished(true);
      }
    }
  };

  const handlePrevPage = () => {
    pronunciationPlayer.stop();
    if (currentPage > 1) {
      setCurrentPage((prev) => prev - 1);
    }
  };

  const handlePageSelect = (pageNumber: number) => {
    pronunciationPlayer.stop();
    setCurrentPage(pageNumber);
  };

  const handleReviewStory = (pageNumber: number) => {
    pronunciationPlayer.stop();
    setQuizReturnId(activeQuizId);
    setActiveQuizId(null);
    setCurrentPage(pageNumber);
  };

  const handleReturnToQuiz = () => {
    pronunciationPlayer.stop();
    if (quizReturnId !== null) {
      setActiveQuizId(quizReturnId);
      setQuizReturnId(null);
    }
  };

  const handleQuizAnswerCorrect = (
    emotionId: CoreEmotionId,
    attemptData: {
      questionId: number;
      firstTryCorrect: boolean;
      attemptsCount: number;
      wrongAnswersChosen: string[];
      correctAnswer: string;
    }
  ) => {
    const q = EMOTION_QUESTIONS[attemptData.questionId];
    if (q) {
      setQuizAttempts((prev) => ({
        ...prev,
        [attemptData.questionId]: {
          questionId: attemptData.questionId,
          stageTitle: q.stageTitle,
          coreEmotionId: emotionId,
          questionText: q.questionText,
          questionKorean: q.questionKorean,
          firstTryCorrect: attemptData.firstTryCorrect,
          attemptsCount: attemptData.attemptsCount,
          wrongAnswersChosen: attemptData.wrongAnswersChosen,
          correctAnswer: attemptData.correctAnswer,
        },
      }));
    }
  };

  const handleQuizContinueToSpeaking = () => {
    const missionId = activeQuizId;
    setActiveQuizId(null);
    setQuizReturnId(null);
    if (missionId !== null && SPEAKING_MISSIONS[missionId]) {
      setActiveSpeakingId(missionId);
    } else if (currentPage < totalPages) {
      setCurrentPage((prev) => prev + 1);
    } else {
      setCurrentPage(9);
    }
  };

  const handleStampUnlocked = (emotionId: CoreEmotionId) => {
    setStamps((prev) => (prev.includes(emotionId) ? prev : [...prev, emotionId]));
  };

  const handleRecordSpeakingAttempt = (attempt: SpeakingAttempt) => {
    setSpeakingAttempts((prev) => ({
      ...prev,
      [attempt.missionId]: attempt,
    }));
  };

  const handleSpeakingContinue = () => {
    setActiveSpeakingId(null);
    if (currentPage < totalPages) {
      setCurrentPage((prev) => prev + 1);
    } else {
      setCurrentPage(9);
    }
  };

  const handleCompletePass = (
    sceneId: string,
    reflectionSentence: string,
    studentName: string
  ) => {
    const today = new Date().toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const randomTicketSuffix = Math.floor(1000 + Math.random() * 9000);

    setPassData({
      studentName: studentName || '레오의 친구',
      date: today,
      ticketNumber: `EXP-2026-6TH-${randomTicketSuffix}`,
      stampsCollected: stamps,
      selectedSceneId: sceneId,
      reflectionSentence,
      quizAttempts: Object.values(quizAttempts),
      speakingAttempts: Object.values(speakingAttempts),
    });

    setCurrentPage(10);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/60 via-amber-100/30 to-orange-50/50 flex flex-col font-sans selection:bg-amber-200">
      {/* Top Application Header */}
      <Header
        currentPage={currentPage}
        totalPages={totalPages}
        stamps={stamps}
        onGoHome={handleGoHome}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        readingMode={readingMode}
        onEmotionClick={(emotion) => setSelectedWord(emotion)}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col justify-start">
        {/* Screen 1: Cover Screen */}
        {currentPage === 0 && (
          <CoverScreen
            stamps={stamps}
            onStartStory={handleStartStory}
            onStartFreeReading={handleStartFreeReading}
            onEmotionClick={(emotion) => setSelectedWord(emotion)}
          />
        )}

        {/* Screen 2: 8 Story Pages */}
        {currentPage >= 1 && currentPage <= totalPages && (
          <StoryPage
            page={STORY_PAGES[currentPage - 1]}
            totalPages={totalPages}
            hasListened={Boolean(listenedPages[currentPage])}
            quizReturnId={quizReturnId}
            readingMode={readingMode}
            onReturnToQuiz={handleReturnToQuiz}
            onPageSelect={handlePageSelect}
            onMarkListened={() => handleMarkListened(currentPage)}
            onNext={handleNextPage}
            onPrev={handlePrevPage}
            onWordClick={(word) => setSelectedWord(word)}
          />
        )}

        {/* Screen 5: Post-Reading Reflection */}
        {currentPage === 9 && (
          <ReflectionScreen
            stamps={stamps}
            onCompletePass={handleCompletePass}
          />
        )}

        {/* Screen 6: Emotion Express Pass Completed */}
        {currentPage === 10 && passData && (
          <EmotionExpressPass
            passData={passData}
            onReadAgain={handleReadAgain}
            onGoHome={handleGoHome}
          />
        )}
      </main>

      {/* Free Reading Mode Completed Modal (Page 8 Finish) */}
      {freeReadingFinished && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white max-w-sm w-full rounded-3xl p-6 shadow-2xl border-2 border-amber-300 text-center space-y-4 animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-800 text-3xl mx-auto flex items-center justify-center shadow-xs">
              🎉
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xl font-black text-slate-900">
                You finished the story!
              </h3>
              <p
                className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium"
                style={{ wordBreak: 'keep-all', overflowWrap: 'break-word' }}
              >
                &ldquo;The Unread Message&rdquo; 8페이지를 모두 읽었어요! 이번에는 Emotion Quiz와 Speaking Mission으로 4개의 감정 스탬프를 모아볼까요?
              </p>
            </div>
            <div className="space-y-2 pt-2">
              <button
                onClick={() => {
                  soundEngine.playPop();
                  setFreeReadingFinished(false);
                  handleStartStory();
                }}
                className="w-full py-3.5 px-4 rounded-2xl font-black text-sm bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white shadow-sm active:scale-98 transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>🚂 이번에는 스탬프 모아보기</span>
              </button>
              <button
                onClick={() => {
                  soundEngine.playPop();
                  setFreeReadingFinished(false);
                  handleStartFreeReading();
                }}
                className="w-full py-2.5 px-4 rounded-2xl font-bold text-xs bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 active:scale-98 transition-all cursor-pointer"
              >
                Read again
              </button>
              <button
                onClick={() => {
                  soundEngine.playPop();
                  setFreeReadingFinished(false);
                  handleGoHome();
                }}
                className="w-full py-2.5 px-4 rounded-2xl font-bold text-xs text-slate-500 hover:text-slate-800 transition-all cursor-pointer"
              >
                Home
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Word Translation & Pronunciation Modal */}
      {selectedWord && (
        <WordModal
          word={selectedWord}
          onClose={() => setSelectedWord(null)}
          stampsCollected={stamps}
        />
      )}

      {/* Screen 3: Emotion Quiz Modal (Appears in Mission Mode after Pages 2, 4, 6, 8) */}
      {activeQuizId !== null && EMOTION_QUESTIONS[activeQuizId] && (
        <EmotionQuizModal
          question={EMOTION_QUESTIONS[activeQuizId]}
          onAnswerCorrect={handleQuizAnswerCorrect}
          onContinue={handleQuizContinueToSpeaking}
          onReviewStory={handleReviewStory}
        />
      )}

      {/* Screen 4: Speaking Mission Modal (Appears right after Emotion Quiz) */}
      {activeSpeakingId !== null && SPEAKING_MISSIONS[activeSpeakingId] && (
        <SpeakingMissionModal
          mission={SPEAKING_MISSIONS[activeSpeakingId]}
          alreadyHasStamp={stamps.includes(SPEAKING_MISSIONS[activeSpeakingId].coreEmotionId)}
          onStampUnlocked={handleStampUnlocked}
          onRecordAttempt={handleRecordSpeakingAttempt}
          onContinue={handleSpeakingContinue}
        />
      )}
    </div>
  );
}
