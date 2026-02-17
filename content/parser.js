// content/parser.js - 隠しJSON + DOMパーサー

const ThreadsParser = (() => {
  const seenCodes = new Set();

  /**
   * JSONオブジェクトを再帰走査して edges 配列を見つける
   * edges[N].node.thread_items を含む配列を返す
   */
  function findEdgesContainer(obj, depth = 0) {
    if (depth > 20 || obj == null || typeof obj !== 'object') return null;

    if (Array.isArray(obj)) {
      // edges配列そのものかチェック
      if (obj.length > 0 && obj[0]?.node?.thread_items) {
        return obj;
      }
      for (const item of obj) {
        const result = findEdgesContainer(item, depth + 1);
        if (result) return result;
      }
      return null;
    }

    // edgesプロパティを直接探す
    if (obj.edges && Array.isArray(obj.edges)) {
      if (obj.edges.length > 0 && obj.edges[0]?.node?.thread_items) {
        return obj.edges;
      }
    }

    // 再帰探索
    for (const key of Object.keys(obj)) {
      const result = findEdgesContainer(obj[key], depth + 1);
      if (result) return result;
    }

    return null;
  }

  /**
   * 隠しJSON (<script data-sjs>) から投稿データを抽出
   * @returns {Array} 新規投稿の配列
   */
  function extractFromHiddenJSON() {
    const posts = [];
    const scripts = document.querySelectorAll('script[type="application/json"][data-sjs]');

    for (const script of scripts) {
      try {
        const json = JSON.parse(script.textContent);
        const edges = findEdgesContainer(json);
        if (!edges) continue;

        for (const edge of edges) {
          const threadItems = edge?.node?.thread_items;
          if (!threadItems || !Array.isArray(threadItems)) continue;

          for (const item of threadItems) {
            const post = item?.post;
            if (!post || !post.code) continue;
            if (seenCodes.has(post.code)) continue;

            seenCodes.add(post.code);

            const takenAt = post.taken_at;
            const { date, time } = takenAt
              ? ThreadsDateTime.fromUnix(takenAt)
              : { date: '', time: '' };

            posts.push({
              code: post.code,
              date,
              time,
              text: post.caption?.text || '',
              likeCount: post.like_count ?? 0,
              replyCount: post.text_post_app_info?.direct_reply_count ?? 0,
              repostCount: post.text_post_app_info?.repost_count ?? 0,
              quoteCount: post.text_post_app_info?.quote_count ?? 0,
              tag: post.text_post_app_info?.tag_header?.display_name || '',
              hasCarousel: Array.isArray(post.carousel_media) && post.carousel_media.length > 0,
              source: 'json',
            });
          }
        }
      } catch (e) {
        // JSONパース失敗 → スキップ
      }
    }

    return posts;
  }

  /**
   * 投稿リンクから投稿全体のコンテナを見つける
   * pressable-container → 親を辿ってSVG（エンゲージメント）を含む階層まで上がる
   */
  function findPostContainer(link) {
    // まずpressable-containerを探す
    const pressable = link.closest('[data-pressable-container]');
    if (pressable) {
      // pressableの親を辿り、エンゲージメントSVGを含む最初の要素を返す
      let el = pressable;
      for (let i = 0; i < 5; i++) {
        el = el.parentElement;
        if (!el) break;
        const hasSvg = el.querySelector('svg[aria-label*="いいね"], svg[aria-label*="Like"]');
        if (hasSvg) return el;
      }
      // SVGが見つからなければpressableの親を返す
      return pressable.parentElement;
    }
    // フォールバック: リンクから上に辿る
    let el = link;
    for (let i = 0; i < 10; i++) {
      el = el.parentElement;
      if (!el) break;
      if (el.querySelector('svg[aria-label*="いいね"], svg[aria-label*="Like"]')) return el;
    }
    return link.parentElement?.parentElement;
  }

  /**
   * コンテナ内のエンゲージメント数を抽出
   * Threadsは <div role="button"> 内に <svg aria-label="..."> + <span>数字</span> の構造
   */
  function extractEngagement(container) {
    const result = { likeCount: 0, replyCount: 0, repostCount: 0 };
    const svgs = container.querySelectorAll('svg[aria-label][role="img"]');

    for (const svg of svgs) {
      const label = svg.getAttribute('aria-label') || '';
      // SVGの親ボタン（div[role="button"]）内の数字spanを探す
      const btn = svg.closest('[role="button"]');
      if (!btn) continue;

      const numSpan = [...btn.querySelectorAll('span')].find(s => {
        const t = [...s.childNodes]
          .filter(n => n.nodeType === Node.TEXT_NODE)
          .map(n => n.textContent.trim())
          .join('');
        return /^\d+$/.test(t);
      });
      const count = numSpan ? parseInt(numSpan.textContent.trim(), 10) : 0;

      if (label.includes('いいね') || label.includes('Like')) {
        result.likeCount = count;
      } else if (label.includes('返信') || label.includes('Repl')) {
        result.replyCount = count;
      } else if (label.includes('再投稿') || label.includes('Repost')) {
        result.repostCount = count;
      }
    }

    return result;
  }

  /**
   * DOMから投稿データを抽出（フォールバック）
   * @returns {Array} 新規投稿の配列
   */
  function extractFromDOM() {
    const posts = [];

    // 投稿リンクから投稿IDを抽出
    const postLinks = document.querySelectorAll('a[href*="/post/"]');
    const codeMap = new Map();

    for (const link of postLinks) {
      const match = link.href.match(/\/@[\w.]+\/post\/([\w-]+)/);
      if (!match) continue;
      const code = match[1];
      if (seenCodes.has(code)) continue;

      const container = findPostContainer(link);
      if (!container || codeMap.has(code)) continue;
      codeMap.set(code, container);
    }

    for (const [code, container] of codeMap) {
      seenCodes.add(code);

      // タイムスタンプ
      const timeEl = container.querySelector('time');
      const timeText = timeEl?.textContent || timeEl?.getAttribute('datetime') || '';
      const { date, time } = timeEl?.getAttribute('datetime')
        ? ThreadsDateTime.fromUnix(new Date(timeEl.getAttribute('datetime')).getTime() / 1000)
        : ThreadsDateTime.fromRelativeText(timeText);

      // エンゲージメント数の抽出（SVG aria-label + 数字span）
      const { likeCount, replyCount, repostCount } = extractEngagement(container);

      // 投稿テキスト
      const textNodes = container.querySelectorAll('[dir="auto"]');
      let text = '';
      for (const node of textNodes) {
        const t = node.textContent?.trim();
        // ユーザー名やタグでない長めのテキストを投稿内容とみなす
        if (t && t.length > 10 && !t.match(/^[\w.]+$/) && !t.match(/^(フォロワー|フォロー中)/)) {
          text = t;
          break;
        }
      }

      // タグ（SVGの隣のリンクから取得を試みる）
      let tag = '';
      const tagLink = container.querySelector('a[href*="serp_type=tags"]');
      if (tagLink) {
        tag = tagLink.textContent?.trim() || '';
      }

      posts.push({
        code,
        date,
        time,
        text,
        likeCount,
        replyCount,
        repostCount,
        quoteCount: 0,
        tag,
        hasCarousel: false,
        source: 'dom',
      });
    }

    return posts;
  }

  /**
   * JSON優先 → DOMフォールバックで投稿を抽出
   */
  function extract() {
    const jsonPosts = extractFromHiddenJSON();
    const domPosts = extractFromDOM();
    return [...jsonPosts, ...domPosts];
  }

  /**
   * 重複排除セットをリセット
   */
  function reset() {
    seenCodes.clear();
  }

  /**
   * 現在の取得済み投稿コード数
   */
  function getSeenCount() {
    return seenCodes.size;
  }

  return { extract, extractFromHiddenJSON, extractFromDOM, reset, getSeenCount };
})();
