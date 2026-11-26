import { useSyncExternalStore } from 'react';
import type { KnowledgeRow } from '@/service/knowledge.ts';

// ==================== 类型定义 ====================

// 知识库（与后端分页接口返回结构一致）
export type KnowledgeBase = KnowledgeRow;

// 新建 / 编辑表单字段
export interface KnowledgeFormValues {
  name: string;
  description?: string;
  remark?: string;
  embeddingModel: number | null; // 向量模型 ID
  embeddingDimension?: number | null; // 向量维度（由所选模型决定）
  chunkSize: number;
  chunkOverlap: number;
  enabled: boolean;
}

// ==================== 路由路径 ====================

// 知识库列表页面路径（与后端菜单配置保持一致）
export const KNOWLEDGE_BASE_LIST_PATH = '/ai/knowledge/knowledge-bases';
// 知识库详情页面路径（前端静态路由，通过 ?id= 指定知识库）
export const KNOWLEDGE_BASE_DETAIL_PATH = `${KNOWLEDGE_BASE_LIST_PATH}/detail`;

// ==================== 静态配置 ====================

// 知识库统一使用的向量维度（接口未返回维度时兜底）
export const VECTOR_DIMENSION = 768;

export const DEFAULT_FORM_VALUES: KnowledgeFormValues = {
  name: '',
  description: '',
  remark: '',
  embeddingModel: null,
  chunkSize: 500,
  chunkOverlap: 100,
  enabled: true,
};

// ==================== 工具函数 ====================

// 千分位格式化
export const formatNumber = (value: number) => value.toLocaleString('en-US');

// 文件大小格式化（字节 → B / KB / MB / GB）
export const formatFileSize = (bytes?: number | null) => {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size % 1 === 0 ? size : size.toFixed(1)} ${units[unitIndex]}`;
};

// 当前时间（YYYY-MM-DD HH:mm:ss）
export const formatNow = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
};

// ==================== 列表刷新通知 ====================
// 列表页可能被 KeepAlive 缓存，详情页保存后通过版本号通知列表重新拉取数据

let refreshVersion = 0;
const refreshListeners = new Set<() => void>();

const subscribeRefresh = (listener: () => void) => {
  refreshListeners.add(listener);
  return () => {
    refreshListeners.delete(listener);
  };
};

const getRefreshVersion = () => refreshVersion;

// 订阅列表刷新版本
export const useKnowledgeRefreshVersion = () =>
  useSyncExternalStore(subscribeRefresh, getRefreshVersion);

// 通知知识库数据已变化
export const notifyKnowledgeChanged = () => {
  refreshVersion += 1;
  refreshListeners.forEach((listener) => listener());
};
