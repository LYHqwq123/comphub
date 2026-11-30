import { useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  refreshing: boolean;
  children: React.ReactNode;
}

const THRESHOLD = 68;

export function PullToRefresh({ onRefresh, refreshing, children }: PullToRefreshProps) {
  const startYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (refreshing || window.scrollY > 2) return;
    startYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null || refreshing) return;
    if (window.scrollY > 2) {
      startYRef.current = null;
      setPullDistance(0);
      return;
    }
    const delta = (e.touches[0]?.clientY ?? 0) - startYRef.current;
    if (delta > 0) {
      setPullDistance(Math.min(100, delta * 0.45));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullDistance >= THRESHOLD && !refreshing) {
      setPullDistance(0);
      void onRefresh();
    } else {
      setPullDistance(0);
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        startYRef.current = null;
        setPullDistance(0);
      }}
    >
      {(pullDistance > 8 || refreshing) && (
        <div
          className="flex items-center justify-center gap-1.5 overflow-hidden text-xs font-medium text-brand-700 transition-all dark:text-brand-300"
          style={{ height: refreshing ? 34 : Math.round(pullDistance * 0.45) }}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>
            {refreshing
              ? '正在同步校赛与省赛…'
              : pullDistance >= THRESHOLD
                ? '松开立即刷新'
                : '下拉刷新数据'}
          </span>
        </div>
      )}
      {children}
    </div>
  );
}
