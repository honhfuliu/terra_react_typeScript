import { useSyncExternalStore } from 'react';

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
