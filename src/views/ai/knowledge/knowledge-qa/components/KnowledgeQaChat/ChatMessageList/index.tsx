import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Avatar, Button, Descriptions, Divider, Drawer, Empty, Spin, Tag } from 'antd';
import { FileTextOutlined, RobotOutlined, UserOutlined } from '@ant-design/icons';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import styles from './index.module.less';
import { getChatMessagePage } from '@/service/model.ts';
import type { ChatMessageDto } from '@/service/chat.ts';
import {
  getDocumentDetail,
  KnowledgeDocumentDetail,
  RagSource,
} from '@/service/knowledge.ts';
import { formatFileSize, formatNumber } from '@/utils/format.ts';
import { PaginationState } from '@/types/common.ts';
import { PAGINATION } from '@/constants';

type ChatMessageListProps = {
  sessionId: number | undefined;
  liveMessages: ChatMessageDto[]; // 本次发送的临时/流式消息
};

const ChatMessageList = ({ sessionId, liveMessages }: ChatMessageListProps) => {
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    current: PAGINATION.DEFAULT_PAGE_NUM,
    pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
    total: 0,
  });
  const [loading, setLoading] = useState(false); // 第一页加载中
  const [loadingMore, setLoadingMore] = useState(false); // 更早消息加载中
  const containerRef = useRef<HTMLDivElement>(null);
  // 滚动加载用：请求锁 / 前插前高度 / 是否需要保持位置 / 是否贴着底部
  const loadingMoreRef = useRef(false);
  const prevScrollHeightRef = useRef(0);
  const prependRef = useRef(false);
  const stickToBottomRef = useRef(true);

  // 查看详情抽屉：当前点击的引用来源与对应文档详情
  const [detailSource, setDetailSource] = useState<RagSource | null>(null);
  const [detail, setDetail] = useState<KnowledgeDocumentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // 已加载条数小于总数，说明还有更早的消息
  const hasMore = messages.length < pagination.total;

  // 加载第一页：页码固定为 1，避免翻页后触发重新加载
  const fetchChatMessages = useCallback(async () => {
    if (sessionId === undefined || sessionId === null) {
      setMessages([]);
      return;
    }
    stickToBottomRef.current = true;
    setLoading(true);
    try {
      const res = await getChatMessagePage({
        sessionId,
        pageNum: PAGINATION.DEFAULT_PAGE_NUM,
        pageSize: pagination.pageSize,
      });
      // 按 id 升序展示，保证用户问题在前、AI 回答在后
      setMessages([...(res.rows ?? [])].sort((a, b) => a.id - b.id));
      setPagination({
        current: PAGINATION.DEFAULT_PAGE_NUM,
        pageSize: pagination.pageSize,
        total: res.total ?? 0,
      });
    } catch (e) {
      console.error(e);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [sessionId, pagination.pageSize]);

  useEffect(() => {
    void fetchChatMessages();
  }, [fetchChatMessages]);

  // 滚动到顶部时加载更早的消息：后端按 id 倒序分页，页码 +1 即更早的一页
  const loadOlderMessages = useCallback(async () => {
    if (sessionId === undefined || sessionId === null) return;
    if (!hasMore || loadingMoreRef.current) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    const nextPage = pagination.current + 1;
    try {
      const res = await getChatMessagePage({
        sessionId,
        pageNum: nextPage,
        pageSize: pagination.pageSize,
      });
      // 按 id 升序前插，并按 id 去重（避免和已加载消息或流式消息重复）
      const existingIds = new Set(messages.map((m) => m.id));
      const older = [...(res.rows ?? [])]
        .sort((a, b) => a.id - b.id)
        .filter((m) => !existingIds.has(m.id));
      if (!older.length) return;
      // 记录前插前的高度，渲染后用「新高度 - 旧高度」把视口拉回原来的消息位置
      prevScrollHeightRef.current = containerRef.current?.scrollHeight ?? 0;
      prependRef.current = true;
      setMessages((prev) => [...older, ...prev]);
      setPagination((prev) => ({ ...prev, current: nextPage, total: res.total ?? prev.total }));
    } catch (e) {
      console.error(e);
    } finally {
      // 无论成功失败都要释放请求锁，否则后面再也不能加载
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, messages, pagination, sessionId]);

  // 滚动时顺便记录「是否贴着底部」：贴底才自动跟随新消息，否则保持用户当前阅读位置
  const handleScroll = () => {
    const container = containerRef.current;
    if (!container) return;
    const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    stickToBottomRef.current = distanceToBottom < 60;
    if (container.scrollTop < 20) void loadOlderMessages();
  };

  // 历史消息 + 本次流式消息；同一条消息（id 相同）只显示一次，临时占位消息继续保留
  const displayMessages = useMemo(() => {
    if (sessionId === undefined || sessionId === null) return liveMessages;
    return [...messages, ...liveMessages.filter((item) => !messages.some((m) => m.id === item.id))];
  }, [liveMessages, messages, sessionId]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (prependRef.current) {
      // 前插更早的消息后，补偿高度差，避免视口跳动或误触下一次加载
      container.scrollTop = container.scrollHeight - prevScrollHeightRef.current;
      prependRef.current = false;
      return;
    }
    if (stickToBottomRef.current) container.scrollTop = container.scrollHeight;
  }, [displayMessages]);

  // 打开抽屉时按文档 ID 查询详情；关闭或切换来源时清理上一次结果
  useEffect(() => {
    if (!detailSource) {
      setDetail(null);
      return;
    }
    let mounted = true;
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    getDocumentDetail(detailSource.documentId)
      .then((data) => {
        if (mounted) setDetail(data);
      })
      .catch((e) => {
        console.error(e);
        if (mounted) setDetailError('文档详情加载失败');
      })
      .finally(() => {
        if (mounted) setDetailLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [detailSource]);

  return (
    <div
      className={styles.messageList}
      ref={containerRef}
      onScroll={handleScroll}
      aria-label="聊天消息列表"
    >
      {loadingMore && <div className={styles.loadMoreHint}>加载更早消息...</div>}
      {loading ? (
        <div className={styles.listState}>
          <Spin description="消息加载中..." />
        </div>
      ) : (sessionId === undefined || sessionId === null) && liveMessages.length === 0 ? (
        <div className={styles.listState}>
          <Empty description="开始一条新对话" />
        </div>
      ) : displayMessages.length === 0 ? (
        <div className={styles.listState}>
          <Empty description="暂无消息" />
        </div>
      ) : (
        displayMessages.map((message) =>
          message.role === 'USER' ? (
            <div className={styles.userRow} key={message.id}>
              <div className={styles.userBubble}>{message.content}</div>
              <Avatar className={styles.userAvatar} icon={<UserOutlined />} />
            </div>
          ) : (
            <div className={styles.assistantRow} key={message.id}>
              <Avatar className={styles.assistantAvatar} icon={<RobotOutlined />} />
              <div className={styles.assistantCard}>
                <MarkdownRenderer content={message.content} />

                {!!message.sources?.length && (
                  <div className={styles.sourceSection}>
                    <div className={styles.sourceTitle}>
                      <FileTextOutlined />
                      <span>引用来源（{message.sources.length} 条）</span>
                    </div>

                    <div className={styles.sourceList}>
                      {message.sources.map((source, index) => (
                        <div className={styles.sourceItem} key={source.chunkId}>
                          <span className={styles.sourceIndex}>{index + 1}</span>
                          <div className={styles.sourceMain}>
                            <div className={styles.sourceMeta}>
                              <span className={styles.sourceName}>文档 {source.documentId}</span>
                              <Tag className={styles.sourceTag}>Chunk #{source.chunkIndex}</Tag>
                              <Tag className={styles.sourceTag}>
                                相似度 {source.similarity.toFixed(4)}
                              </Tag>
                            </div>
                            <div className={styles.sourceExcerpt}>{source.content}</div>
                          </div>
                          <Button
                            className={styles.detailButton}
                            size="small"
                            type="primary"
                            ghost
                            onClick={() => setDetailSource(source)}
                          >
                            查看详情
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ),
        )
      )}

      <Drawer
        title={detail?.fileName || (detailSource ? `文档 ${detailSource.documentId}` : '文档详情')}
        open={detailSource !== null}
        width={720}
        onClose={() => setDetailSource(null)}
      >
        {detailLoading && (
          <div className={styles.listState}>
            <Spin description="文档详情加载中..." />
          </div>
        )}
        {!detailLoading && detailError && (
          <Alert type="error" showIcon message={detailError} />
        )}
        {!detailLoading && detail && detailSource && (
          <>
            <Descriptions
              bordered
              size="small"
              column={2}
              items={[
                { key: 'id', label: '文档 ID', children: detail.id },
                { key: 'name', label: '文档名称', children: detail.fileName },
                { key: 'ext', label: '文件类型', children: detail.fileExt || '—' },
                { key: 'size', label: '文件大小', children: formatFileSize(detail.fileSize) },
                { key: 'knowledge', label: '所属知识库', children: detail.knowledgeName || '—' },
                { key: 'time', label: '更新时间', children: detail.updateTime || '—' },
                { key: 'pages', label: '页数', children: formatNumber(detail.pageCount) },
                { key: 'chunks', label: 'Chunk 数', children: formatNumber(detail.chunkCount) },
                {
                  key: 'status',
                  label: '处理状态',
                  span: 2,
                  children: (
                    <>
                      <Tag color={detail.parseStatus === 'SUCCESS' ? 'success' : 'default'}>
                        解析：{detail.parseStatusName || detail.parseStatus}
                      </Tag>
                      <Tag color={detail.chunkStatus === 'SUCCESS' ? 'success' : 'default'}>
                        切分：{detail.chunkStatusName || detail.chunkStatus}
                      </Tag>
                      <Tag color={detail.embeddingStatus === 'SUCCESS' ? 'success' : 'default'}>
                        向量化：{detail.embeddingStatusName || detail.embeddingStatus}
                      </Tag>
                    </>
                  ),
                },
              ]}
            />

            <Divider>引用 Chunk</Divider>
            <Descriptions
              bordered
              size="small"
              column={2}
              items={[
                { key: 'chunkId', label: 'Chunk ID', children: detailSource.chunkId },
                { key: 'documentId', label: '文档 ID', children: detailSource.documentId },
                { key: 'chunkIndex', label: 'Chunk 序号', children: detailSource.chunkIndex },
                {
                  key: 'similarity',
                  label: '相似度',
                  children: detailSource.similarity.toFixed(4),
                },
              ]}
            />
            <div className={styles.drawerChunk}>
              <MarkdownRenderer content={detailSource.content} />
            </div>
          </>
        )}
      </Drawer>
    </div>
  );
};

export default ChatMessageList;
