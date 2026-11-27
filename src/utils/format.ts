// 格式化工具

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
