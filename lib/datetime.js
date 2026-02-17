// lib/datetime.js - Unix→JST変換ユーティリティ

const ThreadsDateTime = (() => {
  const dateFormatter = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const timeFormatter = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  /**
   * Unixタイムスタンプ → JST日付文字列
   * @param {number} unixTimestamp - Unixタイムスタンプ（秒）
   * @returns {{ date: string, time: string }} - { date: "2026/02/17", time: "14:30:00" }
   */
  function fromUnix(unixTimestamp) {
    const ms = unixTimestamp * 1000;
    const d = new Date(ms);
    // dateFormatterは "2026/02/17" 形式
    const date = dateFormatter.format(d);
    const time = timeFormatter.format(d);
    return { date, time };
  }

  /**
   * 相対時間テキスト → 概算の日付・時間（DOMフォールバック用）
   * "4日前", "2時間前", "1週間前", "3月15日" 等に対応
   * @param {string} relativeText
   * @returns {{ date: string, time: string }}
   */
  function fromRelativeText(relativeText) {
    const now = new Date();
    const text = relativeText.trim();

    // "Xd" or "X日前" パターン
    let match = text.match(/(\d+)\s*[dD日]\s*(前|ago)?/);
    if (match) {
      now.setDate(now.getDate() - parseInt(match[1], 10));
      return formatDate(now);
    }

    // "Xh" or "X時間前" パターン
    match = text.match(/(\d+)\s*[hH時]\s*(間前|前|ago)?/);
    if (match) {
      now.setHours(now.getHours() - parseInt(match[1], 10));
      return formatDate(now);
    }

    // "Xm" or "X分前" パターン
    match = text.match(/(\d+)\s*[mM分]\s*(前|ago)?/);
    if (match) {
      now.setMinutes(now.getMinutes() - parseInt(match[1], 10));
      return formatDate(now);
    }

    // "Xw" or "X週間前" パターン
    match = text.match(/(\d+)\s*[wW週]\s*(間前|前|ago)?/);
    if (match) {
      now.setDate(now.getDate() - parseInt(match[1], 10) * 7);
      return formatDate(now);
    }

    // "X月Y日" パターン（日本語の日付）
    match = text.match(/(\d{1,2})月(\d{1,2})日/);
    if (match) {
      const month = parseInt(match[1], 10) - 1;
      const day = parseInt(match[2], 10);
      const d = new Date(now.getFullYear(), month, day);
      // 未来の日付なら前年
      if (d > now) d.setFullYear(d.getFullYear() - 1);
      return formatDate(d);
    }

    // "Jan 15" 等の英語日付パターン
    match = text.match(/([A-Za-z]+)\s+(\d{1,2})/);
    if (match) {
      const d = new Date(`${match[1]} ${match[2]}, ${now.getFullYear()}`);
      if (!isNaN(d.getTime())) {
        if (d > now) d.setFullYear(d.getFullYear() - 1);
        return formatDate(d);
      }
    }

    // パース不能 → 現在日時を返す（概算）
    return formatDate(now);
  }

  function formatDate(d) {
    const date = dateFormatter.format(d);
    const time = timeFormatter.format(d);
    return { date, time };
  }

  /**
   * ソート用: JST日付+時間 → Dateオブジェクト
   */
  function toSortableDate(dateStr, timeStr) {
    // "2026/02/17" + "14:30:00" → Date
    return new Date(`${dateStr.replace(/\//g, '-')}T${timeStr}+09:00`);
  }

  return { fromUnix, fromRelativeText, toSortableDate };
})();
