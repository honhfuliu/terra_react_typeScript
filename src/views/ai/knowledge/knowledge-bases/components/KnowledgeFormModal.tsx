import * as React from 'react';
import { useEffect, useState } from 'react';
import {
  Alert,
  App,
  Col,
  Form,
  Grid,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Switch,
  Button,
} from 'antd';
import { getVectorModelOptions, VectorModelOption } from '@/service/model.ts';
import { saveKnowledge, KnowledgeRow } from '@/service/knowledge.ts';
import { formatNow } from '@/utils/date';
import { notifyKnowledgeChanged } from '@/hooks/useKnowledgeRefresh';
import styles from '../index.module.less';

// 新建 / 编辑表单字段
interface KnowledgeFormValues {
  name: string;
  description?: string;
  remark?: string;
  embeddingModel: number | null; // 向量模型 ID
  embeddingDimension?: number | null; // 向量维度（由所选模型决定）
  chunkSize: number;
  chunkOverlap: number;
  enabled: boolean;
}

const DEFAULT_FORM_VALUES: KnowledgeFormValues = {
  name: '',
  description: '',
  remark: '',
  embeddingModel: null,
  chunkSize: 500,
  chunkOverlap: 100,
  enabled: true,
};

interface KnowledgeFormModalProps {
  open: boolean;
  // 为空表示新建，否则为编辑
  record: KnowledgeRow | null;
  onClose: () => void;
  // 保存成功回调（携带最新表单数据）
  onSaved: (saved: KnowledgeRow) => void;
}

const KnowledgeFormModal: React.FC<KnowledgeFormModalProps> = ({
  open,
  record,
  onClose,
  onSaved,
}) => {
  const { message } = App.useApp();
  const screens = Grid.useBreakpoint();
  const [form] = Form.useForm<KnowledgeFormValues>();

  // 向量模型下拉选项（来自 AI 模型配置）
  const [vectorModels, setVectorModels] = useState<VectorModelOption[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const isEditing = !!record;

  // 表单里当前选中的 Embedding 模型
  const embeddingModelId = Form.useWatch('embeddingModel', form);
  const currentModel = vectorModels.find((item) => item.id === embeddingModelId);

  // 当前模型支持的向量维度
  const dimensionOptions = currentModel?.supportedDimensions ?? [];

  // 打开弹窗时回显 / 重置表单
  useEffect(() => {
    if (!open) return;
    if (record) {
      form.setFieldsValue({
        name: record.name,
        description: record.description,
        remark: record.remark ?? '',
        embeddingModel: record.embeddingModelId,
        embeddingDimension: record.embeddingDimension,
        chunkSize: record.chunkSize,
        chunkOverlap: record.chunkOverlap,
        enabled: record.status === '1',
      });
    } else {
      form.resetFields();
    }
  }, [open, record, form]);

  // 打开弹窗时加载可用的向量模型
  useEffect(() => {
    if (!open) return;
    let active = true;
    setModelsLoading(true);
    getVectorModelOptions()
      .then((data) => {
        if (!active) return;
        setVectorModels(data);
        // 新建时默认选中第一个模型及其默认维度
        if (!record && data.length > 0) {
          form.setFieldsValue({
            embeddingModel: data[0].id,
            embeddingDimension: data[0].defaultEmbeddingDimension,
          });
        }
      })
      .catch((e) => {
        console.error('获取向量模型列表失败：', e);
      })
      .finally(() => {
        if (active) setModelsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, record, form]);

  // 保存知识库
  const handleSave = async () => {
    let values: KnowledgeFormValues;
    try {
      values = await form.validateFields();
    } catch (e) {
      console.error('表单校验失败：', e);
      return;
    }
    const model = vectorModels.find((item) => item.id === values.embeddingModel);
    if (!model) {
      message.error('请选择 Embedding 模型');
      return;
    }

    setSaving(true);
    let savedId: number | undefined;
    try {
      // 新增不传 id，修改传 id
      savedId = await saveKnowledge({
        ...(record ? { id: record.id } : {}),
        name: values.name.trim(),
        description: values.description?.trim() ?? '',
        remark: values.remark?.trim() ?? '',
        embeddingModelId: model.id,
        embeddingModelName: model.modelName,
        embeddingDimension: values.embeddingDimension ?? undefined,
        chunkSize: values.chunkSize,
        chunkOverlap: values.chunkOverlap,
        status: values.enabled ? '1' : '0',
      });
    } catch (e) {
      console.error('保存知识库失败：', e);
      return;
    } finally {
      setSaving(false);
    }

    const saved: KnowledgeRow = {
      id: savedId ?? record?.id ?? 0,
      name: values.name.trim(),
      description: values.description?.trim() ?? '',
      remark: values.remark?.trim() ?? '',
      embeddingModelId: model.id,
      embeddingModelName: model.modelName,
      providerName: model.providerName,
      embeddingDimension: values.embeddingDimension ?? undefined,
      chunkSize: values.chunkSize,
      chunkOverlap: values.chunkOverlap,
      status: values.enabled ? '1' : '0',
      documentCount: record?.documentCount ?? 0,
      chunkCount: record?.chunkCount ?? 0,
      createTime: record?.createTime ?? formatNow(),
    };

    message.success(record ? '保存成功' : '知识库创建成功');
    // 通知可能被缓存的列表页重新拉取数据
    notifyKnowledgeChanged();
    onSaved(saved);
  };

  return (
    <Modal
      title={record ? '编辑知识库' : '新建知识库'}
      width={screens.md ? 760 : 'calc(100vw - 32px)'}
      open={open}
      onCancel={onClose}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={onClose}>
          取消
        </Button>,
        <Button key="save" type="primary" loading={saving} onClick={handleSave}>
          保存
        </Button>,
      ]}
    >
      <div className={styles.modalBody}>
        <Form form={form} layout="vertical" requiredMark initialValues={DEFAULT_FORM_VALUES}>
          {/* 01 基本信息 */}
          <div className={styles.formSection}>
            <div className={styles.sectionHead}>
              <span className={styles.sectionNo}>01</span>
              <div>
                <div className={styles.sectionTitle}>基本信息</div>
                <div className={styles.sectionDesc}>为知识库添加名称和用途说明</div>
              </div>
            </div>
            <Form.Item<KnowledgeFormValues>
              label="知识库名称"
              name="name"
              rules={[
                { required: true, message: '知识库名称不能为空!' },
                { max: 48, message: '知识库名称不能超过 48 个字符' },
              ]}
            >
              <Input placeholder="例如：Java 技术知识库" maxLength={48} showCount />
            </Form.Item>
            <Form.Item<KnowledgeFormValues> label="知识库描述（optional）" name="description">
              <Input.TextArea
                rows={2}
                maxLength={160}
                showCount
                placeholder="简要说明知识库的用途与适用范围"
              />
            </Form.Item>
            <Form.Item<KnowledgeFormValues> label="备注（optional）" name="remark">
              <Input.TextArea rows={3} placeholder="可选，填写内部维护说明" />
            </Form.Item>
          </div>

          {/* 02 向量模型配置 */}
          <div className={styles.formSection}>
            <div className={styles.sectionHead}>
              <span className={styles.sectionNo}>02</span>
              <div>
                <div className={styles.sectionTitle}>向量模型配置</div>
                <div className={styles.sectionDesc}>仅展示 AI 模型配置中可用的 Embedding 模型</div>
              </div>
            </div>
            <Form.Item<KnowledgeFormValues>
              label="Embedding 模型"
              name="embeddingModel"
              rules={[{ required: true, message: '请选择 Embedding 模型' }]}
            >
              <Select
                loading={modelsLoading}
                disabled={isEditing}
                placeholder="请选择 Embedding 模型"
                options={vectorModels.map((item) => ({
                  label: `${item.modelName} · ${item.providerName}`,
                  value: item.id,
                }))}
                onChange={(value) => {
                  // 切换模型后回填该模型的默认维度
                  const nextModel = vectorModels.find((item) => item.id === value);
                  form.setFieldsValue({
                    embeddingDimension: nextModel?.defaultEmbeddingDimension,
                  });
                }}
              />
            </Form.Item>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <div className={styles.readonlyBox}>
                  <span className={styles.readonlyLabel}>模型提供商</span>
                  <span className={styles.readonlyValue}>{currentModel?.providerName ?? '—'}</span>
                </div>
              </Col>
              <Col xs={24} md={12}>
                <div className={styles.readonlyBox}>
                  <span className={styles.readonlyLabel}>向量维度</span>
                  <Form.Item<KnowledgeFormValues>
                    name="embeddingDimension"
                    noStyle
                    rules={[{ required: true, message: '请选择向量维度' }]}
                  >
                    <Select
                      size="small"
                      variant="borderless"
                      style={{ width: '100%' }}
                      placeholder={currentModel ? '请选择向量维度' : '请先选择模型'}
                      disabled={isEditing || dimensionOptions.length <= 1}
                      options={dimensionOptions.map((dimension) => ({
                        value: dimension,
                        label: `${dimension} 维${
                          dimension === currentModel?.defaultEmbeddingDimension ? '（默认）' : ''
                        }`,
                      }))}
                    />
                  </Form.Item>
                </div>
              </Col>
            </Row>
            <Alert
              className={styles.formAlert}
              type="info"
              showIcon
              message={
                currentModel
                  ? `向量维度由所选模型决定：默认 ${currentModel.defaultEmbeddingDimension} 维，可选 ${dimensionOptions.join(' / ')} 维。`
                  : '请选择 Embedding 模型'
              }
            />
          </div>

          {/* 03 文本切片配置 */}
          <div className={styles.formSection}>
            <div className={styles.sectionHead}>
              <span className={styles.sectionNo}>03</span>
              <div>
                <div className={styles.sectionTitle}>文本切片配置</div>
                <div className={styles.sectionDesc}>控制文档切分颗粒度与相邻片段上下文</div>
              </div>
            </div>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item<KnowledgeFormValues>
                  label="Chunk Size"
                  name="chunkSize"
                  rules={[{ required: true, message: 'Chunk Size 不能为空!' }]}
                >
                  <InputNumber
                    min={100}
                    max={2000}
                    disabled={isEditing}
                    addonAfter="字符"
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item<KnowledgeFormValues>
                  label="Chunk Overlap"
                  name="chunkOverlap"
                  rules={[
                    { required: true, message: 'Chunk Overlap 不能为空!' },
                    {
                      validator: (_, value) => {
                        const chunkSize = form.getFieldValue('chunkSize') as number | undefined;
                        if (
                          value !== null &&
                          value !== undefined &&
                          chunkSize !== null &&
                          chunkSize !== undefined &&
                          value >= chunkSize
                        ) {
                          return Promise.reject(new Error('Chunk Overlap 需小于 Chunk Size'));
                        }
                        return Promise.resolve();
                      },
                    },
                  ]}
                >
                  <InputNumber
                    min={0}
                    max={1000}
                    disabled={isEditing}
                    addonAfter="字符"
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Col>
            </Row>
            <div className={styles.fieldHint}>
              Chunk Size 决定每个文本片段的长度；Overlap 用于保留相邻片段之间的上下文。
            </div>
          </div>

          {/* 知识库状态 */}
          <div className={styles.statusRow}>
            <div>
              <div className={styles.statusTitle}>知识库状态</div>
              <div className={styles.statusHint}>启用后可用于检索与问答</div>
            </div>
            <Form.Item<KnowledgeFormValues> name="enabled" valuePropName="checked" noStyle>
              <Switch checkedChildren="启用" unCheckedChildren="禁用" />
            </Form.Item>
          </div>
        </Form>
      </div>
    </Modal>
  );
};

export default KnowledgeFormModal;
