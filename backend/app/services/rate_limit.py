"""簡單的滑動視窗計數器，用來限制登入失敗次數與訪客建立頻率。

存在記憶體即可：單一服務、重啟就重置，課堂專案規模夠用。
正式多實例部署要換成 Redis 之類的共用儲存。
"""

from __future__ import annotations

import threading
import time
from collections import deque


class SlidingCounter:
    def __init__(self, limit: int, window_seconds: float) -> None:
        self.limit = limit
        self.window = float(window_seconds)
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float] | None:
        queue = self._hits.get(key)
        if queue is None:
            return None
        while queue and now - queue[0] > self.window:
            queue.popleft()
        if not queue:
            self._hits.pop(key, None)
            return None
        return queue

    def retry_after(self, key: str) -> int:
        """還要等幾秒才能再試；0 表示可以。"""
        now = time.monotonic()
        with self._lock:
            queue = self._prune(key, now)
            if queue is None or len(queue) < self.limit:
                return 0
            return max(1, int(self.window - (now - queue[0])) + 1)

    def hit(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            queue = self._prune(key, now)
            if queue is None:
                queue = deque()
                self._hits[key] = queue
            queue.append(now)

    def clear(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)
