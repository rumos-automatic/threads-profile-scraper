// popup/popup.js - ポップアップ制御

const $username = document.getElementById('username-display');
const $message = document.getElementById('message');
const $postCount = document.getElementById('post-count');
const $scrollStatus = document.getElementById('scroll-status');
const $btnStart = document.getElementById('btn-start');
const $btnStop = document.getElementById('btn-stop');
const $errorArea = document.getElementById('error-area');

let currentTabId = null;

// ページ状態チェック
async function checkPage() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    currentTabId = tab.id;

    const response = await chrome.tabs.sendMessage(tab.id, { type: 'CHECK_PAGE' });
    if (response?.isThreadsProfile) {
      $username.textContent = `@${response.username}`;
      $btnStart.disabled = false;
      $message.textContent = '準備完了';

      if (response.isActive) {
        showRunningState();
        $postCount.textContent = `${response.totalPosts}件`;
      }
    } else {
      $username.textContent = '---';
      $message.textContent = 'Threadsのプロフィールページを開いてください';
      $btnStart.disabled = true;
    }
  } catch (e) {
    $username.textContent = '---';
    $message.textContent = 'Threadsのプロフィールページを開いてください';
    $btnStart.disabled = true;
  }
}

// storageから状態復元
async function restoreState() {
  const { scraperStatus } = await chrome.storage.local.get('scraperStatus');
  if (scraperStatus) {
    updateUI(scraperStatus);
  }
}

function showRunningState() {
  $btnStart.style.display = 'none';
  $btnStop.style.display = 'block';
  $scrollStatus.classList.add('pulsing');
}

function showIdleState() {
  $btnStart.style.display = 'block';
  $btnStop.style.display = 'none';
  $btnStart.disabled = false;
  $scrollStatus.classList.remove('pulsing');
}

function updateUI(status) {
  if (status.username) {
    $username.textContent = `@${status.username}`;
  }
  $postCount.textContent = `${status.totalPosts || 0}件`;

  if (status.state === 'running') {
    $message.textContent = status.message || 'スクレイピング中...';
    $scrollStatus.textContent = status.scrollCount != null ? `${status.scrollCount}回` : '実行中';
    showRunningState();
  } else if (status.state === 'completed') {
    $message.textContent = status.message || '完了';
    $scrollStatus.textContent = '完了';
    showIdleState();
  } else if (status.state === 'error') {
    $message.textContent = status.message || 'エラー';
    $scrollStatus.textContent = 'エラー';
    showIdleState();
    $errorArea.textContent = status.message;
    $errorArea.style.display = 'block';
  }
}

// 開始ボタン
$btnStart.addEventListener('click', async () => {
  if (!currentTabId) return;
  $errorArea.style.display = 'none';

  try {
    await chrome.tabs.sendMessage(currentTabId, { type: 'START_SCRAPE' });
    showRunningState();
    $message.textContent = '開始中...';
    $scrollStatus.textContent = '0回';
  } catch (e) {
    $errorArea.textContent = 'Content Scriptと通信できません。ページをリロードしてください。';
    $errorArea.style.display = 'block';
  }
});

// 停止ボタン
$btnStop.addEventListener('click', async () => {
  if (!currentTabId) return;
  try {
    await chrome.tabs.sendMessage(currentTabId, { type: 'STOP_SCRAPE' });
    $message.textContent = '停止中...';
  } catch (e) {
    // 無視
  }
});

// Content Scriptからのリアルタイム更新
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'STATUS_UPDATE') {
    updateUI(message);
  }
});

// 初期化
checkPage();
restoreState();
