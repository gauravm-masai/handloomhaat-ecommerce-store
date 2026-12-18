import "server-only";
import { getDb } from "@/lib/db";
import { AiUnavailable, generate, generateImage, type Generate, type GenerateImage } from "./gemini";
import { decideFeature, featureSettingKey, PAUSE_SETTING_KEY, type FeatureId, type FeatureState } from "./registry";

/**
 * The only way a feature reaches Google Gemini. It checks the global pause, the
 * feature switch and the registry on every call, then uses the one adapter in
 * gemini.ts. If the settings cannot be read the answer is "off".
 */
export async function featureState(id: string): Promise<FeatureState> {
  try {
    const rows = await getDb().setting.findMany({ where: { key: { in: [PAUSE_SETTING_KEY, `ai.feature.${id}`] } }, select: { key: true, value: true } });
    const value = (key: string) => rows.find((r) => r.key === key)?.value;
    return decideFeature(id, { paused: value(PAUSE_SETTING_KEY), feature: value(`ai.feature.${id}`) }, process.env.AI_PAUSED === "1" || process.env.AI_PAUSED === "true");
  } catch {
    return "off";
  }
}

/** True when the feature may run now. The services call this first, so a paused feature takes no allowance and opens no photo. */
export async function aiAvailable(id: FeatureId): Promise<boolean> {
  return (await featureState(id)) === "on";
}

/** The text generator for one feature. It refuses to run if the feature is paused, off or not registered. */
export const generateFor =
  (id: FeatureId): Generate =>
  async (input) => {
    if (!(await aiAvailable(id))) throw new AiUnavailable(`AI feature ${id} is not available`);
    return generate(input);
  };

/** The picture generator for one feature, with the same checks. */
export const generateImageFor =
  (id: FeatureId): GenerateImage =>
  async (input) => {
    if (!(await aiAvailable(id))) throw new AiUnavailable(`AI feature ${id} is not available`);
    return generateImage(input);
  };

export { featureSettingKey };
