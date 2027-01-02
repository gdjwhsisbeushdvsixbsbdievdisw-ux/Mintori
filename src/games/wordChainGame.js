import { escapeHtml } from "../app/dom";
import { getGameProgress, recordGameResult } from "./gameProgress";
import { sfx } from "./soundFx";

const WORD_LIST = [
  "bầu trời", "trời xanh", "xanh biếc", "xanh lá", "lá cây", "cây cối", "cối xay", "xay lúa",
  "lúa nước", "nước biển", "biển cả", "biển rộng", "rộng lớn", "lớn lao", "lao động", "động lực",
  "lực sĩ", "sĩ diện", "diện tích", "tích cực", "cực khổ", "khổ tâm", "tâm hồn", "hồn nhiên",
  "nhiên liệu", "liệu pháp", "pháp luật", "luật sư", "sư phụ", "phụ nữ", "nữ tính", "tính cách",
  "cách mạng", "mạng lưới", "lưới điện", "điện thoại", "thoại trường", "trường học", "học sinh", "sinh viên",
  "viên mãn", "mãn nhãn", "nhãn quan", "quan tâm", "tâm lý", "lý tưởng", "tưởng tượng", "tượng đài",
  "đài phát", "phát triển", "triển lãm", "lãm cảnh", "cảnh đẹp", "đẹp trai", "trai tráng", "tráng lệ",
  "lệ phí", "phí phạm", "phạm vi", "vi diệu", "diệu kỳ", "kỳ lạ", "lạ lùng", "lùng sục",
  "hòa bình", "bình minh", "minh họa", "họa sĩ", "bình yên", "yên tĩnh", "tĩnh lặng", "lặng lẽ",
  "lẽ sống", "sống động", "động viên", "viên gạch", "gạch ngói", "ngói đỏ", "đỏ thắm", "thắm thiết",
  "thiết kế", "kế hoạch", "hoạch định", "định hướng", "hướng dương", "dương cầm", "cầm tay", "tay nghề",
  "nghề nghiệp", "nghiệp vụ", "vụ mùa", "mùa xuân", "xuân xanh", "mùa hạ", "hạ nhiệt", "nhiệt tình",
  "tình bạn", "bạn thân", "thân thiện", "thiện chí", "chí hướng", "mùa thu", "thu hoạch", "mùa đông",
  "đông vui", "vui vẻ", "vẻ đẹp", "đẹp mắt", "mắt kính", "kính trọng", "trọng tâm", "tâm sự",
  "sự kiện", "kiện toàn", "toàn cầu", "cầu vồng", "vồng sáng", "sáng tạo", "tạo hình", "hình ảnh",
  "ảnh hưởng", "hưởng ứng", "ứng dụng", "dụng cụ", "cụ thể", "thể thao", "thao tác", "tác phẩm",
  "phẩm chất", "chất lượng", "lượng tử", "tử tế", "tế bào", "bào chữa", "chữa lành", "lành mạnh",
  "mạnh mẽ", "mẽ người", "người thân", "thân thiết", "gia đình", "đình làng", "làng quê", "quê hương",
  "hương vị", "vị trí", "trí tuệ", "tuệ giác", "giác quan", "giấc mơ", "mơ mộng", "mộng đẹp",
  "mây trắng", "trắng xóa", "xóa bỏ", "bỏ qua", "qua lại", "lại gần", "gần gũi", "gũi nhau",
  "hoa đào", "đào tạo", "hoa mai", "mai sau", "sau cùng", "cùng nhau", "nhau thai", "hoa hồng",
  "hồng hào", "hào hứng", "hứng thú", "thú vị", "vị ngọt", "ngọt ngào", "ngào ngạt", "hoa cúc",
  "cúc họa", "ánh nắng", "nắng gió", "gió mát", "mát lành", "ánh trăng", "trăng rằm", "rằm tháng",
  "tháng năm", "năm học", "học bổng", "bổng lộc", "lộc non", "non sông", "sông núi", "núi non",
  "núi cao", "cao nguyên", "nguyên liệu", "ngôi sao", "sao sáng", "sáng suốt", "suốt ngày", "ngày đêm",
  "đêm khuya", "khuya khoắt", "cà phê", "phê bình", "bình luận", "luận điểm", "điểm danh", "danh lam",
  "lam lũ", "trà sữa", "sữa tươi", "tươi cười", "cười đùa", "đùa vui", "vui chơi", "chơi đùa",
  "bánh mì", "mì gói", "gói quà", "quà tặng", "tặng phẩm", "phở bò", "bò sữa", "bún chả",
  "con mèo", "mèo con", "con chó", "chó săn", "săn bắn", "bắn cung", "cung đàn", "đàn piano",
  "con cá", "cá chép", "cá vàng", "vàng bạc", "bạc trắng", "con chim", "chim sẻ", "sẻ chia",
  "chia sẻ", "con ngựa", "ngựa vằn", "con hổ", "hổ báo", "báo chí", "chí công", "công nghệ",
  "nghệ thuật", "thuật toán", "toán học", "văn học", "văn hóa", "hóa học", "lịch sử", "sử sách",
  "sách vở", "vở bài", "bài hát", "hát ca", "ca sĩ", "âm nhạc", "nhạc cụ", "đọc sách",
  "câu chuyện", "chuyện vui", "truyện tranh", "tranh vẽ", "vẽ tranh", "bức thư", "thư viện", "viện bảo",
  "bảo vệ", "vệ sinh", "bảo tàng", "tàng trữ", "đồng hồ", "hồ nước", "nước ngọt", "điện tử",
  "máy tính", "tính toán", "tính năng", "năng lượng", "lượng mưa", "mưa rào", "rào cản", "cản trở",
  "trở về", "về nhà", "nhà cửa", "cửa hàng", "hàng hóa", "nhà sách", "thành phố", "phố cổ",
  "cổ kính", "cổ tích", "tích lũy", "lũy tre", "tre xanh", "rừng cây", "cây xanh", "đại dương",
  "cánh đồng", "đồng cỏ", "cỏ cây", "bàn học", "bàn tay", "tay lái", "lái xe", "xe đạp",
  "đạp gió", "xe máy", "máy bay", "bay cao", "cao ốc", "tàu hỏa", "hỏa tiễn", "tàu thủy",
  "thủy triều", "triều cường", "cường độ", "độ cao", "kiến thức", "thức ăn", "ăn uống", "uống nước",
  "thể dục", "dục vọng", "vọng âm", "âm thanh", "thanh bình", "bình tĩnh", "tự tin", "tin tưởng",
  "tự do", "do dự", "dự án", "án lệ", "thành công", "công việc", "việc làm", "làm giàu",
  "giàu có", "có ích", "ích lợi", "lợi thế", "thế giới", "giới trẻ", "trẻ thơ", "thơ ca",
  "hạnh phúc", "phúc lợi", "ước mơ", "mơ ước", "niềm vui", "vui nhộn", "nhộn nhịp", "nhịp sống",
  "sức khỏe", "khỏe mạnh", "bình an", "an toàn", "toàn diện", "diện mạo", "mạo hiểm", "hiểm nguy",
  "nguy cơ", "cơ hội", "hội nghị", "nghị lực", "tinh thần", "thần thoại", "kỷ niệm", "niệm phật",
  "đoàn kết", "kết nối", "nối tiếp", "tiếp sức", "sức mạnh", "chăm chỉ", "chỉ dẫn", "dẫn đường",
  "đường phố", "đường sắt", "sắt đá", "đá quý", "quý giá", "giá trị", "trị liệu", "tìm kiếm",
  "kiếm tiền", "tiền bạc", "bầu bạn", "bạn bè", "bè phái", "bút chì", "chì màu", "màu sắc",
  "sắc đẹp", "cầu vồng", "khám phá", "phá cách", "gió nhẹ", "nhẹ nhàng", "nhàng hạ", "sương sớm",
  "sớm mai", "nụ cười", "ánh sáng", "bình chọn", "chọn lọc", "lọc nước", "làn gió", "mưa phùn",
  "phùn hoa", "lá vàng", "vàng óng", "nắng mai", "đồi núi", "đồng quê", "suối nước", "cầu thang",
  "thang máy", "chân trời", "chân thành", "thành thật", "thật thà", "thà rằng", "nghiêng mình", "mình hạc",
  "trái tim", "tim mạch", "mạch máu", "máu lửa", "lửa trại", "trại hè", "hè phố", "mùa hè",
  "ngân hà", "hà nội", "nội dung", "dung hòa", "hải âu", "âu yếm", "bầu cử", "cử chỉ",
  "kính lúp", "thư giãn", "giãn cách", "nét đẹp", "nét chữ", "chữ viết", "viết lách", "câu thơ",
  "thơ mộng", "mái nhà", "mái trường", "trường sa", "sa mạc", "mạc khải", "phương hướng", "phương xa",
  "xa xôi", "xôi gấc", "gấc đỏ", "hạt giống", "giống cây", "đất nước", "lòng đất", "đất trời"
];

function normPhrase(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getSyllables(phrase) {
  const parts = normPhrase(phrase).split(" ").filter(Boolean);
  return { first: parts[0] || "", last: parts[parts.length - 1] || "", count: parts.length };
}

const DICT = Array.from(new Set(WORD_LIST.map(normPhrase))).filter((w) => getSyllables(w).count === 2);

const BY_FIRST = new Map();
for (const word of DICT) {
  const { first } = getSyllables(word);
  if (!BY_FIRST.has(first)) BY_FIRST.set(first, []);
  BY_FIRST.get(first).push(word);
}

export function mountWordChainGame(container, { onProgressChange }) {
  let progress = getGameProgress("wordchain");
  let level = progress.level;
  let used = new Set();
  let chain = [];
  let requiredStart = "";
  let timeLeft = 20;
  let maxTime = Math.max(7, 21 - level);
  let targetRounds = Math.min(4 + level, 12);
  let playerRounds = 0;
  let status = "playing"; // playing | won | lost
  let feedback = "";
  let timerId = null;

  function clearTimer() {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    clearTimer();
    timeLeft = maxTime;
    timerId = window.setInterval(() => {
      if (!container.isConnected) {
        clearTimer();
        return;
      }
      if (status !== "playing") {
        clearTimer();
        return;
      }
      timeLeft -= 1;
      const tEl = container.querySelector("[data-wc-timer]");
      if (tEl) tEl.textContent = `${Math.max(0, timeLeft)}s`;
      if (timeLeft <= 0) {
        clearTimer();
        loseRound("Hết giờ mất rồi!");
      }
    }, 1000);
  }

  function pickBotWord(startsWith) {
    const candidates = (BY_FIRST.get(startsWith) || []).filter((w) => !used.has(w));
    if (candidates.length === 0) return null;

    // Harder levels prefer words whose ending syllable leaves fewer replies for the player
    const scored = candidates.map((w) => {
      const end = getSyllables(w).last;
      const replies = (BY_FIRST.get(end) || []).filter((r) => !used.has(r) && r !== w).length;
      return { word: w, replies };
    });

    if (level <= 1) {
      // Easy: pick word that still has replies
      const friendly = scored.filter((s) => s.replies >= 1);
      const pool = friendly.length ? friendly : scored;
      return pool[Math.floor(Math.random() * pool.length)].word;
    }

    // Higher levels: prefer tighter endings (1..2 replies) or trapping endings (0 replies)
    scored.sort((a, b) => a.replies - b.replies);
    const take = Math.max(1, Math.min(scored.length, Math.max(1, 5 - Math.floor(level / 2))));
    return scored[Math.floor(Math.random() * take)].word;
  }

  function winGame(msg) {
    status = "won";
    clearTimer();
    progress = recordGameResult("wordchain", { won: true, score: playerRounds * 25 + level * 40 });
    level = progress.level;
    feedback = msg;
    sfx.win();
    onProgressChange?.();
    render();
  }

  function loseRound(msg) {
    status = "lost";
    clearTimer();
    progress = recordGameResult("wordchain", { won: false, score: playerRounds * 15, advanceLevel: false });
    feedback = msg;
    sfx.lose();
    onProgressChange?.();
    render();
  }

  function startMatch() {
    used = new Set();
    chain = [];
    playerRounds = 0;
    status = "playing";
    maxTime = Math.max(7, 21 - level);
    targetRounds = Math.min(4 + level, 12);

    // Bot opens with a word guaranteed to have a reply
    const openers = DICT.filter((w) => {
      const end = getSyllables(w).last;
      return (BY_FIRST.get(end) || []).length >= 2;
    });
    const firstWord = openers[Math.floor(Math.random() * openers.length)] || "bầu trời";
    used.add(firstWord);
    chain.push({ by: "ai", word: firstWord });
    requiredStart = getSyllables(firstWord).last;
    feedback = `Hãy nhập cụm 2 tiếng bắt đầu bằng “${requiredStart}”.`;
    render();
    startTimer();
  }

  function submitWord(raw) {
    if (status !== "playing") return;
    const phrase = normPhrase(raw);
    const { first, last, count } = getSyllables(phrase);
    if (count !== 2) {
      feedback = "Cần nhập đúng 2 tiếng cách nhau bằng dấu cách (ví dụ: trời xanh).";
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    if (first !== requiredStart) {
      feedback = `Từ phải bắt đầu bằng “${requiredStart}”.`;
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    if (used.has(phrase)) {
      feedback = `Từ “${phrase}” đã dùng rồi!`;
      sfx.tap();
      updateFeedbackOnly();
      return;
    }
    if (!DICT.includes(phrase) && phrase.length < 4) {
      feedback = "Cụm từ không hợp lệ.";
      updateFeedbackOnly();
      return;
    }

    // Accept valid player Vietnamese 2-syllable chain words (dictionary + creative valid words!)
    used.add(phrase);
    chain.push({ by: "you", word: phrase });
    playerRounds++;
    sfx.score();

    if (playerRounds >= targetRounds) {
      winGame(`Xuất sắc! Hoàn thành ${targetRounds} lượt ở cấp ${level}. Đã lên cấp ${level + 1}!`);
      return;
    }

    const botWord = pickBotWord(last);
    if (!botWord) {
      winGame(`AI bí từ ở tiếng “${last}”! Bạn thắng và lên cấp ${level + 1}.`);
      return;
    }

    used.add(botWord);
    chain.push({ by: "ai", word: botWord });
    requiredStart = getSyllables(botWord).last;
    feedback = `AI đáp “${botWord}”. Tới lượt bạn với “${requiredStart}”.`;
    render();
    startTimer();
  }

  function showHint() {
    if (status !== "playing") return;
    const choices = (BY_FIRST.get(requiredStart) || []).filter((w) => !used.has(w));
    if (choices.length === 0) {
      feedback = `Từ điển chưa có gợi ý cho “${requiredStart}” — bạn tự nghĩ cụm 2 tiếng hợp lệ nhé!`;
    } else {
      const hint = choices[Math.floor(Math.random() * choices.length)];
      const input = container.querySelector("[data-wc-input]");
      if (input) input.value = hint;
      feedback = `Gợi ý: thử “${hint}”.`;
    }
    sfx.tap();
    updateFeedbackOnly();
  }

  function updateFeedbackOnly() {
    const fb = container.querySelector("[data-wc-feedback]");
    if (fb) fb.textContent = feedback;
  }

  function render() {
    const historyHtml = chain
      .slice(-10)
      .map(
        (item) => `<div class="mg-wc-item ${item.by === "you" ? "is-you" : "is-ai"}">
          <span class="mg-wc-by">${item.by === "you" ? "Bạn" : "AI"}</span>
          <strong>${escapeHtml(item.word)}</strong>
        </div>`
      )
      .join("");

    container.innerHTML = `
      <div class="mg-panel stack-3">
        <div class="mg-hud">
          <div class="mg-hud-item"><span class="mg-hud-label">Cấp</span><strong class="mg-hud-val font-mono-num">${level}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Tiến độ</span><strong class="mg-hud-val font-mono-num">${playerRounds}/${targetRounds}</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Giờ</span><strong class="mg-hud-val font-mono-num" data-wc-timer>${Math.max(0, timeLeft)}s</strong></div>
          <div class="mg-hud-item"><span class="mg-hud-label">Mỗi lượt</span><strong class="mg-hud-val font-mono-num">${maxTime}s</strong></div>
        </div>

        <div class="mg-wc-chain">${historyHtml}</div>

        <p class="mg-status-line ${status === "won" ? "text-success" : status === "lost" ? "text-danger" : ""}" data-wc-feedback>${escapeHtml(feedback)}</p>

        ${
          status === "playing"
            ? `<form class="mg-wc-form" data-wc-form>
                <input class="input-field" data-wc-input placeholder="Nhập cụm 2 tiếng bắt đầu bằng “${escapeHtml(requiredStart)}”..." autocomplete="off" />
                <button type="submit" class="btn btn-primary btn-sm">Gửi</button>
                <button type="button" class="btn btn-outline btn-sm" data-wc-action="hint">Gợi ý</button>
              </form>`
            : `<div class="row-wrap" style="justify-content:center">
                <button type="button" class="btn btn-primary btn-sm" data-wc-action="restart">${
                  status === "won" ? `Chơi cấp ${level}` : "Chơi lại"
                }</button>
              </div>`
        }
      </div>
    `;
  }

  function onSubmit(e) {
    if (!e.target.closest("[data-wc-form]")) return;
    e.preventDefault();
    const input = container.querySelector("[data-wc-input]");
    if (input) submitWord(input.value);
  }

  function onClick(e) {
    const act = e.target.closest("[data-wc-action]")?.dataset.wcAction;
    if (act === "hint") showHint();
    else if (act === "restart") startMatch();
  }

  container.addEventListener("submit", onSubmit);
  container.addEventListener("click", onClick);
  startMatch();

  return () => {
    clearTimer();
    container.removeEventListener("submit", onSubmit);
    container.removeEventListener("click", onClick);
  };
}
