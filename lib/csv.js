// lib/csv.js - BOM付きUTF-8 CSV生成

const ThreadsCSV = (() => {
  const HEADERS = ['日付', '時間(JST)', '投稿ID', 'タグ', '投稿内容', 'URL', 'いいね数', '返信数', 'リポスト数', '引用数'];

  /**
   * セルのエスケープ処理
   * ダブルクォート、カンマ、改行を含む場合はダブルクォートで囲む
   */
  function escapeCell(value) {
    const str = value == null ? '' : String(value);
    if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * 投稿データ配列 → CSV文字列（BOM付きUTF-8）
   * @param {Array} posts - パース済み投稿オブジェクトの配列
   * @param {string} username - ユーザー名（URL生成用）
   * @returns {string} CSV文字列
   */
  function generate(posts, username) {
    // 時系列ソート（古い順）
    const sorted = [...posts].sort((a, b) => {
      const dateA = ThreadsDateTime.toSortableDate(a.date, a.time);
      const dateB = ThreadsDateTime.toSortableDate(b.date, b.time);
      return dateA - dateB;
    });

    const rows = [HEADERS.map(escapeCell).join(',')];

    for (const post of sorted) {
      const url = `https://www.threads.net/@${username}/post/${post.code}`;
      const row = [
        post.date,
        post.time,
        post.code,
        post.tag || '',
        post.text || '',
        url,
        post.likeCount ?? 0,
        post.replyCount ?? 0,
        post.repostCount ?? 0,
        post.quoteCount ?? 0,
      ].map(escapeCell).join(',');
      rows.push(row);
    }

    // BOM + CSV
    return '\uFEFF' + rows.join('\r\n');
  }

  /**
   * CSV文字列 → Blob URL（ダウンロード用）
   */
  function toBlob(csvString) {
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8' });
    return URL.createObjectURL(blob);
  }

  return { generate, toBlob, escapeCell };
})();
