// content/scroller.js - 自動スクロール制御

const ThreadsScroller = (() => {
  let isRunning = false;
  let scrollCount = 0;
  let noNewPostStreak = 0;
  const MAX_NO_NEW_STREAK = 5;
  const TIMEOUT_MS = 5 * 60 * 1000; // 5分タイムアウト
  const LONG_BREAK_INTERVAL = 20;

  function randomDelay(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 1回スクロールして待機
   */
  async function scrollOnce() {
    const scrollAmount = window.innerHeight * (0.7 + Math.random() * 0.5);
    window.scrollBy({ top: scrollAmount, behavior: 'smooth' });
    scrollCount++;

    // 20回毎に長めの休憩
    if (scrollCount % LONG_BREAK_INTERVAL === 0) {
      await sleep(randomDelay(5000, 10000));
    } else {
      await sleep(randomDelay(2000, 4000));
    }
  }

  /**
   * 自動スクロールループ
   * @param {Function} onScroll - スクロール毎のコールバック ({ newPosts, totalPosts, scrollCount })
   * @param {Function} onComplete - 完了時コールバック ({ reason, totalPosts })
   */
  async function start(onScroll, onComplete) {
    isRunning = true;
    scrollCount = 0;
    noNewPostStreak = 0;
    const startTime = Date.now();

    while (isRunning) {
      // タイムアウトチェック
      if (Date.now() - startTime > TIMEOUT_MS) {
        onComplete({ reason: 'timeout', totalPosts: ThreadsParser.getSeenCount() });
        break;
      }

      const beforeCount = ThreadsParser.getSeenCount();

      await scrollOnce();

      // 投稿抽出
      const newPosts = ThreadsParser.extract();
      const afterCount = ThreadsParser.getSeenCount();

      if (afterCount > beforeCount) {
        noNewPostStreak = 0;
      } else {
        noNewPostStreak++;
      }

      onScroll({
        newPosts,
        totalPosts: afterCount,
        scrollCount,
        noNewPostStreak,
      });

      // 5回連続で新規なし → 完了
      if (noNewPostStreak >= MAX_NO_NEW_STREAK) {
        onComplete({ reason: 'no_new_posts', totalPosts: afterCount });
        break;
      }
    }

    if (!isRunning) {
      onComplete({ reason: 'stopped', totalPosts: ThreadsParser.getSeenCount() });
    }

    isRunning = false;
  }

  function stop() {
    isRunning = false;
  }

  function getStatus() {
    return { isRunning, scrollCount, noNewPostStreak };
  }

  return { start, stop, getStatus };
})();
