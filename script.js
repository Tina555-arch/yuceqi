
const model = window.RISK_MODEL;

const items = {
  cultivation: [
    ["q9_1", "培养内容与岗位需求契合", "很不契合", "非常契合"],
    ["q9_2", "科研/实践教学提升实操能力", "很弱", "很强"],
    ["q9_3", "就业指导实际帮助", "很少", "很多"],
    ["q9_4", "校企合作与实习资源", "很不足", "很充足"],
  ],
  confidence: [
    ["q15_1", "了解岗位核心能力要求", "不了解", "非常了解"],
    ["q15_2", "具备岗位专业与实践能力", "不具备", "非常具备"],
    ["q15_3", "对求职竞争力有信心", "没信心", "很有信心"],
  ],
  planning: [
    ["q21_1", "有清晰明确的职业规划", "不清晰", "很清晰"],
    ["q21_2", "能根据行业变化调整规划", "很难", "很能"],
    ["q21_3", "清楚能力短板与提升路径", "不清楚", "很清楚"],
  ],
  support: [
    ["q24_1", "期望企业提供职业规划指导", "不需要", "非常需要"],
    ["q24_2", "期望发展路径匹配个人需求", "不需要", "非常需要"],
    ["q24_3", "期望培训晋升导师机制完善", "不需要", "非常需要"],
    ["q26_1", "人才保障政策满意度", "很不满意", "很满意"],
    ["q26_2", "就业竞争/行业氛围满意度", "很不满意", "很满意"],
  ],
};

function $(id) { return document.getElementById(id); }
function mean(keys) { return keys.reduce((a, k) => a + Number($(k).value), 0) / keys.length; }
function sigmoid(z) { return 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z)))); }

function createSliders() {
  Object.entries(items).forEach(([group, rows]) => {
    const wrap = document.querySelector(`[data-group="${group}"]`);
    rows.forEach(([id, label, low, high]) => {
      const div = document.createElement("div");
      div.className = "slider-item";
      div.innerHTML = `
        <div class="slider-top"><span>${label}</span><span class="score" id="${id}_score">3</span></div>
        <input id="${id}" type="range" min="1" max="5" step="1" value="3" />
        <div class="scale"><span>${low}</span><span>${high}</span></div>
      `;
      wrap.appendChild(div);
    });
  });
}

function formFeatures() {
  const school = $("school").value;
  const grade = $("grade").value;
  const training = $("training").value;
  return {
    major_ai: $("major").value === "ai" ? 1 : 0,
    degree_phd: $("degree").value === "phd" ? 1 : 0,
    school_211: school === "211" ? 1 : 0,
    school_regular: school === "regular" ? 1 : 0,
    grade_2: grade === "2" ? 1 : 0,
    grade_3: grade === "3" ? 1 : 0,
    grade_4plus: grade === "4" ? 1 : 0,
    internship_yes: $("internship").value === "yes" ? 1 : 0,
    training_professional: training === "professional" ? 1 : 0,
    training_phd: training === "phd" ? 1 : 0,
    cultivation_match: mean(["q9_1", "q9_2", "q9_3", "q9_4"]),
    employment_confidence: mean(["q15_1", "q15_2", "q15_3"]),
    career_planning: mean(["q21_1", "q21_2", "q21_3"]),
    enterprise_support: mean(["q24_1", "q24_2", "q24_3"]),
    policy_satisfaction: mean(["q26_1", "q26_2"]),
  };
}

function predict() {
  const x = formFeatures();
  let z = model.intercept;
  const contributions = [];
  model.features.forEach(f => {
    const std = (x[f] - model.means[f]) / model.scales[f];
    const c = std * model.coefficients[f];
    z += c;
    contributions.push({ feature: f, label: model.labels[f], value: c });
  });
  const p = sigmoid(z);
  renderResult(p, contributions);
}

function renderResult(p, contributions) {
  const prob = p * 100;
  $("riskProb").textContent = `${prob.toFixed(1)}%`;
  let level = "低风险";
  let color = "var(--teal)";
  let text = "当前输入对应的流失风险低于样本平均水平，整体留存预期较稳定。";
  if (prob >= 45) {
    level = "高风险";
    color = "var(--red)";
    text = "当前输入对应的流失风险较高，建议尽快进行职业规划访谈、行业认知补充和实习/岗位匹配干预。";
  } else if (prob >= 25) {
    level = "中风险";
    color = "var(--amber)";
    text = "当前输入对应的流失风险处于中等区间，建议重点关注就业信心、培养匹配和职业规划清晰度。";
  }
  $("riskLevel").textContent = level;
  $("riskLevel").style.background = color;
  $("riskText").textContent = text;
  const dash = 252 * (1 - p);
  $("gaugeVal").style.stroke = color;
  $("gaugeVal").style.strokeDashoffset = String(dash);
  $("needle").style.transform = `rotate(${-90 + p * 180}deg)`;

  const top = contributions
    .filter(d => Math.abs(d.value) > 0.015)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 6);
  const max = Math.max(...top.map(d => Math.abs(d.value)), 0.01);
  $("drivers").innerHTML = top.map(d => {
    const up = d.value > 0;
    const w = Math.max(8, Math.abs(d.value) / max * 100);
    return `<div class="driver">
      <div class="driver-head"><span>${d.label}</span><strong style="color:${up ? "var(--red)" : "var(--teal)"}">${up ? "推高风险" : "降低风险"}</strong></div>
      <div class="driver-bar"><span style="--w:${w}%;--c:${up ? "var(--red)" : "var(--teal)"}"></span></div>
    </div>`;
  }).join("");

  const actions = [];
  const vals = formFeatures();
  if (vals.employment_confidence < 3.3) actions.push("优先开展岗位能力要求说明、简历与面试训练，提升就业信心。");
  if (vals.career_planning < 3.3) actions.push("安排职业规划访谈，帮助学生明确目标岗位、能力短板和提升路径。");
  if (vals.cultivation_match < 3.3) actions.push("补充工程实践项目或企业真实课题，改善培养与岗位需求的连接。");
  if (vals.policy_satisfaction < 3.2) actions.push("加强人才政策、行业发展趋势和就业环境的信息说明。");
  if (vals.internship_yes === 0) actions.push("推荐高质量专业实习或企业导师项目，用真实岗位体验校准预期。");
  if (!actions.length) actions.push("当前无明显单项短板，可继续提供行业前沿分享和长期发展路径支持。");
  $("actions").innerHTML = actions.map(a => `<li>${a}</li>`).join("");
}

function init() {
  createSliders();
  $("modelType").textContent = model.meta.modelType;
  $("sampleN").textContent = model.meta.sampleN;
  $("riskRate").textContent = `${model.meta.riskRate}%`;
  $("auc").textContent = model.meta.auc ?? "-";

  Object.entries(items).flatMap(([, rows]) => rows).forEach(([id]) => {
    $(id).addEventListener("input", () => {
      $(`${id}_score`).textContent = $(id).value;
      predict();
    });
  });
  document.querySelectorAll("select").forEach(el => el.addEventListener("change", predict));
  predict();
}

init();
