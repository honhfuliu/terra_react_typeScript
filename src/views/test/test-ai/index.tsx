import { useEffect, useState } from 'react';

import { getDocumentFile } from '@/service/knowledge.ts';
import { getFileNameFromDisposition } from '@/utils/download.ts';
import FilePreview from '@/components/FilePreview';
import '@doc-preview/themes/doc-preview.css';

const TestAi = () => {
  const [fileBlob, setFileBlob] = useState<Blob | undefined>();
  const [fileName, setFileName] = useState<string | undefined>();
  const [fileLoading, setFileLoading] = useState(false);

  useEffect(() => {
    const fetchFile = async () => {
      setFileLoading(true);

      try {
        const res = await getDocumentFile(10);

        const fileName =
          getFileNameFromDisposition(res.headers['content-disposition'] as string) || '未知文件';

        console.log('文件名称:', fileName);
        console.log('文件响应:', res);
        console.log('文件类型:', res.data.type);
        console.log('文件大小:', res.data.size);

        setFileBlob(res.data);
        setFileName(fileName);
      } catch (error) {
        console.error('文件获取失败:', error);
      } finally {
        setFileLoading(false);
      }
    };

    void fetchFile();
  }, []);
  return (
    <div>
      {/*<DocPreview documents={[{ file: fileBlob, fileName: fileName }]} />*/}
      <FilePreview file={fileBlob} fileName={fileName} loading={fileLoading} height={700} />
    </div>
  );
};
export default TestAi;
