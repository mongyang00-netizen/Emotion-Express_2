import React, { useRef, useState } from 'react';
import {
  Sparkles,
  Check,
  ArrowRight,
  Award,
  BookOpen,
  MessageSquareHeart,
  Pencil,
  Loader2,
  Lightbulb,
} from 'lucide-react';
import { CoreEmotionId, ReflectionScene, WritingFeedback } from '../types/story';
import { CORE_EMOTIONS, CORE_EMOTION_ORDER, REFLECTION_SCENES } from '../data/storyData';
import { soundEngine } from '../utils/soundEffects';
import { WordBankModal } from './WordBankModal';

interface ReflectionScreenProps {
  stamps: CoreEmotionId[];
  onCompletePass: (
    sceneId: string,
    reflectionSentence: string,
    studentName: string
  ) => void;
}

function clientQuickCheckWriting(rawSentence: string): WritingFeedback {
  const trimmed = rawSentence.trim();
  if (!trimmed) {
    return {
      praiseEn: 'Try writing one sentence about your favorite scene.',
      praiseKo: '기억에 남는 장면에 대해 영어로 한 문장을 써 보세요.',
      hintEn: '',
      hintKo: '',
      usedFallback: true,
    };
  }

  const lower = trimmed.toLowerCase();
  const hasBlank = trimmed.includes('___');
  const frameMissingFeeling =
    /^(i\s+(felt|was))\s+(when|___)/i.test(trimmed) ||
    (hasBlank && /^i\s+(felt|was)\s+___/i.test(trimmed));

  if (frameMissingFeeling) {
    return {
      praiseEn: 'Good start! What did you feel? Try using a word from the Word Bank.',
      praiseKo: '좋은 시작이에요! 어떤 감정을 느꼈는지 Word Bank에서 단어를 찾아 넣어 보세요.',
      hintEn: '',
      hintKo: '',
      usedFallback: true,
    };
  }

  const frameMissingScene =
    /\bwhen\s*(\.|___)?$/i.test(trimmed) ||
    (hasBlank && /\bwhen\s+___/i.test(trimmed)) ||
    (/^(i\s+(felt|was)\s+[a-z]+[\.\!]?)$/i.test(trimmed) && !lower.includes('when') && !lower.includes('because'));

  if (frameMissingScene) {
    return {
      praiseEn: 'Good start! What happened in that scene?',
      praiseKo: '좋은 시작이에요! 그 장면에서 어떤 일이 있었는지도 함께 써 볼까요?',
      hintEn: '',
      hintKo: '',
      usedFallback: true,
    };
  }

  return {
    praiseEn: 'Nice effort! Read your sentence again. Does it tell how you felt and what happened?',
    praiseKo: '멋지게 잘 썼어요! 내가 느낀 감정과 기억에 남는 장면이 잘 드러나는지 한 번 더 읽어 보세요.',
    hintEn: '',
    hintKo: '',
    usedFallback: true,
  };
}

export const ReflectionScreen: React.FC<ReflectionScreenProps> = ({
  stamps,
  onCompletePass,
}) => {
  const [selectedSceneId, setSelectedSceneId] = useState<string>('scene-walk');
  const [reflectionSentence, setReflectionSentence] = useState<string>('');
  const [studentName, setStudentName] = useState<string>('레오의 친구');

  const [showWordBank, setShowWordBank] = useState<boolean>(false);
  const [isLoadingFeedback, setIsLoadingFeedback] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<WritingFeedback | null>(null);
  const [isEditingAfterFeedback, setIsEditingAfterFeedback] = useState<boolean>(false);
  const [failedSceneImgs, setFailedSceneImgs] = useState<Record<string, boolean>>({});

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedScene =
    REFLECTION_SCENES.find((s) => s.id === selectedSceneId) || REFLECTION_SCENES[0];

  const handleSelectScene = (sceneId: string) => {
    soundEngine.playPop();
    setSelectedSceneId(sceneId);
  };

  const handleGetFeedback = async () => {
    if (isLoadingFeedback) return;
    soundEngine.playPop();

    const trimmed = reflectionSentence.trim();
    if (!trimmed || trimmed.includes('___')) {
      setFeedback(clientQuickCheckWriting(trimmed));
      setIsEditingAfterFeedback(false);
      return;
    }

    setIsLoadingFeedback(true);
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);
      const res = await fetch('/api/writing/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneId: selectedSceneId,
          sentence: trimmed,
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as WritingFeedback;
      setFeedback(data);
    } catch {
      setFeedback(clientQuickCheckWriting(trimmed));
    } finally {
      setIsLoadingFeedback(false);
      setIsEditingAfterFeedback(false);
    }
  };

  const handleStartEdit = () => {
    soundEngine.playPop();
    setIsEditingAfterFeedback(true);
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  };

  const isReady = Boolean(
    selectedSceneId && reflectionSentence.trim().length > 0 && studentName.trim().length > 0
  );

  return (
    <div className="max-w-xl mx-auto w-full px-4 py-6 space-y-6">
      {/* Celebration Header */}
      <div className="text-center space-y-2 bg-gradient-to-b from-amber-100/90 to-orange-50/60 p-6 rounded-3xl border border-amber-200/90 shadow-xs">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500 text-white text-xs font-bold uppercase tracking-wider shadow-xs mb-1">
          <Sparkles size={13} />
          <span>Story Complete!</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          You finished the story!
        </h2>
        <p className="text-sm sm:text-base text-slate-700 font-medium">
          &lsquo;The Unread Message&rsquo; 이야기를 끝까지 읽었어요! (모은 감정 스탬프: {stamps.length} / 4개)
        </p>

        {/* Actual Collected vs Uncollected Stamps Row */}
        <div className="pt-3 grid grid-cols-4 gap-2 sm:gap-3">
          {CORE_EMOTION_ORDER.map((key) => {
            const info = CORE_EMOTIONS[key];
            const isCollected = stamps.includes(key);
            return (
              <div
                key={key}
                className={`flex flex-col items-center gap-1.5 p-2.5 sm:p-3 rounded-2xl border transition-all ${
                  isCollected
                    ? 'bg-white/95 border-amber-300 shadow-xs'
                    : 'bg-slate-100/70 border-dashed border-slate-300 opacity-65'
                }`}
              >
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-2xl sm:text-3xl ${
                    isCollected
                      ? 'bg-gradient-to-tr from-amber-400 to-orange-500 text-white shadow-sm'
                      : 'bg-slate-200 text-slate-400 grayscale'
                  }`}
                >
                  {isCollected ? info.stampIcon : '○'}
                </div>
                <span
                  className={`text-xs sm:text-sm font-bold capitalize ${
                    isCollected ? 'text-slate-800' : 'text-slate-400'
                  }`}
                >
                  {info.word}
                </span>
                <span
                  className={`text-[11px] sm:text-xs font-medium ${
                    isCollected ? 'text-amber-700' : 'text-slate-400'
                  }`}
                >
                  {isCollected ? info.koreanMeaning.split(',')[0] : '미획득'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step 1: Select Memorable Scene */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-amber-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-amber-500 text-white font-bold text-xs flex items-center justify-center">
              1
            </span>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              가장 기억에 남는 장면은 무엇인가요?
            </h3>
          </div>
          <span className="text-xs text-amber-700 font-semibold">1개 선택</span>
        </div>
        <p className="text-xs text-slate-500">
          이야기 중에서 마음에 가장 와닿았던 순간을 선택해 보세요.
        </p>

        <div className="grid grid-cols-2 gap-3 pt-2">
          {REFLECTION_SCENES.map((scene: ReflectionScene) => {
            const isSelected = selectedSceneId === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => handleSelectScene(scene.id)}
                className={`text-left rounded-2xl overflow-hidden border-2 transition-all p-2 flex flex-col group active:scale-98 cursor-pointer ${
                  isSelected
                    ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-300 shadow-sm'
                    : 'border-slate-200 bg-slate-50/60 hover:border-amber-200 hover:bg-amber-50/30'
                }`}
              >
                <div className="aspect-4/3 w-full rounded-xl overflow-hidden bg-amber-100 relative flex items-center justify-center">
                  {!failedSceneImgs[scene.id] ? (
                    <img
                      src={scene.image}
                      alt={scene.title}
                      referrerPolicy="no-referrer"
                      decoding="async"
                      onError={() =>
                        setFailedSceneImgs((prev) => ({ ...prev, [scene.id]: true }))
                      }
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <BookOpen className="w-8 h-8 text-amber-600" />
                  )}
                  {isSelected && (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-amber-600 text-white flex items-center justify-center shadow-xs">
                      <Check size={14} />
                    </div>
                  )}
                </div>
                <div className="mt-2 px-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-1">
                    {scene.koreanTitle}
                  </p>
                  <p className="text-[10px] text-slate-500 line-clamp-1">
                    {scene.title}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Write One English Sentence */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-amber-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-amber-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
              2
            </span>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              내 감상을 영어로 한 문장 써 보세요
            </h3>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playPop();
              setShowWordBank(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            <BookOpen size={14} />
            <span>Word Bank</span>
          </button>
        </div>

        {/* Selected Scene Confirmation & Scene English Hint */}
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80">
          {!failedSceneImgs[selectedScene.id] ? (
            <img
              src={selectedScene.image}
              alt={selectedScene.title}
              referrerPolicy="no-referrer"
              decoding="async"
              onError={() =>
                setFailedSceneImgs((prev) => ({ ...prev, [selectedScene.id]: true }))
              }
              className="w-18 h-14 rounded-xl object-cover border border-amber-200 shrink-0"
            />
          ) : (
            <div className="w-18 h-14 rounded-xl bg-amber-100 border border-amber-200 shrink-0 flex items-center justify-center">
              <BookOpen size={18} className="text-amber-700" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <span className="text-[11px] font-bold text-amber-700 tracking-wider block">
              선택한 장면 · Page {selectedScene.pageNumber}
            </span>
            <p className="text-sm font-bold text-slate-900 truncate">
              {selectedScene.koreanTitle}
            </p>
            <p className="text-xs sm:text-sm text-amber-900 font-semibold mt-0.5 flex items-center gap-1">
              <Lightbulb size={14} className="text-amber-600 shrink-0" />
              <span>장면 힌트: &ldquo;{selectedScene.hintPhrase}&rdquo;</span>
            </p>
          </div>
        </div>

        {/* Reference Sentence Frames */}
        <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-2">
          <span className="text-xs font-bold text-slate-600 block">
            참고 문장 틀 — 빈칸을 채우거나 자유롭게 한 문장을 써 보세요!
          </span>
          <div className="flex flex-wrap gap-2">
            <span className="px-3.5 py-1.5 rounded-xl bg-white border border-amber-200 text-xs sm:text-sm font-bold text-slate-800">
              I felt ___ when ___.
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-white border border-amber-200 text-xs sm:text-sm font-bold text-slate-800">
              I was ___ when ___.
            </span>
          </div>
        </div>

        {/* One-Sentence Input */}
        <div className="space-y-2.5">
          <textarea
            ref={textareaRef}
            rows={2}
            value={reflectionSentence}
            onChange={(e) => setReflectionSentence(e.target.value)}
            maxLength={300}
            placeholder="여기에 영어 한 문장을 써 보세요."
            className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 text-base sm:text-lg font-semibold text-slate-800 resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 font-medium">
              필요하면 Word Bank에서 감정 단어를 찾아보세요.
            </span>

            {(!feedback || isEditingAfterFeedback) && (
              <button
                type="button"
                onClick={handleGetFeedback}
                disabled={isLoadingFeedback}
                className="flex items-center gap-1.5 px-4.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-60"
              >
                {isLoadingFeedback ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>피드백 확인 중...</span>
                  </>
                ) : (
                  <>
                    <MessageSquareHeart size={16} />
                    <span>Get Feedback</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* AI / Fallback Writing Feedback Box */}
        {feedback && (
          <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-50/80 to-amber-50/70 border border-emerald-200 space-y-2.5 animate-in fade-in duration-200">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-black text-emerald-800 flex items-center gap-1.5">
                <MessageSquareHeart size={16} className="text-emerald-600" />
                <span>Writing Feedback</span>
              </span>

              {!isEditingAfterFeedback && (
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <Pencil size={13} />
                  <span>수정하기</span>
                </button>
              )}
            </div>

            <div className="space-y-1 text-sm sm:text-base">
              <p className="font-bold text-slate-900">{feedback.praiseEn}</p>
              <p className="text-xs sm:text-sm text-slate-700 font-medium">{feedback.praiseKo}</p>
            </div>

            {(feedback.hintEn || feedback.hintKo) && (
              <div className="pt-2 border-t border-emerald-200/70 space-y-1 text-xs sm:text-sm">
                {feedback.hintEn && (
                  <p className="font-bold text-amber-900">{feedback.hintEn}</p>
                )}
                {feedback.hintKo && (
                  <p className="text-slate-700 font-medium">{feedback.hintKo}</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Step 3: Learner Name */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-amber-200 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-amber-500 text-white font-bold text-xs flex items-center justify-center">
            3
          </span>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            내 이름 또는 별명 입력
          </h3>
        </div>

        <div>
          <input
            type="text"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="이름을 입력하세요"
            className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 text-base font-semibold text-slate-800"
          />
        </div>
      </div>

      {/* Complete & Save Button CTA (Allowed regardless of 0~4 stamp count) */}
      <div className="pt-2 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            if (isReady) {
              soundEngine.playFanfare();
              onCompletePass(selectedSceneId, reflectionSentence.trim(), studentName.trim());
            }
          }}
          disabled={!isReady}
          className={`w-full py-4 rounded-2xl font-black text-base sm:text-lg flex items-center justify-center gap-2 transition-all shadow-md active:scale-98 ${
            isReady
              ? 'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-700 hover:to-orange-700 text-white cursor-pointer shadow-amber-500/25'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
          }`}
        >
          <Award size={22} />
          <span>Save &amp; Get Emotion Express Pass</span>
          <ArrowRight size={20} />
        </button>

        {!reflectionSentence.trim() && (
          <p className="text-center text-xs text-amber-800 font-semibold">
            위 2번 칸에 영어로 감상 한 문장을 작성하면 패스를 저장할 수 있어요!
          </p>
        )}
      </div>

      {showWordBank && <WordBankModal onClose={() => setShowWordBank(false)} />}
    </div>
  );
};
