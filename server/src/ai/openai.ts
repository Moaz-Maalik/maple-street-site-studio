import OpenAI from 'openai';
import type { Effort } from '../config';
import type { CreateResponse } from './assistant';

/**
 * The real model call, via OpenAI's Responses API (Chat Completions doesn't
 * allow function tools together with reasoning on current models).
 *
 * The key comes from configuration (OPENAI_API_KEY), never from code.
 * Stateless on purpose: `store: false`, and the encrypted reasoning items are
 * passed back to the model on each round instead of being kept by OpenAI.
 */
export function createOpenAICaller(options: { apiKey: string; model: string; effort: Effort }): CreateResponse {
  const client = new OpenAI({ apiKey: options.apiKey, timeout: 90_000, maxRetries: 2 });

  return (request) =>
    client.responses.create({
      model: options.model,
      instructions: request.instructions,
      input: request.input,
      tools: request.tools,
      tool_choice: 'auto',
      reasoning: { effort: options.effort },
      max_output_tokens: 16_000,
      store: false,
      include: ['reasoning.encrypted_content'],
    });
}

/** Map SDK errors to something the owner can act on. */
export function describeModelError(error: unknown): string {
  if (error instanceof OpenAI.AuthenticationError) {
    return 'The assistant’s API key was rejected. Check OPENAI_API_KEY in .env.';
  }
  if (error instanceof OpenAI.RateLimitError) {
    return 'The assistant is busy right now (or out of credit). Please try again in a minute.';
  }
  if (error instanceof OpenAI.APIConnectionError) {
    return 'Couldn’t reach the assistant. Check your internet connection and try again.';
  }
  if (error instanceof OpenAI.APIError) {
    return 'The assistant had a problem. Please try again.';
  }
  return 'Something went wrong with the assistant. Please try again.';
}
