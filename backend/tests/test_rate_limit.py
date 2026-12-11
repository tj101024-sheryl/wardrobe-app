from app.services.rate_limit import SlidingCounter


def test_allows_until_limit():
    counter = SlidingCounter(limit=3, window_seconds=60)
    assert counter.retry_after("a") == 0
    counter.hit("a")
    counter.hit("a")
    assert counter.retry_after("a") == 0
    counter.hit("a")
    assert counter.retry_after("a") > 0


def test_keys_are_independent():
    counter = SlidingCounter(limit=1, window_seconds=60)
    counter.hit("a")
    assert counter.retry_after("a") > 0
    assert counter.retry_after("b") == 0


def test_clear_resets_counter():
    counter = SlidingCounter(limit=1, window_seconds=60)
    counter.hit("a")
    assert counter.retry_after("a") > 0
    counter.clear("a")
    assert counter.retry_after("a") == 0


def test_window_expires():
    counter = SlidingCounter(limit=1, window_seconds=0.05)
    counter.hit("a")
    assert counter.retry_after("a") > 0
    import time

    time.sleep(0.08)
    assert counter.retry_after("a") == 0
