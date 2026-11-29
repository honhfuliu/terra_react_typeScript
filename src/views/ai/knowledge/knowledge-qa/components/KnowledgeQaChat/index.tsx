import { Button } from 'antd';
import {
  BookOutlined,
  ClusterOutlined,
  DeleteOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import ChatInput from './ChatInput';
import ChatMessageList from './ChatMessageList';
import styles from './index.module.less';
import type { ChatMessageDto } from '@/service/chat.ts';
import { KnowledgeOption } from '@/service/knowledge.ts';

type KnowledgeQaChatProps = {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onSend: (question: string) => void;
  onNewChat: () => void; // 新建对话（懒创建，不请求后端）
  loading?: boolean;
  sessionId?: number | undefined;
  KnowledgeInfo: KnowledgeOption | undefined;
  chatModelName: string;
  liveMessages: ChatMessageDto[]; // 本次会话的临时/流式消息
};

const KnowledgeQaChat = ({
  sidebarCollapsed,
  onToggleSidebar,
  onSend,
  onNewChat,
  loading,
  sessionId,
  KnowledgeInfo,
  liveMessages,
  chatModelName,
}: KnowledgeQaChatProps) => {
  return (
    <div className={styles.chat}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <Button
            type="text"
            className={styles.sidebarToggleButton}
            icon={sidebarCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? '展开侧边栏' : '折叠侧边栏'}
            title={sidebarCollapsed ? '展开侧边栏' : '折叠侧边栏'}
          />

          <div className={styles.headerMeta}>
            <span className={styles.headerIcon}>
              <BookOutlined />
            </span>
            <span className={styles.headerTitle}>{KnowledgeInfo?.name}</span>
            <span className={styles.divider} />
            <span className={styles.modelIcon}>
              <ClusterOutlined />
            </span>
            <span className={styles.modelName}>{chatModelName}</span>
          </div>
        </div>

        <div className={styles.headerActions}>
          <Button className={styles.newChatButton} icon={<PlusOutlined />} onClick={onNewChat}>
            新建对话
          </Button>
          <Button className={styles.clearChatButton} icon={<DeleteOutlined />}>
            清空对话
          </Button>
        </div>
      </header>

      <div className={styles.body}>
        <ChatMessageList sessionId={sessionId} liveMessages={liveMessages} />
      </div>
      <footer className={styles.footer}>
        <ChatInput
          onSend={onSend}
          loading={loading}
          KnowledgeInfo={KnowledgeInfo}
          chatModelName={chatModelName}
        />
      </footer>
    </div>
  );
};

export default KnowledgeQaChat;
