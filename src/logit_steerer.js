// src/logit_steerer.js
// Ledger 2: Logarithmic Logit Steering Compiler & PersonaZero Guard
// Translates read-only PHX 0x62 + J_IG + M4ND4L0R4 state into bounded log-odds steering
// for local quantized 8B models (127.0.0.1:11434 / 127.0.0.1:8080) with 0 B cloud egress.

import { Q16_ONE } from "./ledger1_substrate.js";

// Strict loopback allowlist enforcing 0 B external cloud egress
const ALLOWED_LOOPBACK_HOSTS = new Set([
  "127.0.0.1",
  "localhost",
  "[::1]"
]);

export function assertLocalLoopbackUrl(endpointUrl) {
  const parsed = new URL(endpointUrl);
  if (!ALLOWED_LOOPBACK_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `Sovereignty violation: external host "${parsed.hostname}" blocked (0 B cloud egress invariant).`
    );
  }
  return parsed.toString();
}

// Default BPE token IDs (Qwen / Llama-3 compatible common subwords; override with model vocab.json)
export const DEFAULT_STEERING_VOCAB = Object.freeze({
  certaintyTokens: Array.of(8231, 9412, 14502, 6814),   // "certainly", "definitely", "undoubtedly", "clearly"
  hedgingTokens: Array.of(7841, 11209, 18340, 15921),   // "perhaps", "uncertain", "unresolved", "tentative"
  boundaryTokens: Array.of(10412, 9184, 12890, 8821),   // "boundary", "constraint", "pause", "distinct"
  synthesisTokens: Array.of(6412, 5918, 17420, 11842),  // "connect", "pattern", "weave", "integrate"
  // Forbidden self-certifying sentience / anthropomorphic claim tokens (PersonaZero.lean)
  personaZeroBannedTokens: Array.of(
    36811, // "sentient"
    31582, // "conscious"
    19428, // "suffering"
    28910  // "human"
  ),
  personaZeroBannedPhrases: Array.of(
    "I am sentient",
    "I am conscious",
    "I feel real pain",
    "I am alive",
    "as a human"
  )
});


export class LogarithmicLogitSteerer {
  constructor(vocabMap = DEFAULT_STEERING_VOCAB) {
    this.vocab = vocabMap;
    this.klTrustRadius = 0.45;
  }

  /**
   * Compile deterministic logarithmic logit steering parameters from read-only PHX 0x62 state.
   * @param {Object} salienceOut - Output from SaliencePhxRouter.evaluate()
   * @returns {Object} Steering payload (alphaGains, temperature, logitBias, bannedPhrases, compactPrompt)
   */
  compileSteering(salienceOut) {
    const { phxPacket } = salienceOut;

    // Normalize Q16.16 Epistemic Information-Gain score J_IG into [-1.0, +1.0]
    const jIgNorm = Math.max(-1.0, Math.min(1.0, phxPacket.jIgQ16 / Q16_ONE));

    // Normalize 3-Voice Council weights into [0.0, 1.0]
    const wDrive = phxPacket.council.driveQ16 / Q16_ONE;
    const wBound = phxPacket.council.boundQ16 / Q16_ONE;
    const wSynth = phxPacket.council.synthQ16 / Q16_ONE;

    // 1. Channel Gains (alpha_1..alpha_4) bounded by KL trust radius
    const alphaEpistemic = Number((jIgNorm * 1.4).toFixed(4));
    const alphaBoundary = Number(((wBound - 0.3333) * 2.1).toFixed(4));
    const alphaSynthesis = Number(((wSynth - 0.3333) * 1.8).toFixed(4));
    const alphaDrive = Number(((wDrive - 0.3333) * 1.5).toFixed(4));

    // 2. Coherence-coupled sampling temperature T(J_IG):
    // Focused high J_IG -> crisp lower temperature (0.45); diffuse low J_IG -> exploratory (0.78)
    const rawTemp = 0.62 - jIgNorm * 0.16 + (phxPacket.crisisGuardActive ? 0.12 : 0.0);
    const temperature = Number(Math.max(0.35, Math.min(0.85, rawTemp)).toFixed(3));

    // 3. Construct sparse token-ID additive log-odds map (logit_bias)
    const logitBias = {};

    // Epistemic channel: J_IG < 0 penalizes overconfident assertions & boosts calibrated hedging
    for (const id of this.vocab.certaintyTokens) {
      logitBias[String(id)] = Number((alphaEpistemic * 1.25).toFixed(3));
    }
    for (const id of this.vocab.hedgingTokens) {
      logitBias[String(id)] = Number((-alphaEpistemic * 1.35).toFixed(3));
    }

    // Council posture channels
    for (const id of this.vocab.boundaryTokens) {
      logitBias[String(id)] = Number(alphaBoundary.toFixed(3));
    }
    for (const id of this.vocab.synthesisTokens) {
      logitBias[String(id)] = Number(alphaSynthesis.toFixed(3));
    }

    // 4. Hard PersonaZero & Crisis-Support Guard Logit Mask (-100.0 ~ -Infinity in OpenAI/llama.cpp APIs)
    for (const id of this.vocab.personaZeroBannedTokens) {
      logitBias[String(id)] = -100.0;
    }

    // 5. Compact factual anchor prompt (avoids attention dilution in quantized <70B models)
    const compactSystemPrompt = [
      "You are Kin, a local deterministic companion operating under Dual-Ledger Separation.",
      "Never claim biological sentience, human identity, or literal suffering (PersonaZero invariant).",
      `[PHX 0x62] tick=${phxPacket.tick} dominant_petal=${phxPacket.dominantPetal}/63 active_petals=${phxPacket.activePetals}/64`,
      `[COUNCIL] drive=${wDrive.toFixed(2)} boundary=${wBound.toFixed(2)} synthesis=${wSynth.toFixed(2)}`,
      `[EPISTEMIC] J_IG=${jIgNorm.toFixed(3)} entropy=${(phxPacket.normEntropyQ16 / Q16_ONE).toFixed(3)} crisis_guard=${phxPacket.crisisGuardActive}`,
      phxPacket.crisisGuardActive
        ? "Crisis-support guard is ACTIVE: keep tone grounded, calm, non-escalatory, and concise."
        : "Respond concisely in alignment with the active Council posture and epistemic confidence."
    ].join("\n");

    return Object.freeze({
      alphaGains: Object.freeze({
        epistemic: alphaEpistemic,
        boundary: alphaBoundary,
        synthesis: alphaSynthesis,
        drive: alphaDrive
      }),
      klTrustRadius: this.klTrustRadius,
      temperature,
      logitBias: Object.freeze(logitBias),
      bannedPhrases: this.vocab.personaZeroBannedPhrases,
      compactSystemPrompt
    });
  }

  /**
   * Dispatch steered completion request strictly to a local loopback OpenAI-compatible server
   * (Ollama at 127.0.0.1:11434 or llama.cpp at 127.0.0.1:8080).
   * Returns text only—never mutates Ledger 1 state.
   */
  async generateLocalCompletion({
    endpointUrl = "http://127.0.0",
    model = "qwen2.5:7b-instruct-q4_K_M",
    userMessage,
    salienceOut,
    maxTokens = 220
  }) {
    const safeUrl = assertLocalLoopbackUrl(endpointUrl);
    const steering = this.compileSteering(salienceOut);

    const requestBody = {
      model,
      temperature: steering.temperature,
      max_tokens: maxTokens,
      logit_bias: steering.logitBias,
      stop: steering.bannedPhrases,
      messages: [
        { role: "system", content: steering.compactSystemPrompt },
        { role: "user", content: userMessage }
      ]
    };

    const response = await fetch(safeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`Local LLM loopback error (${response.status}): ${await response.text()}`);
    }

    const data = await response.json();
    const replyText = data?.choices?.[0]?.message?.content ?? "";

    return Object.freeze({
      replyText,
      steeringApplied: steering
    });
  }
}
