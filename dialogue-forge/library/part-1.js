/* ============================================================
   DialogueForge · 名著对话库 1/4
   中国古典与近现代（25 部）
   说明：
   - pd=true 表示作者逝世逾 50 年（截至 2026 年），可安全引用短句；
   - 仅收录可逐字确认的短引文，其余 quote 为 null，需导入原文后核验；
   - 在版权作品只记录对话特征与手法，不引原文。
   ============================================================ */

window.__DF_LIB__ = (window.__DF_LIB__ || []).concat([
  {
    id: "hongloumeng", title: "红楼梦", author: "曹雪芹", country: "中国", era: "清代", genre: "章回小说", pd: true,
    traits: ["家常话里藏机锋，一句话三层意思", "称谓与座次本身就是台词"],
    devices: ["用物件递话（帕子、荷包、旧诗）", "问而不答，答非所问"],
    quote: { text: "这个妹妹我曾见过的。", speaker: "贾宝玉" },
    learn: "想写“一眼万年”，不要写心理，让角色说一句只有他自己懂的话。",
    tags: ["含蓄", "试探", "家族"]
  },
  {
    id: "shuihuzhuan", title: "水浒传", author: "施耐庵", country: "中国", era: "明代", genre: "章回小说", pd: true,
    traits: ["江湖切口加直给的义气", "冲突靠称呼和酒桌推进"],
    devices: ["先敬酒再翻脸", "用绰号代替评价"],
    quote: null,
    learn: "群体戏要让每个人有一句自己的口头禅，读者才分得清谁在说话。",
    tags: ["江湖", "义气", "群像"]
  },
  {
    id: "xiyouji", title: "西游记", author: "吴承恩", country: "中国", era: "明代", genre: "章回小说", pd: true,
    traits: ["师徒四人四种语速：急、慢、贫、稳", "妖怪也讲礼貌，反差制造喜感"],
    devices: ["用重复句式写紧箍咒式唠叨", "以插科打诨化解紧张"],
    quote: null,
    learn: "紧张场景里插一句不合时宜的日常话，比继续加压更抓人。",
    tags: ["师徒", "喜感", "冒险"]
  },
  {
    id: "sanguoyanyi", title: "三国演义", author: "罗贯中", country: "中国", era: "明代", genre: "章回小说", pd: true,
    traits: ["文言短句，机锋在称谓里", "谈判即战争"],
    devices: ["以退为进", "借他人之口下判断"],
    quote: null,
    learn: "让配角替主角说出主角不能说的话，既推进剧情又保全体面。",
    tags: ["权谋", "谈判", "群像"]
  },
  {
    id: "rulinwaishi", title: "儒林外史", author: "吴敬梓", country: "中国", era: "清代", genre: "讽刺小说", pd: true,
    traits: ["白描，不评论，让行为说话", "客气话越周全，讽刺越冷"],
    devices: ["用礼数写虚伪", "饭桌上的攀比"],
    quote: null,
    learn: "不写“他虚伪”，写他把一道菜让了三次。",
    tags: ["讽刺", "白描", "士林"]
  },
  {
    id: "liaozhaizhiyi", title: "聊斋志异", author: "蒲松龄", country: "中国", era: "清代", genre: "志怪小说", pd: true,
    traits: ["人鬼对话极简，留白多", "一句平常话里突然透出凉意"],
    devices: ["用日常礼节写异类", "结尾一句轻轻翻盘"],
    quote: null,
    learn: "写“不对劲”，前九句都要正常，只让最后一句错位。",
    tags: ["志怪", "留白", "反转"]
  },
  {
    id: "shishuoxinyu", title: "世说新语", author: "刘义庆", country: "中国", era: "南朝", genre: "笔记小说", pd: true,
    traits: ["极短，一句定人", "机锋对答，答比问更狠"],
    devices: ["以一句答话立人设", "不解释，留下空白"],
    quote: { text: "未若柳絮因风起。", speaker: "谢道韫" },
    learn: "人物出场只需一句妙答，不必交代背景。",
    tags: ["机锋", "名士", "短章"]
  },
  {
    id: "shiji", title: "史记", author: "司马迁", country: "中国", era: "西汉", genre: "史传", pd: true,
    traits: ["对话承担人物命运", "一句话决定生死"],
    devices: ["在关键时刻给一句短台词", "用旁人的反应收尾"],
    quote: { text: "彼可取而代也。", speaker: "项羽" },
    learn: "野心不要写在心里，写在他看别人车驾时脱口而出的一句。",
    tags: ["史传", "野心", "命运"]
  },
  {
    id: "zhanguoce", title: "战国策", author: "刘向（编）", country: "中国", era: "西汉", genre: "国别体史书", pd: true,
    traits: ["说服术：先设问再给答案", "比喻即武器"],
    devices: ["以故事代替说教", "层层递进的追问"],
    quote: null,
    learn: "劝人时先讲一个看似无关的小故事，最后一句才落回正题。",
    tags: ["说服", "谋略", "寓言"]
  },
  {
    id: "lunyu", title: "论语", author: "孔子弟子（辑）", country: "中国", era: "春秋", genre: "语录体", pd: true,
    traits: ["问答体，句子短，留白大", "师生对话有温度也有分寸"],
    devices: ["学生问，先生答一半", "用反问代替结论"],
    quote: { text: "学而时习之，不亦说乎？", speaker: "孔子" },
    learn: "写“教导”要像聊天：先接住对方的话，再轻轻推一步。",
    tags: ["师生", "分寸", "短句"]
  },
  {
    id: "zhuangzi", title: "庄子", author: "庄周及后学", country: "中国", era: "战国", genre: "寓言散文", pd: true,
    traits: ["寓言式对话，逻辑故意绕", "用荒诞问题逼近真相"],
    devices: ["以物自辩", "用反问把对方绕进去"],
    quote: { text: "子非鱼，安知鱼之乐？", speaker: "庄子" },
    learn: "一场好争论，不是谁声音大，而是谁把问题换了个问法。",
    tags: ["寓言", "辩论", "荒诞"]
  },
  {
    id: "xixiangji", title: "西厢记", author: "王实甫", country: "中国", era: "元代", genre: "杂剧", pd: true,
    traits: ["唱词与对白交替，情绪靠韵脚抬", "礼教与情欲互相拉扯"],
    devices: ["以景起兴", "用红娘传话制造错位"],
    quote: null,
    learn: "三角关系里，让“传话的人”成为最生动的角色。",
    tags: ["爱情", "传话", "错位"]
  },
  {
    id: "mudanting", title: "牡丹亭", author: "汤显祖", country: "中国", era: "明代", genre: "传奇", pd: true,
    traits: ["梦与现实的对话，语气都在飘", "一句唱词定生死"],
    devices: ["以花木写身体", "用“原来”二字制造惊醒"],
    quote: { text: "原来姹紫嫣红开遍，似这般都付与断井颓垣。", speaker: "杜丽娘" },
    learn: "写觉醒，先写她看见的景，再写她意识到的事。",
    tags: ["觉醒", "梦境", "抒情"]
  },
  {
    id: "taohuashan", title: "桃花扇", author: "孔尚任", country: "中国", era: "清代", genre: "传奇", pd: true,
    traits: ["离合与兴亡互为背景", "对白里全是时代的灰"],
    devices: ["以扇为信物贯穿", "用旁观者点破"],
    quote: null,
    learn: "大时代不必正面写，写两个人在乱世里怎么道别。",
    tags: ["兴亡", "信物", "离别"]
  },
  {
    id: "changshengdian", title: "长生殿", author: "洪昇", country: "中国", era: "清代", genre: "传奇", pd: true,
    traits: ["帝王也是情人，语气要收", "誓言写得越轻，越重"],
    devices: ["以七夕夜话收束", "用梦境补现实"],
    quote: null,
    learn: "誓言不要发誓，说一件明天要做的小事。",
    tags: ["誓言", "梦境", "帝妃"]
  },
  {
    id: "jinghuayuan", title: "镜花缘", author: "李汝珍", country: "中国", era: "清代", genre: "章回小说", pd: true,
    traits: ["才学对话，机巧密集", "反讽借异国说本国"],
    devices: ["用异域规矩照见现实", "以辩难推进"],
    quote: null,
    learn: "想讽刺现实，造一个规矩相反的国度，让角色自己去适应。",
    tags: ["反讽", "游历", "才学"]
  },
  {
    id: "laocanyouji", title: "老残游记", author: "刘鹗", country: "中国", era: "清代", genre: "游记小说", pd: true,
    traits: ["游记体，对话随场景流动", "官场话与市井话对照"],
    devices: ["借听曲写心境", "用闲笔藏批判"],
    quote: null,
    learn: "让主角先听，再开口；听的过程就是人物塑造。",
    tags: ["游记", "市井", "批判"]
  },
  {
    id: "nahan", title: "呐喊", author: "鲁迅", country: "中国", era: "1923", genre: "短篇小说集", pd: true,
    traits: ["短句，冷，句句有刺", "沉默比说话更有戏"],
    devices: ["用一声称呼完成阶层断裂", "结尾留一个动作"],
    quote: { text: "老爷！", speaker: "闰土" },
    learn: "写隔阂，不要解释，让称呼变一次就够。",
    tags: ["隔阂", "冷峻", "乡土"]
  },
  {
    id: "panghuang", title: "彷徨", author: "鲁迅", country: "中国", era: "1926", genre: "短篇小说集", pd: true,
    traits: ["对话里全是无解的日常", "反问句多，答案缺席"],
    devices: ["把争论停在半句", "用旁人的沉默施压"],
    quote: null,
    learn: "写“说不出口”，就写他们反复换话题。",
    tags: ["无解", "日常", "沉默"]
  },
  {
    id: "gushixinbian", title: "故事新编", author: "鲁迅", country: "中国", era: "1936", genre: "短篇小说集", pd: true,
    traits: ["古今混搭，庄严与油滑并置", "用现代口吻解构神话"],
    devices: ["让古人说现代废话", "以荒诞细节消解宏大"],
    quote: null,
    learn: "想让对话有趣，就给神圣场景加一个世俗麻烦。",
    tags: ["解构", "荒诞", "古今"]
  },
  {
    id: "luotuoxiangzi", title: "骆驼祥子", author: "老舍", country: "中国", era: "1936", genre: "长篇小说", pd: true,
    traits: ["京味口语，短促，带脏字的分寸", "话越少，越见命运"],
    devices: ["用钱和车写关系", "沉默代替争吵"],
    quote: null,
    learn: "底层人物的尊严，常常体现在他怎么拒绝一句施舍。",
    tags: ["京味", "命运", "底层"]
  },
  {
    id: "chaguan", title: "茶馆", author: "老舍", country: "中国", era: "1957", genre: "话剧", pd: true,
    traits: ["三幕三个时代，同一间茶馆", "每句闲话都在交代时代"],
    devices: ["用茶客轮换写变迁", "以玩笑说最重的话"],
    quote: null,
    learn: "群像戏不需要主角，让每桌人各说一句，时代就出来了。",
    tags: ["群像", "时代", "京味"]
  },
  {
    id: "sishitongtang", title: "四世同堂", author: "老舍", country: "中国", era: "1944", genre: "长篇小说", pd: true,
    traits: ["家族对话，礼数与怨气并存", "北平口语的松弛"],
    devices: ["饭桌即战场", "用孩子的问话戳破大人"],
    quote: null,
    learn: "让小孩问一句大人不敢回答的话。",
    tags: ["家族", "饭桌", "口语"]
  },
  {
    id: "yueyaer", title: "月牙儿", author: "老舍", country: "中国", era: "1935", genre: "中篇小说", pd: true,
    traits: ["母女对话，短，疼", "第一人称独白夹对话"],
    devices: ["以月牙儿贯穿", "用重复的句子写绝望"],
    quote: null,
    learn: "写命运循环，让女儿说出母亲当年说过的那句话。",
    tags: ["母女", "命运", "独白"]
  },
  {
    id: "hulanhezhuan", title: "呼兰河传", author: "萧红", country: "中国", era: "1941", genre: "长篇小说", pd: true,
    traits: ["童声叙述，大人对话像背景音", "平静语气写残酷"],
    devices: ["用节令与习俗推进", "让旁观者说闲话"],
    quote: null,
    learn: "最冷的故事，用最平的口气讲。",
    tags: ["童声", "故乡", "冷叙述"]
  }
]);