// 日期工具

// 当前时间（YYYY-MM-DD HH:mm:ss）
export const formatNow = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
};

// 解析后端日期时间字符串（如 "2026-11-10 21:25:14"），解析失败时返回当前时间
export const parseDateTime = (value?: string) => {
  if (!value) return Date.now();
  const time = new Date(value.replace(/-/g, '/')).getTime();
  return Number.isNaN(time) ? Date.now() : time;
};

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/**
 * 格式化会话列表中显示的相对时间：
 * 1 分钟内 -> 刚刚；1 小时内 -> x 分钟前；今天 -> HH:mm；昨天 -> 昨天；
 * 一周内 -> 周几；更早 -> M 月 D 日
 */
export const formatConversationTime = (timestamp: number) => {
  const now = new Date();
  const target = new Date(timestamp);
  const diff = now.getTime() - timestamp;
  if (diff < MINUTE) return '刚刚';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} 分钟前`;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayDiff = Math.round(
    (todayStart - new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime()) /
      DAY,
  );
  if (dayDiff === 0)
    return `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
  if (dayDiff === 1) return '昨天';
  if (dayDiff < 7) return WEEKDAYS[target.getDay()];
  return `${target.getMonth() + 1} 月 ${target.getDate()} 日`;
};

// 将剩余秒数格式化为「x小时x分」
export const formatTimeout = (seconds: number) => {
  if (!seconds || seconds <= 0) return '已超时';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) {
    return minutes > 0 ? `${hours}小时${minutes}分` : `${hours}小时`;
  }
  return `${minutes}分钟`;
};

// 将运行毫秒数格式化为「x天 x小时」/「x小时x分」
/**
 * 将运行毫秒数格式化为「x天 x小时」/「x小时x分」
 * @param milliseconds 运行毫秒数
 * @returns 格式化后的字符串
 */
export const formatDuration = (milliseconds?: number) => {
  if (!milliseconds || milliseconds <= 0) return '-';
  const seconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}天 ${hours}小时`;
  if (hours > 0) return minutes > 0 ? `${hours}小时${minutes}分` : `${hours}小时`;
  return `${minutes}分钟`;
};
