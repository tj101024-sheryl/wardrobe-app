"""測試用環境設定：config.py 要求必須有 SECRET_KEY，這裡提供固定測試值。

這個值只在 pytest 期間有效，不會影響正式執行。
"""

import os

os.environ.setdefault(
    "SECRET_KEY", "test-secret-key-for-pytest-only-0123456789abcdef"
)
