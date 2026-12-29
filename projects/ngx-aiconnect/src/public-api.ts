// The public surface of ngx-aiconnect: AI Connect's client, connection and conversation as Angular signals.

export { AI_CONNECT, provideAiConnect } from './lib/provide-ai-connect';
export { AiConnection } from './lib/ai-connection';
export { injectAiChat, partsOf } from './lib/ai-chat';
export type {
  AiChat, AiChatOptions, ChatPart, ChatTurn, OpenExchange, PendingApproval, SavedChat, ToolActivity, ToolStatus, TurnStatus,
} from './lib/ai-chat';
