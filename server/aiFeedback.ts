import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

interface ModelCandidate {
  model: string;
  thinkingLevel?: ThinkingLevel;
  timeoutMs: number;
}

const SHARED_CANDIDATES: readonly ModelCandidate[] = [
  { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 4500 },
  { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 4500 },
];

/**
 * Centralized Gemini Model Configuration (no GEMINI_MODEL env var required).
 * Order for both Speaking & Writing:
 *   Gemini 3.5 Flash Lite -> Gemini 3.1 Flash Lite -> Rule-based Fallback
 * Strict total timeout budget (< 10s) prevents long waits across failover.
 */
export const GEMINI_MODEL_CONFIG = {
  totalTimeoutMs: 9200,
  writingCandidates: SHARED_CANDIDATES,
  speakingCandidates: [
    { model: 'gemini-3.5-flash-lite', timeoutMs: 4200 },
    { model: 'gemini-3.1-flash-lite', timeoutMs: 4200 },
  ] as readonly ModelCandidate[],
} as const;

let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

type ErrorKind =
  | 'quota'
  | 'auth'
  | 'not_found'
  | 'bad_thinking_config'
  | 'invalid_output'
  | 'transient';

function classifyError(err: unknown): { kind: ErrorKind; status?: number; message: string } {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  const status = (err as { status?: number })?.status;

  if (
    status === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return { kind: 'quota', status, message };
  }
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthorized')
  ) {
    return { kind: 'auth', status, message };
  }
  if (status === 404 || lower.includes('not_found')) {
    return { kind: 'not_found', status, message };
  }
  if (
    status === 400 &&
    (lower.includes('thinking') || lower.includes('thinkinglevel') || lower.includes('thinkingconfig'))
  ) {
    return { kind: 'bad_thinking_config', status, message };
  }
  if (lower.includes('json') || lower.includes('incomplete ai')) {
    return { kind: 'invalid_output', status, message };
  }
  return { kind: 'transient', status, message };
}

function parseJsonObject<T>(rawText: string | undefined): T {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    throw new Error('Empty JSON response');
  }
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(unfenced.slice(start, end + 1)) as T;
    }
    throw new Error(`Invalid JSON response: ${trimmed.slice(0, 120)}`);
  }
}

async function callGeminiWithGuard<T>(
  candidates: readonly ModelCandidate[],
  operation: (ai: GoogleGenAI, model: string, thinkingLevel?: ThinkingLevel) => Promise<T>
): Promise<{ ok: true; data: T; model: string } | { ok: false; reason: ErrorKind }> {
  const ai = getAiClient();
  if (!ai) {
    console.warn('[Gemini] Missing or placeholder GEMINI_API_KEY.');
    return { ok: false, reason: 'auth' };
  }

  const deadline = Date.now() + GEMINI_MODEL_CONFIG.totalTimeoutMs;
  let lastReason: ErrorKind = 'transient';

  for (const candidate of candidates) {
    let thinkingLevel = candidate.thinkingLevel;
    // Allow 1 immediate retry without thinkingConfig only if a 400 thinking error occurs
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const remainingMs = deadline - Date.now();
      if (remainingMs < 700) {
        console.warn('[Gemini] Total timeout budget reached; switching to rule-based fallback.');
        return { ok: false, reason: lastReason };
      }

      const effectiveTimeoutMs = Math.min(candidate.timeoutMs, remainingMs);
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

      try {
        const result = await Promise.race<T>([
          operation(ai, candidate.model, thinkingLevel),
          new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(
              () => reject(new Error(`Gemini request timeout (${effectiveTimeoutMs}ms)`)),
              effectiveTimeoutMs
            );
          }),
        ]);
        if (timeoutHandle) clearTimeout(timeoutHandle);
        return { ok: true, data: result, model: candidate.model };
      } catch (err) {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        const info = classifyError(err);
        lastReason = info.kind;
        console.warn(
          `[Gemini] model=${candidate.model} failed kind=${info.kind} status=${info.status ?? 'n/a'}: ${info.message.slice(0, 220)}`
        );

        if (info.kind === 'auth') {
          return { ok: false, reason: 'auth' };
        }
        if (info.kind === 'bad_thinking_config' && thinkingLevel !== undefined) {
          thinkingLevel = undefined;
          continue;
        }
        // Immediately fail over to the next model candidate without delay
        break;
      }
    }
  }

  return { ok: false, reason: lastReason };
}

// ---------------------------------------------------------------------------
// 1. Speaking Mission Evaluation & PRD 6.2 Three-Step Progressive Feedback
// ---------------------------------------------------------------------------

export interface SpeakingMissionSpec {
  id: number;
  emotion: 'worried' | 'upset' | 'surprised' | 'excited';
  targetSentence: string;
  firstLetter: string;
  chunks: [string, string];
}

const SPEAKING_SPECS: Record<number, SpeakingMissionSpec> = {
  1: {
    id: 1,
    emotion: 'worried',
    targetSentence: "I'm worried.",
    firstLetter: 'w',
    chunks: ["I'm", 'worried.'],
  },
  2: {
    id: 2,
    emotion: 'upset',
    targetSentence: 'I feel upset.',
    firstLetter: 'u',
    chunks: ['I feel', 'upset.'],
  },
  3: {
    id: 3,
    emotion: 'surprised',
    targetSentence: "I'm so surprised!",
    firstLetter: 's',
    chunks: ["I'm so", 'surprised!'],
  },
  4: {
    id: 4,
    emotion: 'excited',
    targetSentence: "I'm so excited!",
    firstLetter: 'e',
    chunks: ["I'm so", 'excited!'],
  },
};

export interface SpeakingFeedbackResult {
  status: 'success' | 'success_minor' | 'failure';
  feedbackEn: string;
  feedbackKo: string;
  stepType?: 'recast' | 'elicitation' | 'chunking';
  missingWord?: string;
  usedFallback: boolean;
  evaluatedBy: 'rule' | 'ai' | 'fallback';
}

const NEGATION_TOKENS = new Set([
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

function normalizeSpeech(input: string): string {
  return input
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

const SUBJECT_TOKENS = new Set(['i', 'leo', 'he', 'we', 'they', 'you']);
const BE_VERBS = new Set(['am', 'is', 'are', 'was', 'were']);
const LINKING_VERBS = new Set([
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
const HELPER_ADVERBS = new Set(['really', 'so', 'always', 'still', 'just', 'also']);
const INTENSIFIER_ADVERBS = new Set(['so', 'very', 'really', 'super', 'quite', 'pretty', 'too', 'extremely']);
const ALL_EMOTION_DISTRACTORS = ['worried', 'upset', 'surprised', 'excited', 'happy', 'sad', 'angry', 'bored', 'sleepy'];
const WRONG_TARGET_FORMS: Record<SpeakingMissionSpec['emotion'], string[]> = {
  worried: ['worry', 'worries', 'worrying'],
  upset: ['upsets', 'upsetting'],
  surprised: ['surprise', 'surprises', 'surprising'],
  excited: ['excite', 'excites', 'exciting'],
};

function isValidBetweenVerbAndEmotion(verb: string, between: string[]): boolean {
  if (between.length === 0) return true;
  if (between.length === 1) {
    if (INTENSIFIER_ADVERBS.has(between[0])) return true;
    if (BE_VERBS.has(verb) && between[0] === 'feeling') return true;
    return false;
  }
  if (between.length === 2) {
    if (between[0] === 'a' && (between[1] === 'bit' || between[1] === 'little')) return true;
    if ((between[0] === 'kind' || between[0] === 'sort') && between[1] === 'of') return true;
    if (BE_VERBS.has(verb) && between[0] === 'feeling' && INTENSIFIER_ADVERBS.has(between[1])) return true;
    if (INTENSIFIER_ADVERBS.has(between[0]) && INTENSIFIER_ADVERBS.has(between[1])) return true;
    return false;
  }
  if (between.length === 3 && BE_VERBS.has(verb) && between[0] === 'feeling') {
    if (between[1] === 'a' && (between[2] === 'bit' || between[2] === 'little')) return true;
    if ((between[1] === 'kind' || between[1] === 'sort') && between[2] === 'of') return true;
    if (INTENSIFIER_ADVERBS.has(between[1]) && INTENSIFIER_ADVERBS.has(between[2])) return true;
  }
  return false;
}

function hasValidEmotionSentence(words: string[], targetEmotion: string): boolean {
  for (let i = 0; i < words.length - 2; i += 1) {
    if (!SUBJECT_TOKENS.has(words[i])) continue;

    const verbIndices: number[] = [];
    if (LINKING_VERBS.has(words[i + 1])) {
      verbIndices.push(i + 1);
    } else if (HELPER_ADVERBS.has(words[i + 1]) && i + 2 < words.length && LINKING_VERBS.has(words[i + 2])) {
      verbIndices.push(i + 2);
    }

    for (const vIdx of verbIndices) {
      const verb = words[vIdx];
      for (let eIdx = vIdx + 1; eIdx < Math.min(words.length, vIdx + 5); eIdx += 1) {
        if (words[eIdx] === targetEmotion) {
          const between = words.slice(vIdx + 1, eIdx);
          if (isValidBetweenVerbAndEmotion(verb, between)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

/**
 * Mandatory rule-based structural/lexical prerequisites that AI evaluation CANNOT override.
 * Used as a post-AI gate so even varied expressions accepted by AI must still satisfy:
 * - No negation, no wrong emotion distractor, no wrong target inflection without target adj
 * - Subject words present before linking verb + valid linking verb + valid modifier span + exact target emotion
 */
function passesMandatoryRulePrerequisites(words: string[], emotion: SpeakingMissionSpec['emotion']): boolean {
  if (words.some((w) => NEGATION_TOKENS.has(w))) return false;
  if (ALL_EMOTION_DISTRACTORS.filter((e) => e !== emotion).some((d) => words.includes(d))) return false;
  if (!words.includes(emotion)) return false;

  for (let vIdx = 1; vIdx < words.length - 1; vIdx += 1) {
    const verb = words[vIdx];
    if (!LINKING_VERBS.has(verb)) continue;
    // Require at least one non-verb word in the subject slot before the linking verb
    const hasSubjectWordBefore = words.slice(0, vIdx).some((w) => !LINKING_VERBS.has(w) && !INTENSIFIER_ADVERBS.has(w));
    if (!hasSubjectWordBefore) continue;

    for (let eIdx = vIdx + 1; eIdx < Math.min(words.length, vIdx + 5); eIdx += 1) {
      if (words[eIdx] === emotion && isValidBetweenVerbAndEmotion(verb, words.slice(vIdx + 1, eIdx))) {
        return true;
      }
    }
  }
  return false;
}

function isStandaloneEmotionWord(words: string[], targetEmotion: string): boolean {
  if (!words.includes(targetEmotion) || words.length > 3) return false;
  const hasSubject = words.some((w) => SUBJECT_TOKENS.has(w));
  const hasVerb = words.some((w) => LINKING_VERBS.has(w));
  if (hasSubject || hasVerb) return false;
  return words.every((w) => w === targetEmotion || INTENSIFIER_ADVERBS.has(w));
}

function buildStepFailureFeedback(
  spec: SpeakingMissionSpec,
  failureCount: number,
  usedFallback: boolean,
  evaluatedBy: 'rule' | 'ai' | 'fallback'
): SpeakingFeedbackResult {
  const stepIndex = failureCount % 3;
  if (failureCount <= 0 || stepIndex === 0) {
    return {
      status: 'failure',
      stepType: 'recast',
      feedbackEn: `Good try! You can say, "${spec.targetSentence}"`,
      feedbackKo: '좋은 시도예요! 이렇게 문장으로 말해 보세요.',
      usedFallback,
      evaluatedBy,
    };
  }
  if (failureCount === 1 || stepIndex === 1) {
    return {
      status: 'failure',
      stepType: 'elicitation',
      feedbackEn: `Almost there! Try a full sentence with a word starting with "${spec.firstLetter}___".`,
      feedbackKo: '거의 다 왔어요! 제시된 글자로 시작하는 감정 단어를 넣어 문장으로 말해 볼까요?',
      usedFallback,
      evaluatedBy,
    };
  }
  return {
    status: 'failure',
    stepType: 'chunking',
    feedbackEn: `Keep going! Let's say it in parts: "${spec.chunks[0]}" / "${spec.chunks[1]}"`,
    feedbackKo: '계속해 봐요! 문장을 두 부분으로 나누어 따라 말해 볼까요?',
    usedFallback,
    evaluatedBy,
  };
}

function tryRuleFirstSpeaking(
  spec: SpeakingMissionSpec,
  normalized: string,
  failureCount: number
): SpeakingFeedbackResult | null {
  if (!normalized) return null;
  const words = normalized.split(' ').filter(Boolean);

  const hasNegation = words.some((w) => NEGATION_TOKENS.has(w));
  const hasCoreEmotion = words.includes(spec.emotion);
  const hasOtherEmotion = ALL_EMOTION_DISTRACTORS
    .filter((e) => e !== spec.emotion)
    .some((other) => words.includes(other));
  const hasWrongInflection = WRONG_TARGET_FORMS[spec.emotion].some((bad) => words.includes(bad));
  const hasAnyLinkingVerb = words.some((w) => LINKING_VERBS.has(w));

  // 1. Negation reverses or alters meaning away from the target emotion -> never mark success
  if (hasNegation) {
    return {
      status: 'failure',
      stepType: 'recast',
      feedbackEn: `Watch out for negative words! Try saying "${spec.targetSentence}"`,
      feedbackKo: '부정하는 말이 들어가서 뜻이 달라졌어요. 레오의 감정을 긍정 문장으로 말해 보세요.',
      usedFallback: false,
      evaluatedBy: 'rule',
    };
  }

  // 2. Standalone core emotion word ("Worried.", "So worried.") -> prompt full sentence
  if (isStandaloneEmotionWord(words, spec.emotion)) {
    const sampleStarter = spec.id === 2 ? `I feel ${spec.emotion}.` : `I'm ${spec.emotion}.`;
    return {
      status: 'failure',
      stepType: 'recast',
      feedbackEn: `Good emotion word! Now say a full sentence like "${sampleStarter}"`,
      feedbackKo: '감정 단어를 잘 말했어요! 이제 "I\'m ..."이나 "I feel ..."을 넣어 문장으로 말해 볼까요?',
      usedFallback: false,
      evaluatedBy: 'rule',
    };
  }

  // 3. Clear valid Subject + Linking Verb + (optional intensifier/feeling) + Target Emotion Adjective
  if (!hasOtherEmotion && hasValidEmotionSentence(words, spec.emotion)) {
    return {
      status: 'success',
      feedbackEn: 'Great job! You expressed the feeling in a clear sentence!',
      feedbackKo: '정말 잘했어요! 감정을 영어 문장으로 멋지게 표현했어요!',
      usedFallback: false,
      evaluatedBy: 'rule',
    };
  }

  // 4. Explicit wrong word-form (e.g., "I worry.", "I'm worry.", "I'm surprise.") -> 3-step correction
  if (!hasCoreEmotion && hasWrongInflection) {
    return buildStepFailureFeedback(spec, failureCount, false, 'rule');
  }

  // 5. Missing linking verb with subject + target adjective (e.g., "I worried.", "I upset.") -> 3-step correction
  if (hasCoreEmotion && !hasAnyLinkingVerb && words.some((w) => SUBJECT_TOKENS.has(w))) {
    return buildStepFailureFeedback(spec, failureCount, false, 'rule');
  }

  // 6. Wrong distractor emotion without target emotion -> 3-step correction
  if (!hasCoreEmotion && hasOtherEmotion) {
    return buildStepFailureFeedback(spec, failureCount, false, 'rule');
  }

  return null;
}

export async function evaluateSpeakingFeedback(params: {
  missionId: unknown;
  transcript: unknown;
  failureCount: unknown;
}): Promise<SpeakingFeedbackResult> {
  const missionId = Number(params.missionId);
  const spec = SPEAKING_SPECS[missionId];
  if (!spec) {
    throw new Error('Invalid missionId');
  }

  const rawTranscript = typeof params.transcript === 'string' ? params.transcript.slice(0, 200).trim() : '';
  const failureCount = Math.max(
    0,
    Math.min(10, Number.isFinite(Number(params.failureCount)) ? Number(params.failureCount) : 0)
  );
  const normalized = normalizeSpeech(rawTranscript);
  const words = normalized.split(' ').filter(Boolean);

  // 1. Deterministic Rule-First Evaluation
  const ruleMatch = tryRuleFirstSpeaking(spec, normalized, failureCount);
  if (ruleMatch) {
    return ruleMatch;
  }

  // 2. Ambiguous or incorrect-form speech: ask Gemini to evaluate meaning, emotion word form, and grammar
  const aiResult = await callGeminiWithGuard(
    GEMINI_MODEL_CONFIG.speakingCandidates,
    async (ai, model, thinkingLevel) => {
      const response = await ai.models.generateContent({
        model,
        contents: `Target reference sentence for a 6th-grade Korean EFL learner role-playing Leo: "${spec.targetSentence}" (Required emotion adjective: "${spec.emotion}").
Speech recognition transcript: "${rawTranscript}"

Evaluate STRICTLY using ALL rules below. Do NOT auto-pass ungrammatical or wrong word forms:
1. WORD FORM ACCURACY: The student MUST use the exact emotion adjective "${spec.emotion}" (e.g., "worried" not "worry"/"worrying"; "surprised" not "surprise"/"surprising"; "excited" not "excite"/"exciting"). Wrong forms like "I worry.", "I'm worry.", "I'm surprise.", "I excite." MUST be "failure" with reason "wrong_form".
2. SENTENCE STRUCTURE (Subject + Linking Verb + Emotion Adjective): Must contain a valid subject (e.g., "I", "Leo", "He") AND a linking verb ("am/'m", "is", "are", "was", "were", "feel", "feels", "felt").
   - Missing linking verb (e.g., "I ${spec.emotion}.", "I worried.", "I surprised.", "I excited.", "I upset.") MUST be "failure" with reason "grammar_error".
   - Standalone emotion word or fragment without subject + linking verb (e.g., "${spec.emotion}", "so ${spec.emotion}") MUST be "failure" with reason "single_word".
3. MEANING & CONTEXT: Negated expressions (e.g., "I'm not ${spec.emotion}", "I don't feel ${spec.emotion}") MUST be "failure" with reason "negation". Wrong emotions or meanings that do not express Leo feeling "${spec.emotion}" MUST be "failure" with reason "other_emotion" or "unclear".
4. VALID VARIATIONS: Accept varied valid sentences that satisfy rules 1-3 (e.g., "I'm ${spec.emotion}.", "I am ${spec.emotion}.", "I feel ${spec.emotion}.", "I felt ${spec.emotion}.", "Leo feels ${spec.emotion}.") with or without intensifiers like "so", "very", or "really".`,
        config: {
          ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
          systemInstruction:
            'You strictly evaluate beginner (CEFR A1-A2) English speaking transcripts for 6th graders. Require correct emotion adjective form, Subject + Linking Verb (be/feel) + Emotion Adjective structure, positive polarity, and story-appropriate meaning. Never excuse wrong word forms like "I worry" or missing linking verbs like "I worried" as phonetic slips. Output strictly valid JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              outcome: {
                type: Type.STRING,
                description: 'Either "success" or "failure".',
              },
              reason: {
                type: Type.STRING,
                description: 'One of: ok, single_word, wrong_form, grammar_error, negation, other_emotion, unclear',
              },
            },
            required: ['outcome', 'reason'],
          },
        },
      });

      const parsed = parseJsonObject<{
        outcome?: string;
        reason?: string;
      }>(response.text);
      return parsed;
    }
  );

  if (aiResult.ok) {
    const { outcome, reason } = aiResult.data;
    if (outcome === 'success') {
      // Enforce mandatory rule prerequisites so AI can NEVER override missing grammar/word-form rules
      if (!passesMandatoryRulePrerequisites(words, spec.emotion)) {
        return buildStepFailureFeedback(spec, failureCount, false, 'rule');
      }
      return {
        status: 'success',
        feedbackEn: 'Great job! You expressed the feeling in a clear sentence!',
        feedbackKo: '정말 잘했어요! 감정을 영어 문장으로 멋지게 표현했어요!',
        usedFallback: false,
        evaluatedBy: 'ai',
      };
    }
    if (reason === 'single_word') {
      const sampleStarter = spec.id === 2 ? `I feel ${spec.emotion}.` : `I'm ${spec.emotion}.`;
      return {
        status: 'failure',
        stepType: 'recast',
        feedbackEn: `Good emotion word! Now say a full sentence like "${sampleStarter}"`,
        feedbackKo: '감정 단어를 잘 말했어요! 이제 "I\'m ..."이나 "I feel ..."을 넣어 문장으로 말해 볼까요?',
        usedFallback: false,
        evaluatedBy: 'ai',
      };
    }
    if (reason === 'negation') {
      return {
        status: 'failure',
        stepType: 'recast',
        feedbackEn: `Watch out for negative words! Try saying "${spec.targetSentence}"`,
        feedbackKo: '부정하는 말이 들어가서 뜻이 달라졌어요. 레오의 감정을 긍정 문장으로 말해 보세요.',
        usedFallback: false,
        evaluatedBy: 'ai',
      };
    }
    return buildStepFailureFeedback(spec, failureCount, false, 'ai');
  }

  // 3. Fallback when Gemini is unavailable
  return buildStepFailureFeedback(spec, failureCount, true, 'fallback');
}

// ---------------------------------------------------------------------------
// 2. Writing Reflection AI Feedback & PRD 6.3 Rule-Based Quick Check
// ---------------------------------------------------------------------------

interface SceneContext {
  id: string;
  title: string;
  koreanTitle: string;
  summary: string;
}

const SCENE_CONTEXTS: Record<string, SceneContext> = {
  'scene-bench': {
    id: 'scene-bench',
    title: 'Waiting on the Bench',
    koreanTitle: '벤치에서의 기다림',
    summary: 'Two hours passed with no reply. Leo sat on the bench and felt worried because his message was unread.',
  },
  'scene-desk': {
    id: 'scene-desk',
    title: 'Sitting Upset in Class',
    koreanTitle: '교실에서의 오해와 속상함',
    summary: 'Max laughed with other friends and did not look at Leo. Leo sat at his desk and felt upset about their friendship.',
  },
  'scene-phone': {
    id: 'scene-phone',
    title: 'The Broken Screen Revealed',
    koreanTitle: '깨진 화면과 놀라운 사실',
    summary: 'Max showed his broken black phone screen from soccer. Leo felt so surprised.',
  },
  'scene-walk': {
    id: 'scene-walk',
    title: 'Sweet Ice Cream & Bike Plan',
    koreanTitle: '아이스크림과 주말 약속',
    summary: 'Leo and Max walked home eating sweet ice cream and felt excited to ride bikes on the weekend.',
  },
};

export interface WritingFeedbackResult {
  praiseEn: string;
  praiseKo: string;
  hintEn: string;
  hintKo: string;
  usedFallback: boolean;
}

export function quickCheckWriting(rawSentence: string): WritingFeedbackResult {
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

export async function evaluateWritingFeedback(params: {
  sceneId: unknown;
  sentence: unknown;
}): Promise<WritingFeedbackResult> {
  const sceneId = typeof params.sceneId === 'string' ? params.sceneId : 'scene-walk';
  const scene = SCENE_CONTEXTS[sceneId] || SCENE_CONTEXTS['scene-walk'];
  const rawSentence = typeof params.sentence === 'string' ? params.sentence.slice(0, 300).trim() : '';

  if (!rawSentence || rawSentence.includes('___')) {
    return quickCheckWriting(rawSentence);
  }

  const aiResult = await callGeminiWithGuard(
    GEMINI_MODEL_CONFIG.writingCandidates,
    async (ai, model, thinkingLevel) => {
      const response = await ai.models.generateContent({
        model,
        contents: `Selected Story Scene: "${scene.title}" (${scene.koreanTitle}) — ${scene.summary}
Student's 1-Sentence Reflection: "${rawSentence}"

Provide brief, warm, elementary-friendly (6th grade, CEFR A1-A2) feedback following ALL rules:
1. Give ONE specific praise in 1 short, easy English sentence (praiseEn) and natural Korean (praiseKo) suitable for a Korean 6th grader (avoid stiff translationese or unnecessary English words in Korean).
2. If improvement helps, focus on ONE main point in 1 short English question/suggestion (hintEn) and natural Korean (hintKo):
   - If the scene explanation is missing (e.g. "I felt worried."), gently ask when they felt that way.
   - If there is a clear grammar/word-form slip (e.g. "I was surprise..." instead of "surprised"), point gently to the word position WITHOUT giving away the corrected word or rewriting the sentence.
   - If the sentence describes a different story scene than the selected one, gently ask if their sentence matches the scene they picked.
   - If the sentence is already clear and well-written, set hintEn and hintKo to "" (empty string).
3. NEVER provide the corrected word, NEVER rewrite the student's sentence, and keep English simple.`,
        config: {
          ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
          systemInstruction:
            'You are a warm, encouraging Korean elementary 6th-grade English teacher. Output strictly valid JSON matching the schema. Never rewrite or auto-correct the student sentence. Use natural, friendly Korean.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              praiseEn: {
                type: Type.STRING,
                description: 'One short, specific praise sentence in simple English.',
              },
              praiseKo: {
                type: Type.STRING,
                description: 'Warm, natural Korean praise for a 6th grader.',
              },
              hintEn: {
                type: Type.STRING,
                description: 'At most one short gentle self-correction hint in simple English, or empty string if none needed.',
              },
              hintKo: {
                type: Type.STRING,
                description: 'Natural Korean hint for hintEn, or empty string if hintEn is empty.',
              },
            },
            required: ['praiseEn', 'praiseKo', 'hintEn', 'hintKo'],
          },
        },
      });

      const parsed = parseJsonObject<{
        praiseEn?: string;
        praiseKo?: string;
        hintEn?: string;
        hintKo?: string;
      }>(response.text);

      if (!parsed.praiseEn || !parsed.praiseKo) {
        throw new Error('Incomplete AI JSON response');
      }

      return {
        praiseEn: parsed.praiseEn.trim(),
        praiseKo: parsed.praiseKo.trim(),
        hintEn: (parsed.hintEn || '').trim(),
        hintKo: (parsed.hintKo || '').trim(),
        usedFallback: false,
      };
    }
  );

  if (aiResult.ok) {
    return aiResult.data;
  }

  return quickCheckWriting(rawSentence);
}
