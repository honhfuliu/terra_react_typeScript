import request from '@/utils/request.ts';
import { AxiosResponse } from 'axios';

// 知识库列表行（与后端分页接口返回字段一致）
export type KnowledgeRow = {
  id: number;
  name: string;
  description?: string;
  remark?: string;
  embeddingModelId?: number;
  embeddingModelName?: string;
  providerName?: string;
  embeddingDimension?: number;
  chunkSize?: number;
  chunkOverlap?: number;
  status: string;
  documentCount: number;
  chunkCount: number;
  createTime: string;
};

// 知识库分页查询参数
export type KnowledgePageQuery = {
  pageNum: number;
  pageSize: number;
  // 关键字（模糊匹配知识库名称或描述）
  keyword?: string;
};

export type KnowledgePageResult = {
  total: number;
  rows: KnowledgeRow[];
};

// 知识库统计
export type KnowledgeStats = {
  knowledgeCount: number;
  documentCount: number;
  chunkCount: number;
};

// 分页查询知识库列表
export const getKnowledgePage = async (params: KnowledgePageQuery) => {
  try {
    return await request.get<KnowledgePageResult>('/ai/knowledge/page', { params });
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 查询知识库统计（知识库数 / 文档数 / Chunk 数）
export const getKnowledgeStats = async () => {
  try {
    return await request.get<KnowledgeStats>('/ai/knowledge/stats');
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 知识库新增 / 修改入参（id 为空表示新增，不为空表示修改）
export type SaveKnowledgeParams = {
  id?: number;
  name: string;
  description?: string;
  remark?: string;
  embeddingModelId: number;
  embeddingModelName?: string;
  // 向量维度（由所选模型决定）
  embeddingDimension?: number;
  chunkSize: number;
  chunkOverlap: number;
  // 状态（0停用 1启用）
  status: string;
};

// 知识库详情（字段与列表行一致）
export type KnowledgeDetail = KnowledgeRow;

// 查询知识库详情
export const getKnowledgeDetail = async (id: number) => {
  try {
    return await request.get<KnowledgeDetail>(`/ai/knowledge/${id}`);
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 新增 / 修改知识库，返回知识库 ID
export const saveKnowledge = async (params: SaveKnowledgeParams) => {
  try {
    return await request.post<number>('/ai/knowledge', params);
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 删除知识库
export const deleteKnowledge = async (id: number) => {
  try {
    return await request.post<void>(`/ai/knowledge/delete/${id}`);
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 上传文档参数
export type UploadDocumentParams = {
  // 所属知识库 ID
  knowledgeId: number;
  // 文档文件
  file: File;
};

// 上传文档（multipart/form-data）
export const uploadDocument = async (params: UploadDocumentParams) => {
  try {
    const formData = new FormData();
    formData.append('knowledgeId', String(params.knowledgeId));
    formData.append('file', params.file);
    return await request.post<void>('/ai/knowledge/document/upload', formData);
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 知识库文档（分页接口返回行）
export type KnowledgeDocumentRow = {
  id: number;
  fileName: string;
  // 文件大小（字节）
  fileSize: number;
  chunkCount: number;
  // 切分状态（PENDING待切分 PROCESSING切分中 RETRYING重试中 SUCCESS切分成功 FAILED切分失败）
  chunkStatus: string;
  chunkStatusName: string;
  // 解析状态（PENDING待解析 PROCESSING解析中 RETRYING重试中 SUCCESS解析成功 FAILED解析失败）
  parseStatus: string;
  parseStatusName: string;
  // 向量化状态（PENDING待向量化 PROCESSING向量化中 RETRYING重试中 SUCCESS向量化成功 FAILED向量化失败）
  embeddingStatus: string;
  embeddingStatusName: string;
  updateTime: string;
};

// 文档分页查询参数
export type DocumentPageQuery = {
  knowledgeId: number;
  // 文档名称（模糊匹配）
  fileName?: string;
  pageNum: number;
  pageSize: number;
};

export type DocumentPageResult = {
  total: number;
  rows: KnowledgeDocumentRow[];
};

// 分页查询知识库文档
export const getDocumentPage = async (params: DocumentPageQuery) => {
  try {
    return await request.get<DocumentPageResult>('/ai/knowledge/document/page', { params });
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 文档处理任务（解析 / 切分 / 向量化）
export type DocumentTask = {
  id: number;
  // 任务类型：PARSE / CHUNK / EMBEDDING
  taskType: string;
  // 任务状态：PENDING / PROCESSING / RETRYING / SUCCESS / FAILED
  taskStatus: string;
  retryCount: number;
  maxRetryCount: number;
  // 失败原因，成功时为 null
  errorMessage: string | null;
  startTime: string | null;
  endTime: string | null;
  createTime: string;
};

// 文档详情（基本信息）
export type KnowledgeDocumentDetail = {
  id: number;
  fileName: string;
  // 文件后缀（如 pdf、docx）
  fileExt: string;
  // 文件大小（字节）
  fileSize: number;
  // 所属知识库
  knowledgeId: number;
  knowledgeName: string;
  updateTime: string;
  pageCount: number;
  chunkCount: number;
  // 切分状态（PENDING / PROCESSING / RETRYING / SUCCESS / FAILED）
  chunkStatus: string;
  chunkStatusName: string;
  // 解析状态（PENDING / PROCESSING / RETRYING / SUCCESS / FAILED）
  parseStatus: string;
  parseStatusName: string;
  // 向量化状态（PENDING / PROCESSING / RETRYING / SUCCESS / FAILED）
  embeddingStatus: string;
  embeddingStatusName: string;
  embeddingModelId: number | null;
  embeddingModelName: string | null;
  // 处理任务列表（解析 / 切分 / 向量化）
  tasks: DocumentTask[];
};

// 查询文档详情
export const getDocumentDetail = async (id: number) => {
  try {
    return await request.get<KnowledgeDocumentDetail>(`/ai/knowledge/document/${id}`);
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 删除文档
export const deleteDocument = async (id: number) => {
  try {
    return await request.post<void>(`/ai/knowledge/document/delete/${id}`);
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 重新解析文档
export const reparseDocument = async (documentId: number) => {
  try {
    return await request.post<void>(`/ai/knowledge/document/reparse/${documentId}`);
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// 原始文档查询
export function getDocumentFile(documentId: number) {
  try {
    return request.get<AxiosResponse<Blob>>('/ai/knowledge/document/file', {
      params: { documentId },
      responseType: 'blob',
    });
  } catch (e) {
    console.error(e);
    throw e;
  }
}

// 解析文档查询
export function getDocumentFileMarkdown(documentId: number) {
  try {
    return request.get<AxiosResponse<Blob>>('/ai/knowledge/document/markdown', {
      params: { documentId },
      responseType: 'blob',
    });
  } catch (e) {
    console.error(e);
    throw e;
  }
}

// Chunk 分页查询参数
export type ChunkPageQuery = {
  documentId: number;
  pageNum: number;
  pageSize: number;
  // 分块内容（模糊匹配）
  content?: string;
};

// Chunk 行（部分文档无法获取页码，pageNumbers 为 null）
export type ChunkRow = {
  id: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  pageNumbers: number[] | null;
};

export type ChunkPageResult = {
  total: number;
  rows: ChunkRow[];
};

// 分页查询文档 Chunk
export const getChunkPage = async (params: ChunkPageQuery) => {
  try {
    return await request.get<ChunkPageResult>('/ai/knowledge/chunk/page', { params });
  } catch (e) {
    console.error(e);
    throw e;
  }
};

export type KnowledgeOption = {
  id: number;
  name: string;
  documentCount: number;
  chunkCount: number;
  embeddingModelCode: string;
  status: string;
};
// 获取知识库下拉选项
export const getKnowledgeOptions = async () => {
  try {
    return await request.get<KnowledgeOption[]>('/ai/knowledge/options');
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// RAG 响应chunk内容
export type RagSource = {
  chunkId: number;
  documentId: number;
  chunkIndex: number;
  content: string;
  similarity: number;
};

// RAG 响应结构
export type RagResponse = {
  answer: string;
  sources: RagSource[];
};
// 知识库问答配置
export interface KnowledgeQaConfig {
  sessionId: number | null;
  knowledgeId: number | null;
  modelId: number | null;
  topK: number;
  similarityThreshold: number;
  question: string;
}
// 知识库问答
export const sendRagChatMessage = async (data: KnowledgeQaConfig) => {
  try {
    return await request.post<RagResponse>('/ai/rag/chat', data);
  } catch (e) {
    console.error(e);
    throw e;
  }
};

// RAG 会话行（与 /ai/rag/session/page 返回字段一致）
export type RagSessionRow = {
  // 会话ID
  sessionId: number;
  // 会话标题
  title: string;
  // 更新时间
  updateTime: string;
};

// RAG 会话分页查询参数
export type RagSessionPageQuery = {
  pageNum: number;
  pageSize: number;
};

// RAG 会话分页结果
export type RagSessionPageResult = {
  total: number;
  rows: RagSessionRow[];
};

// 分页查询 RAG 会话列表
export const getRagSessionPage = async (params: RagSessionPageQuery) => {
  try {
    return await request.get<RagSessionPageResult>('/ai/rag/session/page', { params });
  } catch (e) {
    console.error(e);
    throw e;
  }
};
