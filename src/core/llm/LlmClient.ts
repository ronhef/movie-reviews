export interface LlmRequest {
  /** Our instructions. */
  system: string;
  /** The text to work on. */
  user: string;
  /** The JSON schema that the answer has to follow. Without it, the answer is plain text. */
  schema?: object;
  /** 0 gives nearly the same answer every time. Higher is more varied. */
  temperature: number;
}

export interface LlmAnswer {
  /** Not checked: it can be broken JSON, or not follow the schema. */
  text: string;
  /** Of the prompt and the answer together. */
  tokens: number;
}

/** A language model. Replacing the provider means writing another class that implements this. */
export interface LlmClient {
  complete(request: LlmRequest): Promise<LlmAnswer>;
}
