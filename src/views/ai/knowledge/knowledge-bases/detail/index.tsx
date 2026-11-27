import * as React from 'react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  App,
  Breadcrumb,
  Button,
  Col,
  Empty,
  Input,
  Popconfirm,
  Row,
  Space,
  Spin,
  Table,
  TableColumnsType,
} from 'antd';
import Icon from '@/components/Icon';
import { DICT_TYPE, PAGINATION } from '@/constants';
import KnowledgeFormModal from '../components/KnowledgeFormModal';
import {
  deleteDocument,
  getDocumentPage,
  getKnowledgeDetail,
  KnowledgeDocumentRow,
  uploadDocument,
} from '@/service/knowledge.ts';
import { KNOWLEDGE_BASE_LIST_PATH } from '@/constants';
import { formatFileSize, formatNumber } from '@/utils/format';
import { KnowledgeRow } from '@/service/knowledge.ts';
import styles from '../index.module.less';
import { useDict } from '@/hooks/useDict.ts';
import DictTag from '@/components/DictTag';
import FileUpload from '@/components/FileUpload';
import { AppDispatch, RootState } from '@/store';
import { delView } from '@/store/modules/tagView';
import { usePageKeepAlive } from '@/keepalive/KeepAliveContext';

// 文档解析 / 向量化状态样式（PENDING 待处理 / PROCESSING 处理中 / RETRYING 重试中 / SUCCESS 成功 / FAILED 失败）
const DOC_STATUS_CLASS_MAP: Record<string, string> = {
  PENDING: styles.statusDisabled,
  PROCESSING: styles.docParsing,
  RETRYING: styles.docParsing,
  SUCCESS: styles.docReady,
  FAILED: styles.docFailed,
};
// 文档详情页路径
const KNOWLEDGE_DOCUMENT_DETAIL_PATH = '/ai/knowledge/knowledge-bases/document/detail';

const KnowledgeRowsDetail: React.FC = () => {
  const statusOptions = useDict(DICT_TYPE.SYS_STATUS); // 状态
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch<AppDispatch>();
  const visitedViews = useSelector((state: RootState) => state.tagViews.visitedViews);
  const { aliveRef } = usePageKeepAlive();
  const params = useParams();

  // 编辑弹窗
  const [editOpen, setEditOpen] = useState(false);
  // 详情接口数据
  const [detail, setDetail] = useState<KnowledgeRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  // 详情页内编辑后的最新数据
  const [updatedBase, setUpdatedBase] = useState<KnowledgeRow | null>(null);
  // 文档列表（服务端分页）
  const [docs, setDocs] = useState<KnowledgeDocumentRow[]>([]);
  const [docTotal, setDocTotal] = useState(0);
  const [docLoading, setDocLoading] = useState(false);
  const [docKeywordInput, setDocKeywordInput] = useState('');
  const [docKeyword, setDocKeyword] = useState('');
  const [docPage, setDocPage] = useState<number>(PAGINATION.DEFAULT_PAGE_NUM);
  // 刷新版本号（上传成功后递增以重新拉取）
  const [docRefreshVersion, setDocRefreshVersion] = useState(0);

  // 通过 ?id= 获取当前知识库
  const baseId = Number(params.id);

  // 查询知识库详情
  useEffect(() => {
    if (!Number.isFinite(baseId) || baseId <= 0) {
      setDetail(null);
      return;
    }
    let mounted = true;
    setDetailLoading(true);
    setDetail(null);
    getKnowledgeDetail(baseId)
      .then((data) => {
        if (mounted) setDetail(data);
      })
      .catch((e) => {
        console.error('获取知识库详情失败：', e);
      })
      .finally(() => {
        if (mounted) setDetailLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [baseId]);

  const base = updatedBase?.id === baseId ? updatedBase : detail;

  // 分页查询文档列表
  useEffect(() => {
    if (!Number.isFinite(baseId) || baseId <= 0) {
      setDocs([]);
      setDocTotal(0);
      return;
    }
    let mounted = true;
    setDocLoading(true);
    getDocumentPage({
      knowledgeId: baseId,
      fileName: docKeyword || undefined,
      pageNum: docPage,
      pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
    })
      .then((data) => {
        if (!mounted) return;
        setDocs(data?.rows ?? []);
        setDocTotal(data?.total ?? 0);
      })
      .catch((e) => {
        console.error('获取文档列表失败：', e);
      })
      .finally(() => {
        if (mounted) setDocLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [baseId, docKeyword, docPage, docRefreshVersion]);

  // 上传成功后刷新文档列表
  const handleUploadSuccess = () => {
    message.success('文档上传成功');
    setDocPage(PAGINATION.DEFAULT_PAGE_NUM);
    setDocRefreshVersion((version) => version + 1);
  };

  // 文档搜索
  const handleDocSearch = () => {
    setDocKeyword(docKeywordInput.trim());
    setDocPage(PAGINATION.DEFAULT_PAGE_NUM);
  };

  // 文档重置：清空筛选并强制刷新列表
  const handleDocReset = () => {
    setDocKeywordInput('');
    setDocKeyword('');
    setDocPage(PAGINATION.DEFAULT_PAGE_NUM);
    setDocRefreshVersion((version) => version + 1);
  };

  // 删除文档
  const handleDeleteDoc = async (record: KnowledgeDocumentRow) => {
    try {
      await deleteDocument(record.id);
      message.success('删除成功');
      // 当前页仅剩这一条时回退到上一页
      if (docs.length === 1 && docPage > PAGINATION.DEFAULT_PAGE_NUM) {
        setDocPage(docPage - 1);
      }
      setDocRefreshVersion((version) => version + 1);
    } catch (e) {
      console.error('删除文档失败：', e);
    }
  };
  // 查看文档
  const handleView = (record: KnowledgeDocumentRow) => {
    navigate(`${KNOWLEDGE_DOCUMENT_DETAIL_PATH}/${record.id}`);
  };

  // 关闭当前知识库详情标签（含缓存）后返回列表
  const backToList = async () => {
    const currentPath = location.pathname;
    const currentView = visitedViews.find((view) => view.path === currentPath);
    if (currentView?.keepAlive) {
      await aliveRef.current?.destroy(currentPath);
    }
    dispatch(delView(currentPath));
    navigate(KNOWLEDGE_BASE_LIST_PATH);
  };

  // 文档列配置
  const docColumns: TableColumnsType<KnowledgeDocumentRow> = [
    {
      title: '文档名称',
      dataIndex: 'fileName',
      key: 'fileName',
      render: (_, record) => {
        const ext = record.fileName.split('.').pop()?.toUpperCase() || '文件';
        return (
          <div className={styles.nameCell}>
            <span className={styles.fileIcon}>
              <Icon icon="mdi:file-document-outline" size={16} />
            </span>
            <div className={styles.nameText}>
              <span className={styles.nameTitle}>{record.fileName}</span>
              <span className={styles.nameDesc}>{ext} 文档</span>
            </div>
          </div>
        );
      },
    },
    {
      title: '文件大小',
      dataIndex: 'fileSize',
      key: 'fileSize',
      width: 120,
      render: (fileSize: number) => formatFileSize(fileSize),
    },
    {
      title: 'Chunk 数量',
      dataIndex: 'chunkCount',
      key: 'chunkCount',
      width: 120,
      render: (chunkCount: number) => formatNumber(chunkCount ?? 0),
    },
    {
      title: '解析状态',
      dataIndex: 'parseStatus',
      key: 'parseStatus',
      width: 120,
      render: (_, record) => (
        <span className={`${styles.statusTag} ${DOC_STATUS_CLASS_MAP[record.parseStatus] ?? ''}`}>
          {record.parseStatusName}
        </span>
      ),
    },
    {
      title: '切分状态',
      dataIndex: 'chunkStatus',
      key: 'chunkStatus',
      width: 120,
      render: (_, record) => (
        <span className={`${styles.statusTag} ${DOC_STATUS_CLASS_MAP[record.chunkStatus] ?? ''}`}>
          {record.chunkStatusName}
        </span>
      ),
    },
    {
      title: '向量化状态',
      dataIndex: 'embeddingStatus',
      key: 'embeddingStatus',
      width: 120,
      render: (_, record) => (
        <span
          className={`${styles.statusTag} ${DOC_STATUS_CLASS_MAP[record.embeddingStatus] ?? ''}`}
        >
          {record.embeddingStatusName}
        </span>
      ),
    },
    {
      title: '最近更新',
      dataIndex: 'updateTime',
      key: 'updateTime',
      width: 180,
      render: (updateTime: string) => <span className={styles.updateTime}>{updateTime}</span>,
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      align: 'center',
      fixed: 'right',
      render: (_, record) => (
        <div className={styles.actionLinks}>
          <Button
            type="link"
            size="small"
            icon={<Icon icon="mdi:file-document-outline" size={14} />}
            onClick={() => handleView(record)}
          >
            详情
          </Button>

          <Popconfirm
            title="确认删除"
            description={`确定要删除「${record.fileName}」吗？`}
            okText="确定"
            cancelText="取消"
            onConfirm={() => handleDeleteDoc(record)}
          >
            <Button
              type="link"
              size="small"
              danger
              icon={<Icon icon="mdi:trash-can-outline" size={14} />}
            >
              删除
            </Button>
          </Popconfirm>
        </div>
      ),
    },
  ];

  // 详情加载中
  if (!base && detailLoading) {
    return (
      <div className={`${styles.panel} ${styles.emptyState}`}>
        <Spin />
      </div>
    );
  }

  // 知识库不存在时给出提示
  if (!base) {
    return (
      <div className={`${styles.panel} ${styles.emptyState}`}>
        <Empty description="知识库不存在或已被删除">
          <Button type="primary" onClick={() => void backToList()}>
            返回知识库列表
          </Button>
        </Empty>
      </div>
    );
  }

  return (
    <div className={styles.layout}>
      {/* 面包屑 */}
      <Breadcrumb
        className={styles.breadcrumb}
        items={[
          {
            title: (
              <span className={styles.breadcrumbLink} onClick={() => void backToList()}>
                AI 知识库
              </span>
            ),
          },
          { title: base.name },
        ]}
      />

      {/* 知识库头部 */}
      <div className={styles.detailHeader}>
        <div className={styles.detailIdentity}>
          <span className={styles.heroIcon}>
            <Icon icon="mdi:book-open-page-variant-outline" size={22} />
          </span>
          <div>
            <div className={styles.detailTitleRow}>
              <h2 className={styles.detailTitle}>{base.name}</h2>
              <DictTag value={base.status} option={statusOptions} />
            </div>
            <div className={styles.detailDesc}>{base.description}</div>
          </div>
        </div>
        <Space size={12} wrap>
          <Button icon={<Icon icon="mdi:arrow-left" size={16} />} onClick={() => void backToList()}>
            返回列表
          </Button>
          <Button
            type="primary"
            icon={<Icon icon="mdi:pencil-outline" size={16} />}
            onClick={() => setEditOpen(true)}
          >
            编辑知识库
          </Button>
        </Space>
      </div>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>文档总数</span>
            <span className={styles.detailValue}>
              <Icon icon="mdi:file-document-outline" size={18} />
              {formatNumber(base.documentCount)}
            </span>
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>Chunk 总数</span>
            <span className={styles.detailValue}>
              <Icon icon="mdi:auto-fix" size={18} />
              {formatNumber(base.chunkCount)}
            </span>
          </div>
        </Col>
        <Col xs={24} md={6}>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>Embedding 模型</span>
            <span className={styles.detailValueText}>
              {base.embeddingModelName} · {base.providerName}
            </span>
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>向量维度</span>
            <span className={styles.detailValue}>
              <Icon icon="mdi:ruler" size={18} />
              {base.embeddingDimension} 维
            </span>
          </div>
        </Col>
      </Row>

      {/* 知识库信息 */}
      <div className={styles.panel}>
        <div className={styles.panelHeader}>
          <div className={styles.panelTitleWrap}>
            <span className={styles.panelIcon}>
              <Icon icon="mdi:book-open-page-variant-outline" size={16} />
            </span>
            <div className={styles.titleBlock}>
              <span className={styles.panelTitle}>知识库信息</span>
              <span className={styles.panelSubtitle}>基本配置与向量模型信息</span>
            </div>
          </div>
        </div>
        <div className={styles.infoBody}>
          <div className={styles.infoGrid}>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>知识库描述</span>
              <span className={styles.infoValue}>{base.description || '—'}</span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Chunk Size</span>
              <span className={styles.infoValue}>
                {base.chunkSize !== null ? `${base.chunkSize} 字符` : '—'}
              </span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Chunk Overlap</span>
              <span className={styles.infoValue}>
                {base.chunkOverlap !== null ? `${base.chunkOverlap} 字符` : '—'}
              </span>
            </div>
            <div className={`${styles.infoItem} ${styles.infoWide}`}>
              <span className={styles.infoLabel}>备注</span>
              <span className={styles.infoValue}>{base.remark || '—'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 文档管理 */}
      <div className={styles.panel}>
        <div className={styles.panelHeader}>
          <div className={styles.titleBlock}>
            <span className={styles.panelTitle}>文档管理</span>
            <span className={styles.panelSubtitle}>查看知识库中的文档与处理状态</span>
          </div>
          <FileUpload
            uploadApi={(formData) =>
              uploadDocument({ knowledgeId: baseId, file: formData.get('file') as File })
            }
            accept=".pdf,.docx,.md,.xlsx,.xls"
            maxSize={50}
            maxCount={1}
            onSuccess={handleUploadSuccess}
            onError={(err) => {
              console.error(err.message);
            }}
          >
            <Button type="primary" icon={<Icon icon="mdi:cloud-upload-outline" size={16} />}>
              上传文档
            </Button>
          </FileUpload>
        </div>
        <div className={styles.docBody}>
          <Alert
            className={styles.docAlert}
            type="info"
            showIcon
            title="上传文档后需进入文档详情页进行解析与 Chunk 切分，处理状态可在列表中查看。"
          />
          <div className={styles.toolbar}>
            <div className={styles.toolbarLeft}>
              <Input
                allowClear
                className={styles.searchInput}
                prefix={<Icon icon="mdi:magnify" size={16} />}
                placeholder="搜索文档名称"
                value={docKeywordInput}
                onChange={(e) => setDocKeywordInput(e.target.value)}
              />
              <Button
                type="primary"
                icon={<Icon icon="mdi:magnify" size={16} />}
                onClick={handleDocSearch}
              >
                搜索
              </Button>
              <Button icon={<Icon icon="mdi:refresh" size={16} />} onClick={handleDocReset}>
                重置
              </Button>
            </div>
            <span className={styles.docCount}>共 {docTotal} 份文档</span>
          </div>
          <Table<KnowledgeDocumentRow>
            columns={docColumns}
            dataSource={docs}
            rowKey="id"
            loading={docLoading}
            scroll={{ x: 880 }}
            pagination={{
              current: docPage,
              pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
              total: docTotal,
              showTotal: (count) => `共 ${count} 份文档`,
              onChange: (page) => setDocPage(page),
            }}
          />
          <div className={styles.docFooterMeta}>
            <span>创建于 {base.createTime || '—'}</span>
            <span>Embedding 模型：{base.embeddingModelName || '—'}</span>
          </div>
        </div>
      </div>

      {/* 编辑知识库弹窗（复用列表页表单） */}
      <KnowledgeFormModal
        open={editOpen}
        record={base}
        onClose={() => setEditOpen(false)}
        onSaved={(saved) => {
          setUpdatedBase(saved);
          setEditOpen(false);
        }}
      />
    </div>
  );
};

export default KnowledgeRowsDetail;
