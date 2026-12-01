export function readConfig(env=process.env) {
  const provider=env.GUIDESCREEN_PROVIDER || 'gemini';
  if(!['gemini','openai'].includes(provider))throw new Error('GUIDESCREEN_PROVIDER must be gemini or openai.');
  return {provider,
    key:provider==='gemini'?env.GEMINI_API_KEY:env.OPENAI_API_KEY,
    model:provider==='gemini'?env.GEMINI_MODEL:env.OPENAI_MODEL,
    base:provider==='gemini'?'https://generativelanguage.googleapis.com/v1beta':env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    vision:env.GUIDESCREEN_VISION==='true'};
}
