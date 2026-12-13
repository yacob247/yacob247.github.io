/**
 * Attestation is an integration contract, not a fake CAPTCHA solver.
 * A sound deployment requires a participating relying party and reviewed protocol.
 */
export function attestationReadiness() {
  return {
    status: "integration-required",
    supported: false,
    reason: "No relying-party verifier or interoperable privacy-preserving attestation standard is configured.",
    safeguards: [
      "No browser fingerprint is generated or transmitted.",
      "No CAPTCHA, behavioural challenge or access control is bypassed.",
      "Any future proof must be explicit, origin-bound, short-lived and user-approved."
    ]
  };
}
