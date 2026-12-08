// =========================================
// 気づきノート
// データは localStorage の "kizukiNotes" に、配列をJSON文字列にして保存する
//
// 1件のデータの形
// {
//   id: 1733450000000,          // 作成時刻をIDとして使う
//   date: "2026-12-06",         // 気づいた日
//   scene: "商談",              // シーン
//   title: "決めるのは会議の前", // ひとことで言うと
//   body: "....",               // 気づきの内容
//   posts: [ { sns: "X", at: "2026-12-06T10:00:00.000Z" } ] // 投稿した記録
// }
// =========================================

const STORAGE_KEY = "kizukiNotes";
const SETTINGS_KEY = "kizukiSettings"; // X Premium かどうかなどの設定

let notes = [];          // 全データ
let editingId = null;    // 編集中のID（新規のときは null）
let currentNoteId = null; // 投稿文を作っている気づきのID
let currentSns = "X";    // 選んでいるSNS
let settings = { xPremium: false };

// SNSごとの設定
const SNS = {
    X: { limit: 140, button: "Xで投稿する" },
    Threads: { limit: 500, button: "Threadsで投稿する" },
    note: { limit: null, button: "コピーしてnoteを開く" },
    Facebook: { limit: null, button: "コピーしてFacebookを開く" }
};


// -----------------------------------------
// 1. 保存と読み込み
// -----------------------------------------
function loadNotes() {
    const json = localStorage.getItem(STORAGE_KEY);
    notes = json ? JSON.parse(json) : [];
}

function saveNotes() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

function loadSettings() {
    const json = localStorage.getItem(SETTINGS_KEY);
    if (json) settings = JSON.parse(json);
}

function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

// SNSごとの文字数の上限（X は Premium なら 25,000文字）
function getLimit(sns) {
    if (sns === "X" && settings.xPremium) return 25000;
    return SNS[sns].limit;
}

function findNote(id) {
    return notes.find(function (n) { return n.id === id; });
}


// -----------------------------------------
// 2. 便利な関数
// -----------------------------------------

// 日付を "2026-12-06" の形にする
function toDateKey(d) {
    const m = ("0" + (d.getMonth() + 1)).slice(-2);
    const day = ("0" + d.getDate()).slice(-2);
    return d.getFullYear() + "-" + m + "-" + day;
}

// 今日の日付を "2026-12-06" の形で返す
function today() {
    return toDateKey(new Date());
}

// "2026-12-06T10:00:00Z" を "12/6 19:00" の形にする
function formatDateTime(iso) {
    const d = new Date(iso);
    const min = ("0" + d.getMinutes()).slice(-2);
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + d.getHours() + ":" + min;
}

// 入力された文字をそのままHTMLに入れると危ないので、記号を置き換える
function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// 画面下に通知を出す
function showToast(message) {
    $("#toast").text(message).stop(true, true).fadeIn(200).delay(1500).fadeOut(400);
}


// -----------------------------------------
// 3. 一覧の表示
// -----------------------------------------
function render() {
    const keyword = $("#search").val().trim();
    const scene = $("#filter_scene").val();
    const posted = $("#filter_posted").val();

    // 絞り込み
    const filtered = notes.filter(function (n) {
        if (keyword && (n.title + n.body + n.scene).indexOf(keyword) === -1) return false;
        if (scene && n.scene !== scene) return false;
        if (posted === "not" && n.posts.length > 0) return false;
        if (posted === "done" && n.posts.length === 0) return false;
        return true;
    });

    // 新しい日付が上に来るように並べる
    filtered.sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return b.id - a.id;
    });

    $("#count").text(filtered.length + "件 / 全" + notes.length + "件");

    if (filtered.length === 0) {
        $("#list").html('<li class="empty">まだ気づきがありません</li>');
        return;
    }

    let html = "";
    filtered.forEach(function (n) {
        // 投稿済みのバッジ
        let postedHtml = "";
        n.posts.forEach(function (p, i) {
            postedHtml += '<span class="post-badge" data-index="' + i + '" title="クリックで取り消し">'
                + escapeHtml(p.sns) + " " + formatDateTime(p.at) + " 投稿済</span>";
        });

        html += '<li class="card" data-id="' + n.id + '">'
            + '<div class="meta">'
            + '<span>' + escapeHtml(n.date) + '</span>'
            + (n.scene ? '<span class="scene-tag">' + escapeHtml(n.scene) + '</span>' : "")
            + '</div>'
            + (n.title ? '<p class="memo-title">' + escapeHtml(n.title) + '</p>' : "")
            + '<p class="memo-body">' + escapeHtml(n.body) + '</p>'
            + (postedHtml ? '<div class="posted">' + postedHtml + '</div>' : "")
            + '<div class="buttons">'
            + '<button class="small primary btn-generate">投稿文を作る</button>'
            + '<button class="small btn-edit">編集</button>'
            + '<button class="small danger btn-delete">削除</button>'
            + '</div>'
            + '</li>';
    });
    $("#list").html(html);
}

// シーンの絞り込みの選択肢を、保存されているシーンから作る
function renderSceneFilter() {
    const selected = $("#filter_scene").val();
    const scenes = [];
    notes.forEach(function (n) {
        if (n.scene && scenes.indexOf(n.scene) === -1) scenes.push(n.scene);
    });

    let html = '<option value="">すべてのシーン</option>';
    scenes.forEach(function (s) {
        html += '<option value="' + escapeHtml(s) + '">' + escapeHtml(s) + '</option>';
    });
    $("#filter_scene").html(html).val(selected);
    if ($("#filter_scene").val() === null) $("#filter_scene").val("");
}

function refresh() {
    renderSceneFilter();
    render();
    renderStats();
}


// -----------------------------------------
// 4. フォーム（保存・編集・クリア）
// -----------------------------------------
function resetForm() {
    editingId = null;
    $("#date").val(today());
    $("#scene").val("");
    $("#title").val("");
    $("#body").val("");
    $("#form_title").text("気づきを記録する");
    $("#save").text("保存");
    $(".form-card").removeClass("editing");
}

$("#save").on("click", function () {
    const body = $("#body").val().trim();
    if (body === "") {
        showToast("気づきの内容を入力してください");
        return;
    }

    const data = {
        date: $("#date").val() || today(),
        scene: $("#scene").val().trim(),
        title: $("#title").val().trim(),
        body: body
    };

    if (editingId) {
        // 編集：今あるデータを書き換える
        const note = findNote(editingId);
        $.extend(note, data);
        showToast("更新しました");
    } else {
        // 新規：配列に追加する
        data.id = Date.now();
        data.posts = [];
        notes.push(data);
        showToast("保存しました");
    }

    saveNotes();
    resetForm();
    refresh();
});

$("#reset").on("click", resetForm);

// 編集ボタン（一覧は後から作られるので、#list に対してイベントを付ける）
$("#list").on("click", ".btn-edit", function () {
    const id = $(this).closest("li").data("id");
    const note = findNote(id);

    editingId = id;
    $("#date").val(note.date);
    $("#scene").val(note.scene);
    $("#title").val(note.title);
    $("#body").val(note.body);
    $("#form_title").text("気づきを編集する");
    $("#save").text("更新");
    $(".form-card").addClass("editing");
    $("html, body").animate({ scrollTop: 0 }, 300);
});

// 削除ボタン
$("#list").on("click", ".btn-delete", function () {
    const id = $(this).closest("li").data("id");
    if (!confirm("この気づきを削除しますか？")) return;

    notes = notes.filter(function (n) { return n.id !== id; });
    saveNotes();
    if (editingId === id) resetForm();
    refresh();
    showToast("削除しました");
});

// 投稿済みバッジをクリックすると記録を取り消せる（押し間違え用）
$("#list").on("click", ".post-badge", function () {
    const id = $(this).closest("li").data("id");
    const index = $(this).data("index");
    if (!confirm("この投稿記録を取り消しますか？")) return;

    findNote(id).posts.splice(index, 1);
    saveNotes();
    refresh();
});

// 絞り込み
$("#search").on("input", render);
$("#filter_scene, #filter_posted").on("change", render);


// -----------------------------------------
// 5. 投稿文を作る（テンプレートで生成）
// -----------------------------------------

// X の文字数：全角は1文字、半角は0.5文字として数える
function countForX(text) {
    let count = 0;
    Array.from(text).forEach(function (ch) {
        count += ch.charCodeAt(0) < 0x1100 ? 0.5 : 1;
    });
    return Math.ceil(count);
}

function countChars(text, sns) {
    return sns === "X" ? countForX(text) : Array.from(text).length;
}

// 本文を短くして、全体が上限に収まるようにする
function fitToLimit(makeText, body, sns) {
    const limit = getLimit(sns);
    if (!limit) return makeText(body);

    let text = makeText(body);
    let chars = Array.from(body);
    while (countChars(text, sns) > limit && chars.length > 0) {
        chars = chars.slice(0, -1);
        text = makeText(chars.join("") + "…");
    }
    return text;
}

function generatePost(note, sns) {
    const title = note.title || note.body.split("\n")[0];
    // ハッシュタグには空白や記号（' など）が使えないので取り除く。例：G's → #Gs
    const tagWord = note.scene.replace(/[^0-9A-Za-z_぀-ヿ一-鿿]/g, "");
    const tag = tagWord ? "#" + tagWord : "";

    if (sns === "X") {
        return fitToLimit(function (body) {
            return "【" + title + "】\n\n" + body + "\n\n#気づき " + tag;
        }, note.body, sns).trim();
    }

    if (sns === "Threads") {
        return fitToLimit(function (body) {
            return (note.scene ? note.scene + "で" : "") + "ひとつ気づいたこと。\n\n"
                + "「" + title + "」\n\n"
                + body + "\n\n"
                + "みなさんはどうですか？";
        }, note.body, sns);
    }

    if (sns === "note") {
        return "タイトル案：" + title + "\n\n"
            + "■ きっかけ\n"
            + note.date + "、" + (note.scene || "ある場面") + "でのこと。\n"
            + "（ここに状況をくわしく書く）\n\n"
            + "■ 気づいたこと\n"
            + note.body + "\n\n"
            + "■ そこから考えたこと\n"
            + "（自分の考えや、読む人に役立つポイントを書く）\n\n"
            + "■ まとめ\n"
            + title + "。";
    }

    // Facebook
    return (note.scene ? note.scene + "で、" : "") + "ひとつ気づいたことがありました。\n\n"
        + title + "\n\n"
        + note.body + "\n\n"
        + "日々の小さな気づきを、これからも書き留めていこうと思います。";
}

// 文字数の表示を更新する
function updateCharCount() {
    const text = $("#post_text").val();
    const limit = getLimit(currentSns);
    const count = countChars(text, currentSns);

    if (currentSns === "X" && settings.xPremium) {
        // Premium は長文OK。ただしタイムラインで最初に見えるのは140字ほど
        let msg = count + "文字（全角換算）";
        if (count > 140) msg += "　※タイムラインでは最初の140字ほどが表示されます";
        $("#char_count").text(msg).toggleClass("over", count > limit);
    } else if (limit) {
        const unit = currentSns === "X" ? "（全角換算）" : "";
        $("#char_count").text(count + " / " + limit + "文字" + unit)
            .toggleClass("over", count > limit);
    } else {
        $("#char_count").text(count + "文字").removeClass("over");
    }
}

// SNSタブを切り替える
function selectSns(sns) {
    currentSns = sns;
    $(".tabs li").removeClass("active");
    $('.tabs li[data-sns="' + sns + '"]').addClass("active");
    $("#post_text").val(generatePost(findNote(currentNoteId), sns));
    $("#open_sns").text(SNS[sns].button);
    $("#premium_box").toggle(sns === "X"); // チェックボックスは X のときだけ出す
    updateCharCount();
}

// X Premium のオン／オフ（設定として保存しておく）
$("#x_premium").on("change", function () {
    settings.xPremium = $(this).prop("checked");
    saveSettings();
    selectSns("X"); // 文字数の上限が変わるので作り直す
});

// 「投稿文を作る」ボタン
$("#list").on("click", ".btn-generate", function () {
    currentNoteId = $(this).closest("li").data("id");
    selectSns("X");
    $("#modal").fadeIn(200);
});

$(".tabs li").on("click", function () {
    selectSns($(this).data("sns"));
});

$("#post_text").on("input", updateCharCount);

// 閉じる（×ボタン、または背景をクリック）
$("#modal_close").on("click", function () {
    $("#modal").fadeOut(200);
});
$("#modal").on("click", function (e) {
    if (e.target === this) $("#modal").fadeOut(200);
});


// -----------------------------------------
// 6. コピー・SNSを開く・投稿の記録
// -----------------------------------------
function copyText(text) {
    // 新しいやり方が使えればそれを使い、だめなら昔のやり方でコピーする
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text);
    } else {
        $("#post_text").select();
        document.execCommand("copy");
    }
}

$("#copy").on("click", function () {
    copyText($("#post_text").val());
    showToast("コピーしました");
});

$("#open_sns").on("click", function () {
    const text = $("#post_text").val();
    const encoded = encodeURIComponent(text);
    let url = "";

    if (currentSns === "X") {
        url = "https://twitter.com/intent/tweet?text=" + encoded;
    } else if (currentSns === "Threads") {
        url = "https://www.threads.net/intent/post?text=" + encoded;
    } else if (currentSns === "note") {
        copyText(text); // note と Facebook は文章を渡せないので、コピーしてから開く
        url = "https://note.com/";
    } else {
        copyText(text);
        url = "https://www.facebook.com/";
    }

    window.open(url, "_blank");

    // 投稿した記録を残す
    findNote(currentNoteId).posts.push({ sns: currentSns, at: new Date().toISOString() });
    saveNotes();
    refresh();
    $("#modal").fadeOut(200);
    showToast(currentSns + "への投稿を記録しました");
});


// -----------------------------------------
// 7. 投稿の記録（カレンダーとSNS別の回数）
// -----------------------------------------
const WEEKS = 26; // 何週間分を表示するか（26週 ≒ 半年）
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

// 全ての投稿記録を「日付ごと」にまとめる
// 例：{ "2026-12-06": [ {sns:"X", title:"..."}, ... ] }
function groupPostsByDate() {
    const byDate = {};
    notes.forEach(function (n) {
        n.posts.forEach(function (p) {
            const key = toDateKey(new Date(p.at));
            if (!byDate[key]) byDate[key] = [];
            byDate[key].push({ sns: p.sns, title: n.title || n.body.slice(0, 20) });
        });
    });
    return byDate;
}

// 回数から色の濃さ（0〜3）を決める
function levelOf(count) {
    if (count === 0) return 0;
    if (count === 1) return 1;
    if (count === 2) return 2;
    return 3;
}

function renderStats() {
    const byDate = groupPostsByDate();
    const now = new Date();

    // --- 合計・今月・連続日数 ---
    let total = 0;
    let month = 0;
    const thisMonth = today().slice(0, 7); // "2026-12"
    Object.keys(byDate).forEach(function (key) {
        total += byDate[key].length;
        if (key.slice(0, 7) === thisMonth) month += byDate[key].length;
    });

    // 今日（今日がまだなら昨日）から、さかのぼって何日続けて投稿しているか
    let streak = 0;
    const d = new Date(now);
    if (!byDate[toDateKey(d)]) d.setDate(d.getDate() - 1);
    while (byDate[toDateKey(d)]) {
        streak++;
        d.setDate(d.getDate() - 1);
    }

    $("#total_count").text(total);
    $("#month_count").text(month);
    $("#streak_count").text(streak);

    // --- カレンダー ---
    // 表示を始める日：今週の日曜日から (WEEKS - 1) 週間前
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - start.getDay() - (WEEKS - 1) * 7);
    const todayKey = today();

    // 左はしの曜日ラベル
    let html = '<div class="week labels"><div class="wday"></div>';
    WEEKDAYS.forEach(function (w, i) {
        html += '<div class="wday">' + (i % 2 === 1 ? w : "") + '</div>';
    });
    html += '</div>';

    const cur = new Date(start);
    let lastMonth = -1;
    for (let w = 0; w < WEEKS; w++) {
        // 月が変わった週だけ、上に「12月」のようなラベルを出す
        const label = cur.getMonth() !== lastMonth ? (cur.getMonth() + 1) + "月" : "";
        lastMonth = cur.getMonth();

        html += '<div class="week"><div class="month">' + label + '</div>';
        for (let i = 0; i < 7; i++) {
            const key = toDateKey(cur);
            const count = byDate[key] ? byDate[key].length : 0;
            const future = key > todayKey ? " future" : "";
            html += '<div class="day lv' + levelOf(count) + future + '" data-date="' + key + '"'
                + ' title="' + key + '：' + count + '回"></div>';
            cur.setDate(cur.getDate() + 1);
        }
        html += '</div>';
    }
    $("#calendar").html(html);

    // いちばん新しい週（右はし）が見えるようにスクロールしておく
    const wrap = $(".calendar-wrap");
    wrap.scrollLeft(wrap[0].scrollWidth);

    // --- SNS別の回数（横棒グラフ） ---
    const bySns = { X: 0, Threads: 0, note: 0, Facebook: 0 };
    Object.keys(byDate).forEach(function (key) {
        byDate[key].forEach(function (p) { bySns[p.sns]++; });
    });
    const max = Math.max(1, bySns.X, bySns.Threads, bySns.note, bySns.Facebook);

    let bars = "";
    Object.keys(bySns).forEach(function (sns) {
        const width = Math.round(bySns[sns] / max * 100);
        bars += '<li><span class="name">' + sns + '</span>'
            + '<span class="bar-bg"><span class="bar" style="width:' + width + '%; display:block;"></span></span>'
            + '<span class="num">' + bySns[sns] + '</span></li>';
    });
    $("#sns_bars").html(bars);
}

// 四角をタップしたら、その日の投稿を表示する
$("#calendar").on("click", ".day", function () {
    const key = $(this).data("date");
    const posts = groupPostsByDate()[key] || [];
    const d = new Date(key + "T00:00:00");
    const dateText = (d.getMonth() + 1) + "/" + d.getDate() + "（" + WEEKDAYS[d.getDay()] + "）";

    $(".day").removeClass("selected");
    $(this).addClass("selected");

    if (posts.length === 0) {
        $("#day_detail").text(dateText + "　投稿なし");
        return;
    }
    let text = dateText + "　" + posts.length + "回投稿";
    posts.forEach(function (p) {
        text += "\n・" + p.sns + "：" + p.title;
    });
    $("#day_detail").text(text);
});


// -----------------------------------------
// 8. ページを開いたとき
// -----------------------------------------
$("main").slideDown(500); //1000は1秒,500は0.5秒

loadNotes();
loadSettings();
$("#x_premium").prop("checked", settings.xPremium);
resetForm();
refresh();