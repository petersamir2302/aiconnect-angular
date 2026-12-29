// The public surface of ngx-aiconnect: AI Connect's client, connection and conversation as Angular signals.

export { AI_CONNECT, provideAiConnect } from './lib/provide-ai-connect';
export { AiConnection } from './lib/ai-connection';
export { injectAiChat } from './lib/ai-chat';
export type {
  AiChat, AiChatOptions, ChatTurn, PendingApproval, ToolActivity, ToolStatus, TurnStatus,
} from './lib/ai-chat';
