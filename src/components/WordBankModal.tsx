import React, { useEffect } from 'react';
import { BookOpen, Volume2, X } from 'lucide-react';
import { CORE_EMOTIONS, WORD_BANK_ITEMS } from '../data/storyData';
import { pronunciationPlayer } from '../utils/pronunciation';
import { soundEngine } from '../utils/soundEffects';

interface WordBankModalProps {
  onClose: () => void;
}

export const WordBankModal: React.FC<WordBankModalProps> = ({ onClose }) => {
  useEffect(() => {
    return () => {
      pronunciationPlayer.stop();
    };
  }, []);

  const handleClose = () => {
    soundEngine.playPop();
    pronunciationPlayer.stop();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-amber-200 overflow-hidden animate-in slide-in-from-bottom duration-200 max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mt-3 sm:hidden" />

        {/* Header */}
        <div className="px-5 py-4 bg-amber-50/80 border-b border-amber-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-2xs">
              <BookOpen size={16} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900">Word Bank · 핵심 감정 어휘</h3>
              <p className="text-xs text-amber-800 font-medium">
                문장을 쓸 때 필요한 단어와 예문을 참고해 보세요!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-amber-100 transition-colors cursor-pointer"
            aria-label="닫기"
          >
            <X size={20} />
          </button>
        </div>

        {/* Word Cards */}
        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
          {WORD_BANK_ITEMS.map((item) => {
            const info = CORE_EMOTIONS[item.id];
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/90 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-3xl">{info.stampIcon}</span>
                    <div>
                      <span className="text-base sm:text-lg font-black text-slate-900 capitalize">
                        {item.word}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-amber-800 ml-2">
                        {item.koreanMeaning}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playPop();
                      pronunciationPlayer.playWord(item.word, 'normal');
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Volume2 size={14} />
                    <span>단어</span>
                  </button>
                </div>

                <div className="bg-white rounded-xl p-3 border border-amber-100 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm sm:text-base font-bold text-slate-800">
                      &ldquo;{item.exampleSentence}&rdquo;
                    </p>
                    <p className="text-xs text-slate-600 font-medium mt-0.5">
                      {item.exampleKorean}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playPop();
                      pronunciationPlayer.playAudioUrl(item.audioUrl, 'normal');
                    }}
                    className="shrink-0 p-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 transition-colors cursor-pointer"
                    title="예문 듣기"
                  >
                    <Volume2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm transition-all cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};
