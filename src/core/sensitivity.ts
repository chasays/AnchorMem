export interface SensitivityScanResult {
  warnings: string[];
  hasSensitiveContent: boolean;
}

const PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  {
    label: "Detected email-like content.",
    pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  },
  {
    label: "Detected phone-like content.",
    pattern:
      /(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?){1}\d{3}[-.\s]?\d{4}\b/,
  },
  {
    label: "Detected API key-like token.",
    pattern:
      /\b(?:sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/,
  },
  {
    label: "Detected SSN-like number.",
    pattern: /\b\d{3}-\d{2}-\d{4}\b/,
  },
];

export function scanForSensitiveContent(text: string): SensitivityScanResult {
  const warnings = PATTERNS.filter(({ pattern }) => pattern.test(text)).map(
    ({ label }) => label,
  );

  return {
    warnings,
    hasSensitiveContent: warnings.length > 0,
  };
}
