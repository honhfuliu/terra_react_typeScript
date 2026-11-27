import * as React from 'react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Alert, App, Button, Dropdown, Empty, Input, Spin, Table, Tabs, Tag } from 'antd';
import { AppDispatch, RootState } from '@/store';
import { delView } from '@/store/modules/tagView';
import { usePageKeepAlive } from '@/keepalive/KeepAliveContext';
import type { TableColumnsType } from 'antd';
import Icon from '@/components/Icon';
import {
  deleteDocument,
  getChunkPage,
  getDocumentDetail,
  getDocumentFile,
  getDocumentFileMarkdown,
  reparseDocument,
  ChunkRow,
  DocumentTask,
  KnowledgeDocumentDetail,
} from '@/service/knowledge.ts';
import { getFileNameFromDisposition } from '@/utils/download.ts';
import FilePreview from '@/components/FilePreview';
import { KNOWLEDGE_BASE_DETAIL_PATH } from '@/constants';
import { formatFileSize, formatNumber } from '@/utils/format';
import styles from './index.module.less';

// 状态颜色：SUCCESS 成功 / PENDING 待处理 / PROCESSING、RETRYING 处理中 / FAILED 失败
const STATUS_COLOR: Record<string, string> = {
  SUCCESS: 'success',
  PENDING: 'default',
  PROCESSING: 'processing',
  RETRYING: 'processing',
  FAILED: 'error',
};

const StatusTag: React.FC<{ status: string; label?: string }> = ({ status, label }) => (
  <Tag color={STATUS_COLOR[status] ?? 'default'}>{label || status || '—'}</Tag>
);

// 任务类型对应的中文名与图标
const TASK_TYPE_META: Record<string, { label: string; icon: string }> = {
  PARSE: { label: '解析', icon: 'mdi:file-search-outline' },
  CHUNK: { label: '切分', icon: 'mdi:auto-fix' },
  EMBEDDING: { label: '向量化', icon: 'mdi:vector-point' },
};

// 处理任务面板：展示解析 / 切分 / 向量化各任务的状态、重试次数与失败原因
const TaskPanel: React.FC<{ tasks: DocumentTask[] }> = ({ tasks }) => {
  if (!tasks?.length) return null;

  return (
    <div className={styles.taskPanel}>
      <div className={styles.taskPanelTitle}>处理任务</div>
      <div className={styles.taskList}>
        {tasks.map((task) => {
          const meta = TASK_TYPE_META[task.taskType] || {
            label: task.taskType,
            icon: 'mdi:circle-outline',
          };
          const failed = task.taskStatus === 'FAILED';
          const retried = task.retryCount > 0;

          return (
            <div
              key={task.id}
              className={`${styles.taskItem} ${failed ? styles.taskItemFailed : ''}`}
            >
              <div className={styles.taskItemHead}>
                <span className={styles.taskType}>
                  <Icon icon={meta.icon} size={16} />
                  {meta.label}
                </span>
                <StatusTag status={task.taskStatus} />
                {retried && (
                  <span className={styles.taskRetry}>
                    重试 {task.retryCount}/{task.maxRetryCount}
                  </span>
                )}
              </div>
              <div className={styles.taskTime}>
                <span>创建：{task.createTime || '—'}</span>
                <span>开始：{task.startTime || '—'}</span>
                <span>结束：{task.endTime || '—'}</span>
              </div>
              {failed && task.errorMessage && (
                <Alert
                  className={styles.taskError}
                  type="error"
                  showIcon
                  message="任务失败"
                  description={task.errorMessage}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// 原始文件预览：数据由父组件统一获取，预览与下载共用同一份 Blob，避免重复请求
const OriginalFilePreviewPane: React.FC<{
  fileBlob: Blob | undefined;
  fileName: string;
  fileLoading: boolean;
}> = ({ fileBlob, fileName, fileLoading }) => (
  <FilePreview file={fileBlob} fileName={fileName} loading={fileLoading} height={650} />
);

// 解析内容预览：按文档 id 获取 Markdown Blob，交给 FilePreview 渲染（不提供下载）
const ParsedContentPreviewPane: React.FC<{ docId: number; fileName: string }> = ({
  docId,
  fileName,
}) => {
  const [fileBlob, setFileBlob] = useState<Blob | undefined>();
  const [fileLoading, setFileLoading] = useState(false);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (!Number.isFinite(docId) || docId <= 0) {
      setFileBlob(undefined);
      return;
    }
    let mounted = true;
    setFileLoading(true);
    setFileBlob(undefined);
    setErrorText('');

    getDocumentFileMarkdown(docId)
      .then(async (res) => {
        if (!mounted) return;
        // blob 响应不经过拦截器的业务码校验：后端返回 JSON 错误时需手动解析 message
        const contentType = String(res.headers['content-type'] ?? '');
        if (contentType.includes('application/json')) {
          try {
            const errBody = JSON.parse(await res.data.text()) as { message?: string };
            if (mounted) setErrorText(errBody.message || '解析文档获取失败');
          } catch {
            if (mounted) setErrorText('解析文档获取失败');
          }
          return;
        }
        setFileBlob(res.data);
      })
      .catch((e) => {
        console.error('获取解析文档失败：', e);
        if (mounted) setErrorText('解析文档获取失败，请稍后重试');
      })
      .finally(() => {
        if (mounted) setFileLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [docId]);

  if (errorText) {
    return (
      <div className={styles.parseError}>
        <Alert type="warning" showIcon title={errorText} />
      </div>
    );
  }

  return <FilePreview file={fileBlob} fileName={fileName} loading={fileLoading} height={650} />;
};

// Chunk 内容：保留原始换行，默认折叠，可展开查看全文
const ChunkContent: React.FC<{ content: string }> = ({ content }) => {
  const [expanded, setExpanded] = useState(false);
  const collapsible = content.length > 160 || content.split('\n').length > 4;

  return (
    <div className={styles.chunkContentWrap}>
      <div className={expanded ? styles.chunkContentFull : styles.chunkContentCollapsed}>
        {content}
      </div>
      {collapsible && (
        <Button type="link" size="small" onClick={() => setExpanded((prev) => !prev)}>
          {expanded ? '收起' : '展开全文'}
        </Button>
      )}
    </div>
  );
};

// Chunk 列表：按文档 id 分页查询，支持内容模糊搜索
const ChunkListPane: React.FC<{ docId: number }> = ({ docId }) => {
  const [rows, setRows] = useState<ChunkRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    if (!Number.isFinite(docId) || docId <= 0) {
      setRows([]);
      setTotal(0);
      return;
    }
    let mounted = true;
    setLoading(true);
    getChunkPage({
      documentId: docId,
      pageNum,
      pageSize,
      content: keyword.trim() || undefined,
    })
      .then((res) => {
        if (!mounted) return;
        setRows(res.rows ?? []);
        setTotal(res.total ?? 0);
      })
      .catch((e) => {
        console.error('获取 Chunk 列表失败：', e);
        if (mounted) {
          setRows([]);
          setTotal(0);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [docId, pageNum, pageSize, keyword]);

  const columns: TableColumnsType<ChunkRow> = [
    {
      title: '序号',
      dataIndex: 'chunkIndex',
      width: 80,
      render: (index: number) => <span className={styles.chunkId}>{index}</span>,
    },
    {
      title: '分块内容',
      dataIndex: 'content',
      render: (content: string) => <ChunkContent content={content} />,
    },
    {
      title: 'Token 数',
      dataIndex: 'tokenCount',
      width: 100,
      render: (count: number) => formatNumber(count ?? 0),
    },
    {
      title: '页码',
      dataIndex: 'pageNumbers',
      width: 120,
      render: (pages: number[] | null) =>
        Array.isArray(pages) && pages.length > 0 ? pages.join('、') : '—',
    },
  ];

  return (
    <div className={styles.chunkPane}>
      <div className={styles.chunkToolbar}>
        <div className={styles.chunkIntro}>
          <span className={styles.chunkIntroTitle}>分块列表</span>
          <span className={styles.chunkIntroDesc}>共 {formatNumber(total)} 个分块</span>
        </div>
        <Input.Search
          className={styles.chunkSearch}
          placeholder="搜索分块内容"
          allowClear
          value={keyword}
          onChange={(e) => {
            setKeyword(e.target.value);
            setPageNum(1);
          }}
        />
      </div>
      <Table<ChunkRow>
        className={styles.chunkTable}
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={{
          current: pageNum,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${formatNumber(t)} 条`,
          onChange: (page, size) => {
            setPageNum(page);
            setPageSize(size);
          },
        }}
      />
    </div>
  );
};

const DocumentDetail: React.FC = () => {
  const { message, modal } = App.useApp();
  const { documentId } = useParams<{ documentId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch<AppDispatch>();
  const visitedViews = useSelector((state: RootState) => state.tagViews.visitedViews);
  const { aliveRef } = usePageKeepAlive();
  const docId = Number(documentId);

  const [detail, setDetail] = useState<KnowledgeDocumentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [reparsing, setReparsing] = useState(false);
  const [fileBlob, setFileBlob] = useState<Blob | undefined>();
  const [fileName, setFileName] = useState('');
  const [fileLoading, setFileLoading] = useState(false);

  // 按路径中的 id 查询文档基础信息
  useEffect(() => {
    if (!Number.isFinite(docId) || docId <= 0) {
      setDetail(null);
      return;
    }
    let mounted = true;
    setLoading(true);
    getDocumentDetail(docId)
      .then((data) => {
        if (mounted) setDetail(data);
      })
      .catch((e) => {
        console.error('获取文档详情失败：', e);
        if (mounted) setDetail(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [docId]);

  // 原始文件只请求一次，预览和下载共用这份 Blob，避免下载按钮重复调接口
  useEffect(() => {
    if (!Number.isFinite(docId) || docId <= 0) {
      setFileBlob(undefined);
      setFileName('');
      return;
    }
    let mounted = true;
    setFileLoading(true);
    setFileBlob(undefined);
    setFileName('');

    getDocumentFile(docId)
      .then((res) => {
        if (!mounted) return;
        const nameFromHeader = getFileNameFromDisposition(
          res.headers['content-disposition'] as string,
        );
        setFileName(nameFromHeader || '');
        setFileBlob(res.data);
      })
      .catch((e) => {
        console.error('获取原始文件失败：', e);
      })
      .finally(() => {
        if (mounted) setFileLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [docId]);

  // 关闭当前文档详情标签（含缓存），再跳转到目标页面
  const closeCurrentView = async (targetPath?: string) => {
    const currentPath = location.pathname;
    const currentView = visitedViews.find((view) => view.path === currentPath);
    if (currentView?.keepAlive) {
      await aliveRef.current?.destroy(currentPath);
    }
    dispatch(delView(currentPath));
    if (targetPath) {
      navigate(targetPath);
    } else {
      navigate(-1);
    }
  };

  const backToKnowledge = () => {
    void closeCurrentView(
      detail?.knowledgeId ? `${KNOWLEDGE_BASE_DETAIL_PATH}/${detail.knowledgeId}` : undefined,
    );
  };

  if (loading && !detail) {
    return (
      <div className={styles.emptyState}>
        <Spin description="文档信息加载中..." />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className={styles.emptyState}>
        <Empty description="文档不存在或已被删除">
          <Button type="primary" onClick={() => navigate(-1)}>
            返回
          </Button>
        </Empty>
      </div>
    );
  }

  const modelName = detail.embeddingModelName?.trim() || '—';
  const previewFileName = fileName || detail.fileName || '未知文件';
  // 解析结果固定用 .md 文件名，保证 FilePreview 选择 markdown 渲染器
  const parsedFileName = `${detail.fileName.replace(/\.[^./]+$/, '')}.md`;

  // 下载直接使用已获取的 Blob，不再重复请求接口
  const handleDownload = () => {
    if (!fileBlob) {
      void message.warning(fileLoading ? '文件正在加载，请稍候' : '文件不可用，无法下载');
      return;
    }
    const url = URL.createObjectURL(fileBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = previewFileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  // 重新解析：成功后关闭当前标签并返回知识库详情
  const handleReparse = async () => {
    if (reparsing) return;
    setReparsing(true);
    const hideLoading = message.loading('正在提交重新解析...', 0);
    try {
      await reparseDocument(docId);
      hideLoading();
      void message.success('已提交重新解析');
      await closeCurrentView(
        detail.knowledgeId ? `${KNOWLEDGE_BASE_DETAIL_PATH}/${detail.knowledgeId}` : undefined,
      );
    } catch (e) {
      hideLoading();
      console.error('重新解析失败：', e);
      void message.error('重新解析提交失败，请稍后重试');
    } finally {
      setReparsing(false);
    }
  };

  const handleDeleteDocument = () => {
    modal.confirm({
      title: '确认删除',
      content: `确定要删除「${detail.fileName}」吗？`,
      okText: '确定',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await deleteDocument(docId);
          void message.success('删除成功');
          // 删除成功后关闭当前标签并返回知识库详情
          await closeCurrentView(
            detail.knowledgeId ? `${KNOWLEDGE_BASE_DETAIL_PATH}/${detail.knowledgeId}` : undefined,
          );
        } catch (e) {
          console.error('删除文档失败：', e);
          void message.error('删除失败，请稍后重试');
        }
      },
    });
  };

  const moreMenuItems = [
    {
      key: 'reparse',
      icon: <Icon icon="mdi:file-refresh-outline" size={16} />,
      label: '重新解析',
    },
    { type: 'divider' as const },
    {
      key: 'delete',
      danger: true,
      icon: <Icon icon="mdi:trash-can-outline" size={16} />,
      label: '删除文档',
    },
  ];

  const handleMoreAction = ({ key }: { key: string }) => {
    if (key === 'reparse') void handleReparse();
    if (key === 'delete') handleDeleteDocument();
  };

  return (
    <div className={styles.layout}>
      <div>
        <Button
          type="link"
          icon={<Icon icon="mdi:arrow-left" size={16} />}
          onClick={backToKnowledge}
        >
          返回知识库
        </Button>
      </div>

      {/* 文档头部 */}
      <div className={styles.docHeader}>
        <div className={styles.docHeaderLeft}>
          <span className={styles.docFileIcon}>
            <Icon
              icon={detail.fileExt === 'pdf' ? 'mdi:file-pdf-box' : 'mdi:file-document-outline'}
              size={24}
            />
          </span>
          <div className={styles.docInfo}>
            <div className={styles.docTitleRow}>
              <h2 className={styles.docTitle}>{detail.fileName}</h2>
              <StatusTag status={detail.parseStatus} label={detail.parseStatusName} />
            </div>
            <div className={styles.docSubtitle}>
              <span>{detail.fileExt?.toUpperCase() || '文件'} 文件</span>
              <span>·</span>
              <span>{formatFileSize(detail.fileSize)}</span>
              <span>·</span>
              <span>所属知识库：{detail.knowledgeName}</span>
              <span>·</span>
              <span>更新时间：{detail.updateTime}</span>
            </div>
          </div>
        </div>
        <div className={styles.docHeaderActions}>
          <Button icon={<Icon icon="mdi:download-outline" size={16} />} onClick={handleDownload}>
            下载文件
          </Button>
          <Dropdown
            menu={{ items: moreMenuItems, onClick: handleMoreAction }}
            trigger={['click']}
            placement="bottomRight"
          >
            <Button type="text" icon={<Icon icon="mdi:dots-vertical" size={18} />} />
          </Dropdown>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className={styles.statRow}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>文档页数</span>
          <div className={styles.statValueRow}>
            <span className={styles.statIconWrap}>
              <Icon icon="mdi:file-document-outline" size={18} />
            </span>
            <span className={styles.statValue}>{detail.pageCount ?? 0} 页</span>
          </div>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Chunk 数量</span>
          <div className={styles.statValueRow}>
            <span className={styles.statIconWrap}>
              <Icon icon="mdi:auto-fix" size={18} />
            </span>
            <span className={styles.statValue}>{formatNumber(detail.chunkCount ?? 0)}</span>
          </div>
          <span className={styles.embedMeta}>
            切分状态：
            <StatusTag status={detail.chunkStatus} label={detail.chunkStatusName} />
          </span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>向量化状态</span>
          <div className={styles.statValueRow}>
            <StatusTag status={detail.embeddingStatus} label={detail.embeddingStatusName} />
          </div>
          <span className={styles.embedMeta}>{modelName}</span>
        </div>
      </div>

      {/* 处理任务：解析 / 切分 / 向量化状态 */}
      <TaskPanel tasks={detail.tasks} />

      {/* Tab 面板：原始文件 / 解析内容 / Chunk 列表暂未实现具体内容 */}
      <div className={styles.tabPanel}>
        <Tabs
          items={[
            {
              key: 'original',
              label: (
                <span className={styles.tabPaneTitle}>
                  <Icon icon="mdi:file-eye-outline" size={16} />
                  原始文件
                </span>
              ),
              children: (
                <OriginalFilePreviewPane
                  fileBlob={fileBlob}
                  fileName={previewFileName}
                  fileLoading={fileLoading}
                />
              ),
            },
            {
              key: 'parsed',
              label: (
                <span className={styles.tabPaneTitle}>
                  <Icon icon="mdi:file-document-outline" size={16} />
                  解析内容
                </span>
              ),
              children: <ParsedContentPreviewPane docId={docId} fileName={parsedFileName} />,
            },
            {
              key: 'chunks',
              label: (
                <span className={styles.tabPaneTitle}>
                  <Icon icon="mdi:auto-fix" size={16} />
                  Chunk 列表（{formatNumber(detail.chunkCount ?? 0)}）
                </span>
              ),
              children: <ChunkListPane docId={docId} />,
            },
          ]}
        />
      </div>

      {/* 底部 */}
      <div className={styles.bottomNav}>
        <span className={styles.bottomHint}>
          <Icon icon="mdi:information-outline" size={14} />
          {detail.knowledgeName} · 文档 ID：{detail.id}
        </span>
      </div>
    </div>
  );
};

export default DocumentDetail;
