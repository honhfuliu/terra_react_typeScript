import { useCallback, useState } from 'react';
import { App } from 'antd';
import { CheckCircleFilled, RobotOutlined } from '@ant-design/icons';
import KnowledgeQaChat from '@/views/ai/knowledge/knowledge-qa/components/KnowledgeQaChat';
import KnowledgeQaSidebar from '@/views/ai/knowledge/knowledge-qa/components/KnowledgeQaSidebar';
import styles from './index.module.less';
import { KnowledgeOption, KnowledgeQaConfig, RagSessionRow } from '@/service/knowledge.ts';
import {
  CHAT_MESSAGE_ROLE,
  ChatMessageDto,
  RagStreamStartData,
  streamRagChatMessage,
} from '@/service/chat.ts';
import { formatNow } from '@/utils/date.ts';

const KnowledgeQA = () => {
  const { message } = App.useApp();
  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeOption>(); // 知识库选项
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false); // 侧边栏折叠状态
  const toggleSidebar = () => setSidebarCollapsed((prev) => !prev); // 切换侧边栏折叠状态
  const [loading, setLoading] = useState(false); // 对话请求中状态

  // 新对话尚未落库时为 true：此时 sessionId 为 null，发消息不携带会话 ID
  const [isNewChat, setIsNewChat] = useState(false);
  // 当前会话的消息：历史消息由列表组件加载，这里只保存本次发送的临时/流式消息
  const [liveMessages, setLiveMessages] = useState<ChatMessageDto[]>([]);
  // start 事件返回的新会话，用于插入侧边栏列表
  const [newSession, setNewSession] = useState<RagSessionRow | null>(null);
  // Chat 模型名称
  const [chatModelName, setChatModelName] = useState<string>('');

  // 对话请求参数
  const [config, setConfig] = useState<KnowledgeQaConfig>({
    sessionId: null,
    knowledgeId: null,
    modelId: null,
    topK: 5,
    similarityThreshold: 0.5,
    question: '',
  });

  // 知识库变更事件
  const onKnowledgeBaseChange = useCallback((value: KnowledgeOption) => {
    setKnowledgeBase(value);
    setConfig((prev) => ({ ...prev, knowledgeId: value.id }));
  }, []);
  // 对话模型变更事件
  const onModelChange = useCallback((modelId: number | undefined) => {
    if (modelId === undefined) return;
    setConfig((prev) => ({ ...prev, modelId }));
  }, []);
  // TopK 变更事件
  const onTopKChange = useCallback((topK: number) => {
    setConfig((prev) => ({ ...prev, topK }));
  }, []);
  // 相似度阈值变更事件
  const onSimilarityThresholdChange = useCallback((threshold: number) => {
    setConfig((prev) => ({ ...prev, similarityThreshold: threshold }));
  }, []);

  // 切换历史会话：重置本地流式消息
  const onSessionChange = useCallback((sessionId?: number) => {
    setConfig((prev) => ({ ...prev, sessionId: sessionId ?? null }));
    setIsNewChat(false);
    setLiveMessages([]);
  }, []);

  // 新建对话：只清空本地状态，不调用后端（懒创建，等第一条消息再创建会话）
  const onNewChat = useCallback(() => {
    setConfig((prev) => ({ ...prev, sessionId: null }));
    setIsNewChat(true);
    setLiveMessages([]);
    setNewSession(null);
  }, []);

  // Chat 模型名称变更事件
  const onChatModelNameChange = useCallback((modelName: string) => {
    console.log('modelName', modelName);
    setChatModelName(modelName);
  }, []);

  // 问题发送事件：走 RAG SSE 流式接口
  const onSend = useCallback(
    async (question: string) => {
      const now = formatNow();
      // 临时负数 ID：避免和后端真实 ID 冲突，收到 start/complete 后再替换
      const tempUserId = -Date.now();
      const tempAssistantId = tempUserId - 1;
      const tempMessage: ChatMessageDto = {
        id: tempUserId,
        content: question,
        role: CHAT_MESSAGE_ROLE.USER,
        modelId: null,
        modelName: null,
        providerName: null,
        createTime: now,
        sources: null,
      };
      const tempAnswer: ChatMessageDto = {
        ...tempMessage,
        id: tempAssistantId,
        role: CHAT_MESSAGE_ROLE.ASSISTANT,
        content: '',
      };

      // 先把用户问题和空的回复占位显示出来
      setLiveMessages((prev) => [...prev, tempMessage, tempAnswer]);
      setLoading(true);

      try {
        await streamRagChatMessage(
          { ...config, question },
          {
            onMessage(event) {
              if (event.type === 'start') {
                // 懒创建的核心：后端在 start 事件里才返回真正的 sessionId 和 title
                const data: RagStreamStartData = event.data;
                setConfig((prev) => ({ ...prev, sessionId: data.sessionId })); // 1) 更新当前会话 ID
                setIsNewChat(false);
                // 通过 props 通知侧栏：2) 把新会话插入历史列表并选中
                setNewSession({
                  sessionId: data.sessionId,
                  title: data.title,
                  updateTime: data.userMessage.createTime || now,
                });
                // 用后端落库的用户消息替换本地临时消息，避免后续历史接口返回重复数据
                setLiveMessages((prev) =>
                  prev.map((item) => (item.id === tempUserId ? data.userMessage : item)),
                );
                return;
              }
              if (event.type === 'chunk') {
                // 流式片段：追加到 AI 回复占位消息上
                const chunk = event.data;
                setLiveMessages((prev) =>
                  prev.map((item) =>
                    item.id === tempAssistantId ? { ...item, content: item.content + chunk } : item,
                  ),
                );
                return;
              }
              if (event.type === 'complete') {
                // 完整消息（含 sources）：替换占位消息
                setLiveMessages((prev) =>
                  prev.map((item) => (item.id === tempAssistantId ? event.data : item)),
                );
                setNewSession((prev) =>
                  prev ? { ...prev, updateTime: event.data.createTime || now } : prev,
                );
                return;
              }
              message.error(event.data || 'AI 回答失败');
            },
            onClose: () => setLoading(false),
            onError: (error) => {
              message.error(error.message);
              setLoading(false);
            },
          },
        );
      } catch (e) {
        console.error(e);
        message.error(e instanceof Error ? e.message : '请求失败');
      } finally {
        setLoading(false);
      }
    },
    [config, message],
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerIcon}>
          <RobotOutlined />
        </div>
        <div className={styles.headerText}>
          <h1 className={styles.title}>知识库问答</h1>
          <p className={styles.subtitle}>基于知识库内容进行智能问答</p>
        </div>

        <div className={styles.headerInfo}>
          <span className={styles.headerInfoItem}>
            <span className={styles.headerInfoLabel}>文档数量</span>
            <span className={styles.headerInfoValue}>{knowledgeBase?.documentCount}</span>
          </span>
          <span className={styles.headerInfoItem}>
            <span className={styles.headerInfoLabel}>Chunk 数量</span>
            <span className={styles.headerInfoValue}>{knowledgeBase?.chunkCount}</span>
          </span>
          <span className={styles.headerInfoItem}>
            <span className={styles.headerInfoLabel}>Embedding 模型</span>
            <span className={styles.headerInfoValue}>{knowledgeBase?.embeddingModelCode}</span>
          </span>
          <span className={styles.headerInfoItem}>
            <span className={styles.headerInfoLabel}>状态</span>
            <span className={styles.headerInfoStatus}>
              <CheckCircleFilled />
              已就绪
            </span>
          </span>
        </div>
      </header>

      <div className={`${styles.body} ${sidebarCollapsed ? styles.bodyCollapsed : ''}`}>
        <KnowledgeQaSidebar
          onKnowledgeBaseChange={onKnowledgeBaseChange}
          collapsed={sidebarCollapsed}
          onModelChange={onModelChange}
          onTopKChange={onTopKChange}
          onSimilarityThresholdChange={onSimilarityThresholdChange}
          onSessionChange={onSessionChange}
          activeSessionId={config.sessionId ?? undefined}
          isNewChat={isNewChat}
          newSession={newSession}
          onChatModelNameChange={onChatModelNameChange}
        />
        <main className={styles.mainArea} aria-label="问答区域">
          <KnowledgeQaChat
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={toggleSidebar}
            onSend={onSend}
            onNewChat={onNewChat}
            loading={loading}
            KnowledgeInfo={knowledgeBase}
            chatModelName={chatModelName}
            sessionId={config.sessionId ?? undefined}
            liveMessages={liveMessages}
          />
        </main>
      </div>
    </div>
  );
};

export default KnowledgeQA;
