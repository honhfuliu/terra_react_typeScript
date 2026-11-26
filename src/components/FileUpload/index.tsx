import { message, Spin, Upload } from 'antd';
import type { UploadProps } from 'antd';
import type { FileUploadProps } from './types';
import { useState } from 'react';

const FileUpload = <T = unknown,>({
  uploadApi,
  onSuccess,
  onError,
  accept,
  maxSize = 50,
  maxCount = 1,
  multiple = false,
  showUploadList = false,
  name = 'file',
  disabled = false,
  children,
}: FileUploadProps<T>) => {
  const [uploading, setUploading] = useState(false);

  /**
   * 上传前校验
   */
  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    // 校验文件格式
    if (accept) {
      const acceptedTypes = accept.split(',').map((item) => item.trim().toLowerCase());
      const fileName = file.name.toLowerCase();
      const fileType = file.type.toLowerCase();

      const isAccepted = acceptedTypes.some((type) => {
        if (type.startsWith('.')) {
          return fileName.endsWith(type);
        }
        return fileType === type;
      });

      if (!isAccepted) {
        message.error('不支持该文件格式');
        return Upload.LIST_IGNORE;
      }
    }

    // 校验文件大小
    const isLtMaxSize = file.size <= maxSize * 1024 * 1024;

    if (!isLtMaxSize) {
      message.error(`文件大小不能超过 ${maxSize}MB`);
      return Upload.LIST_IGNORE;
    }

    return true;
  };

  /**
   * 自定义上传
   */
  const handleUpload: UploadProps['customRequest'] = async (options) => {
    const { file, onSuccess: onUploadSuccess, onError: onUploadError } = options;
    const currentFile = file as File;

    try {
      setUploading(true);
      const formData = new FormData();
      formData.append(name, currentFile);

      // 调用业务传入的上传接口
      const response = await uploadApi(formData);

      // 通知业务页面上传成功
      onSuccess?.(response, currentFile);

      // 通知 Ant Design 上传成功
      onUploadSuccess?.(response);
    } catch (error) {
      const uploadError = error instanceof Error ? error : new Error('文件上传失败');

      message.error(uploadError.message || '文件上传失败');

      // 通知业务页面上传失败
      onError?.(uploadError, currentFile);

      // 通知 Ant Design 上传失败
      onUploadError?.(uploadError);
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <Upload
        accept={accept}
        multiple={multiple}
        maxCount={maxCount}
        showUploadList={showUploadList}
        beforeUpload={beforeUpload}
        customRequest={handleUpload}
        disabled={disabled || uploading}
      >
        {children}
      </Upload>
      <Spin spinning={uploading} fullscreen description="文件上传中..." />
    </>
  );
};

export default FileUpload;
