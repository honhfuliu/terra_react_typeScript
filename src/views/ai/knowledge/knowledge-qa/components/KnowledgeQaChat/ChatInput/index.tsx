import { useState } from 'react';
import { Button, Input } from 'antd';
import { BulbOutlined, SendOutlined } from '@ant-design/icons';
import styles from './index.module.less';
import { KnowledgeOption } from '@/service/knowledge.ts';

type ChatInputProps = {
  onSend: (question: string) => void; // 发送问题
  loading?: boolean; // 是否加载中
  KnowledgeInfo: KnowledgeOption | undefined;
  chatModelName: string;
};
const ChatInput = ({ onSend, loading, KnowledgeInfo, chatModelName }: ChatInputProps) => {
  const [value, setValue] = useState('');
  const handleSend = () => {
    const question = value.trim();
    if (!question || loading) {
      return;
    }
    onSend(question);
    setValue('');
  };
  return (
    <div className={styles.chatInput}>
      <div className={styles.contextBar}>
        <BulbOutlined className={styles.contextIcon} />
        <span className={styles.contextText}>
          当前知识库：<span className={styles.contextValue}>{KnowledgeInfo?.name}</span>
        </span>
        <span className={styles.contextDivider} />
        <span className={styles.contextText}>
          使用模型：<span className={styles.contextValue}>{chatModelName}</span>
        </span>
        {/*<DownOutlined className={styles.contextArrow} />*/}
      </div>

      <div className={styles.inputArea}>
        <Input.TextArea
          className={styles.textarea}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              handleSend();
            }
          }}
          placeholder="请输入您的问题..."
          autoSize={{ minRows: 2, maxRows: 6 }}
          variant="borderless"
        />

        <div className={styles.toolbar}>
          <span className={styles.hint}>
            Shift + Enter 换行
            <span className={styles.hintDivider}>|</span>
            Enter 发送
          </span>

          <div className={styles.actions}>
            <Button
              type="primary"
              className={styles.sendButton}
              icon={<SendOutlined />}
              loading={loading}
              disabled={!value.trim()}
              onClick={handleSend}
            >
              发送
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatInput;
