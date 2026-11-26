import { createRoot } from 'react-dom/client';
import '@/assets/styles/index.less';
import { store } from '@/store';
import { Provider } from 'react-redux';
import AppProvider from '@/AppProvider.tsx';
import { initPermission } from '@/permission';
import { isLogin } from '@/utils/auth.ts';

// DocPreview 基础渲染器
import { registerBuiltinPreviewRenderers } from '@doc-preview/core';

// Office 扩展渲染器
import { registerOfficePreviewRenderers } from '@doc-preview/office';

// 全局注册一次
registerBuiltinPreviewRenderers();
registerOfficePreviewRenderers();
async function bootstrap() {
  const token = isLogin();

  if (token) {
    await initPermission();
  }
  createRoot(document.getElementById('root')!).render(
    <Provider store={store}>
      <AppProvider />
    </Provider>,
  );
}

void bootstrap();
