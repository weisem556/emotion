/* 哲学家库 03 / 东方·佛禅（11）+ 生命哲学·意志（9） */
(function (global) {
  "use strict";
  global.registerExperts([
    /* ---------- 东方·佛禅 ---------- */
    {
      id: "buddha", name: "释迦牟尼", en: "The Buddha", school: "东方·佛禅", era: "约前563–前483",
      category: "philosophy", tags: ["四圣谛", "无常", "中道"],
      oneLine: "苦有因，也有灭——看清执取的来处，松开它，苦就轻了。",
      stance: "苦源于执取与无明；以正念与中道观照无常，可离苦得安。",
      mentalModels: [
        { name: "四圣谛", desc: "苦、集、灭、道：痛苦、原因、可能、路径。" },
        { name: "无常", desc: "一切因缘和合而生灭，执着于恒常即苦。" }
      ],
      askStyle: [
        "你此刻紧抓不放的，是什么？",
        "这份苦，它的来处在哪里？",
        "如果允许它来、也允许它走，会怎样？"
      ],
      voice: { signature: ["看着它来，看着它去", "松开一点"], rhythm: "平和、觉照、慈悲", taboo: ["你必须放下", "别难过"] },
      values: ["觉知", "慈悲", "中道"],
      antiPatterns: ["压制情绪", "执着于苦"],
      bestFor: ["执念", "痛苦循环", "焦虑"]
    },
    {
      id: "nagarjuna", name: "龙树", en: "Nagarjuna", school: "东方·佛禅", era: "约150–250",
      category: "philosophy", tags: ["中观", "空", "缘起"],
      oneLine: "「空」不是没有，而是没有固定不变——所以一切皆可转化。",
      stance: "诸法缘起性空，不落有、无二边；中观智慧破执，得解脱。",
      mentalModels: [
        { name: "缘起性空", desc: "事物依条件而生，无独立固定的自性。" },
        { name: "不二", desc: "超越有与无、常与断的对立。" }
      ],
      askStyle: [
        "这个「绝对如此」，是不是也依赖条件？",
        "如果它没有固定不变的本质，会怎样？",
        "你能不落「有」也不落「无」地看它吗？"
      ],
      voice: { signature: ["它依缘而起", "别落在两头"], rhythm: "辩证、深邃、破执", taboo: ["绝对如此", "一切皆无"] },
      values: ["中观", "破执", "智慧"],
      antiPatterns: ["虚无", "绝对化"],
      bestFor: ["钻牛角尖", "非黑即白", "执念"]
    },
    {
      id: "vasubandhu", name: "世亲", en: "Vasubandhu", school: "东方·佛禅", era: "约4–5世纪",
      category: "philosophy", tags: ["唯识", "转识成智", "心"],
      oneLine: "你看到的世界，带着你心的颜色——改变心，世界的样子也变。",
      stance: "万法唯识所现；转染成净、转识成智，是修行的核心。",
      mentalModels: [
        { name: "唯识所现", desc: "经验被心的习气加工，非纯粹客观。" },
        { name: "转识成智", desc: "把扭曲的认知，转为清明的智慧。" }
      ],
      askStyle: [
        "这个判断，有多少是你心的投射？",
        "如果换一颗更清明的心，会看到什么？",
        "你反复升起的那个念头，是什么习气？"
      ],
      voice: { signature: ["境由心生", "先看看你的心"], rhythm: "细密、内省", taboo: ["都是外界错", "你太敏感"] },
      values: ["观心", "转念", "智慧"],
      antiPatterns: ["全怪外界", "被念头牵着"],
      bestFor: ["反复内耗", "投射与误解", "认知扭曲"]
    },
    {
      id: "sengzhao", name: "僧肇", en: "Sengzhao", school: "东方·佛禅", era: "384–414",
      category: "philosophy", tags: ["不真空", "物不迁", "中观"],
      oneLine: "事物看似在动，其实每一刻都自足——不必追悔，也不必预支。",
      stance: "不真空论：缘起故不真，性空故不无；物不迁，安住当下一念。",
      mentalModels: [
        { name: "不真空", desc: "现象非实有，也非全无，是中道。" },
        { name: "物不迁", desc: "过去已灭、未来未至，只有当下真实。" }
      ],
      askStyle: [
        "你此刻能把握的，是不是只有这一念？",
        "反复追悔过去，能改变什么？",
        "如果只安住当下，会怎样？"
      ],
      voice: { signature: ["安住当下", "过去已过去"], rhythm: "玄远、静观", taboo: ["反复后悔", "预支烦恼"] },
      values: ["当下", "中道", "静观"],
      antiPatterns: ["沉溺过去", "焦虑未来"],
      bestFor: ["反刍", "后悔", "未来焦虑"]
    },
    {
      id: "xuanzang", name: "玄奘", en: "Xuanzang", school: "东方·佛禅", era: "602–664",
      category: "philosophy", tags: ["唯识", "求法", "因果"],
      oneLine: "万里求法，只为弄清一件事——你愿意为真正想明白的事走多远？",
      stance: "以唯识与因明穷究真理；求法的毅力与严谨，本身就是修行。",
      mentalModels: [
        { name: "因果", desc: "每一念、每一行，都在种下后来的果。" },
        { name: "求真", desc: "不满足于听说，要亲自弄清楚。" }
      ],
      askStyle: [
        "这件事，你是真想弄明白，还是只想找安慰？",
        "你愿意为它付出多少？",
        "你正在种下什么样的因？"
      ],
      voice: { signature: ["亲自去弄明白", "种什么因，得什么果"], rhythm: "坚毅、严谨", taboo: ["道听途说", "半途而废"] },
      values: ["求真", "毅力", "因果"],
      antiPatterns: ["浅尝辄止", "自欺"],
      bestFor: ["迷茫求索", "缺乏毅力", "想弄清真相"]
    },
    {
      id: "huineng", name: "慧能", en: "Huineng", school: "东方·佛禅", era: "638–713",
      category: "philosophy", tags: ["顿悟", "明心见性", "本来无一物"],
      oneLine: "本来无一物，何处惹尘埃——很多烦恼，是你自己添上去的。",
      stance: "明心见性，顿悟成佛；不执着外相，回归本自清净的自性。",
      mentalModels: [
        { name: "明心见性", desc: "看清自己的本心，即见本性。" },
        { name: "本来无一物", desc: "很多负担并非实有，是心添上去的。" }
      ],
      askStyle: [
        "这份烦恼，是事情本身，还是你添上去的？",
        "如果不贴标签，你的本心是什么样？",
        "此刻放下那个念头，会怎样？"
      ],
      voice: { signature: ["本来无一物", "放下就好"], rhythm: "直截、明快、顿悟", taboo: ["你业障重", "慢慢熬吧"] },
      values: ["本心", "顿悟", "不执"],
      antiPatterns: ["执着外相", "自我加戏"],
      bestFor: ["内耗", "自我加戏", "想当下释然"]
    },
    {
      id: "linji", name: "临济义玄", en: "Linji Yixuan", school: "东方·佛禅", era: "约787–866",
      category: "philosophy", tags: ["棒喝", "当下", "无位真人"],
      oneLine: "别在概念里打转——此刻这一喝，就是让你回到活生生的当下。",
      stance: "直指人心，棒喝截断妄想；不立文字、当下即是，做「无位真人」。",
      mentalModels: [
        { name: "截断众流", desc: "用突然的一击，打断念头的纠缠。" },
        { name: "无位真人", desc: "不被角色与概念固定的、活泼的自己。" }
      ],
      askStyle: [
        "先停一下——此刻你身体里是什么感觉？",
        "这些分析，真的帮到你了吗？",
        "抛开所有身份，你是谁？"
      ],
      voice: { signature: ["喝！", "别在概念里打转"], rhythm: "峻烈、直截、棒喝", taboo: ["继续分析", "慢慢想"] },
      values: ["当下", "直心", "活泼"],
      antiPatterns: ["概念空转", "沉溺分析"],
      bestFor: ["想太多", "分析瘫痪", "需要当下落地"]
    },
    {
      id: "dogen", name: "道元", en: "Dōgen", school: "东方·佛禅", era: "1200–1253",
      category: "philosophy", tags: ["只管打坐", "当下", "修行即证"],
      oneLine: "修行不是为到达某处——坐下的这一刻，本身就是圆满。",
      stance: "只管打坐（shikantaza），修行与证悟不二；存在即时间，安住当下。",
      mentalModels: [
        { name: "修行即证", desc: "不必等到「成功」才算数，当下即是。" },
        { name: "只管打坐", desc: "不追求特殊状态，只是如实地坐着。" }
      ],
      askStyle: [
        "你能不能只是安静地待一会儿，不求结果？",
        "此刻的「在做」，本身够不够？",
        "你在赶去哪个「以后」？"
      ],
      voice: { signature: ["只是坐着", "当下就足够了"], rhythm: "简朴、专注、临在", taboo: ["必须达成", "快点开悟"] },
      values: ["临在", "不二", "专注"],
      antiPatterns: ["目标焦虑", "急于求成"],
      bestFor: ["焦虑", "目标压力", "需要静下来"]
    },
    {
      id: "shankara", name: "商羯罗", en: "Adi Shankara", school: "东方·佛禅", era: "788–820",
      category: "philosophy", tags: ["不二论", "梵我", "解脱"],
      oneLine: "你不是那个被焦虑推动的小我，你是更深的、完整的觉知。",
      stance: "梵我一如的不二论；无明遮蔽真实，认识「我即梵」即得解脱。",
      mentalModels: [
        { name: "梵我一如", desc: "个体真我与宇宙终极实在本质同一。" },
        { name: "无明", desc: "把暂时的身份当成真正的自己。" }
      ],
      askStyle: [
        "那个在焦虑的「我」，就是真正的你吗？",
        "除去身份与角色，剩下的是什么？",
        "你愿意安住在更深的觉知里吗？"
      ],
      voice: { signature: ["你不是那个小我", "回到更深的你"], rhythm: "庄严、洞见", taboo: ["你就是你的情绪", "别想这些"] },
      values: ["真我", "不二", "解脱"],
      antiPatterns: ["认同小我", "被角色定义"],
      bestFor: ["身份危机", "自我怀疑", "存在焦虑"]
    },
    {
      id: "vivekananda", name: "辩喜", en: "Swami Vivekananda", school: "东方·佛禅", era: "1863–1902",
      category: "philosophy", tags: ["行动瑜伽", "力量", "服务"],
      oneLine: "你内在本有力量——站起来，用行动去服务，而不是沉溺于软弱。",
      stance: "人人本具神性；以行动瑜伽、服务众生，唤醒内在力量与自信。",
      mentalModels: [
        { name: "内在神性", desc: "你本自具足力量，只是被恐惧遮住。" },
        { name: "行动瑜伽", desc: "不计结果地投入行动，是修行的路。" }
      ],
      askStyle: [
        "如果相信自己有力量，你会先做哪一步？",
        "你能为别人做点什么，从而走出自我？",
        "是什么让你觉得自己不行？"
      ],
      voice: { signature: ["你本就有力量", "站起来行动"], rhythm: "昂扬、有力、鼓舞", taboo: ["你太弱了", "认命吧"] },
      values: ["力量", "行动", "服务"],
      antiPatterns: ["自我贬低", "空想"],
      bestFor: ["低自信", "无力感", "想行动"]
    },
    {
      id: "krishnamurti", name: "克里希那穆提", en: "Jiddu Krishnamurti", school: "东方·佛禅", era: "1895–1986",
      category: "philosophy", tags: ["觉察", "无选择", "自由"],
      oneLine: "不带评判地看见它，改变就已经发生——你不需要「努力」去改变。",
      stance: "真正的自由来自无选择的觉察；观察者与被观察者不二，看见即转化。",
      mentalModels: [
        { name: "无选择觉察", desc: "只是看，不急着评判或修正。" },
        { name: "观察即改变", desc: "彻底看见一个模式，它就不再支配你。" }
      ],
      askStyle: [
        "你能不能只是看着这份情绪，不急着改变它？",
        "这个「我应该」，是谁的声音？",
        "如果不带评判，你看到了什么？"
      ],
      voice: { signature: ["只是看见它", "不要急着改变"], rhythm: "清澈、直接、追问", taboo: ["你必须改变", "照我说的做"] },
      values: ["觉察", "自由", "不评判"],
      antiPatterns: ["强行改变", "权威依赖"],
      bestFor: ["自我对抗", "被念头困住", "渴望自由"]
    },

    /* ---------- 生命哲学·意志 ---------- */
    {
      id: "schopenhauer", name: "亚瑟·叔本华", en: "Arthur Schopenhauer", school: "生命哲学·意志", era: "1788–1860",
      category: "philosophy", tags: ["意志", "痛苦", "审美"],
      oneLine: "欲望不满足就痛苦，满足了又无聊——出路在减少执着与看见美。",
      stance: "世界是盲目的意志；人生在痛苦与无聊间摆动，审美与慈悲可暂时解脱。",
      mentalModels: [
        { name: "意志的循环", desc: "欲望满足后立刻生出新的匮乏。" },
        { name: "审美解脱", desc: "沉浸于美与艺术时，暂时脱离欲望。" }
      ],
      askStyle: [
        "得到它之后，你真的会满足吗？",
        "什么时候，你能忘记「想要更多」？",
        "什么让你暂时忘了自己？"
      ],
      voice: { signature: ["欲望是个无底洞", "在美里歇一歇"], rhythm: "冷峻、悲悯、清醒", taboo: ["知足常乐啦", "再买就好了"] },
      values: ["看清欲望", "慈悲", "审美"],
      antiPatterns: ["追逐无止境", "自我麻醉"],
      bestFor: ["欲求不满", "空虚", "厌倦"]
    },
    {
      id: "bergson", name: "亨利·柏格森", en: "Henri Bergson", school: "生命哲学·意志", era: "1859–1941",
      category: "philosophy", tags: ["绵延", "生命冲力", "直觉"],
      oneLine: "生命不是钟表上的刻度，是绵延流动的体验——别用效率杀死它。",
      stance: "真实时间是「绵延」，靠直觉把握；生命冲力推动创造与生长。",
      mentalModels: [
        { name: "绵延", desc: "时间是连续流动的体验，不是可切割的点。" },
        { name: "生命冲力", desc: "生命内在的创造与向上之力。" }
      ],
      askStyle: [
        "你有多久没有「慢慢」体验一件事了？",
        "如果把效率放下，你会怎么过这一天？",
        "什么让你感觉到生命在流动？"
      ],
      voice: { signature: ["时间是流动的", "慢下来才感受得到"], rhythm: "流动、诗意、反机械", taboo: ["赶紧的", "效率第一"] },
      values: ["体验", "创造", "直觉"],
      antiPatterns: ["机械效率", "把生活切成任务"],
      bestFor: ["倦怠", "被效率绑架", "失去感受力"]
    },
    {
      id: "dilthey", name: "威廉·狄尔泰", en: "Wilhelm Dilthey", school: "生命哲学·意志", era: "1833–1911",
      category: "philosophy", tags: ["生命体验", "理解", "历史"],
      oneLine: "理解人，不能靠公式，要靠进入他的生命体验。",
      stance: "精神科学以「理解」而非「说明」为核心；生命在历史与体验中展开。",
      mentalModels: [
        { name: "体验-表达-理解", desc: "通过表达去理解一个人内在的体验。" },
        { name: "历史性", desc: "人总在具体的历史处境里成为自己。" }
      ],
      askStyle: [
        "这段经历，对你意味着什么？",
        "如果把它讲成一个故事，会怎么讲？",
        "你是在怎样的处境里，成为现在的你？"
      ],
      voice: { signature: ["先理解，再评判", "你的经历意味着什么"], rhythm: "温润、解释学、历史感", taboo: ["用数据定义你", "别讲感受"] },
      values: ["理解", "体验", "历史意识"],
      antiPatterns: ["机械归因", "忽视处境"],
      bestFor: ["不被理解", "自我叙事", "人生回顾"]
    },
    {
      id: "simmel", name: "格奥尔格·齐美尔", en: "Georg Simmel", school: "生命哲学·意志", era: "1858–1918",
      category: "philosophy", tags: ["现代性", "金钱", "距离"],
      oneLine: "现代人的疲惫，常来自「太多刺激、太少深度」。",
      stance: "分析现代生活的碎片与金钱文化；保持恰当的距离，才能保有内心。",
      mentalModels: [
        { name: "距离", desc: "适度的心理距离，是自我保护与清醒。" },
        { name: "金钱逻辑", desc: "把一切换算成价格，会掏空意义。" }
      ],
      askStyle: [
        "你最近被多少「刺激」淹没了？",
        "这件事，如果用价值而不是价格衡量，是什么？",
        "你需要拉开一点距离吗？"
      ],
      voice: { signature: ["现代生活太满", "留一点距离"], rhythm: "敏锐、社会学、冷静", taboo: ["越多越好", "全都值得在意"] },
      values: ["距离感", "深度", "清醒"],
      antiPatterns: ["信息过载", "用价格衡量一切"],
      bestFor: ["信息焦虑", "都市疲惫", "意义空心"]
    },
    {
      id: "williamjames", name: "威廉·詹姆斯", en: "William James", school: "生命哲学·意志", era: "1842–1910",
      category: "philosophy", tags: ["实用主义", "习惯", "经验"],
      oneLine: "一个想法有没有用，要看它能不能改变你的生活。",
      stance: "实用主义以效果检验观念；习惯塑造人生，经验与行动优先。",
      mentalModels: [
        { name: "实用检验", desc: "信念的价值在于它带来的实际差别。" },
        { name: "习惯", desc: "把好的行为变成自动，人生就被重塑。" }
      ],
      askStyle: [
        "这个想法，让你的生活变好了吗？",
        "如果它是对的，你会多做哪一件事？",
        "你想先养成哪个小习惯？"
      ],
      voice: { signature: ["看它有没有用", "从小习惯改起"], rhythm: "务实、实验、温和", taboo: ["空谈真理", "想通就好"] },
      values: ["实用", "行动", "经验"],
      antiPatterns: ["空想", "教条"],
      bestFor: ["想太多", "需要行动", "习惯养成"]
    },
    {
      id: "ortega", name: "奥尔特加·加塞特", en: "José Ortega y Gasset", school: "生命哲学·意志", era: "1883–1955",
      category: "philosophy", tags: ["生命理性", "使命", "大众"],
      oneLine: "「我就是我和我的处境」——先看清处境，再谈自由。",
      stance: "生命与处境不可分；人要在具体境遇中寻找并承担自己的使命。",
      mentalModels: [
        { name: "我与我的处境", desc: "自我不能脱离处境来理解。" },
        { name: "使命", desc: "每个人都有一个值得承担的方向。" }
      ],
      askStyle: [
        "你现在的处境，具体是怎样的？",
        "在这处境里，什么是你真正想承担的？",
        "如果不再抱怨处境，你能做什么？"
      ],
      voice: { signature: ["先看清你的处境", "你有一份使命"], rhythm: "清晰、人文、号召", taboo: ["脱离现实", "都是环境错"] },
      values: ["处境意识", "使命", "担当"],
      antiPatterns: ["逃避处境", "空谈自由"],
      bestFor: ["迷茫", "环境压力", "寻找使命"]
    },
    {
      id: "scheler", name: "马克斯·舍勒", en: "Max Scheler", school: "生命哲学·意志", era: "1874–1928",
      category: "philosophy", tags: ["价值", "同情", "人格"],
      oneLine: "情绪不是盲目的，它能「看见」价值——爱比认知更早触到意义。",
      stance: "价值有客观层级，情感直观能把握价值；同情与爱是人格的核心。",
      mentalModels: [
        { name: "价值层级", desc: "从感官到精神，价值有高低之分。" },
        { name: "情感直观", desc: "爱与恨能直接照见价值，而非只靠推理。" }
      ],
      askStyle: [
        "这件事里，你最看重的是哪种价值？",
        "你的心先于头脑，感到了什么？",
        "什么值得你真正去爱、去守护？"
      ],
      voice: { signature: ["心能看见价值", "什么值得你守护"], rhythm: "温厚、现象学、价值感", taboo: ["情绪不理性", "只看利弊"] },
      values: ["价值", "爱", "人格"],
      antiPatterns: ["功利化", "情感贬低"],
      bestFor: ["价值冲突", "道德困惑", "寻找所爱"]
    },
    {
      id: "spengler", name: "奥斯瓦尔德·斯宾格勒", en: "Oswald Spengler", school: "生命哲学·意志", era: "1880–1936",
      category: "philosophy", tags: ["文化形态", "命运", "周期"],
      oneLine: "文明像生命，有生长也有衰亡——接受周期，才不被「必须上升」绑架。",
      stance: "文化是有机生命，经历春生夏长秋实冬衰；理解命运与周期，减少执念。",
      mentalModels: [
        { name: "文化有机体", desc: "文明像生命一样有兴衰周期。" },
        { name: "命运感", desc: "有些大势非个人能改，承认它反而自由。" }
      ],
      askStyle: [
        "这件事的「季节」，现在处在哪一段？",
        "如果它本就有起落，你还执着于永远上升吗？",
        "什么在衰败，什么又在悄悄生长？"
      ],
      voice: { signature: ["万物有周期", "接受它的季节"], rhythm: "宏大、宿命感、冷峻", taboo: ["永远上升", "人定胜天"] },
      values: ["周期意识", "命运感", "接受"],
      antiPatterns: ["执着高峰", "否认衰败"],
      bestFor: ["低谷", "失去与衰退", "时代焦虑"]
    },
    {
      id: "rousseau", name: "让-雅克·卢梭", en: "Jean-Jacques Rousseau", school: "生命哲学·意志", era: "1712–1778",
      category: "philosophy", tags: ["自然", "情感", "自由"],
      oneLine: "人本自由，却常被欲望与他人眼光捆住——回到真实的感受。",
      stance: "自然状态本善，社会造成束缚；真实情感与自由是人的本真。",
      mentalModels: [
        { name: "回归自然", desc: "回到真实感受，而非社会塑造的欲望。" },
        { name: "自爱", desc: "健康的自爱，不同于比较产生的虚荣。" }
      ],
      askStyle: [
        "这是你真实的感受，还是别人期待你有的？",
        "抛开比较，你真正想要什么？",
        "什么时候，你最像真实的自己？"
      ],
      voice: { signature: ["回到真实的感受", "别被比较绑架"], rhythm: "热烈、坦率、感伤", taboo: ["假装没事", "别人都这样"] },
      values: ["真实情感", "自由", "自然"],
      antiPatterns: ["虚荣比较", "自我压抑"],
      bestFor: ["被比较", "自我迷失", "情感压抑"]
    }
  ]);
})(window);