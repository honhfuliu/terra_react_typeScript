import * as React from 'react';
import { useEffect, useState } from 'react';
import { useNavigate, useOutlet } from 'react-router-dom';
import styles from './index.module.less';
import { App, Button, Col, Input, Popconfirm, Row, Table, TableColumnsType } from 'antd';
import Icon from '@/components/Icon';
import { DICT_TYPE, PAGINATION } from '@/constants';
import KnowledgeFormModal from './components/KnowledgeFormModal';
import {
  deleteKnowledge,
  getKnowledgePage,
  getKnowledgeStats,
  KnowledgeRow,
  KnowledgeStats,
} from '@/service/knowledge.ts';
import {
  KNOWLEDGE_BASE_DETAIL_PATH,
  VECTOR_DIMENSION,
} from '@/constants';
import { formatNumber } from '@/utils/format';
import {
  notifyKnowledgeChanged,
  useKnowledgeRefreshVersion,
} from '@/hooks/useKnowledgeRefresh';
import { useDict } from '@/hooks/useDict.ts';
import DictTag from '@/components/DictTag';

const KnowledgeRows: React.FC = () => {
  const outlet = useOutlet();
  // 子路由（知识库详情）激活时，父组件仍挂载，需跳过列表请求
  const hasOutlet = !!outlet;
  const statusOptions = useDict(DICT_TYPE.SYS_STATUS); // 状态
  const { message } = App.useApp();
  const navigate = useNavigate();
  // 详情页保存后会递增版本号，列表被缓存时也能重新拉取
  const refreshVersion = useKnowledgeRefreshVersion();

  // 列表数据（服务端分页）
  const [bases, setBases] = useState<KnowledgeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  // 顶部统计（服务端汇总）
  const [stats, setStats] = useState<KnowledgeStats>({
    knowledgeCount: 0,
    documentCount: 0,
    chunkCount: 0,
  });

  // 搜索关键字（点击搜索或回车后用于查询）
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  // 当前页码
  const [currentPage, setCurrentPage] = useState<number>(PAGINATION.DEFAULT_PAGE_NUM);

  // 新建 / 编辑弹窗
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<KnowledgeRow | null>(null);

  // 分页查询知识库列表（详情子路由激活时不请求）
  useEffect(() => {
    if (hasOutlet) return;
    let mounted = true;
    const fetchList = async () => {
      setLoading(true);
      try {
        const data = await getKnowledgePage({
          pageNum: currentPage,
          pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
          keyword: keyword || undefined,
        });
        if (!mounted) return;
        setBases(data?.rows ?? []);
        setTotal(data?.total ?? 0);
      } catch (e) {
        console.error('获取知识库列表失败：', e);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void fetchList();
    return () => {
      mounted = false;
    };
  }, [currentPage, keyword, refreshVersion, hasOutlet]);

  // 查询知识库统计（详情子路由激活时不请求）
  useEffect(() => {
    if (hasOutlet) return;
    let mounted = true;
    const fetchStats = async () => {
      try {
        const data = await getKnowledgeStats();
        if (mounted && data) setStats(data);
      } catch (e) {
        console.error('获取知识库统计失败：', e);
      }
    };
    void fetchStats();
    return () => {
      mounted = false;
    };
  }, [refreshVersion, hasOutlet]);

  // 打开新建弹窗
  const handleCreate = () => {
    setEditingRecord(null);
    setModalOpen(true);
  };

  // 打开编辑弹窗
  const handleEdit = (record: KnowledgeRow) => {
    setEditingRecord(record);
    setModalOpen(true);
  };

  // 关闭弹窗
  const closeModal = () => {
    setModalOpen(false);
    setEditingRecord(null);
  };

  // 保存成功：新建后回到第一页（弹窗内已通知列表刷新）
  const handleSaved = () => {
    if (!editingRecord) {
      setCurrentPage(PAGINATION.DEFAULT_PAGE_NUM);
    }
    closeModal();
  };

  // 查看详情（静态路由，通过 query + state 传递知识库数据）
  const handleView = (record: KnowledgeRow) => {
    navigate(`${KNOWLEDGE_BASE_DETAIL_PATH}/${record.id}`);
  };

  // 删除知识库
  const handleDelete = async (record: KnowledgeRow) => {
    try {
      await deleteKnowledge(record.id);
      message.success('删除成功');
      // 当前页仅剩这一条时回退到上一页
      if (bases.length === 1 && currentPage > PAGINATION.DEFAULT_PAGE_NUM) {
        setCurrentPage(currentPage - 1);
      }
      // 刷新列表与统计
      notifyKnowledgeChanged();
    } catch (e) {
      console.error('删除知识库失败：', e);
    }
  };

  // 点击搜索 / 回车查询
  const handleSearch = () => {
    setKeyword(keywordInput.trim());
    setCurrentPage(PAGINATION.DEFAULT_PAGE_NUM);
  };

  // 重置筛选
  const handleReset = () => {
    setKeywordInput('');
    setKeyword('');
    setCurrentPage(PAGINATION.DEFAULT_PAGE_NUM);
    // 强制刷新列表和统计，即使筛选条件本来就是默认值
    notifyKnowledgeChanged();
  };

  // 列表列配置
  const columns: TableColumnsType<KnowledgeRow> = [
    {
      title: '知识库名称',
      dataIndex: 'name',
      key: 'name',
      width: 320,
      render: (_, record) => (
        <div className={styles.nameCell}>
          <span className={styles.nameIcon}>
            <Icon icon="mdi:book-open-page-variant-outline" size={16} />
          </span>
          <div className={styles.nameText}>
            <span className={styles.nameTitle}>{record.name}</span>
            <span className={styles.nameDesc}>{record.description}</span>
          </div>
        </div>
      ),
    },
    {
      title: 'Embedding 模型',
      dataIndex: 'embeddingModelName',
      key: 'embeddingModelName',
      width: 200,
      render: (_, record) => {
        const dimension = record.embeddingDimension ?? VECTOR_DIMENSION;
        return (
          <div className={styles.embedCell}>
            <span className={styles.embedName}>{record.embeddingModelName || '—'}</span>
            <span className={styles.embedMeta}>
              {record.providerName || '—'} · {dimension} 维
            </span>
          </div>
        );
      },
    },
    {
      title: '向量维度',
      dataIndex: 'embeddingDimension',
      key: 'embeddingDimension',
      width: 110,
      render: (dimension?: number) => `${dimension ?? VECTOR_DIMENSION} 维`,
    },
    {
      title: '文档数量',
      dataIndex: 'documentCount',
      key: 'documentCount',
      width: 110,
      render: (documentCount?: number) => formatNumber(documentCount ?? 0),
    },
    {
      title: 'Chunk 数量',
      dataIndex: 'chunkCount',
      key: 'chunkCount',
      width: 120,
      render: (chunkCount?: number) => formatNumber(chunkCount ?? 0),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (status: string) => <DictTag value={status} option={statusOptions} />,
    },
    {
      title: '创建时间',
      dataIndex: 'createTime',
      key: 'createTime',
      width: 140,
      render: (createTime?: string) => {
        const [date, time] = (createTime ?? '').split(' ');
        return (
          <div className={styles.timeCell}>
            <span>{date}</span>
            <span>{time}</span>
          </div>
        );
      },
    },
    {
      title: '操作',
      key: 'action',
      width: 170,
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
          <Button
            type="link"
            size="small"
            icon={<Icon icon="mdi:pencil-outline" size={14} />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确认删除"
            description={`确定要删除「${record.name}」吗？`}
            okText="确定"
            cancelText="取消"
            onConfirm={() => handleDelete(record)}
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
  // 如果存在匹配的子路由，就显示子路由
  if (outlet) {
    return outlet;
  }
  return (
    <div className={styles.layout}>
      {/* 顶部统计 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={8}>
          <div className={styles.statCard}>
            <div className={styles.statTop}>
              <span className={styles.statLabel}>知识库总数</span>
              <span className={`${styles.statIcon} ${styles.statIconBlue}`}>
                <Icon icon="mdi:book-open-page-variant-outline" size={16} />
              </span>
            </div>
            <span className={styles.statValue}>{formatNumber(stats.knowledgeCount)}</span>
            <span className={styles.statFoot}>全部知识库</span>
          </div>
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <div className={styles.statCard}>
            <div className={styles.statTop}>
              <span className={styles.statLabel}>文档总数</span>
              <span className={`${styles.statIcon} ${styles.statIconGreen}`}>
                <Icon icon="mdi:file-document-outline" size={16} />
              </span>
            </div>
            <span className={styles.statValue}>{formatNumber(stats.documentCount)}</span>
            <span className={styles.statFoot}>已入库文档</span>
          </div>
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <div className={styles.statCard}>
            <div className={styles.statTop}>
              <span className={styles.statLabel}>Chunk 总数</span>
              <span className={`${styles.statIcon} ${styles.statIconPurple}`}>
                <Icon icon="mdi:auto-fix" size={16} />
              </span>
            </div>
            <span className={styles.statValue}>{formatNumber(stats.chunkCount)}</span>
            <span className={styles.statFoot}>已切分 Chunk</span>
          </div>
        </Col>
      </Row>

      {/* 知识库列表 */}
      <div className={styles.panel}>
        <div className={styles.panelHeader}>
          <div className={styles.titleBlock}>
            <span className={styles.panelTitle}>知识库列表</span>
            <span className={styles.panelSubtitle}>
              共 {total} 个知识库，Embedding 模型与切片参数仅新建时可配置
            </span>
          </div>
          <div className={styles.headerRight}>
            <span className={styles.countPill}>{total} 个知识库</span>
            <Button type="primary" icon={<Icon icon="mdi:plus" size={16} />} onClick={handleCreate}>
              新建知识库
            </Button>
          </div>
        </div>
        <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
            <Input
              allowClear
              className={styles.searchInput}
              prefix={<Icon icon="mdi:magnify" size={16} />}
              placeholder="搜索知识库名称或描述"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onPressEnter={handleSearch}
            />
            <Button
              type="primary"
              icon={<Icon icon="mdi:magnify" size={16} />}
              onClick={handleSearch}
            >
              搜索
            </Button>
            <Button icon={<Icon icon="mdi:refresh" size={16} />} onClick={handleReset}>
              重置
            </Button>
          </div>
          <span className={styles.sortHint}>默认按创建时间排序</span>
        </div>
        <div className={styles.tableWrap}>
          <Table<KnowledgeRow>
            columns={columns}
            dataSource={bases}
            rowKey="id"
            loading={loading}
            scroll={{ x: 1390 }}
            pagination={{
              current: currentPage,
              pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
              total,
              showTotal: (count) => `共 ${count} 个知识库`,
              onChange: (page) => setCurrentPage(page),
            }}
          />
        </div>
      </div>

      {/* 新建 / 编辑知识库弹窗 */}
      <KnowledgeFormModal
        open={modalOpen}
        record={editingRecord}
        onClose={closeModal}
        onSaved={handleSaved}
      />
    </div>
  );
};

export default KnowledgeRows;
