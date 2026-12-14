import { describe, expect, it } from "vitest";
import { FEATURE_IDS } from "../src/data/featureDiscovery";
import { getFeatureRevealMessage, getFeatureRevealSummary } from "../src/systems/featureDiscovery";

describe("feature reveal summary", () => {
  it("keeps one reveal's explanation and lists batches briefly", () => {
    const [first, second, third] = FEATURE_IDS;
    expect(getFeatureRevealSummary([])).toBe("");
    expect(getFeatureRevealSummary([first!])).toBe(getFeatureRevealMessage(first!));
    expect(getFeatureRevealSummary([first!, second!])).toMatch(/^New features: [^,]+ and [^,]+\.$/);
    const batch = getFeatureRevealSummary([first!, second!, third!]);
    expect(batch).toMatch(/^New features: .+, .+ and .+\.$/);
    expect(batch.length).toBeLessThan([first!, second!, third!].map(getFeatureRevealMessage).join(" ").length);
  });
});
