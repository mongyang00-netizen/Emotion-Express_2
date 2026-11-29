import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  Mic,
  Square,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  SkipForward,
  ExternalLink,
  HelpCircle,
  EyeOff,
} from 'lucide-react';
import { CoreEmotionId, SpeakingAttempt, SpeakingMissionData } from '../types/story';
import { CORE_EMOTIONS } from '../data/storyData';
import { pronunciationPlayer } from '../utils/pronunciation';
import { soundEngine } from '../utils/soundEffects';

interface SpeakingFeedbackResponse {
  status: 'success' | 'success_minor' | 'failure';
  feedbackEn: string;
  feedbackKo: string;
  stepType?: 'recast' | 'elicitation' | 'chunking';
  missingWord?: string;
  usedFallback?: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal?: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeakingMissionModalProps {
  mission: SpeakingMissionData;
  alreadyHasStamp: boolean;
  onStampUnlocked: (emotionId: CoreEmotionId) => void;
  onRecordAttempt: (attempt: SpeakingAttempt) => void;
  onContinue: () => void;
}

const CLIENT_NEGATION_TOKENS = new Set([
  'not',
  'no',
  'never',
  'hardly',
  'dont',
  'didnt',
  'isnt',
  'arent',
  'wasnt',
  'werent',
  'cant',
  'wont',
  'neither',
  'nor',
]);

const CLIENT_SUBJECTS = new Set(['i', 'leo', 'he', 'we', 'they', 'you']);
const CLIENT_BE_VERBS = new Set(['am', 'is', 'are', 'was', 'were']);
const CLIENT_LINKING_VERBS = new Set([
  'am',
  'is',
  'are',
  'was',
  'were',
  'feel',
  'feels',
  'felt',
  'look',
  'looks',
  'looked',
  'get',
  'got',
  'become',
  'became',
  'seem',
  'seems',
  'seemed',
]);
const CLIENT_HELPER_ADVERBS = new Set(['really', 'so', 'always', 'still', 'just', 'also']);
const CLIENT_INTENSIFIERS = new Set(['so', 'very', 'really', 'super', 'quite', 'pretty', 'too', 'extremely']);
const CLIENT_ALL_EMOTIONS = ['worried', 'upset', 'surprised', 'excited', 'happy', 'sad', 'angry', 'bored', 'sleepy'];
const CLIENT_WRONG_FORMS: Record<CoreEmotionId, string[]> = {
  worried: ['worry', 'worries', 'worrying'],
  upset: ['upsets', 'upsetting'],
  surprised: ['surprise', 'surprises', 'surprising'],
  excited: ['excite', 'excites', 'exciting'],
};

function isValidClientModifierSpan(verb: string, between: string[]): boolean {
  if (between.length === 0) return true;
  if (between.length === 1) {
    if (CLIENT_INTENSIFIERS.has(between[0])) return true;
    if (CLIENT_BE_VERBS.has(verb) && between[0] === 'feeling') return true;
    return false;
  }
  if (between.length === 2) {
    if (between[0] === 'a' && (between[1] === 'bit' || between[1] === 'little')) return true;
    if ((between[0] === 'kind' || between[0] === 'sort') && between[1] === 'of') return true;
    if (CLIENT_BE_VERBS.has(verb) && between[0] === 'feeling' && CLIENT_INTENSIFIERS.has(between[1])) return true;
    if (CLIENT_INTENSIFIERS.has(between[0]) && CLIENT_INTENSIFIERS.has(between[1])) return true;
    return false;
  }
  if (between.length === 3 && CLIENT_BE_VERBS.has(verb) && between[0] === 'feeling') {
    if (between[1] === 'a' && (between[2] === 'bit' || between[2] === 'little')) return true;
    if ((between[1] === 'kind' || between[1] === 'sort') && between[2] === 'of') return true;
    if (CLIENT_INTENSIFIERS.has(between[1]) && CLIENT_INTENSIFIERS.has(between[2])) return true;
  }
  return false;
}

function hasValidClientEmotionSentence(words: string[], targetEmotion: string): boolean {
  for (let i = 0; i < words.length - 2; i += 1) {
    if (!CLIENT_SUBJECTS.has(words[i])) continue;

    const verbIndices: number[] = [];
    if (CLIENT_LINKING_VERBS.has(words[i + 1])) {
      verbIndices.push(i + 1);
    } else if (
      CLIENT_HELPER_ADVERBS.has(words[i + 1]) &&
      i + 2 < words.length &&
      CLIENT_LINKING_VERBS.has(words[i + 2])
    ) {
      verbIndices.push(i + 2);
    }

    for (const vIdx of verbIndices) {
      const verb = words[vIdx];
      for (let eIdx = vIdx + 1; eIdx < Math.min(words.length, vIdx + 5); eIdx += 1) {
        if (words[eIdx] === targetEmotion && isValidClientModifierSpan(verb, words.slice(vIdx + 1, eIdx))) {
          return true;
        }
      }
    }
  }
  return false;
}

function isStandaloneClientEmotionWord(words: string[], targetEmotion: string): boolean {
  if (!words.includes(targetEmotion) || words.length > 3) return false;
  const hasSubject = words.some((w) => CLIENT_SUBJECTS.has(w));
  const hasVerb = words.some((w) => CLIENT_LINKING_VERBS.has(w));
  if (hasSubject || hasVerb) return false;
  return words.every((w) => w === targetEmotion || CLIENT_INTENSIFIERS.has(w));
}

function normalizeClientSpeech(transcript: string): string {
  return transcript
    .toLowerCase()
    .replace(/['’]/g, "'")
    .replace(/\bi'm\b/g, 'i am')
    .replace(/\bhe's\b/g, 'he is')
    .replace(/\bshe's\b/g, 'she is')
    .replace(/\bleo's\b/g, 'leo is')
    .replace(/\bdon't\b/g, 'do not')
    .replace(/\bdidn't\b/g, 'did not')
    .replace(/\bisn't\b/g, 'is not')
    .replace(/\baren't\b/g, 'are not')
    .replace(/\bwasn't\b/g, 'was not')
    .replace(/\bweren't\b/g, 'were not')
    .replace(/\bcan't\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildClientStepFailureFeedback(
  mission: SpeakingMissionData,
  failureCount: number,
  usedFallback: boolean
): SpeakingFeedbackResponse {
  const stepIdx = failureCount % 3;
  if (failureCount <= 0 || stepIdx === 0) {
    return {
      status: 'failure',
      stepType: 'recast',
      feedbackEn: `Good try! You can say, "${mission.targetSentence}"`,
      feedbackKo: '좋은 시도예요! 이렇게 문장으로 말해 보세요.',
      usedFallback,
    };
  }
  if (failureCount === 1 || stepIdx === 1) {
    return {
      status: 'failure',
      stepType: 'elicitation',
      feedbackEn: `Almost there! Try a full sentence with a word starting with "${mission.firstLetterHint}___".`,
      feedbackKo: '거의 다 왔어요! 제시된 글자로 시작하는 감정 단어를 넣어 문장으로 말해 볼까요?',
      usedFallback,
    };
  }
  return {
    status: 'failure',
    stepType: 'chunking',
    feedbackEn: `Keep going! Let's say it in parts: "${mission.chunks[0]}" / "${mission.chunks[1]}"`,
    feedbackKo: '계속해 봐요! 문장을 두 부분으로 나누어 따라 말해 볼까요?',
    usedFallback,
  };
}

/**
 * Evaluates clearly determinable utterances instantaneously on the client using the strict
 * rule prerequisites. Varied grammatical phrasing (e.g. non-listed subjects or complex clauses)
 * returns null so Gemini AI evaluates it with the same mandatory rule gate on the server.
 */
function evaluateSpeakingRuleClient(
  mission: SpeakingMissionData,
  transcript: string,
  failureCount: number
): SpeakingFeedbackResponse | null {
  const normalized = normalizeClientSpeech(transcript);
  if (!normalized) return null;

  const words = normalized.split(' ').filter(Boolean);
  const hasNegation = words.some((w) => CLIENT_NEGATION_TOKENS.has(w));
  const hasCoreEmotion = words.includes(mission.coreEmotionId);
  const hasOtherEmotion = CLIENT_ALL_EMOTIONS
    .filter((e) => e !== mission.coreEmotionId)
    .some((other) => words.includes(other));
  const hasWrongInflection = CLIENT_WRONG_FORMS[mission.coreEmotionId].some((bad) => words.includes(bad));
  const hasAnyLinkingVerb = words.some((w) => CLIENT_LINKING_VERBS.has(w));

  // 1. Negation -> immediate corrective feedback
  if (hasNegation) {
    return {
      status: 'failure',
      stepType: 'recast',
      feedbackEn: `Watch out for negative words! Try saying "${mission.targetSentence}"`,
      feedbackKo: '부정하는 말이 들어가서 뜻이 달라졌어요. 레오의 감정을 긍정 문장으로 말해 보세요.',
      usedFallback: false,
    };
  }

  // 2. Standalone emotion word ("Worried.", "So worried.") -> prompt full sentence
  if (isStandaloneClientEmotionWord(words, mission.coreEmotionId)) {
    const sampleStarter = mission.id === 2 ? `I feel ${mission.coreEmotionId}.` : `I'm ${mission.coreEmotionId}.`;
    return {
      status: 'failure',
      stepType: 'recast',
      feedbackEn: `Good emotion word! Now say a full sentence like "${sampleStarter}"`,
      feedbackKo: '감정 단어를 잘 말했어요! 이제 "I\'m ..."이나 "I feel ..."을 넣어 문장으로 말해 볼까요?',
      usedFallback: false,
    };
  }

  // 3. Clearly valid Subject + Linking Verb + (optional intensifier/feeling) + Target Emotion Adjective -> instant success
  if (!hasOtherEmotion && hasValidClientEmotionSentence(words, mission.coreEmotionId)) {
    return {
      status: 'success',
      feedbackEn: 'Great job! You expressed the feeling in a clear sentence!',
      feedbackKo: '정말 잘했어요! 감정을 영어 문장으로 멋지게 표현했어요!',
      usedFallback: false,
    };
  }

  // 4. Explicit wrong word-form (e.g., "I worry.", "I'm worry.", "I'm surprise.") -> immediate 3-step correction
  if (!hasCoreEmotion && hasWrongInflection) {
    return buildClientStepFailureFeedback(mission, failureCount, false);
  }

  // 5. Missing linking verb with subject + target adjective (e.g., "I worried.", "I upset.") -> immediate 3-step correction
  if (hasCoreEmotion && !hasAnyLinkingVerb && words.some((w) => CLIENT_SUBJECTS.has(w))) {
    return buildClientStepFailureFeedback(mission, failureCount, false);
  }

  // 6. Clearly wrong distractor emotion without target emotion -> immediate 3-step correction
  if (!hasCoreEmotion && hasOtherEmotion) {
    return buildClientStepFailureFeedback(mission, failureCount, false);
  }

  // Varied or ambiguous expressions (e.g., "My friend is worried", "I'm a worried") -> Gemini AI + server prerequisite gate
  return null;
}

export const SpeakingMissionModal: React.FC<SpeakingMissionModalProps> = ({
  mission,
  alreadyHasStamp,
  onStampUnlocked,
  onRecordAttempt,
  onContinue,
}) => {
  const emotionInfo = CORE_EMOTIONS[mission.coreEmotionId];

  const [isListening, setIsListening] = useState<boolean>(false);
  const [isFinalizing, setIsFinalizing] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [isPlayingModel, setIsPlayingModel] = useState<boolean>(false);
  const [showScaffoldingHelp, setShowScaffoldingHelp] = useState<boolean>(false);

  const [liveInterimText, setLiveInterimText] = useState<string>('');
  const [transcript, setTranscript] = useState<string>('');
  const [feedback, setFeedback] = useState<SpeakingFeedbackResponse | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<{ en: string; ko: string; type: 'info' | 'warning' } | null>(null);

  const [failureCount, setFailureCount] = useState<number>(0);
  const [spokenAttemptsCount, setSpokenAttemptsCount] = useState<number>(0);
  const [hasUnlockedHere, setHasUnlockedHere] = useState<boolean>(alreadyHasStamp);
  const [isSpeechSupported, setIsSpeechSupported] = useState<boolean>(true);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const watchdogRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const flushTimerRef = useRef<number | null>(null);
  const latestTranscriptRef = useRef<string>('');
  const handledSessionRef = useRef<boolean>(false);
  const userStoppedRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    setShowScaffoldingHelp(false);
  }, [mission.id]);

  const clearTimers = () => {
    if (watchdogRef.current) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (flushTimerRef.current) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    if (!win.SpeechRecognition && !win.webkitSpeechRecognition) {
      setIsSpeechSupported(false);
    }

    return () => {
      mountedRef.current = false;
      pronunciationPlayer.stop();
      clearTimers();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const stopListening = (fromUserOrSilence = false) => {
    clearTimers();
    const captured = latestTranscriptRef.current.trim();
    if (fromUserOrSilence) {
      userStoppedRef.current = true;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);

    // If speech was already captured, show finalizing state and guarantee rapid handoff
    // even if browser SpeechRecognition delays firing onend/final.
    if (fromUserOrSilence && captured && !handledSessionRef.current) {
      setIsFinalizing(true);
      flushTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current || handledSessionRef.current) return;
        handledSessionRef.current = true;
        setIsFinalizing(false);
        setLiveInterimText('');
        if (recognitionRef.current) {
          try {
            recognitionRef.current.abort();
          } catch {
            // ignore
          }
          recognitionRef.current = null;
        }
        void evaluateRecognizedSpeech(captured);
      }, 650);
    } else {
      setIsFinalizing(false);
    }
  };

  const handlePlayTarget = (speed: 'normal' | 'slow') => {
    if (isListening) {
      stopListening(false);
    }
    soundEngine.playPop();
    setIsPlayingModel(true);
    pronunciationPlayer.playAudioUrl(mission.audioUrl, speed, () => {
      if (mountedRef.current) {
        setIsPlayingModel(false);
      }
    });
  };

  const evaluateRecognizedSpeech = async (recognizedText: string) => {
    setIsFinalizing(false);
    setLiveInterimText('');
    setNoticeMessage(null);
    setTranscript(recognizedText);

    // Emotion Stamp unlocks on >= 1 genuine spoken attempt regardless of sentence accuracy
    const nextSpokenCount = spokenAttemptsCount + 1;
    setSpokenAttemptsCount(nextSpokenCount);

    const unlockedNow = !hasUnlockedHere;
    if (unlockedNow) {
      setHasUnlockedHere(true);
      onStampUnlocked(mission.coreEmotionId);
    }

    // 1. Rule-based instant evaluation on client (zero AI/network delay for clear cases)
    const ruleResult = evaluateSpeakingRuleClient(mission, recognizedText, failureCount);
    let result: SpeakingFeedbackResponse;

    if (ruleResult) {
      result = ruleResult;
    } else {
      // 2. Ambiguous utterance: call server Gemini AI evaluation
      setIsEvaluating(true);
      try {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 10000);
        const res = await fetch('/api/speaking/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            missionId: mission.id,
            transcript: recognizedText,
            failureCount,
          }),
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        result = (await res.json()) as SpeakingFeedbackResponse;
      } catch {
        result = buildClientStepFailureFeedback(mission, failureCount, true);
      }
    }

    if (!mountedRef.current) return;

    setFeedback(result);
    setIsEvaluating(false);

    const succeeded = result.status === 'success' || result.status === 'success_minor';
    if (succeeded) {
      if (unlockedNow) {
        soundEngine.playStampEarned();
      } else {
        soundEngine.playCorrect();
      }
    } else {
      setFailureCount((prev) => prev + 1);
      if (unlockedNow) {
        soundEngine.playStampEarned();
      } else {
        soundEngine.playWrong();
      }
    }

    onRecordAttempt({
      missionId: mission.id,
      stageTitle: mission.stageTitle,
      coreEmotionId: mission.coreEmotionId,
      targetSentence: mission.targetSentence,
      attempted: true,
      succeeded,
      attemptsCount: nextSpokenCount,
      lastTranscript: recognizedText,
    });
  };

  const handleStartSpeaking = () => {
    if (isEvaluating || isFinalizing) return;

    if (isListening) {
      stopListening(true);
      return;
    }

    // Stop any audio output before opening microphone (critical for iOS Safari audio session)
    pronunciationPlayer.stop();
    setIsPlayingModel(false);
    setNoticeMessage(null);
    setLiveInterimText('');

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setIsSpeechSupported(false);
      setNoticeMessage({
        en: 'Voice recognition is not supported on this browser.',
        ko: '이 브라우저에서는 음성인식이 지원되지 않아요. 아래 건너뛰기 버튼으로 이야기를 계속할 수 있어요.',
        type: 'warning',
      });
      return;
    }

    try {
      soundEngine.playPop();
    } catch {
      // ignore
    }

    // Brief delay so audio context/MP3 session yields cleanly to mic on iOS
    window.setTimeout(() => {
      if (!mountedRef.current) return;
      try {
        const recognition = new SpeechRec();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.continuous = false;

        latestTranscriptRef.current = '';
        handledSessionRef.current = false;
        userStoppedRef.current = false;
        recognitionRef.current = recognition;

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          if (handledSessionRef.current) return;

          const count = event.results?.length ?? 0;
          let combined = '';
          let lastIsFinal = false;
          for (let i = 0; i < count; i += 1) {
            const part = event.results[i]?.[0]?.transcript || '';
            if (part) {
              combined = combined ? `${combined} ${part}` : part;
            }
            if (i === count - 1) {
              lastIsFinal = Boolean(event.results[i]?.isFinal);
            }
          }
          const cleaned = combined.trim();
          if (!cleaned) return;

          latestTranscriptRef.current = cleaned;
          setLiveInterimText(cleaned);

          // Reset no-speech watchdog once speech starts arriving
          if (watchdogRef.current) {
            window.clearTimeout(watchdogRef.current);
            watchdogRef.current = null;
          }

          if (lastIsFinal) {
            clearTimers();
            handledSessionRef.current = true;
            setIsListening(false);
            setIsFinalizing(false);
            try {
              recognition.stop();
            } catch {
              // ignore
            }
            void evaluateRecognizedSpeech(cleaned);
            return;
          }

          // Debounce post-speech silence (1100ms) so short sentences finalize promptly
          // instead of waiting 2.5-3s for the browser's long silence timeout.
          if (silenceTimerRef.current) {
            window.clearTimeout(silenceTimerRef.current);
          }
          silenceTimerRef.current = window.setTimeout(() => {
            if (mountedRef.current && !handledSessionRef.current) {
              stopListening(true);
            }
          }, 1100);
        };

        recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
          clearTimers();
          setIsListening(false);
          setIsFinalizing(false);
          setLiveInterimText('');
          const errCode = event?.error || '';
          const captured = latestTranscriptRef.current.trim();

          if (handledSessionRef.current) return;
          if (errCode === 'aborted' && userStoppedRef.current && captured) {
            handledSessionRef.current = true;
            void evaluateRecognizedSpeech(captured);
            return;
          }

          if (errCode === 'no-speech') {
            setNoticeMessage({
              en: "That's okay! Tap the microphone and try speaking again.",
              ko: '괜찮아요! 소리가 들리지 않았어요. 마이크를 누르고 다시 말해 보세요.',
              type: 'info',
            });
          } else if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
            setNoticeMessage({
              en: 'Microphone access is blocked. You can open in a new window or skip to continue!',
              ko: '마이크 권한이 막혀 있어요. 새 창에서 열거나 건너뛰기를 눌러 이야기를 계속할 수 있어요.',
              type: 'warning',
            });
          } else if (errCode === 'audio-capture') {
            setNoticeMessage({
              en: 'No microphone was found. You can skip to the next page.',
              ko: '마이크를 찾을 수 없어요. 건너뛰기를 눌러 다음으로 넘어갈 수 있어요.',
              type: 'warning',
            });
          } else {
            setNoticeMessage({
              en: 'Speech recognition paused. Please try again or skip.',
              ko: '음성인식 연결이 잠시 끊어졌어요. 다시 시도하거나 건너뛸 수 있어요.',
              type: 'warning',
            });
          }
        };

        recognition.onend = () => {
          clearTimers();
          recognitionRef.current = null;
          if (!mountedRef.current) return;

          setIsListening(false);
          setIsFinalizing(false);
          setLiveInterimText('');

          const captured = latestTranscriptRef.current.trim();
          if (!handledSessionRef.current) {
            if (captured) {
              handledSessionRef.current = true;
              void evaluateRecognizedSpeech(captured);
            } else {
              setNoticeMessage((prev) =>
                prev ?? {
                  en: "That's okay! Tap the microphone and try speaking again.",
                  ko: '괜찮아요! 마이크를 누르고 다시 말해 보세요.',
                  type: 'info',
                }
              );
            }
          }
        };

        setIsListening(true);
        recognition.start();

        watchdogRef.current = window.setTimeout(() => {
          if (mountedRef.current && !handledSessionRef.current) {
            if (latestTranscriptRef.current.trim()) {
              stopListening(true);
            } else {
              stopListening(false);
              setNoticeMessage({
                en: "That's okay! Tap the microphone and try speaking again.",
                ko: '시간이 지나 잠시 멈췄어요. 마이크를 누르고 조금 더 가까이에서 말해 보세요.',
                type: 'info',
              });
            }
          }
        }, 9000);
      } catch {
        setIsListening(false);
        setIsFinalizing(false);
        setNoticeMessage({
          en: 'Voice recognition could not start on this device. Feel free to skip!',
          ko: '이 기기에서 음성인식을 시작할 수 없어요. 건너뛰기를 눌러 계속할 수 있어요.',
          type: 'warning',
        });
      }
    }, 90);
  };

  const hasAttemptedSpeech = spokenAttemptsCount > 0;
  const showFullModel = mission.scaffoldLevel === 'full' || showScaffoldingHelp;

  const isInIframe = typeof window !== 'undefined' && (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const newWindowUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?speaking=${mission.id}`
      : `?speaking=${mission.id}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in"
    >
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-amber-200 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 px-5 py-4 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-2xl shrink-0">🎙️</span>
            <div className="min-w-0">
              <span className="text-xs font-bold text-amber-100 block truncate">
                {mission.stageTitle}
              </span>
              <h3 className="text-base sm:text-lg font-black leading-tight">
                Become Leo! How do you feel?
              </h3>
            </div>
          </div>

          {mission.scaffoldLevel !== 'open' && (
            <span className="px-3 py-1 rounded-full bg-white/20 border border-white/30 text-xs sm:text-sm font-bold shrink-0">
              {emotionInfo.stampIcon} {emotionInfo.word}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {/* Graduated Scaffolding Card */}
          <div className="bg-amber-50/80 rounded-2xl p-4 sm:p-5 border-2 border-amber-200 text-center space-y-3 relative">
            <p className="text-xs sm:text-sm font-bold text-amber-900 leading-snug">
              {mission.contextPromptKo}
            </p>

            {/* Full Scaffold (Mission 1 & 2, or when Help requested in Mission 3 & 4) */}
            {showFullModel ? (
              <div className="space-y-3">
                <div>
                  <p className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    &ldquo;{mission.targetSentence}&rdquo;
                  </p>
                  <p className="text-sm sm:text-base font-semibold text-amber-900 mt-1">
                    {mission.koreanMeaning}
                  </p>
                </div>

                {/* Listen / Slow Controls */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handlePlayTarget('normal')}
                    className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold transition-all active:scale-95 cursor-pointer shadow-2xs ${
                      isPlayingModel
                        ? 'bg-amber-600 text-white'
                        : 'bg-white hover:bg-amber-100 text-amber-900 border border-amber-300'
                    }`}
                  >
                    <Volume2 size={16} />
                    <span>Listen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlayTarget('slow')}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 transition-all active:scale-95 cursor-pointer shadow-2xs"
                  >
                    <span>🐢</span>
                    <span>Slow</span>
                  </button>

                  {mission.scaffoldLevel !== 'full' && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playPop();
                        pronunciationPlayer.stop();
                        setIsPlayingModel(false);
                        setShowScaffoldingHelp(false);
                      }}
                      className="flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 transition-colors cursor-pointer"
                    >
                      <EyeOff size={14} />
                      <span>도움 숨기기</span>
                    </button>
                  )}
                </div>
              </div>
            ) : mission.scaffoldLevel === 'frame' ? (
              /* Mission 3: Partial sentence frame + core emotion word + On-demand Help button */
              <div className="space-y-3">
                <div className="bg-white rounded-2xl p-4 border border-amber-200 space-y-2 shadow-2xs">
                  <p className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    &ldquo;{mission.sentenceFrame}&rdquo;
                  </p>
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold">
                    <span>{emotionInfo.stampIcon}</span>
                    <span>핵심 단어: {emotionInfo.word}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playPop();
                    setShowScaffoldingHelp(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs sm:text-sm font-bold transition-all active:scale-95 cursor-pointer shadow-2xs"
                >
                  <HelpCircle size={15} />
                  <span>도움 보기 (전체 문장 · 음성 듣기)</span>
                </button>
              </div>
            ) : (
              /* Mission 4: Open prompt without sentence or frame + On-demand Help button */
              <div className="space-y-3">
                <div className="bg-white rounded-2xl p-4 border border-amber-200 space-y-1.5 shadow-2xs">
                  <p className="text-base sm:text-lg font-black text-slate-900">
                    레오의 기분을 영어로 한 문장 말해 보세요!
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium">
                    주어와 동사를 넣어 완전한 문장으로 말하면 더 멋져요.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playPop();
                    setShowScaffoldingHelp(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs sm:text-sm font-bold transition-all active:scale-95 cursor-pointer shadow-2xs"
                >
                  <HelpCircle size={15} />
                  <span>도움 보기 (예시 문장 · 음성 듣기)</span>
                </button>
              </div>
            )}
          </div>

          {/* Speak Microphone CTA */}
          <div className="flex flex-col items-center space-y-2.5">
            {isSpeechSupported ? (
              <button
                type="button"
                onClick={handleStartSpeaking}
                disabled={isEvaluating || isFinalizing}
                className={`w-full py-4 px-5 rounded-2xl font-black text-base sm:text-lg flex items-center justify-center gap-2.5 transition-all shadow-md active:scale-98 cursor-pointer ${
                  isListening
                    ? 'bg-rose-500 hover:bg-rose-600 text-white animate-pulse shadow-rose-500/25'
                    : isFinalizing || isEvaluating
                    ? 'bg-amber-200 text-amber-900 cursor-wait'
                    : 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white shadow-amber-500/25'
                }`}
              >
                {isListening ? (
                  <>
                    <Square size={19} fill="currentColor" />
                    <span>듣고 있어요... (다 말하면 누르세요)</span>
                  </>
                ) : isFinalizing || isEvaluating ? (
                  <>
                    <Loader2 size={19} className="animate-spin" />
                    <span>
                      {isFinalizing ? '말한 내용을 정리하고 있어요...' : '답변을 확인하고 있어요...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Mic size={22} />
                    <span>{feedback ? 'Try Again · 다시 말하기' : 'Speak · 눌러서 말하기'}</span>
                  </>
                )}
              </button>
            ) : (
              <div className="w-full p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 font-medium flex items-start gap-2">
                <AlertCircle size={18} className="text-amber-700 shrink-0 mt-0.5" />
                <span>
                  이 브라우저에서는 음성인식이 지원되지 않아요. 아래 <strong>Skip</strong>을 눌러 다음으로 넘어갈 수 있어요.
                </span>
              </div>
            )}

            {/* Live interim preview or processing reassurance banner */}
            {isListening && liveInterimText && (
              <div className="w-full bg-amber-50 border border-amber-200 rounded-xl px-4 py-2 text-xs sm:text-sm flex items-center justify-between gap-2 animate-in fade-in duration-150">
                <span className="font-bold text-amber-800 shrink-0">지금 들린 말:</span>
                <span className="font-bold text-slate-900 truncate">&ldquo;{liveInterimText}&rdquo;</span>
              </div>
            )}

            {(isFinalizing || isEvaluating) && (
              <div className="w-full bg-sky-50 border border-sky-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-sky-900 font-semibold flex items-center justify-center gap-2 animate-in fade-in duration-150">
                <Loader2 size={15} className="animate-spin text-sky-700 shrink-0" />
                <span>말한 내용을 확인하고 있어요. 잠시만 기다려 주세요!</span>
              </div>
            )}

            {/* Recognized Speech Transcript */}
            {transcript && !isListening && !isFinalizing && (
              <div className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-2">
                <span className="font-bold text-slate-500 shrink-0">내가 말한 문장:</span>
                <span className="font-bold text-slate-900 truncate">&ldquo;{transcript}&rdquo;</span>
              </div>
            )}

            {/* Open in New Window button for iframe preview mic testing */}
            {(isInIframe || noticeMessage?.type === 'warning' || !isSpeechSupported) && (
              <a
                href={newWindowUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  stopListening();
                  pronunciationPlayer.stop();
                  soundEngine.playPop();
                }}
                className="w-full flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                <ExternalLink size={15} />
                <span>새 창에서 열기 (미리보기에서 마이크가 안 될 때)</span>
              </a>
            )}
          </div>

          {/* Silence / Mic Permission / Technical Notice */}
          {noticeMessage && (
            <div
              className={`rounded-2xl p-3.5 border text-xs sm:text-sm space-y-1 animate-in fade-in duration-200 ${
                noticeMessage.type === 'warning'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-sky-50 border-sky-200 text-sky-950'
              }`}
            >
              <p className="font-bold">{noticeMessage.en}</p>
              <p className="font-medium opacity-90">{noticeMessage.ko}</p>
            </div>
          )}

          {/* Speaking Evaluation Feedback Card */}
          {feedback && (
            <div
              className={`rounded-2xl p-4 border-2 space-y-2 animate-in zoom-in-95 duration-200 ${
                feedback.status === 'success' || feedback.status === 'success_minor'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-orange-50 border-orange-300 text-orange-950'
              }`}
            >
              <div className="flex items-center gap-2 font-black text-sm sm:text-base">
                {feedback.status === 'success' || feedback.status === 'success_minor' ? (
                  <CheckCircle2 size={20} className="text-emerald-600 shrink-0" />
                ) : (
                  <RotateCcw size={18} className="text-orange-600 shrink-0" />
                )}
                <span>{feedback.feedbackEn}</span>
              </div>
              <p className="text-xs sm:text-sm font-medium leading-relaxed opacity-90">
                {feedback.feedbackKo}
              </p>
            </div>
          )}

          {/* Stamp Unlocked Celebration (Triggered on >= 1 genuine spoken attempt) */}
          {hasUnlockedHere && (
            <div className="bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-300 rounded-2xl p-4 flex items-center gap-3.5 animate-in zoom-in-95 duration-300">
              <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 text-3xl flex items-center justify-center shadow-md shrink-0">
                {emotionInfo.stampIcon}
              </div>
              <div className="text-left">
                <span className="text-[11px] font-bold text-amber-700 uppercase tracking-widest block">
                  Emotion Stamp Unlocked!
                </span>
                <p className="text-sm sm:text-base font-black text-slate-900">
                  &lsquo;{emotionInfo.word}&rsquo; 감정 스탬프를 받았어요!
                </p>
                <p className="text-xs text-slate-600 font-medium">
                  용기 내어 영어로 말해 보았어요! 계속 연습하거나 다음으로 넘어갈 수 있어요.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2.5">
          {!hasAttemptedSpeech ? (
            <>
              <span className="text-xs text-slate-600 font-medium">
                한 번 이상 말해 보면 스탬프를 받아요!
              </span>
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  pronunciationPlayer.stop();
                  soundEngine.playPop();
                  onContinue();
                }}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 transition-all active:scale-95 cursor-pointer shrink-0"
              >
                <SkipForward size={15} />
                <span>Skip</span>
              </button>
            </>
          ) : (
            <>
              <span className="text-xs sm:text-sm text-emerald-700 font-bold">
                참여 완료! 스탬프가 적립되었어요.
              </span>
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  pronunciationPlayer.stop();
                  soundEngine.playPop();
                  onContinue();
                }}
                className="flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm sm:text-base bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <span>Continue</span>
                <ArrowRight size={17} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
