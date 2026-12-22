// STEP 6. The model only ever sees the saved report JSON, never raw HTML.
export const SUGGESTION_PROMPT_VERSION = 'v1';

export async function generateSuggestions(_report) {
  throw new Error('TODO: generateSuggestions not implemented yet');
}
