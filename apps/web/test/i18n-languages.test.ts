import { describe, it, expect } from "vitest";
import i18n, {
  LANGUAGE_OPTIONS,
  SUPPORTED_LANGUAGES,
} from "../src/i18n/index.js";

describe("Web App - i18n language registration", () => {
  it("registers a selector option and every namespace for each supported language", () => {
    const namespaces = i18n.options.ns as string[];
    for (const language of SUPPORTED_LANGUAGES) {
      expect(LANGUAGE_OPTIONS.map((option) => option.code)).toContain(language);
      for (const namespace of namespaces) {
        expect(i18n.hasResourceBundle(language, namespace)).toBe(true);
      }
    }
  });
});
