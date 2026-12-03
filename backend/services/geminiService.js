const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const API_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

async function generateJson(prompt, schema) {
  if (!process.env.GEMINI_API_KEY) {
    const error = new Error('Gemini is not configured. Add GEMINI_API_KEY to the project root .env and restart the backend.');
    error.status = 503;
    throw error;
  }

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      model: MODEL,
      input: prompt,
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema }
    }),
    signal: AbortSignal.timeout(45000)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error?.message || `Gemini request failed with status ${response.status}.`;
    const error = new Error(message);
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }

  const output = (data.steps || [])
    .filter(step => step.type === 'model_output')
    .flatMap(step => step.content || [])
    .filter(part => part.type === 'text')
    .map(part => part.text || '')
    .join('\n');

  if (!output) {
    const error = new Error('Gemini returned an empty response. Please try again.');
    error.status = 502;
    throw error;
  }

  try { return JSON.parse(output); }
  catch {
    const error = new Error('Gemini returned a response that could not be read. Please try again.');
    error.status = 502;
    throw error;
  }
}

module.exports = { generateJson };