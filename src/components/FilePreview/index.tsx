import { useEffect, useMemo, useState } from 'react';
import { Alert, Empty, Spin } from 'antd';
import { DocPreview } from '@doc-preview/react';
import { createPreviewDocumentFromBlob, type PreviewDocument } from '@doc-preview/core';

import '@doc-preview/themes/doc-preview.css';
import styles from './index.module.less';
import type { FilePreviewProps } from './types';

// 支持在线预览的文件扩展名；其他格式只提示下载查看
const PREVIEW_TYPES = ['pdf', 'docx', 'txt', 'md', 'xls', 'xlsx'];

// 构造 File 对象时补齐 MIME 类型，保证 DocPreview 能选择正确渲染器
const MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  md: 'text/markdown',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// 将第三方预览组件的主题变量映射到项目已有的 CSS 变量，跟随后台明暗主题
const PREVIEW_THEME = {
  primary: 'var(--primary-color)',
  secondary: 'var(--container-bg)',
  textPrimary: 'var(--text-color)',
};

/**
 * 通用文件预览组件。
 *
 * 接收后端返回的文件 Blob，包装成 File 后交给 DocPreview 渲染；
 * 同时统一处理加载中、无文件、格式不支持、预览初始化失败等状态。
 */
const FilePreview = ({ file, fileName, height = 650, loading = false }: FilePreviewProps) => {
  // 从文件名中安全解析扩展名，用于格式判断和 MIME 类型映射
  const extension = useMemo(() => {
    if (!fileName) return '';
    return fileName.split('.').pop()?.toLowerCase() || '';
  }, [fileName]);

  const supported = PREVIEW_TYPES.includes(extension);

  const [previewDocument, setPreviewDocument] = useState<PreviewDocument | null>(null);
  const [error, setError] = useState('');

  // 文件切换时先清空旧预览，避免上一个文件的缓存内容被短暂展示
  useEffect(() => {
    setPreviewDocument(null);
    setError('');

    if (!file || !fileName || !supported) return;

    try {
      // DocPreview 需要 File 对象：这里补全文件名和 MIME 类型
      const previewFile = new File([file], fileName, {
        type: MIME_TYPES[extension] || file.type,
      });

      const nextPreviewDocument = createPreviewDocumentFromBlob(previewFile, {
        fileName,
      });

      setPreviewDocument(nextPreviewDocument);
    } catch (e) {
      console.error('文件预览初始化失败:', e);
      setError('文件预览初始化失败，请下载文件查看');
    }
  }, [file, fileName, extension, supported]);

  return (
    <section className={styles.container} style={{ height }} aria-label="文件预览">
      {/* 预览画布：所有状态都限制在这一区域内，避免影响外部布局 */}
      <div className={styles.previewBody}>
        {loading && (
          <div className={styles.state}>
            <Spin tip="正在加载文件..." />
          </div>
        )}

        {!loading && !file && (
          <div className={styles.state}>
            <Empty description="暂无文件" />
          </div>
        )}

        {!loading && file && !supported && (
          <div className={styles.state}>
            <Empty description={`暂不支持 ${extension.toUpperCase() || '该文件'} 格式在线预览`} />
          </div>
        )}

        {!loading && error && (
          <div className={styles.state}>
            <Alert type="error" showIcon message={error} />
          </div>
        )}

        {!loading && file && supported && !error && previewDocument && (
          <DocPreview
            className={styles.docPreview}
            style={{ height: '100%' }}
            theme={PREVIEW_THEME}
            documents={[previewDocument]}
          />
        )}
      </div>
    </section>
  );
};

export default FilePreview;
