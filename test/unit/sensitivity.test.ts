import { describe, expect, it } from "vitest";
import { scanForSensitiveContent } from "../../src/core/sensitivity.js";

describe("scanForSensitiveContent", () => {
  it("flags email, phone, api token and ssn patterns", () => {
    const result = scanForSensitiveContent(
      "Email me at test@example.com or call 415-555-1212. Token sk-1234567890abcdefghijkl and SSN 123-45-6789.",
    );

    expect(result.hasSensitiveContent).toBe(true);
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        "Detected email-like content.",
        "Detected phone-like content.",
        "Detected API key-like token.",
        "Detected SSN-like number.",
      ]),
    );
  });
});
