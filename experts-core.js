/* ============================================================
   心语 Companion · 内置心理学专家库（基础设施）
   100 位真实心理学家/心理治疗流派代表人物。
   说明：卡片均基于其公开理论与著作提炼，用于「陪伴视角」与「提问风格」，
   不代表本人真实言论，标注【基于公开理论提炼】。
   内置库只读，不写入 localStorage（用户蒸馏的人物才持久化）。
   ============================================================ */

(function (global) {
  "use strict";

  var seed = global.ExpertLibrarySeed || (global.ExpertLibrarySeed = []);

  global.registerExperts = function (list) {
    if (!Array.isArray(list)) return;
    list.forEach(function (e) {
      if (e && e.id && !seed.some(function (x) { return x.id === e.id; })) {
        e.source = e.source || "theory";
        e.category = e.category || "psychology";
        seed.push(e);
      }
    });
  };

  global.EXPERT_SCHOOLS = [
    "精神分析·心理动力",
    "认知行为·行为",
    "人本·存在",
    "家庭·系统",
    "后现代·建构",
    "发展·依恋·神经",
    "创伤·躯体",
    "积极·社会·沟通"
  ];

  global.PHILO_SCHOOLS = [
    "古希腊罗马",
    "斯多葛·伊壁鸠鲁",
    "存在主义·现象学",
    "东方·儒道",
    "东方·佛禅",
    "生命哲学·意志",
    "理性·经验·启蒙",
    "政治·伦理·社会"
  ];

  global.EXPERT_CATEGORIES = [
    { key: "psychology", label: "心理", schools: global.EXPERT_SCHOOLS },
    { key: "philosophy", label: "哲学", schools: global.PHILO_SCHOOLS }
  ];
})(window);