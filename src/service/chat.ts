import { fetchEventSource } from '@microsoft/fetch-event-source';

import { getAuthHeaders, handleForbidden, handleUnauthorized } from '@/utils/requestAuth.ts';
import { HTTP } from '@/constants';
import { KnowledgeQaConfig, RagSource } from '@/service/knowledge.ts';

// 发送对话消息入参（sessionId 为 null 时表示新建会话）
export type SendChatParams = {
  modelId: number;
  sessionId: number | null;
  message: string;
};

// 消息角色（与后端 AiChatMessageRole 枚举保持一致）
export const CHAT_MESSAGE_ROLE = {
  USER: 'USER',
  ASSISTANT: 'ASSISTANT',
} as const;

export type ChatMessageRole = (typeof CHAT_MESSAGE_ROLE)[keyof typeof CHAT_MESSAGE_ROLE];

// 对话消息（后端返回）
export type ChatMessageDto = {
  id: number;
  content: string;
  role: ChatMessageRole;
  modelId: number | null;
  modelName: string | null;
  providerName: string | null;
  createTime: string;
  sessionId?: number;
  // 知识库问答消息的引用来源（AI 消息有，用户消息为 null）
  sources?: RagSource[] | null;
};

// 发送对话消息返回
export type SendChatResult = {
  sessionId: number;
  title: string;
  userMessage: ChatMessageDto;
  assistantMessage: ChatMessageDto;
};

/**
 * AI 流式事件
 */
export interface AiChatStreamEvent<T = unknown> {
  type: 'start' | 'chunk' | 'complete' | 'error';
  data: T;
}

// RAG 流式事件：start 带回会话 ID/标题和已落库的用户消息，chunk 是文本片段，complete 是完整 AI 消息
export type RagStreamStartData = {
  sessionId: number;
  title: string;
  userMessage: ChatMessageDto;
};

export type RagStreamEvent =
  | { type: 'start'; data: RagStreamStartData }
  | { type: 'chunk'; data: string }
  | { type: 'complete'; data: ChatMessageDto }
  | { type: 'error'; data: string };

export interface RagStreamCallbacks {
  onMessage: (event: RagStreamEvent) => void;
  onClose?: () => void;
  onError?: (error: Error) => void;
}

// 流式聊天请求参数
export type StreamChatParams = SendChatParams & {
  signal?: AbortSignal;
};

// 流式聊天回调
export interface StreamChatCallbacks {
  onMessage: (event: AiChatStreamEvent) => void;
  onClose?: () => void;
  onError?: (error: Error) => void;
}

// AI 流式聊天
export const streamChatMessage = async (data: StreamChatParams, callbacks: StreamChatCallbacks) => {
  const baseURL = import.meta.env.VITE_API_BASE_URL;
  await fetchEventSource(`${baseURL}/ai/chat/stream`, {
    method: 'POST',
    openWhenHidden: true,
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      sessionId: data.sessionId,
      modelId: data.modelId,
      message: data.message,
    }),
    signal: data.signal,
    // 建立连接后检查响应
    async onopen(response) {
      if (response.status === HTTP.UNAUTHORIZED) {
        handleUnauthorized();
        throw new Error('登录已失效');
      }
      if (response.status === HTTP.FORBIDDEN) {
        handleForbidden();
        throw new Error('没有权限访问该资源');
      }
      if (!response.ok) {
        throw new Error(`请求失败：${response.status}`);
      }
      const contentType = response.headers.get('content-type');
      if (!contentType?.includes('text/event-stream')) {
        throw new Error('响应类型不是 SSE');
      }
    },

    // 接收 SSE 消息
    onmessage(message) {
      if (!message.data) return;
      try {
        const eventData = JSON.parse(message.data) as AiChatStreamEvent;
        if (message.event && message.event !== eventData.type) {
          throw new Error('SSE 事件类型不一致');
        }
        callbacks.onMessage(eventData);
      } catch (error) {
        console.error('SSE 事件解析失败：', error);
      }
    },

    // 连接正常关闭
    onclose() {
      callbacks.onClose?.();
    },

    // 请求异常
    onerror(error) {
      const requestError = error instanceof Error ? error : new Error('AI 流式请求失败');
      callbacks.onError?.(requestError);
      // 抛出异常，停止自动重试
      throw requestError;
    },
  });
};

// RAG 流式聊天
export const streamRagChatMessage = async (
  data: KnowledgeQaConfig,
  callbacks: RagStreamCallbacks,
) => {
  const baseURL = import.meta.env.VITE_API_BASE_URL;
  await fetchEventSource(`${baseURL}/ai/rag/stream`, {
    method: 'POST',
    openWhenHidden: true,
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      // 新会话（sessionId 为 null）时不携带该字段，由后端在 start 事件中分配 ID
      ...(data.sessionId !== null ? { sessionId: data.sessionId } : {}),
      modelId: data.modelId,
      knowledgeId: data.knowledgeId,
      topK: data.topK,
      similarityThreshold: data.similarityThreshold,
      question: data.question,
    }),
    // RAG 连接后检查响应类型
    async onopen(response) {
      if (response.status === HTTP.UNAUTHORIZED) {
        handleUnauthorized();
        throw new Error('登录已失效');
      }
      if (response.status === HTTP.FORBIDDEN) {
        handleForbidden();
        throw new Error('没有权限访问该资源');
      }
      if (!response.ok) {
        throw new Error(`请求失败：${response.status}`);
      }
      const contentType = response.headers.get('content-type');
      if (!contentType?.includes('text/event-stream')) {
        throw new Error('响应类型不是 SSE');
      }
    },
    // 接收 RAG SSE 消息
    onmessage(message) {
      if (!message.data) return;
      try {
        const eventData = JSON.parse(message.data) as RagStreamEvent;
        if (message.event && message.event !== eventData.type) {
          throw new Error('SSE 事件类型不一致');
        }
        callbacks.onMessage(eventData);
      } catch (error) {
        console.error('SSE 事件解析失败：', error);
      }
    },

    // 连接正常关闭
    onclose() {
      callbacks.onClose?.();
    },

    // 请求异常
    onerror(error) {
      const requestError = error instanceof Error ? error : new Error('AI 流式请求失败');
      callbacks.onError?.(requestError);
      // 抛出异常，停止自动重试
      throw requestError;
    },
  });
};
