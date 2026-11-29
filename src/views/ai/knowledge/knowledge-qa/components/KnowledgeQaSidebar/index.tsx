import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Collapse, InputNumber, List, Select } from 'antd';
import {
  DownOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  MessageOutlined,
  RightOutlined,
  SlidersOutlined,
} from '@ant-design/icons';
import styles from './index.module.less';
import { ChatModelOption, getChatModelOptions } from '@/service/model.ts';
import {
  getKnowledgeOptions,
  getRagSessionPage,
  KnowledgeOption,
  RagSessionRow,
} from '@/service/knowledge.ts';
import { PaginationState } from '@/types/common.ts';
import { PAGINATION } from '@/constants';
import { formatConversationTime, parseDateTime } from '@/utils/date.ts';

type KnowledgeQaSidebarProps = {
  onKnowledgeBaseChange: (value: KnowledgeOption) => void; // 知识库变更事件
  collapsed?: boolean; // 是否折叠
  onModelChange: (modelId: number | undefined) => void; // 对话模型变更事件
  onTopKChange: (topK: number) => void; // TopK 变更事件
  onChatModelNameChange: (value: string) => void; // Chat 模型名称变更事件
  onSimilarityThresholdChange: (threshold: number) => void; // 相似度阈值变更事件
  onSessionChange: (sessionId: number | undefined) => void; // 会话变更事件
  activeSessionId?: number; // 当前选中的会话 ID（由页面统一控制）
  isNewChat?: boolean; // true 表示正在新建对话，此时不要自动选中历史会话
  newSession?: RagSessionRow | null; // start 事件创建的新会话，插入列表顶部
};

const KnowledgeQaSidebar = ({
  onKnowledgeBaseChange,
  collapsed = false,
  onModelChange,
  onTopKChange,
  onSimilarityThresholdChange,
  onSessionChange,
  onChatModelNameChange,
  activeSessionId,
  isNewChat = false,
  newSession,
}: KnowledgeQaSidebarProps) => {
  const [topK, setTopK] = useState<number>(5);
  const [similarityThreshold, setSimilarityThreshold] = useState<number>(0.5);
  // Chat 模型选项
  const [chatOptions, setChatOptions] = useState<ChatModelOption[]>([]);
  const [chatModel, setChatModel] = useState<React.Key>();

  const [knowledgeBaseOptions, setKnowledgeBaseOptions] = useState<KnowledgeOption[]>([]);
  const [knowledgeBase, setKnowledgeBase] = useState<React.Key>();
  const [ragSessionRows, setRagSessionRows] = useState<RagSessionRow[]>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    current: PAGINATION.DEFAULT_PAGE_NUM,
    pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
    total: 0,
  });
  const [loadingMore, setLoadingMore] = useState(false);

  // 滚动容器 ref：用来读取 scrollTop / scrollHeight / clientHeight
  const historyListRef = useRef<HTMLDivElement>(null);
  // 请求锁 ref：滚动事件会连续触发，用它保证同一时间只发一个请求
  const loadingMoreRef = useRef(false);
  // 用 ref 保存父组件传入的状态，避免 loadSessionPage 的闭包拿到旧值
  const activeSessionIdRef = useRef(activeSessionId);
  const isNewChatRef = useRef(isNewChat);
  const insertedSessionRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);
  useEffect(() => {
    isNewChatRef.current = isNewChat;
  }, [isNewChat]);

  // 当前已加载条数小于总数，说明还有下一页
  const hasMore = ragSessionRows.length < pagination.total;

  /**
   * 加载会话列表
   * @param pageNum 要加载的页码
   * @param append 是否追加到已有列表；false 表示重新加载第一页
   */
  const loadSessionPage = useCallback(
    async (pageNum: number, append: boolean) => {
      // 已经有一个分页请求在进行中，直接忽略本次触发
      if (loadingMoreRef.current) return;

      loadingMoreRef.current = true;
      setLoadingMore(true);
      try {
        const res = await getRagSessionPage({
          pageNum,
          pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
        });

        // append=true 时把新一页接到旧数据后面；否则整体替换
        setRagSessionRows((prev) => (append ? [...prev, ...res.rows] : res.rows));
        // 同步当前页码和总数，后续用它判断是否还有更多数据
        setPagination({
          current: pageNum,
          pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
          total: res.total,
        });

        // 首次加载且当前没有选中会话、也不是正在新建对话时，默认选中第一条
        if (
          !append &&
          res.rows.length > 0 &&
          activeSessionIdRef.current === undefined &&
          !isNewChatRef.current
        ) {
          onSessionChange(res.rows[0].sessionId);
        }
      } catch (e) {
        console.error(e);
      } finally {
        // 无论成功失败都要释放请求锁，否则后面再也不能加载
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    },
    [onSessionChange],
  );

  // 获取 Chat 模型选项
  useEffect(() => {
    const loadChatModelOptions = async () => {
      try {
        const res = await getChatModelOptions();
        setChatOptions(res);
        setChatModel(res[0].id);
      } catch (e) {
        console.error(e);
      }
    };
    const loadKnowledgeBaseOptions = async () => {
      try {
        const res = await getKnowledgeOptions();
        setKnowledgeBaseOptions(res);
        setKnowledgeBase(res[0].id);
      } catch (e) {
        console.error(e);
      }
    };
    // 页面初始化只加载第一页，后续页交给滚动触底加载
    void loadSessionPage(PAGINATION.DEFAULT_PAGE_NUM, false);
    void loadChatModelOptions();
    void loadKnowledgeBaseOptions();
  }, [loadSessionPage]);

  useEffect(() => {
    onModelChange(typeof chatModel === 'number' ? chatModel : undefined);
  }, [chatModel, onModelChange]);

  useEffect(() => {
    if (chatModel) {
      chatOptions.find((item) => {
        if (item.id === chatModel) {
          onChatModelNameChange(item.modelCode);
        }
      });
    }
  }, [chatModel, onChatModelNameChange]);

  useEffect(() => {
    onTopKChange(topK);
  }, [topK, onTopKChange]);

  useEffect(() => {
    onSimilarityThresholdChange(similarityThreshold);
  }, [similarityThreshold, onSimilarityThresholdChange]);

  useEffect(() => {
    if (knowledgeBase) {
      const selectedOption = knowledgeBaseOptions.find((item) => item.id === knowledgeBase);
      if (selectedOption) {
        onKnowledgeBaseChange(selectedOption);
      }
    }
  }, [knowledgeBase, knowledgeBaseOptions, onKnowledgeBaseChange]);
  // start 事件带回的新会话：插入列表顶部；同一会话后续更新只改内容，不重复插入
  useEffect(() => {
    if (!newSession) return;
    if (!insertedSessionRef.current.has(newSession.sessionId)) {
      insertedSessionRef.current.add(newSession.sessionId);
      setRagSessionRows((prev) =>
        prev.some((row) => row.sessionId === newSession.sessionId) ? prev : [newSession, ...prev],
      );
      setPagination((prev) => ({ ...prev, total: prev.total + 1 }));
      return;
    }
    setRagSessionRows((prev) =>
      prev.map((row) => (row.sessionId === newSession.sessionId ? newSession : row)),
    );
  }, [newSession]);

  /**
   * 滚动触底加载
   * scrollHeight: 内容总高度；scrollTop: 已滚过高度；clientHeight: 可视区域高度
   * 三者相减得到“距离底部的距离”，小于 20px 时提前加载下一页，体验更顺滑
   */
  const handleHistoryScroll = () => {
    // 通过 ref 拿到滚动容器，读取三个关键尺寸
    const container = historyListRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;

    if (hasMore && !loadingMoreRef.current && distanceToBottom < 20) {
      // current 是已加载到的页码，所以下一页是 current + 1
      void loadSessionPage(pagination.current + 1, true);
    }
  };

  return (
    <aside className={`${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ''}`}>
      <div className={styles.content}>
        <section className={styles.section}>
          <div className={styles.sectionTitle}>知识库选择</div>
          <Select
            className={styles.selectControl}
            value={knowledgeBase}
            onChange={(value) => {
              setKnowledgeBase(value);
            }}
            options={knowledgeBaseOptions.map((item) => ({
              value: item.id,
              label: item.name,
            }))}
          />
        </section>

        <section className={styles.section}>
          <div className={styles.sectionTitle}>Chat 模型选择</div>
          <Select
            className={styles.selectControl}
            value={chatModel}
            onChange={setChatModel}
            options={chatOptions.map((item) => ({
              value: item.id,
              label: item.modelCode,
            }))}
          />
        </section>

        <Collapse
          className={styles.paramCollapse}
          ghost
          defaultActiveKey={['retrieval']}
          expandIcon={({ isActive }) =>
            isActive ? (
              <DownOutlined className={styles.paramCollapseIcon} />
            ) : (
              <RightOutlined className={styles.paramCollapseIcon} />
            )
          }
          items={[
            {
              key: 'retrieval',
              label: (
                <span className={styles.paramHeader}>
                  <SlidersOutlined className={styles.paramHeaderIcon} />
                  <span className={styles.paramHeaderText}>检索参数</span>
                </span>
              ),
              children: (
                <div className={styles.paramBody}>
                  <div className={styles.paramRow}>
                    <span className={styles.paramLabel}>TopK</span>
                    <InputNumber
                      aria-label="TopK"
                      className={styles.paramInput}
                      min={1}
                      step={1}
                      controls={true}
                      value={topK}
                      onChange={(value) => setTopK(value ?? 1)}
                    />
                  </div>

                  <div className={styles.paramRow}>
                    <span className={styles.paramLabel}>相似度阈值</span>
                    <InputNumber
                      aria-label="相似度阈值"
                      className={styles.paramInput}
                      min={0.1}
                      max={1}
                      step={0.01}
                      precision={2}
                      controls={true}
                      value={similarityThreshold}
                      onChange={(value) =>
                        setSimilarityThreshold(Math.min(1, Math.max(0.1, value ?? 0.1)))
                      }
                    />
                  </div>
                </div>
              ),
            },
          ]}
        />

        <section className={styles.historyCard}>
          <div className={styles.historyHeader}>
            <HistoryOutlined />
            <span>历史会话</span>
            <span className={styles.historyCount}>{pagination.total}</span>
          </div>

          {/* 这个 div 才是真正的滚动容器，滚动时检查是否触底 */}
          <div className={styles.historyList} ref={historyListRef} onScroll={handleHistoryScroll}>
            <List
              rowKey="sessionId"
              dataSource={ragSessionRows}
              split={false}
              renderItem={(item) => (
                <List.Item
                  className={`${styles.historyItem} ${
                    item.sessionId === activeSessionId ? styles.historyItemActive : ''
                  }`}
                  onClick={() => onSessionChange(item.sessionId)}
                >
                  <MessageOutlined className={styles.historyItemIcon} />
                  <span className={styles.historyItemTitle}>{item.title}</span>
                  <span className={styles.historyItemTime}>
                    {formatConversationTime(parseDateTime(item.updateTime))}
                  </span>
                </List.Item>
              )}
            />

            {/* 简单的加载反馈：请求中 / 已加载全部 */}
            {loadingMore && <div className={styles.historyStatus}>加载中...</div>}
            {!hasMore && ragSessionRows.length > 0 && (
              <div className={styles.historyStatus}>没有更多了</div>
            )}
          </div>
        </section>
      </div>

      <div className={styles.footer}>
        <InfoCircleOutlined />
        <span>检索参数将影响回答相关性</span>
      </div>
    </aside>
  );
};

export default KnowledgeQaSidebar;
