// content/content.js - メインオーケストレータ

(() => {
  let allPosts = [];
  let username = '';
  let isActive = false;

  // URLからユーザー名を取得
  function getUsernameFromURL() {
    const match = window.location.pathname.match(/\/@([\w.]+)/);
    return match ? match[1] : '';
  }

  // 状態をstorage + ポップアップに送信
  function updateStatus(status) {
    const data = {
      type: 'STATUS_UPDATE',
      ...status,
      username,
      totalPosts: allPosts.length,
    };
    chrome.runtime.sendMessage(data).catch(() => {});
    chrome.storage.local.set({ scraperStatus: data });
  }

  // スクレイピング開始
  async function startScraping() {
    if (isActive) return;
    isActive = true;

    username = getUsernameFromURL();
    if (!username) {
      updateStatus({ state: 'error', message: 'ユーザー名を取得できません' });
      isActive = false;
      return;
    }

    // リセット
    ThreadsParser.reset();
    allPosts = [];

    updateStatus({ state: 'running', message: '初期データ取得中...', scrollCount: 0 });

    // 初期投稿を取得（隠しJSON）
    const initialPosts = ThreadsParser.extract();
    allPosts.push(...initialPosts);
    updateStatus({
      state: 'running',
      message: `初期取得: ${initialPosts.length}件。スクロール開始...`,
      scrollCount: 0,
    });

    // 自動スクロール開始
    await ThreadsScroller.start(
      // onScroll
      ({ newPosts, totalPosts, scrollCount, noNewPostStreak }) => {
        allPosts.push(...newPosts);
        updateStatus({
          state: 'running',
          message: `スクロール中... (残り${MAX_NO_NEW_STREAK - noNewPostStreak}回で終了判定)`,
          scrollCount,
        });
      },
      // onComplete
      ({ reason, totalPosts }) => {
        const reasonText = {
          no_new_posts: '新規投稿なしで完了',
          timeout: 'タイムアウトで終了',
          stopped: '手動停止',
        }[reason] || reason;

        updateStatus({
          state: 'completed',
          message: `${reasonText} (${allPosts.length}件)`,
          scrollCount: ThreadsScroller.getStatus().scrollCount,
        });

        // CSV生成 & ダウンロードリクエスト
        if (allPosts.length > 0) {
          const csvString = ThreadsCSV.generate(allPosts, username);
          const blobUrl = ThreadsCSV.toBlob(csvString);
          const now = new Date();
          const dateStr = now.toISOString().slice(0, 10);
          const filename = `${username}_threads_${dateStr}.csv`;

          chrome.runtime.sendMessage({
            type: 'DOWNLOAD_CSV',
            url: blobUrl,
            filename,
          }).catch(() => {});
        }

        isActive = false;
      }
    );
  }

  const MAX_NO_NEW_STREAK = 5;

  // スクレイピング停止
  function stopScraping() {
    ThreadsScroller.stop();
    isActive = false;
  }

  // メッセージリスナー
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.type) {
      case 'START_SCRAPE':
        startScraping();
        sendResponse({ ok: true });
        break;

      case 'STOP_SCRAPE':
        stopScraping();
        sendResponse({ ok: true });
        break;

      case 'CHECK_PAGE': {
        const un = getUsernameFromURL();
        sendResponse({
          ok: true,
          isThreadsProfile: !!un,
          username: un,
          isActive,
          totalPosts: allPosts.length,
        });
        break;
      }

      default:
        sendResponse({ ok: false });
    }
    return true; // 非同期レスポンス対応
  });
})();
