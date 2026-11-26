export interface FilePreviewProps {
  file: Blob | undefined;
  fileName: string | undefined;
  height?: number | string;
  loading?: boolean;
}
