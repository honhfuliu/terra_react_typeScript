import type { ReactNode } from 'react';

/**
 * 通用文件上传组件属性
 */
export interface FileUploadProps<T = unknown> {
  /** 业务上传接口 */
  uploadApi: (formData: FormData) => Promise<T>;

  /** 上传成功回调 */
  onSuccess?: (response: T, file: File) => void;

  /** 上传失败回调 */
  onError?: (error: Error, file: File) => void;

  /** 允许上传的文件类型，例如 .pdf,.docx,.txt */
  accept?: string;

  /** 文件大小限制，单位 MB */
  maxSize?: number;

  /** 最大上传数量 */
  maxCount?: number;

  /** 是否支持多文件上传 */
  multiple?: boolean;

  /** 是否显示 Ant Design 内置文件列表 */
  showUploadList?: boolean;

  /** FormData 中的文件字段名称 */
  name?: string;

  /** 是否禁用上传 */
  disabled?: boolean;

  /** 自定义上传触发区域 */
  children?: ReactNode;
}
